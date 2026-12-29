import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function runProductStatusChecks({
  command, evaluate, until, screenshot, loginInBrowser, api, staffEmail, suffix, output, observe, intercept,
}) {
  assert.match(suffix, /^[0-9a-f]{12}$/)
  assert.equal(process.env.DB_USERNAME, 'stockflow_test')
  assert.ok(/^jdbc:mysql:\/\/(?:localhost|127\.0\.0\.1):3306\/stockflow_mini_test(?:\?|$)/.test(process.env.DB_URL ?? ''))
  function sql(statement) {
    const result = spawnSync('C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe',
      ['--protocol=TCP', '-h', '127.0.0.1', '-P', '3306', '-u', 'stockflow_test', '-D',
        'stockflow_mini_test', '--default-character-set=utf8mb4', '-N', '-B'], { input: statement, encoding: 'utf8' })
    assert.equal(result.status, 0, 'StockFlow Test SQL')
    return result.stdout.trim()
  }
  const products = api + '/products'
  const codeA = 'PROD-QA-' + suffix + '-3'
  const codeB = 'PROD-QA-' + suffix + '-1'
  const a = Number(sql(`SELECT id FROM products WHERE code='${codeA}';`))
  const b = Number(sql(`SELECT id FROM products WHERE code='${codeB}';`))
  assert.ok(a > 0 && b > 0)
  const detailA = products + '/' + a
  const statusUrl = detailA + '/status'
  const button = text => `[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent.trim() === '${text}')`
  const text = value => `document.body.innerText.includes(${JSON.stringify(value)})`
  const rowAction = (id, action) => `document.querySelector('tr[data-row-key="${id}"] button[aria-label="${action}"]')`
  const requests = []
  const canceled = new Set()
  const consoleErrors = []
  observe(message => {
    if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request)
    if (message.method === 'Network.loadingFailed' && message.params.canceled) canceled.add(message.params.requestId)
    if (message.method === 'Runtime.exceptionThrown'
      || (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error', 'assert'].includes(message.params.type))) {
      consoleErrors.push(message.method)
    }
  })
  const mutationCount = method => requests.filter(request => request.method === method && request.url.startsWith(products)).length
  async function waitFor(getValue, reason) {
    for (let index = 0; index < 100; index++) {
      if (getValue()) return
      await delay(100)
    }
    throw new Error('Timed out: ' + reason)
  }
  async function open(id, action) {
    await until(rowAction(id, action), action)
    await evaluate(rowAction(id, action) + '.click()')
    await until("document.querySelector('[role=dialog]')", 'modal open')
  }
  async function close(label) {
    await evaluate(button(label) + '.click()')
    await until("!document.querySelector('[role=dialog]')", 'modal closed')
  }
  async function submit(action, doubleClick = false) {
    await until(button(action), action + ' confirmation')
    await evaluate(`{ const confirm = ${button(action)}; confirm.click(); ${doubleClick ? 'confirm.click()' : ''} }`)
  }

  // REG-T23-01: a GET failure keeps the edit form unavailable until a fresh GET succeeds.
  intercept(event => {
    const fail = event.request.method === 'GET'
    void command(fail ? 'Fetch.failRequest' : 'Fetch.continueRequest', fail
      ? { requestId: event.requestId, errorReason: 'ConnectionRefused' } : { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: detailA + '?*' }] })
  await open(a, 'Chỉnh sửa sản phẩm')
  await until(text('Không thể tải thông tin sản phẩm.'), 'edit GET failed')
  assert.equal(await evaluate(`Boolean(${button('Lưu thay đổi')})`), false)
  await screenshot('reg-t23-01-edit-get-error')
  await command('Fetch.disable')
  intercept(undefined)
  await evaluate(button('Thử lại') + '.click()')
  await until(`document.querySelector('[role=dialog] #code')?.value === '${codeA}'`, 'edit retry gets A')
  await screenshot('reg-t23-01-edit-get-recovered')
  assert.equal(mutationCount('PUT'), 0)
  await close('Hủy')

  // REG-T23-02: keep A's response pending, close it, and open B.
  let heldA
  intercept(event => {
    if (event.request.method === 'GET' && event.request.url.startsWith(detailA + '?')) heldA = event
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: detailA + '?*', requestStage: 'Response' }] })
  await open(a, 'Chỉnh sửa sản phẩm')
  await waitFor(() => heldA, 'edit A response held')
  await close('Đóng')
  await open(b, 'Chỉnh sửa sản phẩm')
  await until(`document.querySelector('[role=dialog] #code')?.value === '${codeB}'`, 'edit form B')
  await waitFor(() => canceled.has(heldA.networkId), 'A GET canceled on close')
  await command('Fetch.disable')
  intercept(undefined)
  assert.equal(await evaluate("document.querySelector('[role=dialog] #code').value"), codeB)
  await screenshot('reg-t23-02-edit-b-after-a-canceled')
  assert.equal(mutationCount('PUT'), 0)
  await close('Hủy')

  const loggedIn = await fetch(api + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: staffEmail, password: process.env.ADMIN_BOOTSTRAP_PASSWORD }),
  })
  assert.equal(loggedIn.status, 200)
  const staffToken = (await loggedIn.json()).accessToken
  const staffHeaders = { Authorization: 'Bearer ' + staffToken, 'Content-Type': 'application/json' }
  async function staffSeesA(visible) {
    const list = await fetch(products, { headers: staffHeaders })
    assert.equal(list.status, 200)
    assert.equal((await list.json()).content.some(product => product.id === a), visible)
    const detail = await fetch(detailA, { headers: staffHeaders })
    assert.equal(detail.status, visible ? 200 : 404)
    if (!visible) assert.equal((await detail.json()).code, 'PRODUCT_NOT_FOUND')
  }
  await staffSeesA(true)
  assert.equal((await fetch(statusUrl, { method: 'PATCH', headers: staffHeaders,
    body: JSON.stringify({ status: 'INACTIVE' }) })).status, 403)
  await staffSeesA(true)

  await open(a, 'Ngừng kinh doanh')
  await until(text(codeA), 'confirmation shows code')
  await screenshot('product-deactivate')
  await close('Hủy')
  assert.equal(mutationCount('PATCH'), 0)
  assert.ok(await evaluate(text('Đang kinh doanh: 2')))
  await open(a, 'Ngừng kinh doanh')
  intercept(event => {
    const fail = event.request.method === 'GET' && event.request.url === products
    void command(fail ? 'Fetch.failRequest' : 'Fetch.continueRequest', fail
      ? { requestId: event.requestId, errorReason: 'ConnectionRefused' } : { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: products }] })
  await submit('Ngừng kinh doanh', true)
  await until(text('Ngừng kinh doanh sản phẩm thành công.'), 'PATCH save confirmed')
  await until(text('Không thể tải danh sách sản phẩm.'), 'list failed separately')
  assert.equal(mutationCount('PATCH'), 1)
  await command('Fetch.disable')
  intercept(undefined)
  await evaluate("[...document.querySelectorAll('button')].find(item => item.textContent.trim() === 'Thử lại').click()")
  await until(rowAction(a, 'Kinh doanh trở lại'), 'list refresh sees INACTIVE')
  assert.equal(mutationCount('PATCH'), 1)
  assert.ok(await evaluate(text('Tổng sản phẩm: 3 · Đang kinh doanh: 1 · Ngừng kinh doanh: 2')))
  await screenshot('product-deactivated-admin')
  await staffSeesA(false)
  await open(a, 'Xem chi tiết')
  await until("[...document.querySelectorAll('[role=dialog] .ant-tag')].some(tag => tag.textContent === 'Ngừng kinh doanh')", 'detail INACTIVE')
  await close('Đóng')
  await open(a, 'Chỉnh sửa sản phẩm')
  await until("[...document.querySelectorAll('[role=dialog] .ant-tag')].some(tag => tag.textContent === 'Ngừng kinh doanh')", 'edit INACTIVE')
  await close('Hủy')
  await open(a, 'Kinh doanh trở lại')
  await screenshot('product-reactivate')
  await close('Hủy')
  assert.equal(mutationCount('PATCH'), 1)

  await open(a, 'Kinh doanh trở lại')
  let held
  intercept(event => {
    if (event.request.method === 'PATCH' && event.responseStatusCode === 200) held = event.requestId
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: statusUrl, requestStage: 'Response' }] })
  await submit('Kinh doanh trở lại')
  await waitFor(() => held, 'reactivation committed')
  await command('Fetch.failRequest', { requestId: held, errorReason: 'ConnectionReset' })
  await until(text('Chưa xác nhận được kết quả thay đổi trạng thái.'), 'lost PATCH response warning')
  await command('Fetch.disable')
  intercept(undefined)
  assert.equal(mutationCount('PATCH'), 2)
  await evaluate(button('Tải lại danh sách') + '.click()')
  await until(rowAction(a, 'Ngừng kinh doanh'), 'GET recovers committed reactivation')
  assert.equal(mutationCount('PATCH'), 2)
  assert.ok(await evaluate(text('Tổng sản phẩm: 3 · Đang kinh doanh: 2 · Ngừng kinh doanh: 1')))
  await staffSeesA(true)

  await open(a, 'Ngừng kinh doanh')
  await submit('Ngừng kinh doanh')
  await until(rowAction(a, 'Kinh doanh trở lại'), 'second stop saved')
  await open(a, 'Kinh doanh trở lại')
  await submit('Kinh doanh trở lại')
  await until(text('Kinh doanh trở lại sản phẩm thành công.'), 'reactivation acknowledged')
  await until(rowAction(a, 'Ngừng kinh doanh'), 'active again')
  await screenshot('product-reactivated')

  await evaluate('window.stockflowQaBeforeReload = true')
  await command('Page.reload')
  await until("!window.stockflowQaBeforeReload && document.readyState !== 'loading'", 'reload after reactivation')
  await until(rowAction(a, 'Ngừng kinh doanh'), 'ACTIVE survives reload')
  const create = "[...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Thêm sản phẩm')"
  await evaluate(create + '.click()')
  await until("document.querySelector('[role=dialog] #code:not([readonly])')", 'create modal is available')
  await close('Hủy')
  assert.equal(mutationCount('POST'), 0)

  await open(a, 'Ngừng kinh doanh')
  held = undefined
  intercept(event => {
    if (event.request.method === 'PATCH' && event.responseStatusCode === 200) held = event.requestId
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: statusUrl, requestStage: 'Response' }] })
  await submit('Ngừng kinh doanh')
  await waitFor(() => held, 'PATCH held across logout')
  await evaluate("document.querySelector('.dashboard-logout').click()")
  await submit('Đăng xuất')
  await until("location.pathname === '/login'", 'admin logged out')
  await loginInBrowser(staffEmail, 'staff', false)
  await command('Fetch.continueResponse', { requestId: held })
  await command('Fetch.disable')
  intercept(undefined)
  assert.equal(await evaluate(text('Ngừng kinh doanh sản phẩm thành công.')), false)
  const nav = "[...document.querySelectorAll('.dashboard-sidebar .ant-menu-item')].find(item => item.innerText.trim() === 'Sản phẩm')"
  await until(nav, 'staff menu')
  await evaluate(nav + '.click()')
  await until(rowAction(b, 'Xem chi tiết'), 'staff has remaining active product')
  assert.equal(await evaluate(`Boolean(document.querySelector('tr[data-row-key="${a}"]'))`), false)
  assert.equal(await evaluate("document.querySelectorAll('tbody button').length"), 1)
  assert.equal(sql(`SELECT status FROM products WHERE id=${a};`), 'INACTIVE')
  assert.equal(mutationCount('PATCH'), 5)
  assert.deepEqual(consoleErrors, [])
  await screenshot('product-status-staff')
  await writeFile(output + '/task24-evidence.json', JSON.stringify({
    result: 'PASS', patchRequests: mutationCount('PATCH'), editPuts: mutationCount('PUT'),
    regression: ['REG-T23-01', 'REG-T23-02'], consoleErrors,
  }, null, 2))
  console.log('PASS: product status, GET-only recovery, session race, STAFF visibility and REG-T23-01/02')
}
