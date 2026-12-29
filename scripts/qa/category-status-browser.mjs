import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

const [, , debuggerOrigin, frontend, api, output, code] = process.argv
const password = process.env.ADMIN_BOOTSTRAP_PASSWORD
const email = process.env.ADMIN_BOOTSTRAP_EMAIL
const staffEmail = process.env.STOCKFLOW_QA_STAFF_EMAIL
const tabs = await (await fetch(debuggerOrigin + '/json/list')).json()
const socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve)
  socket.addEventListener('error', reject)
})
const pending = new Map()
let sequence = 0
let patchCount = 0
let failureMode
let heldResponse
let queryObserver
let queryInterceptor
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data)
  if (message.id) {
    pending.get(message.id)?.(message)
    pending.delete(message.id)
  }
  const request = message.params?.request
  queryObserver?.(message)
  if (message.method === 'Fetch.requestPaused') {
    if (queryInterceptor) {
      queryInterceptor(message.params)
      return
    }
    const { requestId } = message.params
    if (failureMode === 'hold' && request.method === 'PATCH' && message.params.responseStatusCode === 200) {
      heldResponse = requestId
      return
    }
    const fail = (failureMode === 'patch' && request.method === 'PATCH')
      || (failureMode === 'get' && request.method === 'GET')
    if (fail) failureMode = undefined
    void command(fail ? 'Fetch.failRequest' : 'Fetch.continueRequest',
      fail ? { requestId, errorReason: 'ConnectionRefused' } : { requestId })
  }
  if (message.method === 'Network.requestWillBeSent' && request.method === 'PATCH'
      && request.url.startsWith(api + '/categories/')) patchCount += 1
})
function command(method, params = {}) {
  const id = ++sequence
  return new Promise(resolve => {
    pending.set(id, resolve)
    socket.send(JSON.stringify({ id, method, params }))
  }).then(message => {
    if (message.error) throw Object.assign(new Error('CDP failed: ' + method), { code: message.error.code })
    return message.result
  })
}
async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, returnByValue: true })
  if (result.exceptionDetails) throw new Error('Browser expression failed')
  return result.result.value
}
async function until(expression, description) {
  for (let i = 0; i < 100; i += 1) {
    try {
      if (await evaluate(`Boolean(${expression})`)) return
    } catch (error) {
      // Navigation may replace the execution context between two checks.
      if (error.code !== -32000) throw error
    }
    await delay(150)
  }
  throw new Error('Timed out: ' + description)
}
async function screenshot(name) {
  await delay(350)
  const { data } = await command('Page.captureScreenshot', { format: 'png' })
  await writeFile(output + '/' + name + '.png', Buffer.from(data, 'base64'))
}
const row = `[...document.querySelectorAll('tbody tr')].find(row => row.innerText.includes(${JSON.stringify(code)}))`
const action = label => `(${row})?.querySelector('button[aria-label="${label}"]')`
const dialogButton = label => `[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent.trim() === '${label}')`
async function loginInBrowser(account, role, navigateToLogin = true) {
  if (navigateToLogin) await command('Page.navigate', { url: frontend + '/login' })
  await until("document.querySelector('#email')", 'login form')
  await evaluate("document.querySelector('#email').focus()")
  await command('Input.insertText', { text: account })
  await evaluate("document.querySelector('#password').focus()")
  await command('Input.insertText', { text: password })
  await evaluate("document.querySelector('button[type=submit]').click()")
  await until(`location.pathname === '/${role}/dashboard'`, role + ' dashboard')
}

try {
  const login = await fetch(api + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  })
  assert.equal(login.status, 200)
  const { accessToken } = await login.json()
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken }
  const registration = await fetch(api + '/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'Category QA Staff', email: staffEmail, password, confirmPassword: password, agreeTerms: true }),
  })
  assert.equal(registration.status, 201)
  const { data: staff } = await registration.json()
  const approval = await fetch(api + '/admin/staff-accounts/' + staff.id + '/approve', { method: 'PATCH', headers })
  assert.equal(approval.status, 200)
  const created = await fetch(api + '/categories', {
    method: 'POST', headers, body: JSON.stringify({ code, name: 'Danh mục kiểm thử ' + code }),
  })
  assert.equal(created.status, 201)
  const fixture = await created.json()
  const current = async () => {
    const response = await fetch(api + '/categories', { headers })
    assert.equal(response.status, 200)
    return (await response.json()).content.find(category => category.id === fixture.id)
  }

  await command('Network.enable')
  await command('Page.enable')
  await command('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false })
  if (process.env.STOCKFLOW_QA_PRODUCT_LIST === '1') {
    const { runProductListChecks } = await import('./product-list-browser.mjs')
    await runProductListChecks({
      command, evaluate, until, screenshot, loginInBrowser, api, frontend, email, staffEmail, code, output,
      observe: listener => { queryObserver = listener },
      intercept: listener => { queryInterceptor = listener },
    })
  } else if (process.env.STOCKFLOW_QA_CATEGORY_QUERY === '1') {
    await command('Page.navigate', { url: frontend + '/login' })
    await until(`location.origin === ${JSON.stringify(frontend)}`, 'frontend origin')
    const { runCategoryQueryChecks } = await import('./category-query-browser.mjs')
    await runCategoryQueryChecks({
      command, evaluate, until, screenshot, loginInBrowser, api, frontend, email, password, staffEmail, code, output,
      observe: listener => { queryObserver = listener },
      intercept: listener => { queryInterceptor = listener },
    })
    socket.close()
    process.exitCode = 0
  } else {
    await loginInBrowser(email, 'admin')
    await command('Page.navigate', { url: frontend + '/admin/categories' })
    const deactivate = action('Ngừng sử dụng danh mục')
    const reactivate = action('Kích hoạt lại danh mục')
    await until(deactivate, 'deactivate action')
    assert.equal(await evaluate("Array.from(document.querySelectorAll('button')).some(button => /Xóa/.test(button.ariaLabel ?? button.textContent))"), false)
    const create = "[...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Thêm danh mục')"
    await evaluate(create + '.click()')
    await until(dialogButton('Thêm danh mục'), 'existing create modal')
    await evaluate(dialogButton('Hủy') + '.click()')
    await until("!document.querySelector('[role=dialog]')", 'create modal closed')
    await evaluate(action('Chỉnh sửa danh mục') + '.click()')
    await until(dialogButton('Lưu thay đổi'), 'existing edit modal')
    await evaluate(dialogButton('Hủy') + '.click()')
    await until("!document.querySelector('[role=dialog]')", 'edit modal closed')
    const startingCounts = await evaluate("document.querySelector('.category-counts').innerText")
    await evaluate(deactivate + '.click()')
    await until(dialogButton('Hủy'), 'cancel button')
    assert.ok(await evaluate(`document.querySelector('[role=dialog]').innerText.includes('${code}')`))
    await screenshot('deactivate-confirmation')
    await evaluate(dialogButton('Hủy') + '.click()')
    await until("!document.querySelector('[role=dialog]')", 'modal closed on cancel')
    assert.equal(patchCount, 0)
    assert.deepEqual(await current(), fixture)
    await evaluate(deactivate + '.click()')
    const confirm = dialogButton('Ngừng sử dụng')
    await until(confirm, 'deactivate button')
    await evaluate(`{ const button = ${confirm}; button.click(); button.click() }`)
    await until(reactivate, 'reactivate action after GET')
    assert.equal(patchCount, 1)
    assert.equal((await current()).status, 'INACTIVE')
    assert.notEqual(await evaluate("document.querySelector('.category-counts').innerText"), startingCounts)
    await command('Page.reload')
    await until(reactivate, 'inactive after reload')
    await evaluate(reactivate + '.click()')
    await until(dialogButton('Kích hoạt lại'), 'reactivate button')
    await screenshot('reactivate-confirmation')
    await evaluate(dialogButton('Kích hoạt lại') + '.click()')
    await until(deactivate, 'deactivate action after GET')
    assert.equal(patchCount, 2)
    assert.equal((await current()).status, 'ACTIVE')
    assert.equal(await evaluate("document.querySelector('.category-counts').innerText"), startingCounts)

    await command('Fetch.enable', { patterns: [{ urlPattern: api + '/categories*' }] })
    failureMode = 'patch'
    const beforeFailure = await current()
    await evaluate(deactivate + '.click()')
    await until(confirm, 'confirmation before failed PATCH')
    await evaluate(confirm + '.click()')
    await until("document.body.innerText.includes('Chưa xác nhận được kết quả')", 'unknown PATCH outcome warning')
    assert.deepEqual(await current(), beforeFailure)
    assert.ok(await evaluate(confirm + '.disabled'))
    const refresh = dialogButton('Tải lại danh sách')
    await evaluate(refresh + '.click()')
    await until(deactivate, 'refresh after failed PATCH')
    await until("!document.querySelector('[role=dialog]')", 'network error modal closed')

    failureMode = 'get'
    await evaluate(deactivate + '.click()')
    await until(confirm, 'confirmation before failed refresh')
    await evaluate(confirm + '.click()')
    await until("document.body.innerText.includes('Chưa tải lại được danh sách')", 'separate GET failure')
    assert.equal((await current()).status, 'INACTIVE')
    const requestsAfterSave = patchCount
    await evaluate("[...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Thử lại').click()")
    await until(reactivate, 'successful GET retry')
    assert.equal(patchCount, requestsAfterSave)
    await command('Fetch.disable')

    const reactivateButton = dialogButton('Kích hoạt lại')
    await evaluate(reactivate + '.click()')
    await until(reactivateButton, 'confirmation before lost response')
    await command('Fetch.enable', { patterns: [{ urlPattern: api + '/categories/*/status', requestStage: 'Response' }] })
    failureMode = 'hold'
    await evaluate(reactivateButton + '.click()')
    for (let attempt = 0; !heldResponse && attempt < 80; attempt += 1) await delay(100)
    assert.ok(heldResponse, 'PATCH returned 200 to the browser transport')
    assert.equal((await current()).status, 'ACTIVE')
    await command('Fetch.failRequest', { requestId: heldResponse, errorReason: 'ConnectionReset' })
    await until("document.body.innerText.includes('Chưa xác nhận được kết quả')", 'lost response after committed PATCH')
    failureMode = undefined
    await command('Fetch.disable')
    await evaluate(refresh + '.click()')
    await until(deactivate, 'committed status recovered by GET')
    await until("!document.querySelector('[role=dialog]')", 'lost response modal closed')

    await command('Fetch.enable', { patterns: [{ urlPattern: api + '/categories/*/status', requestStage: 'Response' }] })
    failureMode = 'hold'
    heldResponse = undefined
    await evaluate(deactivate + '.click()')
    await until(confirm, 'confirmation before logout race')
    await evaluate(confirm + '.click()')
    for (let attempt = 0; !heldResponse && attempt < 80; attempt += 1) await delay(100)
    assert.ok(heldResponse, 'old-session PATCH reached MySQL and returned')
    await evaluate("document.querySelector('.dashboard-logout').click()")
    const logout = dialogButton('Đăng xuất')
    await until(logout, 'logout confirmation while old response is held')
    await evaluate(logout + '.click()')
    await until("location.pathname === '/login'", 'logout redirected to login')
    await loginInBrowser(staffEmail, 'staff', false)
    await command('Fetch.continueResponse', { requestId: heldResponse })
    failureMode = undefined
    await command('Fetch.disable')
    assert.equal(await evaluate("document.body.innerText.includes('Ngừng sử dụng danh mục thành công.')"), false)

    await command('Page.navigate', { url: frontend + '/staff/categories' })
    await until("document.querySelector('.category-counts')", 'staff list loaded after deactivation')
    assert.equal(await evaluate(`Boolean(${row})`), false)
    await until("document.body.innerText.includes('Chưa có danh mục')", 'STAFF sees empty state without any visible category')
    const loginAgain = await fetch(api + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    })
    assert.equal(loginAgain.status, 200)
    const freshAdmin = await loginAgain.json()
    const activated = await fetch(api + '/categories/' + fixture.id + '/status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + freshAdmin.accessToken },
      body: JSON.stringify({ status: 'ACTIVE' }),
    })
    assert.equal(activated.status, 200)
    await command('Page.reload')
    await until(row, 'staff sees reactivated category')
    assert.equal(await evaluate(`Boolean(${action('Chỉnh sửa danh mục')})`), false)
    assert.equal(await evaluate(`Boolean(${deactivate})`), false)
    assert.equal(await evaluate(`Boolean(${reactivate})`), false)
    await screenshot('staff-reactivated')
    console.log('PASS: status actions, cancel, duplicate click, counters, reload, request/response failures, late PATCH after logout, GET-only retry, create/edit modals and STAFF visibility')
  }
} finally {
  socket.close()
}
