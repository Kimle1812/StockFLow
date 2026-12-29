import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function runPhase3SessionChecks({
  command, evaluate, until, screenshot, loginInBrowser, api, email, staffEmail, suffix, output, observe, intercept,
}) {
  assert.equal(api, 'http://127.0.0.1:20611/api/v1')
  assert.equal(process.env.DB_USERNAME, 'stockflow_test')
  const products = api + '/products'
  const consoleErrors = { admin: [], staff: [] }
  const responses = []
  let role = 'admin'
  await command('Runtime.enable')
  observe(message => {
    if (message.method === 'Network.responseReceived') {
      const { url, status } = message.params.response
      responses.push({ url, status })
    }
    if (message.method === 'Runtime.exceptionThrown' ||
        (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error', 'assert'].includes(message.params.type))) {
      consoleErrors[role].push(message.method)
    }
  })
  const button = label => `[...document.querySelectorAll('button')].find(item => item.textContent.trim() === ${JSON.stringify(label)})`
  const dialog = label => button(label).replace("querySelectorAll('button')", "querySelectorAll('[role=dialog] button')")
  const text = value => `document.body.innerText.includes(${JSON.stringify(value)})`
  async function click(expression, description) {
    await until(expression, description)
    await evaluate(`(${expression}).click()`)
  }
  async function field(id, value) {
    const selector = `document.querySelector('[role=dialog] #${id}')`
    await until(selector, 'field ' + id)
    await evaluate(`{ const field = (${selector}); field.focus(); field.select() }`)
    await command('Input.insertText', { text: value })
  }
  async function waitFor(condition, description) {
    for (let i = 0; i < 100; i++) {
      if (condition()) return
      await delay(100)
    }
    throw new Error('Timed out: ' + description)
  }
  async function logout() {
    await click("document.querySelector('.dashboard-logout')", 'open logout')
    await click(dialog('Đăng xuất'), 'confirm logout')
    await until("location.pathname === '/login'", 'logged out')
  }
  async function productPage() {
    await click("[...document.querySelectorAll('.dashboard-sidebar .ant-menu-item')].find(item => item.innerText.trim() === 'Sản phẩm')",
      'open Product page')
    await until(`location.pathname === '/${role}/products'`, 'Product route')
  }
  async function endInterception() {
    await command('Fetch.disable')
    intercept(undefined)
  }

  const detail = "document.querySelector('tbody button[aria-label=\"Xem chi tiết\"]')"
  await until(detail, 'detail trigger available')
  await evaluate(`{ const trigger = ${detail}; trigger.scrollIntoView({block:'nearest'}); trigger.focus() }`)
  await until(`document.activeElement === ${detail}`, 'detail trigger receives keyboard focus')
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' })
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 })
  await until("document.querySelector('[role=dialog] .ant-descriptions')", 'keyboard opens detail')
  await command('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await until("!document.querySelector('[role=dialog]')", 'Escape closes detail')

  const edit = "document.querySelector('tbody button[aria-label=\"Chỉnh sửa sản phẩm\"]')"
  await click(edit, 'open Product edit')
  await field('name', 'Sản phẩm audit đã lưu bên server')
  let held
  intercept(event => {
    if (event.request.method === 'PUT' && event.responseStatusCode === 200) held = event
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: products + '/*', requestStage: 'Response' }] })
  await click(dialog('Lưu thay đổi'), 'submit real PUT')
  await waitFor(() => held, 'committed PUT response held')
  await logout()
  role = 'staff'
  await loginInBrowser(staffEmail, 'staff', false)
  await command('Fetch.continueResponse', { requestId: held.requestId })
  await endInterception()
  await productPage()
  assert.equal(await evaluate(text('Cập nhật sản phẩm thành công.')), false)
  assert.equal(await evaluate(`Boolean(${edit})`), false)
  await screenshot('audit-staff-after-late-put')
  await logout()
  role = 'admin'
  await loginInBrowser(email, 'admin', false)
  await productPage()
  await click(button('Thêm sản phẩm'), 'create under ADMIN session')
  await field('code', 'PROD-QA-' + suffix + '-HELD')
  await field('name', 'Draft with delayed request')
  await field('unit', 'Hộp')
  await field('purchasePrice', '10')
  await field('sellingPrice', '20')
  await field('categoryId', 'Danh mục kiểm thử')
  await click("[...document.querySelectorAll('.ant-select-item-option')].find(option => option.textContent.includes('Danh mục kiểm thử'))",
    'select Test category')
  held = undefined
  intercept(event => {
    if (event.request.method === 'POST') held = event
    else void command('Fetch.continueRequest', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: products }] })
  await click(dialog('Thêm sản phẩm'), 'hold POST from ADMIN')
  await waitFor(() => held, 'POST held before transmission')
  await logout()
  role = 'staff'
  await loginInBrowser(staffEmail, 'staff', false)
  await command('Fetch.continueRequest', { requestId: held.requestId })
  await endInterception()
  await waitFor(() => responses.some(response => response.url === products && response.status === 401),
    'real 401 for revoked ADMIN request')
  assert.equal(await evaluate("location.pathname === '/staff/dashboard' && Boolean(sessionStorage.getItem('stockflow.accessToken'))"), true)
  await productPage()
  await until("document.querySelector('tbody tr[data-row-key]')", 'fresh STAFF data')
  assert.equal(await evaluate(text('Thêm sản phẩm thành công.')), false)
  await screenshot('audit-staff-after-old-401')
  assert.deepEqual(consoleErrors, { admin: [], staff: [] })
  await writeFile(output + '/phase3-session-evidence.json', JSON.stringify({
    result: 'PASS', keyboardDetail: true, lateCommittedPut: true, delayedPostReturned401: true, staffSessionPreserved: true, consoleErrors,
  }, null, 2))
  console.log('PASS: old ADMIN PUT and revoked POST responses do not overwrite STAFF session')
}
