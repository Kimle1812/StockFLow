import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function runProductDetailChecks({ command, evaluate, until, screenshot, loginInBrowser, api,
  staffEmail, suffix, output, observe, intercept }) {
  assert.match(suffix, /^[0-9a-f]{12}$/)
  assert.equal(process.env.DB_USERNAME, 'stockflow_test')
  assert.ok(/^jdbc:mysql:\/\/(?:localhost|127\.0\.0\.1):3306\/stockflow_mini_test(?:\?|$)/.test(process.env.DB_URL ?? ''))
  function sql(statement) {
    const result = spawnSync('C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe',
      ['--protocol=TCP', '-h', '127.0.0.1', '-P', '3306', '-u', 'stockflow_test', '-D',
        'stockflow_mini_test', '--default-character-set=utf8mb4', '-N', '-B'], { input: statement, encoding: 'utf8' })
    assert.equal(result.status, 0, 'Test SQL')
    return result.stdout.trim()
  }
  const consoleErrors = []
  const requests = []
  const canceled = new Set()
  const products = api + '/products'
  observe(message => {
    if (message.method === 'Runtime.exceptionThrown'
      || (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error', 'assert'].includes(message.params.type))) {
      consoleErrors.push(message.method)
    }
    if (message.method === 'Network.requestWillBeSent') requests.push({
      id: message.params.requestId, method: message.params.request.method, url: message.params.request.url,
    })
    if (message.method === 'Network.loadingFailed' && message.params.canceled) canceled.add(message.params.requestId)
  })
  const token = await evaluate("sessionStorage.getItem('stockflow.accessToken')")
  const auth = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  const detail = "document.querySelector('[role=dialog]')"
  const button = text => `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === '${text}')`
  const modalButton = text => `[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent.trim() === '${text}')`
  const contains = text => `document.body.innerText.includes(${JSON.stringify(text)})`
  const eye = index => `document.querySelectorAll('tbody button[aria-label="Xem chi tiết"]')[${index}]`
  const postCount = () => requests.filter(request => request.method === 'POST' && request.url === products).length
  async function waitFor(test, label, attempts = 60) {
    for (let i = 0; i < attempts; i++) {
      if (test()) return
      await delay(100)
    }
    throw new Error('Timed out: ' + label)
  }
  async function closeModal(label = 'Đóng') {
    await evaluate(modalButton(label) + '.click()')
    await until(`!${detail}`, 'modal closed')
  }
  async function openDetail(index) {
    await until(eye(index), 'view detail action')
    await evaluate(eye(index) + '.click()')
    await until(contains('Chi tiết sản phẩm'), 'detail modal')
  }

  assert.equal(requests.filter(request => request.url.startsWith(products + '/')).length, 0)
  assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'table does not widen the dashboard')
  await openDetail(1)
  await until(contains('Sản phẩm đã ngừng kinh doanh'), 'ADMIN opens inactive')
  await until(contains('Chưa có mô tả.'), 'null description')
  await screenshot('detail-admin-inactive')
  await closeModal()
  const activeId = sql(`SELECT id FROM products WHERE code='PROD-QA-${suffix}-3';`)
  sql(`UPDATE products SET name='Sản phẩm cập nhật từ MySQL',description='Mô tả mới' WHERE id=${Number(activeId)};`)
  await openDetail(0)
  await until(contains('Mô tả mới'), 'fresh detail description')
  assert.ok(await evaluate(contains('Sản phẩm cập nhật từ MySQL')))
  await screenshot('detail-admin-fresh')
  await closeModal()

  let paused
  intercept(event => {
    if (event.request.method === 'GET') paused = event
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: products + '/*', requestStage: 'Response' }] })
  await openDetail(0)
  await waitFor(() => paused, 'held detail')
  const held = paused
  await until("document.querySelector('[aria-label=\"Đang tải chi tiết sản phẩm\"]')", 'detail loading')
  await closeModal()
  await waitFor(() => canceled.has(held.networkId), 'detail aborted after close')
  await command('Fetch.disable')
  intercept(undefined)

  intercept(event => {
    void command(event.request.method === 'GET' ? 'Fetch.failRequest' : 'Fetch.continueRequest',
      event.request.method === 'GET' ? { requestId: event.requestId, errorReason: 'ConnectionRefused' }
        : { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: products + '/*' }] })
  await openDetail(0)
  await until(contains('Không thể tải chi tiết sản phẩm.'), 'detail network error')
  await command('Fetch.disable')
  intercept(undefined)
  await evaluate(modalButton('Thử lại') + '.click()')
  await until(contains('Mô tả mới'), 'detail GET retry')
  await closeModal()

  const categoryPrefix = 'DETAILCAT-QA-' + suffix + '-'
  const oldestName = 'Danh mục trang sau ' + suffix
  sql('INSERT INTO categories(code,name,status,created_at,updated_at) VALUES ' +
    Array.from({ length: 22 }, (_, index) => {
      const name = index === 0 ? oldestName : 'Danh mục QA ' + suffix + '-' + index
      return `('${categoryPrefix}${index}','${name}','ACTIVE','2027-01-01','2027-01-01')`
    }).join(',') + ';')
  const categoryId = Number(sql(`SELECT id FROM categories WHERE code='${categoryPrefix}0';`))
  async function fill(id, value) {
    await until(`document.getElementById('${id}')`, 'field ' + id)
    await evaluate(`document.getElementById('${id}').focus(); document.getElementById('${id}').select()`)
    await command('Input.insertText', { text: value })
  }
  async function openCreate(code) {
    await evaluate(button('Thêm sản phẩm') + '.click()')
    await fill('code', code)
    await fill('name', 'Kiểm thử hồi quy tạo')
    await fill('unit', 'Chai')
    await fill('purchasePrice', '12.34')
    await fill('sellingPrice', '20')
  }
  async function selectCategory(name) {
    await fill('categoryId', name)
    const option = `[...document.querySelectorAll('.ant-select-item-option')].find(item => item.textContent.includes(${JSON.stringify(name)}))`
    await until(option, 'category option from server')
    await evaluate(option + '.click()')
    await until(`${modalButton('Thêm sản phẩm')} && !${modalButton('Thêm sản phẩm')}.disabled`, 'category selection committed to form')
  }

  await openCreate('PROD-QA-' + suffix + '-4')
  await evaluate("document.getElementById('categoryId').focus()")
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 })
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 })
  await until(button('Tải thêm'), 'many category pages')
  assert.equal(await evaluate(contains(oldestName)), false)
  await evaluate(button('Tải thêm') + '.click()')
  await waitFor(() => requests.some(request => request.url.startsWith(api + '/categories?')
    && new URL(request.url).searchParams.get('page') === '1'), 'category page 2 requested')
  await selectCategory(oldestName)

  const status = await fetch(api + '/categories/' + categoryId + '/status', {
    method: 'PATCH', headers: auth, body: JSON.stringify({ status: 'INACTIVE' }),
  })
  assert.equal(status.status, 200)
  const activeCategoryGets = () => requests.filter(request => request.method === 'GET'
    && request.url.startsWith(api + '/categories?')
    && new URL(request.url).searchParams.get('status') === 'ACTIVE').length
  const beforeStaleSubmit = activeCategoryGets()
  await evaluate(modalButton('Thêm sản phẩm') + '.click()')
  await until(contains('Danh mục này không còn được sử dụng.'), 'stale category rejected in form')
  await waitFor(() => activeCategoryGets() > beforeStaleSubmit, 'ACTIVE category options reloaded after 409')
  assert.equal(await evaluate("document.getElementById('name').value"), 'Kiểm thử hồi quy tạo')
  assert.equal(sql(`SELECT COUNT(*) FROM products WHERE code='PROD-QA-${suffix}-4';`), '0')
  const reactivated = await fetch(api + '/categories/' + categoryId + '/status', {
    method: 'PATCH', headers: auth, body: JSON.stringify({ status: 'ACTIVE' }),
  })
  assert.equal(reactivated.status, 200)
  await closeModal('Hủy')
  await openCreate('PROD-QA-' + suffix + '-4')
  await selectCategory(oldestName)

  intercept(event => {
    const fail = event.request.method === 'GET' && event.request.url === products
    void command(fail ? 'Fetch.failRequest' : 'Fetch.continueRequest',
      fail ? { requestId: event.requestId, errorReason: 'ConnectionRefused' } : { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: products }] })
  await evaluate(modalButton('Thêm sản phẩm') + '.click()')
  await until(contains('Thêm sản phẩm thành công.'), 'POST acknowledged')
  await until(contains('Không thể tải danh sách sản phẩm.'), 'refresh GET failure distinct from POST')
  assert.equal(sql(`SELECT category_id FROM products WHERE code='PROD-QA-${suffix}-4';`), String(categoryId))
  const afterSave = postCount()
  await command('Fetch.disable')
  intercept(undefined)
  await evaluate(button('Thử lại') + '.click()')
  await until(contains('Kiểm thử hồi quy tạo'), 'GET-only retry recovered')
  assert.equal(postCount(), afterSave)
  assert.equal(sql(`SELECT COUNT(*) FROM products WHERE code='PROD-QA-${suffix}-4';`), '1')

  await openCreate('PROD-QA-' + suffix + '-5')
  await selectCategory(oldestName)
  let committed
  intercept(event => {
    if (event.request.method === 'POST' && event.responseStatusCode === 201) committed = event.requestId
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: products, requestStage: 'Response' }] })
  await evaluate(modalButton('Thêm sản phẩm') + '.click()')
  await waitFor(() => committed, 'POST response held after commit', 120)
  await evaluate("document.querySelector('.dashboard-logout').click()")
  await until(modalButton('Đăng xuất'), 'logout modal')
  await evaluate(modalButton('Đăng xuất') + '.click()')
  await until("location.pathname === '/login'", 'old ADMIN logged out')
  await loginInBrowser(staffEmail, 'staff', false)
  await command('Fetch.continueResponse', { requestId: committed })
  await command('Fetch.disable')
  intercept(undefined)
  assert.equal(await evaluate(contains('Thêm sản phẩm thành công.')), false)
  assert.equal(sql(`SELECT COUNT(*) FROM products WHERE code='PROD-QA-${suffix}-5';`), '1')
  const nav = "[...document.querySelectorAll('.dashboard-sidebar .ant-menu-item')].find(item => item.innerText.trim() === 'Sản phẩm')"
  await until(nav, 'STAFF sidebar')
  await evaluate(nav + '.click()')
  await until("location.pathname === '/staff/products'", 'STAFF product route')
  await until(eye(0), 'STAFF product rows')
  await openDetail(0)
  await until(contains('Chi tiết sản phẩm'), 'staff modal opened')
  await until("document.querySelector('[role=dialog] .ant-descriptions')", 'staff detail visible')
  await screenshot('detail-staff-active')
  await closeModal()
  const staffRow = await evaluate("document.querySelector('tbody tr[data-row-key]').getAttribute('data-row-key')")
  assert.match(staffRow, /^[0-9]+$/)
  sql(`UPDATE products SET status='INACTIVE' WHERE id=${staffRow};`)
  await openDetail(0)
  await until(contains('Không tìm thấy sản phẩm.'), 'STAFF stale row gives 404')
  await screenshot('detail-staff-404')
  await evaluate(modalButton('Tải lại danh sách') + '.click()')
  await until(`!document.querySelector('tbody tr[data-row-key="${staffRow}"]')`, 'staff list refresh hides inactive')

  const currentToken = await evaluate("sessionStorage.getItem('stockflow.accessToken')")
  assert.equal((await fetch(api + '/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + currentToken } })).status, 200)
  await until(eye(0), 'remaining STAFF row')
  await evaluate(eye(0) + '.click()')
  await until("location.pathname === '/login'", 'revoked detail request redirects')
  await loginInBrowser(staffEmail, 'staff', false)
  await until(nav, 'STAFF menu after re-login')
  await evaluate(nav + '.click()')
  let logoutDetail
  intercept(event => {
    if (event.request.method === 'GET') logoutDetail = event.networkId
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: products + '/*', requestStage: 'Response' }] })
  await openDetail(0)
  await waitFor(() => logoutDetail, 'detail GET held during logout')
  await evaluate("document.querySelector('.dashboard-logout').click()")
  await until(modalButton('Đăng xuất'), 'staff logout confirmation')
  await evaluate(modalButton('Đăng xuất') + '.click()')
  await until("location.pathname === '/login'", 'STAFF logged out while detail pending')
  await waitFor(() => canceled.has(logoutDetail), 'logout canceled detail GET')
  await command('Fetch.disable')
  intercept(undefined)

  await writeFile(output + '/task22-evidence.json', JSON.stringify({
    result: 'PASS', detail: 'fresh GET, role visibility, close abort, retry, 404, revocation and logout abort', categoryPages: 2,
    creation: 'stale category, GET-only retry after 201, committed POST followed by logout', consoleErrors,
  }, null, 2))
  assert.deepEqual(consoleErrors, [])
  console.log('PASS: product detail and REG-CREATE-01–04')
}
