import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function runProductFilterChecks({
  command, evaluate, until, screenshot, loginInBrowser, api, email, staffEmail, suffix, output, observe, intercept,
}) {
  assert.match(suffix, /^[0-9a-f]{12}$/)
  assert.equal(process.env.DB_USERNAME, 'stockflow_test')
  assert.match(process.env.DB_URL, /^jdbc:mysql:\/\/(?:localhost|127\.0\.0\.1):3306\/stockflow_mini_test(?:\?|$)/)
  function sql(statement) {
    const result = spawnSync('C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe',
      ['--protocol=TCP', '-h', '127.0.0.1', '-P', '3306', '-u', 'stockflow_test', '-D',
        'stockflow_mini_test', '--default-character-set=utf8mb4', '-N', '-B'], { input: statement, encoding: 'utf8' })
    assert.equal(result.status, 0, 'StockFlow Test SQL')
    return result.stdout.trim()
  }
  const mixedId = Number(sql(`SELECT id FROM categories WHERE code='PRODCAT-QA-${suffix}'`))
  const emptyId = Number(sql(`SELECT id FROM categories WHERE code='STATUS-QA-${suffix}'`))
  const activeId = Number(sql(`SELECT id FROM products WHERE code='PROD-QA-${suffix}-3'`))
  assert.ok(mixedId && emptyId && activeId)
  sql(`
    INSERT INTO categories(code,name,status,created_at,updated_at)
    VALUES ('FILTERCAT-QA-${suffix}','Danh mục riêng QA','INACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    INSERT INTO products(code,name,category_id,unit,purchase_price,selling_price,status,created_at,updated_at)
    VALUES ('PROD-QA-${suffix}-4','Cà phê cũ',LAST_INSERT_ID(),'Hộp',10,20,'INACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    INSERT INTO categories(code,name,status,created_at,updated_at)
    VALUES ('DETAILCAT-QA-${suffix}-MOVE','Danh mục đích QA','ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
  `)
  const hiddenId = Number(sql(`SELECT id FROM categories WHERE code='FILTERCAT-QA-${suffix}'`))
  assert.ok(hiddenId)
  const list = api + '/products'
  const options = list + '/filter-options/categories'
  const stats = list + '/statistics'
  const from = 'FROM products p JOIN categories c ON c.id=p.category_id'
  const order = 'ORDER BY p.created_at DESC,p.id DESC'
  const active = "p.status='ACTIVE'"
  const inactive = "p.status='INACTIVE'"
  const category = 'p.category_id=' + mixedId
  const keyword = "(p.code LIKE '%nuoc%' ESCAPE '!' OR p.name LIKE '%nuoc%' ESCAPE '!')"
  const explain = condition => sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE ${condition} ${order}`)
  await writeFile(output + '/mysql-explain.json', JSON.stringify({
    adminCategory: explain(category), adminActive: explain(active), adminInactive: explain(inactive),
    adminCategoryStatus: explain(`${category} AND ${inactive}`),
    adminCombined: explain(`${category} AND ${active} AND ${keyword}`),
    staffCategory: explain(`${active} AND ${category}`),
    staffCombined: explain(`${active} AND ${category} AND ${keyword}`),
    staffOptions: sql(`EXPLAIN SELECT c.id,c.name FROM categories c WHERE c.status='ACTIVE'
      OR EXISTS(SELECT 1 FROM products p WHERE p.category_id=c.id AND ${active}) ORDER BY c.name,c.id`),
  }, null, 2))

  const search = "document.querySelector('input[aria-label=\"Tìm theo mã hoặc tên sản phẩm\"]')"
  const text = value => `document.body.innerText.includes(${JSON.stringify(value)})`
  const button = label => `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === ${JSON.stringify(label)})`
  const dialogButton = label => button(label).replace("querySelectorAll('button')", "querySelectorAll('[role=dialog] button')")
  const select = label => `document.querySelector('[aria-label="${label}"]')?.closest('.ant-select')`
  const categorySelect = select('Lọc theo danh mục')
  const statusSelect = select('Lọc theo trạng thái')
  const counts = "document.querySelector('.category-counts')?.innerText"
  const rows = "document.querySelectorAll('tbody tr[data-row-key]').length"
  const optionsText = "[...document.querySelectorAll('.ant-select-item-option')].filter(option => option.getClientRects().length)"
  const requests = []
  const responses = []
  const canceled = new Set()
  const consoleErrors = { admin: [], staff: [] }
  let role = 'admin'
  await command('Runtime.enable')
  observe(message => {
    if (message.method === 'Network.requestWillBeSent') {
      const { url, method } = message.params.request
      requests.push({ url, method })
    }
    if (message.method === 'Network.responseReceived') {
      const { url, status } = message.params.response
      responses.push({ url, status })
    }
    if (message.method === 'Network.loadingFailed' && message.params.canceled) canceled.add(message.params.requestId)
    if (message.method === 'Runtime.exceptionThrown' ||
        (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error', 'assert'].includes(message.params.type))) {
      consoleErrors[role].push(message.method)
    }
  })
  function mutations() {
    return requests.filter(request => request.url.startsWith(list) && ['POST', 'PUT', 'PATCH'].includes(request.method))
  }
  async function waitFor(predicate, description) {
    for (let i = 0; i < 100; i++) {
      if (predicate()) return
      await delay(100)
    }
    throw new Error('Timed out: ' + description)
  }
  async function click(expression, description) {
    await until(expression, description)
    await evaluate(`(${expression}).click()`)
  }
  async function openSelect(selector) {
    await until(selector, 'filter select')
    const point = await evaluate(`{const box = (${selector}).getBoundingClientRect();
      ({ x: box.x + 20, y: box.y + box.height / 2 })}`)
    await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
    await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
  }
  async function writeKeyword(value) {
    await until(search, 'product search input')
    await evaluate(`{const input = ${search}; input.focus(); input.select()}`)
    await command('Input.insertText', { text: value })
  }
  async function fill(field, value) {
    await evaluate(`{const input = document.getElementById('${field}'); input.focus(); input.select()}`)
    await command('Input.insertText', { text: value })
  }
  async function chooseFormCategory(label) {
    await fill('categoryId', label)
    await click(`${optionsText}.find(option => option.textContent.includes(${JSON.stringify(label)}))`,
      'form category ' + label)
  }
  async function choose(selector, label) {
    await openSelect(selector)
    const option = `${optionsText}.find(option => option.textContent.trim() === ${JSON.stringify(label)})`
    try {
      await click(option, 'filter option ' + label)
    } catch (error) {
      await screenshot('filter-option-failure')
      console.log('Visible filter options:', await evaluate(`${optionsText}.map(option => option.textContent.trim())`))
      throw error
    }
  }
  async function expectQuery(query, count) {
    await until(`location.search === ${JSON.stringify(query)} && ${rows} === ${count}
      && !document.querySelector('[aria-busy="true"]')`, 'query ' + query + ', rows ' + count)
  }
  async function reload() {
    await evaluate('window.stockflowQaBeforeReload = true')
    await command('Page.reload')
    await until(`!window.stockflowQaBeforeReload && ${search}`, 'reload product page')
  }
  async function openProducts() {
    const menu = "[...document.querySelectorAll('.dashboard-sidebar .ant-menu-item')].find(item => item.innerText.trim() === 'Sản phẩm')"
    await click(menu, 'product menu')
    await until(search, 'product page')
  }
  async function logout() {
    await click("document.querySelector('.dashboard-logout')", 'logout')
    await click(dialogButton('Đăng xuất'), 'confirm logout')
    await until("location.pathname === '/login'", 'login route')
  }
  async function clearInterception() {
    await command('Fetch.disable')
    intercept(undefined)
  }
  function holdMatching(predicate, held) {
    intercept(event => {
      if (event.request.method === 'GET' && predicate(event.request.url)) held.push(event)
      else void command('Fetch.continueResponse', { requestId: event.requestId })
    })
  }

  await reload()
  await expectQuery('', 4)
  const fullCounts = 'Tổng sản phẩm: 4 · Đang kinh doanh: 2 · Ngừng kinh doanh: 2'
  await until(`${counts} === ${JSON.stringify(fullCounts)}`, 'full ADMIN counts')
  await choose(categorySelect, 'Đồ uống QA (Ngừng sử dụng)')
  await expectQuery('?categoryId=' + mixedId, 3)
  await screenshot('admin-category-filter')
  await choose(statusSelect, 'Ngừng kinh doanh')
  await expectQuery('?categoryId=' + mixedId + '&status=INACTIVE', 1)
  await screenshot('admin-inactive-filter')
  await writeKeyword('nước')
  const all = '?keyword=n%C6%B0%E1%BB%9Bc&categoryId=' + mixedId + '&status='
  await expectQuery(all + 'INACTIVE', 0)
  await until(text('Không tìm thấy sản phẩm phù hợp.'), 'combined empty state')
  await screenshot('filter-empty')
  await choose(statusSelect, 'Đang kinh doanh')
  await expectQuery(all + 'ACTIVE', 2)
  assert.equal(await evaluate(counts), fullCounts)
  await screenshot('admin-combined-filters')
  await reload()
  await expectQuery(all + 'ACTIVE', 2)
  await evaluate('history.back()')
  await expectQuery(all + 'INACTIVE', 0)
  await evaluate('history.forward()')
  await expectQuery(all + 'ACTIVE', 2)

  // Error isolation: list still loads when independent reads are unavailable.
  intercept(event => void command('Fetch.failRequest', { requestId: event.requestId, errorReason: 'ConnectionRefused' }))
  await command('Fetch.enable', { patterns: [{ urlPattern: options }, { urlPattern: stats }] })
  await reload()
  await expectQuery(all + 'ACTIVE', 2)
  await until(text('Không thể tải danh mục bộ lọc.'), 'options failure visible')
  await until(text('Không thể tải thống kê sản phẩm.'), 'statistics failure visible')
  assert.equal(await evaluate(`Boolean(${counts})`), false)
  await until(text('Danh mục đã chọn'), 'selected ID retained with neutral label')
  await screenshot('filter-independent-errors')
  await clearInterception()
  await click(button('Tải lại danh mục'), 'retry options')
  await click(button('Tải lại thống kê'), 'retry statistics')
  await until(text('Đồ uống QA (Ngừng sử dụng)'), 'option metadata restored')
  await until(`${counts} === ${JSON.stringify(fullCounts)}`, 'statistics restored')

  // Move a real product out of and back into the ACTIVE result without losing the URL.
  const rowAction = label => `document.querySelector('tr[data-row-key="${activeId}"] button[aria-label="${label}"]')`
  await click(rowAction('Ngừng kinh doanh'), 'open status change while filtered')
  await click(dialogButton('Ngừng kinh doanh'), 'confirm stop')
  await expectQuery(all + 'ACTIVE', 1)
  await until(text('Ngừng kinh doanh sản phẩm thành công.'), 'PATCH success')
  await choose(statusSelect, 'Ngừng kinh doanh')
  await expectQuery(all + 'INACTIVE', 1)
  await click(rowAction('Kinh doanh trở lại'), 'reactivate filtered item')
  await click(dialogButton('Kinh doanh trở lại'), 'confirm reactivation')
  await expectQuery(all + 'INACTIVE', 0)
  await until(text('Kinh doanh trở lại sản phẩm thành công.'), 'reactivation success')
  await screenshot('filter-after-status-update')
  await click(button('Đặt lại'), 'reset all filters')
  await expectQuery('', 4)

  const createCategory = 'Danh mục kiểm thử STATUS-QA-' + suffix
  await choose(categorySelect, createCategory)
  await expectQuery('?categoryId=' + emptyId, 0)
  await click(button('Thêm sản phẩm'), 'open create while filtered')
  await until("document.querySelector('[role=dialog] #code')", 'create form ready')
  const newCode = 'PROD-QA-' + suffix + '-5'
  await fill('code', newCode)
  await fill('name', 'Sản phẩm tạo trong bộ lọc')
  await fill('unit', 'Hộp')
  await fill('purchasePrice', '12')
  await fill('sellingPrice', '20')
  await chooseFormCategory('Danh mục kiểm thử')
  await click(dialogButton('Thêm sản phẩm'), 'submit product creation')
  await until(text('Thêm sản phẩm thành công.'), 'POST acknowledged')
  await expectQuery('?categoryId=' + emptyId, 1)
  const createdId = Number(sql(`SELECT id FROM products WHERE code='${newCode}'`))
  assert.ok(createdId)
  await click(`document.querySelector('tr[data-row-key="${createdId}"] button[aria-label="Chỉnh sửa sản phẩm"]')`,
    'open edit under filter')
  await until("document.querySelector('[role=dialog] #name')", 'editable form')
  await fill('name', 'Tên mới trong danh mục đích')
  await chooseFormCategory('Danh mục đích QA')
  intercept(event => {
    const fail = event.request.method === 'GET'
    void command(fail ? 'Fetch.failRequest' : 'Fetch.continueRequest', fail
      ? { requestId: event.requestId, errorReason: 'ConnectionRefused' } : { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: list + '?categoryId=' + emptyId }] })
  const beforeEdit = mutations().length
  await click(dialogButton('Lưu thay đổi'), 'save edit with category change')
  await until(text('Cập nhật sản phẩm thành công.'), 'PUT acknowledged')
  await until(text('Không thể tải danh sách sản phẩm.'), 'list refresh failed independently')
  await clearInterception()
  await click(button('Thử lại'), 'retry list after edit')
  await expectQuery('?categoryId=' + emptyId, 0)
  assert.equal(mutations().length, beforeEdit + 1)
  await screenshot('filter-after-edit-moved-product')
  sql(`DELETE FROM products WHERE id=${createdId} AND code='${newCode}'`)
  await click(button('Đặt lại'), 'reset after create and edit')
  await expectQuery('', 4)
  await reload()
  await expectQuery('', 4)

  // REG-T25-01: inject only an error response, then retry against the real server.
  intercept(event => {
    if (event.request.method !== 'GET') {
      void command('Fetch.continueResponse', { requestId: event.requestId })
      return
    }
    void command('Fetch.fulfillRequest', {
    requestId: event.requestId, responseCode: 403,
    responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: 'http://127.0.0.1:20610' },
      { name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(JSON.stringify({ code: 'FORBIDDEN', errors: {} })).toString('base64'),
    })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: list + '?keyword=*', requestStage: 'Response' }] })
  const writesBeforeRetry = mutations().length
  await writeKeyword('nước')
  await until(text('Bạn không có quyền xem sản phẩm.'), 'search 403 reported')
  assert.equal(await evaluate("location.pathname === '/admin/products' && Boolean(sessionStorage.getItem('stockflow.accessToken'))"), true)
  await screenshot('reg-t25-01-search-forbidden')
  await clearInterception()
  await click(button('Thử lại'), 'GET-only search retry')
  await expectQuery('?keyword=n%C6%B0%E1%BB%9Bc', 2)
  assert.equal(mutations().length, writesBeforeRetry)

  // REG-T25-03: abort the in-flight keyword search when only the keyword is cleared.
  const held = []
  holdMatching(url => new URL(url).searchParams.get('keyword') === 'Cà phê', held)
  await command('Fetch.enable', { patterns: [{ urlPattern: list + '?*', requestStage: 'Response' }] })
  await writeKeyword('Cà phê')
  await waitFor(() => held.length, 'search in flight')
  await click(`${search}?.closest('.ant-input-affix-wrapper')?.querySelector('.ant-input-clear-icon')`, 'clear keyword')
  await expectQuery('', 4)
  await waitFor(() => canceled.has(held[0].networkId), 'cleared search abort')
  assert.equal(await evaluate(text('Không thể tải danh sách sản phẩm.')), false)
  await screenshot('reg-t25-03-clear-pending-search')
  await clearInterception()

  // A late filtered ADMIN GET cannot populate the next STAFF session.
  held.length = 0
  holdMatching(url => new URL(url).searchParams.has('categoryId'), held)
  await command('Fetch.enable', { patterns: [{ urlPattern: list + '?*', requestStage: 'Response' }] })
  await choose(categorySelect, 'Đồ uống QA (Ngừng sử dụng)')
  await waitFor(() => held.length, 'filtered ADMIN GET held')
  await logout()
  await waitFor(() => canceled.has(held[0].networkId), 'logout aborts filtered GET')
  await clearInterception()

  role = 'staff'
  await loginInBrowser(staffEmail, 'staff', false)
  await openProducts()
  await expectQuery('', 2)
  assert.equal(await evaluate(`Boolean(${statusSelect})`), false)
  await openSelect(categorySelect)
  await until(`${optionsText}.some(option => option.textContent.trim() === 'Đồ uống QA')`, 'permitted inactive category')
  assert.equal(await evaluate(`${optionsText}.some(option => option.textContent.includes('Danh mục riêng QA'))`), false)
  assert.equal(await evaluate(`${optionsText}.some(option => option.textContent.includes('Ngừng sử dụng'))`), false)
  await click(`${optionsText}.find(option => option.textContent.trim() === 'Đồ uống QA')`, 'STAFF category')
  await expectQuery('?categoryId=' + mixedId, 2)
  await screenshot('staff-inactive-category-filter')
  await until(`${counts} === 'Đang kinh doanh: 2'`, 'STAFF counts contain ACTIVE only')

  const staffToken = await evaluate("sessionStorage.getItem('stockflow.accessToken')")
  const rejected = await fetch(list + '?status=INACTIVE&categoryId=' + mixedId,
    { headers: { Authorization: 'Bearer ' + staffToken } })
  assert.equal(rejected.status, 403)
  const adminLogin = await fetch(api + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: process.env.ADMIN_BOOTSTRAP_PASSWORD }),
  })
  assert.equal(adminLogin.status, 200)
  const { accessToken: adminToken } = await adminLogin.json()
  const visible = await fetch(list + '?categoryId=' + mixedId, { headers: { Authorization: 'Bearer ' + staffToken } })
  assert.equal(visible.status, 200)
  const visibleIds = (await visible.json()).content.map(product => product.id)
  assert.equal(visibleIds.length, 2)
  async function setFixtureStatus(status) {
    for (const id of visibleIds) {
      const response = await fetch(list + '/' + id + '/status', {
        method: 'PATCH', headers: { Authorization: 'Bearer ' + adminToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      assert.equal(response.status, 200)
    }
  }
  await setFixtureStatus('INACTIVE')
  await reload()
  await expectQuery('?categoryId=' + mixedId, 0)
  await until(text('Danh mục đã chọn'), 'stale selection stays neutral')
  assert.equal(await evaluate(text('Đồ uống QA')), false)
  await screenshot('staff-stale-category-filter')
  await setFixtureStatus('ACTIVE')
  await reload()
  await expectQuery('?categoryId=' + mixedId, 2)

  // REG-T25-02: use an ordinary JWT issued by the isolated QA server and wait for its real expiry.
  const waitMs = await evaluate(`{ const token = sessionStorage.getItem('stockflow.accessToken');
    const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    Math.max(0, claims.exp * 1000 - Date.now() + 250) }`)
  assert.ok(waitMs > 0 && waitMs <= 56000)
  await delay(waitMs)
  await writeKeyword('nước')
  await until("location.pathname === '/login'", 'expired search returns to login')
  await waitFor(() => responses.some(response => response.url.startsWith(list + '?')
    && response.status === 401 && new URL(response.url).searchParams.has('keyword')), 'real 401 for search')
  assert.equal(await evaluate("sessionStorage.getItem('stockflow.accessToken') === null"), true)
  assert.equal(await evaluate(rows), 0)
  await screenshot('reg-t25-02-expired-search')
  assert.deepEqual(consoleErrors, { admin: [], staff: [] })
  await writeFile(output + '/task26-evidence.json', JSON.stringify({
    result: 'PASS', consoleErrors, regressions: ['REG-T25-01', 'REG-T25-02', 'REG-T25-03'],
  }, null, 2))
  console.log('PASS: product filters and REG-T25-01/02/03')
}
