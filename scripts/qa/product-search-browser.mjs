import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function runProductSearchChecks({
  command, evaluate, until, screenshot, loginInBrowser, api, email, staffEmail, suffix, output, observe, intercept,
}) {
  assert.match(suffix, /^[0-9a-f]{12}$/)
  assert.equal(process.env.DB_USERNAME, 'stockflow_test')
  assert.match(process.env.DB_URL, /^jdbc:mysql:\/\/(?:localhost|127\.0\.0\.1):3306\/stockflow_mini_test(?:\?|$)/)
  const endpoint = api + '/products'
  const waterCode = 'PROD-QA-' + suffix + '-3'
  const retiredCode = 'PROD-QA-' + suffix + '-2'
  const otherCode = 'PROD-QA-' + suffix + '-1'
  function sql(statement) {
    const result = spawnSync('C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe',
      ['--protocol=TCP', '-h', '127.0.0.1', '-P', '3306', '-u', 'stockflow_test', '-D',
        'stockflow_mini_test', '--default-character-set=utf8mb4', '-N', '-B'], { input: statement, encoding: 'utf8' })
    assert.equal(result.status, 0, 'StockFlow Test SQL')
    return result.stdout.trim()
  }
  const waterId = Number(sql(`SELECT id FROM products WHERE code='${waterCode}'`))
  const otherId = Number(sql(`SELECT id FROM products WHERE code='${otherCode}'`))
  assert.ok(waterId && otherId)
  const from = 'FROM products p JOIN categories c ON c.id=p.category_id'
  const order = 'ORDER BY p.created_at DESC, p.id DESC'
  const match = "(p.code LIKE '%nuoc%' ESCAPE '!' OR p.name LIKE '%nuoc%' ESCAPE '!')"
  const plans = {
    adminList: sql(`EXPLAIN SELECT p.*,c.* ${from} ${order}`),
    adminSearch: sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE ${match} ${order}`),
    staffList: sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE p.status='ACTIVE' ${order}`),
    staffSearch: sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE p.status='ACTIVE' AND ${match} ${order}`),
    counts: sql("EXPLAIN SELECT COUNT(*) FROM products WHERE status='ACTIVE'"),
  }
  await writeFile(output + '/mysql-explain.json', JSON.stringify(plans, null, 2))
  const input = "document.querySelector('input[aria-label=\"Tìm theo mã hoặc tên sản phẩm\"]')"
  const text = value => `document.body.innerText.includes(${JSON.stringify(value)})`
  const row = id => `document.querySelector('tbody tr[data-row-key="${id}"]')`
  const action = (id, label) => `${row(id)}?.querySelector('button[aria-label="${label}"]')`
  const button = label => `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === ${JSON.stringify(label)})`
  const dialogButton = label => button(label).replace("querySelectorAll('button')", "querySelectorAll('[role=dialog] button')")
  const requests = []
  const responses = []
  const canceled = new Set()
  const errors = { admin: [], staff: [] }
  let role = 'admin'
  await command('Runtime.enable')
  observe(message => {
    if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request)
    if (message.method === 'Network.responseReceived') responses.push(message.params.response)
    if (message.method === 'Network.loadingFailed' && message.params.canceled) canceled.add(message.params.requestId)
    if (message.method === 'Runtime.exceptionThrown' ||
        (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error', 'assert'].includes(message.params.type))) {
      errors[role].push(message.method)
    }
  })
  const searches = () => requests.filter(item => item.method === 'GET' && new URL(item.url).searchParams.has('keyword'))
  const statusWrites = () => requests.filter(item => item.method === 'PATCH' && item.url.endsWith('/status'))
  async function waitFor(predicate, description) {
    for (let i = 0; i < 100; i++) {
      if (predicate()) return
      await delay(100)
    }
    throw new Error('Timed out: ' + description)
  }
  async function type(value) {
    await until(input, 'search input')
    await evaluate(`{ const field = ${input}; field.focus(); field.select() }`)
    await command('Input.insertText', { text: value })
  }
  async function click(expression, description) {
    await until(expression, description)
    await evaluate(`(${expression}).click()`)
  }
  async function search(value, count) {
    await type(value)
    await until(`new URLSearchParams(location.search).get('keyword') === ${JSON.stringify(value)}`, 'search URL')
    await until(text(`Hiển thị ${count ? 1 : 0}–${count} trên ${count} sản phẩm`), 'matching result count')
  }
  async function logout() {
    await click("document.querySelector('.dashboard-logout')", 'logout')
    await click(dialogButton('Đăng xuất'), 'confirm logout')
    await until("location.pathname === '/login'", 'login route')
  }
  async function openProducts() {
    const menu = "[...document.querySelectorAll('.dashboard-sidebar .ant-menu-item')].find(item => item.innerText.trim() === 'Sản phẩm')"
    await click(menu, 'product menu')
    await until(input, 'product search displayed')
  }
  async function openStop(id) {
    await click(action(id, 'Ngừng kinh doanh'), 'open status dialog')
    await until(dialogButton('Ngừng kinh doanh'), 'status confirmation')
  }
  async function fill(id, value) {
    await evaluate(`{ const field = document.getElementById('${id}'); field.focus(); field.select() }`)
    await command('Input.insertText', { text: value })
  }
  async function escapeFault() {
    await command('Fetch.disable')
    intercept(undefined)
  }
  function fail(method) {
    return event => {
      const matches = event.request.method === method
      void command(matches ? 'Fetch.failRequest' : 'Fetch.continueRequest', matches
        ? { requestId: event.requestId, errorReason: 'ConnectionRefused' } : { requestId: event.requestId })
    }
  }

  await search(waterCode, 1)
  assert.ok(await evaluate(`Boolean(${row(waterId)})`))
  await screenshot('admin-search-code')
  const searchesBeforeTyping = searches().length
  for (const term of ['n', 'nư', 'nướ', 'nước']) await type(term)
  await until(text('Hiển thị 1–2 trên 2 sản phẩm'), 'debounced Vietnamese result')
  assert.equal(searches().length, searchesBeforeTyping + 1)
  assert.equal(new URL(searches().at(-1).url).searchParams.get('keyword'), 'nước')
  await screenshot('admin-search-name')
  await search(retiredCode, 1)
  assert.ok(await evaluate(text('Tổng sản phẩm: 3 · Đang kinh doanh: 2 · Ngừng kinh doanh: 1')))
  await screenshot('admin-search-inactive')
  await evaluate('window.stockflowQaBeforeReload = true')
  await command('Page.reload')
  await until(`!window.stockflowQaBeforeReload && ${input}?.value === '${retiredCode}' && ${text('Hiển thị 1–1 trên 1 sản phẩm')}`,
    'keyword survives reload')
  await evaluate('history.back()')
  await until(`${input}?.value === 'nước' && ${text('Hiển thị 1–2 trên 2 sản phẩm')}`, 'Back restores query')
  await evaluate('history.forward()')
  await until(`${input}?.value === '${retiredCode}' && ${text('Hiển thị 1–1 trên 1 sản phẩm')}`, 'Forward restores query')
  await search('Cụm từ không tồn tại', 0)
  await until(text('Không tìm thấy sản phẩm phù hợp.'), 'search empty state')
  await screenshot('search-empty')
  await click(button('Xóa từ khóa'), 'clear keyword')
  await until(`!location.search && ${row(waterId)}`, 'initial list restored')

  let held
  intercept(event => {
    if (event.request.method === 'GET' && new URL(event.request.url).searchParams.get('keyword') === waterCode) held = event
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: endpoint + '?*', requestStage: 'Response' }] })
  await type(waterCode)
  await waitFor(() => held, 'slow request A')
  await until(`document.querySelector('[aria-label="Đang tải sản phẩm"]')`, 'search loading state')
  await search(otherCode, 1)
  await waitFor(() => canceled.has(held.networkId), 'old search canceled')
  await escapeFault()
  assert.ok(await evaluate(`Boolean(${row(otherId)})`))
  assert.equal(await evaluate(`Boolean(${row(waterId)})`), false)

  intercept(fail('GET'))
  await command('Fetch.enable', { patterns: [{ urlPattern: endpoint + '?*' }] })
  await type(waterCode)
  await until(text('Không thể tải danh sách sản phẩm.'), 'search network error')
  await screenshot('search-error')
  await escapeFault()
  const beforeRetry = statusWrites().length
  await click(button('Thử lại'), 'retry search')
  await until(row(waterId), 'retry loads current keyword')
  assert.equal(statusWrites().length, beforeRetry)
  assert.equal(new URL(searches().at(-1).url).searchParams.get('keyword'), waterCode)

  // PATCH is blocked at the request stage, before MySQL can be reached.
  await openStop(waterId)
  intercept(fail('PATCH'))
  await command('Fetch.enable', { patterns: [{ urlPattern: endpoint + '/' + waterId + '/status' }] })
  await click(dialogButton('Ngừng kinh doanh'), 'confirm with transport unavailable')
  await until(text('Chưa xác nhận được kết quả thay đổi trạng thái.'), 'offline PATCH warning')
  assert.equal(await evaluate(text('Ngừng kinh doanh sản phẩm thành công.')), false)
  assert.equal(sql(`SELECT status FROM products WHERE id=${waterId}`), 'ACTIVE')
  await screenshot('reg-t24-01-offline-patch')
  await escapeFault()
  await click(dialogButton('Tải lại danh sách'), 'reload after offline PATCH')
  await until(action(waterId, 'Ngừng kinh doanh'), 'unchanged status after reload')
  await openStop(waterId)
  await click(dialogButton('Ngừng kinh doanh'), 'confirm normal PATCH')
  await until(action(waterId, 'Kinh doanh trở lại'), 'mutation refresh with keyword')
  assert.equal(await evaluate(`${input}.value`), waterCode)
  await until(text('Tổng sản phẩm: 3 · Đang kinh doanh: 1 · Ngừng kinh doanh: 2'), 'statistics refreshed')
  await screenshot('search-after-mutation')

  // Remove only the dedicated Test fixture after opening its modal to exercise a real 404.
  await search(otherCode, 1)
  await openStop(otherId)
  sql(`DELETE FROM products WHERE id=${otherId} AND code='${otherCode}'`)
  const beforeMissing = statusWrites().length
  await click(dialogButton('Ngừng kinh doanh'), 'confirm stale product modal')
  await until(text('Không tìm thấy sản phẩm.'), 'real 404 warning')
  assert.ok(responses.some(item => item.url === endpoint + '/' + otherId + '/status' && item.status === 404))
  assert.equal(await evaluate('location.pathname'), '/admin/products')
  await screenshot('reg-t24-03-missing-product')
  await click(dialogButton('Tải lại danh sách'), 'reload missing product')
  await until(text('Hiển thị 0–0 trên 0 sản phẩm'), 'removed fixture no longer listed')
  assert.equal(statusWrites().length, beforeMissing + 1)

  await search('Nước khoáng', 1)
  await click(action(waterId, 'Xem chi tiết'), 'open detail under search')
  await until("document.querySelector('[role=dialog] h4')?.textContent === 'Nước khoáng'", 'detail displays product')
  await click(dialogButton('Đóng'), 'close detail')
  await click(action(waterId, 'Chỉnh sửa sản phẩm'), 'open edit under search')
  await until("document.querySelector('[role=dialog] #name')", 'loaded edit form')
  await fill('name', 'Sản phẩm vừa đổi tên qua Edge')
  intercept(fail('GET'))
  await command('Fetch.enable', { patterns: [{ urlPattern: endpoint + '?*' }] })
  await click(dialogButton('Lưu thay đổi'), 'save edit during search')
  await until(text('Cập nhật sản phẩm thành công.'), 'PUT acknowledged separately')
  await until(text('Không thể tải danh sách sản phẩm.'), 'GET after PUT failed separately')
  await escapeFault()
  const puts = () => requests.filter(item => item.method === 'PUT' && item.url === endpoint + '/' + waterId)
  await click(button('Thử lại'), 'GET-only retry after PUT')
  await until(text('Hiển thị 0–0 trên 0 sản phẩm'), 'renamed product leaves result')
  assert.equal(puts().length, 1)
  assert.equal(await evaluate(`${input}.value`), 'Nước khoáng')

  await click(button('Thêm sản phẩm'), 'open create under search')
  await until("document.querySelector('[role=dialog] #code')", 'create form')
  await fill('code', 'PROD-QA-' + suffix + '-4')
  await fill('name', 'Sản phẩm khác từ khóa')
  await fill('unit', 'Chai')
  await fill('purchasePrice', '10')
  await fill('sellingPrice', '20')
  await fill('categoryId', 'Danh mục kiểm thử')
  const category = "[...document.querySelectorAll('.ant-select-item-option')].find(item => item.textContent.includes('Danh mục kiểm thử'))"
  await click(category, 'select test category')
  await click(dialogButton('Thêm sản phẩm'), 'POST under search')
  await until(text('Thêm sản phẩm thành công.'), 'create confirmed with keyword preserved')
  await until(text('Hiển thị 0–0 trên 0 sản phẩm'), 'unrelated product stays outside results')
  assert.equal(await evaluate(`${input}.value`), 'Nước khoáng')
  assert.equal(requests.filter(item => item.method === 'POST' && item.url === endpoint).length, 1)
  await screenshot('search-after-create-outside-results')

  // Leave a real ADMIN GET paused while logging out; the next session cannot receive its data.
  held = undefined
  intercept(event => {
    if (event.request.method === 'GET' && new URL(event.request.url).searchParams.get('keyword') === retiredCode) held = event
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: endpoint + '?*', requestStage: 'Response' }] })
  await type(retiredCode)
  await waitFor(() => held, 'ADMIN search held at logout')
  await logout()
  await waitFor(() => canceled.has(held.networkId), 'logout canceled ADMIN search')
  await escapeFault()
  role = 'staff'
  await loginInBrowser(staffEmail, 'staff', false)
  await openProducts()
  await search(retiredCode, 0)
  assert.equal(await evaluate(text('Ngừng kinh doanh:')), false)
  assert.equal(await evaluate(text('Tổng sản phẩm:')), false)
  await screenshot('staff-search-inactive-hidden')
  await logout()

  // Obtain an ordinary login token with the isolated server's short TTL.
  role = 'admin'
  await loginInBrowser(email, 'admin', false)
  await openProducts()
  await click(action(waterId, 'Kinh doanh trở lại'), 'open reactivation for expiry')
  const waitMs = await evaluate(`{ const token = sessionStorage.getItem('stockflow.accessToken');
    const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    Math.max(0, claims.exp * 1000 - Date.now() + 250) }`)
  assert.ok(waitMs > 0 && waitMs <= 56000)
  await delay(waitMs)
  await click(dialogButton('Kinh doanh trở lại'), 'submit after JWT expiration')
  await until("location.pathname === '/login'", 'expired PATCH clears old session')
  await waitFor(() => responses.some(item => item.url === endpoint + '/' + waterId + '/status' && item.status === 401),
    'real expired token response')
  assert.equal(sql(`SELECT status FROM products WHERE id=${waterId}`), 'INACTIVE')
  assert.equal(await evaluate("sessionStorage.getItem('stockflow.accessToken') === null"), true)
  assert.equal(await evaluate(text('Kinh doanh trở lại sản phẩm thành công.')), false)
  await screenshot('reg-t24-02-expired-patch')

  assert.deepEqual(errors, { admin: [], staff: [] })
  await writeFile(output + '/task25-evidence.json', JSON.stringify({
    result: 'PASS', browserErrors: errors, regressions: ['REG-T24-01', 'REG-T24-02', 'REG-T24-03'],
  }, null, 2))
  console.log('PASS: Product search and all three Task 24 browser regressions')
}
