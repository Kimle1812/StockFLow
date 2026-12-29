import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function runCategoryQueryChecks(qa) {
  const { command, evaluate, until, screenshot, loginInBrowser, api, frontend, email, password,
    staffEmail, code, output, observe, intercept } = qa
  const suffix = /^STATUS-QA-([a-f0-9]{12})$/.exec(code)?.[1]
  assert.ok(suffix)
  assert.equal(process.env.DB_USERNAME, 'stockflow_test')
  assert.ok(/^jdbc:mysql:\/\/(?:localhost|127\.0\.0\.1):3306\/stockflow_mini_test(?:\?|$)/.test(process.env.DB_URL ?? ''),
    'Isolated StockFlow Test URL required')
  const prefix = 'QUERY-QA-' + suffix + '-'
  const firstGroup = 'Cuối ' + suffix
  const secondGroup = 'Đồ uống ' + suffix
  const db = 'C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe'
  function sql(statement) {
    const result = spawnSync(db, ['--protocol=TCP', '-h', '127.0.0.1', '-P', '3306', '-u', 'stockflow_test',
      '-D', 'stockflow_mini_test', '--default-character-set=utf8mb4', '-B'], { input: statement, encoding: 'utf8' })
    assert.equal(result.status, 0, 'StockFlow Test fixture SQL')
    return result.stdout
  }
  const values = Array.from({ length: 53 }, (_, index) => {
    const number = String(index + 1).padStart(2, '0')
    const name = (index < 6 ? firstGroup : secondGroup) + ' ' + number
    const status = index < 6 || index % 2 === 0 ? 'ACTIVE' : 'INACTIVE'
    return `('${prefix.toUpperCase()}${number}','${name}','${status}','2025-10-12 10:00:00','2025-10-12 10:00:00')`
  })
  sql('INSERT INTO categories(code,name,status,created_at,updated_at) VALUES ' + values.join(',') + ';')
  const explain = sql(`
    EXPLAIN SELECT * FROM categories ORDER BY created_at DESC,id DESC LIMIT 10;
    EXPLAIN SELECT * FROM categories WHERE status='ACTIVE' ORDER BY created_at DESC,id DESC LIMIT 10;
    EXPLAIN SELECT * FROM categories WHERE code LIKE '%QA%' ESCAPE '!';
    EXPLAIN SELECT * FROM categories WHERE name LIKE '%uong%' ESCAPE '!';
    EXPLAIN SELECT * FROM categories WHERE status='ACTIVE' AND (code LIKE '%QA%' ESCAPE '!' OR name LIKE '%QA%' ESCAPE '!')
      ORDER BY created_at DESC,id DESC LIMIT 10 OFFSET 10;
    EXPLAIN SELECT COUNT(*) FROM categories WHERE status='ACTIVE' AND (code LIKE '%QA%' ESCAPE '!' OR name LIKE '%QA%' ESCAPE '!');
    SELECT CONVERT(0xC490E1BB932075E1BB916E67 USING utf8mb4) COLLATE utf8mb4_unicode_ci
      LIKE '%do uong%' AS matches_do_uong;
  `)
  await writeFile(output + '/mysql-explain.txt', explain)

  async function apiLogin(account) {
    const response = await fetch(api + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: account, password }),
    })
    assert.equal(response.status, 200)
    return (await response.json()).accessToken
  }
  const staffToken = await apiLogin(staffEmail)
  const adminToken = await apiLogin(email)
  const listRequests = []
  const patchResponses = []
  const canceled = new Set()
  let role = 'ADMIN'
  const consoleEvidence = []
  await command('Runtime.enable')
  await command('Log.enable')
  observe(message => {
    if (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error', 'assert'].includes(message.params.type)) {
      consoleEvidence.push({ role, channel: 'console', level: message.params.type })
    }
    if (message.method === 'Runtime.exceptionThrown') consoleEvidence.push({ role, channel: 'runtime', level: 'error' })
    if (message.method === 'Log.entryAdded' && ['warning', 'error'].includes(message.params.entry.level)) {
      const { source, level } = message.params.entry
      consoleEvidence.push({ role, channel: source, level })
    }
    const request = message.params?.request
    if (message.method === 'Network.requestWillBeSent' && request.method === 'GET'
        && (request.url === api + '/categories' || request.url.startsWith(api + '/categories?'))) {
      listRequests.push({ id: message.params.requestId, url: new URL(request.url) })
    }
    if (message.method === 'Network.loadingFailed' && message.params.canceled) canceled.add(message.params.requestId)
    if (message.method === 'Network.responseReceived' && message.params.response.url.includes('/categories/')
        && message.params.response.url.endsWith('/status')) patchResponses.push(message.params.response.status)
  })

  const rows = "Array.from(document.querySelectorAll('tbody tr[data-row-key]'))"
  const search = 'document.querySelector(\'input[aria-label="Tìm theo mã, tên danh mục"]\')'
  const button = name => `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === '${name}')`
  const dialogButton = name => `[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent.trim() === '${name}')`
  const action = 'document.querySelector(\'tbody button[aria-label="Ngừng sử dụng danh mục"]\')'
  const rowCodes = () => evaluate(`${rows}.map(row => row.cells[1].textContent)`)
  async function rowsCount(count) {
    await until(`${rows}.length === ${count}`, count + ' rendered category rows')
  }
  async function navigate(path, params = {}) {
    const keys = new URLSearchParams(params)
    await command('Page.navigate', { url: frontend + path + (keys.size ? '?' + keys : '') })
  }
  async function setSearch(input) {
    await evaluate(`${search}.focus(); ${search}.select()`)
    await command('Input.insertText', { text: input })
  }
  async function fill(selector, input) {
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus();
      document.querySelector(${JSON.stringify(selector)}).select()`)
    await command('Input.insertText', { text: input })
  }
  async function click(expression) {
    const point = await evaluate(`{
      const element = ${expression};
      element.scrollIntoView({ block: 'nearest' });
      const box = element.getBoundingClientRect();
      ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
    }`)
    await command('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point })
    await command('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point })
  }
  async function openDeactivate() {
    await until(action, 'deactivate action')
    await evaluate(action + '.click()')
    await until(dialogButton('Ngừng sử dụng'), 'status confirmation')
  }
  async function cancelModal() {
    await evaluate(dialogButton('Hủy') + '.click()')
    await until("!document.querySelector('[role=dialog]')", 'status dialog closed')
  }

  await evaluate("sessionStorage.removeItem('stockflow.accessToken')")
  await loginInBrowser(email, 'admin')
  await navigate('/admin/categories')
  await rowsCount(10)
  assert.deepEqual((await rowCodes()).slice(0, 4), [code.toUpperCase(), ...['53', '52', '51'].map(id => (prefix + id).toUpperCase())])
  await until("document.querySelector('.category-counts')?.innerText.includes('Tổng danh mục: 54')", 'independent statistics')
  const stats = await evaluate("document.querySelector('.category-counts').innerText")
  await screenshot('category-query-admin')
  async function checkPendingPageChange(change, expectedRows, description) {
    let held
    intercept(params => {
      const url = new URL(params.request.url)
      if (params.request.method === 'GET' && url.searchParams.get('page') === '1' && !url.searchParams.has('status')) {
        held = params.requestId
        return
      }
      void command('Fetch.continueResponse', { requestId: params.requestId })
    })
    await command('Fetch.enable', { patterns: [{ urlPattern: api + '/categories?*', requestStage: 'Response' }] })
    await click("document.querySelector('.category-pagination li[title=\"2\"] a')")
    for (let attempt = 0; attempt < 60 && !held; attempt += 1) await delay(100)
    assert.ok(held, 'page 2 response held')
    const oldId = listRequests.at(-1)?.id
    await change()
    await until(expectedRows, description)
    for (let attempt = 0; attempt < 30 && !canceled.has(oldId); attempt += 1) await delay(100)
    assert.ok(canceled.has(oldId), 'page 2 request aborted')
    await command('Fetch.disable')
    intercept(undefined)
    await evaluate(button('Đặt lại') + '.click()')
    await until(`${rows}[0]?.cells[0]?.textContent.trim() === '1' && location.search === ''`, 'reset after race')
  }
  await checkPendingPageChange(
    () => click("document.querySelector('.category-pagination li[title=\"3\"] a')"),
    `${rows}[0]?.cells[0]?.textContent.trim() === '21'`, 'page 3 wins while page 2 is pending',
  )
  await checkPendingPageChange(async () => {
    await click("document.querySelector('[aria-label=\"Lọc trạng thái\"]').closest('.ant-select')")
    const option = "[...document.querySelectorAll('.ant-select-item-option')].find(option => option.textContent.trim() === 'Ngừng sử dụng')"
    await until(option, 'inactive option while page is pending')
    await evaluate(option + '.click()')
  }, `${rows}.length === 10 && ${rows}.every(row => row.cells[4].textContent.trim() === 'Ngừng sử dụng')`,
  'inactive filter wins while page 2 is pending')
  await click("document.querySelector('.category-pagination li[title=\"2\"] a')")
  await until("new URLSearchParams(location.search).get('page') === '1'", 'page link set zero-based page 1')
  await until(`${rows}[0]?.cells[0]?.textContent.trim() === '11'`, 'page 2 starts at STT 11')
  assert.equal(await evaluate("document.querySelector('.category-counts').innerText"), stats)
  await evaluate('window.stockflowQaBeforeReload = true')
  await command('Page.reload')
  await until("!window.stockflowQaBeforeReload && document.readyState !== 'loading'", 'new document after reload')
  await until(`${rows}[0]?.cells[0]?.textContent.trim() === '11'`, 'page restored on reload')
  await until(search, 'search input after reload')
  await until("document.querySelector('.category-counts')?.innerText.includes('Tổng danh mục: 54')", 'statistics after reload')

  const beforeDebounce = listRequests.length
  await evaluate(search + '.focus()')
  for (const letter of ['Đ', 'ồ', ' ', 'uống']) await command('Input.insertText', { text: letter })
  await until("new URLSearchParams(location.search).get('keyword') === 'Đồ uống'", 'Vietnamese search committed')
  await until(`${rows}[0]?.cells[0]?.textContent === '1'`, 'search resets page')
  assert.equal(listRequests.length - beforeDebounce, 1)
  assert.equal(await evaluate("document.querySelector('.category-counts').innerText"), stats)
  const statusSelect = "document.querySelector('[aria-label=\"Lọc trạng thái\"]').closest('.ant-select')"
  const inactiveOption = "[...document.querySelectorAll('.ant-select-item-option')].find(option => option.textContent.trim() === 'Ngừng sử dụng')"
  await click(statusSelect)
  await until(inactiveOption, 'inactive option')
  await evaluate(inactiveOption + '.click()')
  await until("new URLSearchParams(location.search).get('status') === 'INACTIVE'", 'status filter changed')
  await until(`${rows}.length === 10 && ${rows}.every(row => row.cells[4].textContent.trim() === 'Ngừng sử dụng')`,
    'inactive rows after filtered GET')
  const sizeSelect = "document.querySelector('.category-pagination .ant-select')"
  const sizeOption = "[...document.querySelectorAll('.ant-select-item-option')].find(option => option.textContent.trim().startsWith('20'))"
  await click(sizeSelect)
  await until(sizeOption, 'page size option')
  await evaluate(sizeOption + '.click()')
  await until("new URLSearchParams(location.search).get('size') === '20'", 'page size changes query')
  await rowsCount(20)
  await evaluate(button('Đặt lại') + '.click()')
  await until("location.search === ''", 'reset removes query')
  await rowsCount(10)
  await evaluate("history.back()")
  await until("new URLSearchParams(location.search).get('keyword') === 'Đồ uống'", 'Back restores search')
  await evaluate("history.forward()")
  await until("location.search === ''", 'Forward restores reset')

  await setSearch(secondGroup + ' 53')
  await rowsCount(1)
  assert.deepEqual(await rowCodes(), [(prefix + '53').toUpperCase()])
  await setSearch(prefix + '50')
  await until(`${rows}[0]?.cells[1]?.textContent === '${(prefix + '50').toUpperCase()}'`, 'code search')
  await setSearch('không khớp ' + suffix)
  await until("document.body.innerText.includes('Không tìm thấy danh mục phù hợp')", 'filtered empty state')

  let heldSearch
  intercept(params => {
    if (params.request.method === 'GET' && new URL(params.request.url).searchParams.get('keyword') === 'old-result') {
      heldSearch = params.requestId
      return
    }
    void command('Fetch.continueResponse', { requestId: params.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: api + '/categories?*', requestStage: 'Response' }] })
  await setSearch('old-result')
  for (let attempt = 0; attempt < 60 && !heldSearch; attempt += 1) await delay(100)
  assert.ok(heldSearch, 'old query response intercepted')
  await until("Boolean(document.querySelector('[aria-label=\"Đang tải danh mục\"]'))", 'list loading state')
  await setSearch(prefix + '53')
  await until(`${rows}[0]?.cells[1]?.textContent === '${(prefix + '53').toUpperCase()}'`, 'new query wins')
  const old = listRequests.find(request => request.url.searchParams.get('keyword') === 'old-result')
  assert.ok(old && canceled.has(old.id), 'obsolete Axios request was aborted')
  await command('Fetch.disable')
  intercept(undefined)

  await navigate('/admin/categories', { keyword: firstGroup, status: 'ACTIVE', page: '1', size: '5' })
  await rowsCount(1)
  assert.equal(await evaluate(`${rows}[0].cells[0].textContent`), '6')
  await openDeactivate()
  await evaluate(dialogButton('Ngừng sử dụng') + '.click()')
  await until("!new URLSearchParams(location.search).has('page')", 'recovered to last valid page')
  await rowsCount(5)
  assert.equal(await evaluate("new URLSearchParams(location.search).get('status')"), 'ACTIVE')
  assert.equal(await evaluate("new URLSearchParams(location.search).get('keyword')"), firstGroup)
  await until("document.querySelector('.category-counts')?.innerText.includes('Tổng danh mục: 54')", 'statistics reloaded')
  assert.notEqual(await evaluate("document.querySelector('.category-counts').innerText"), stats)
  await screenshot('category-query-filtered')

  const newCode = (prefix + 'UI').toUpperCase()
  await evaluate(button('Thêm danh mục') + '.click()')
  await until(dialogButton('Thêm danh mục'), 'create dialog')
  await fill('#code', newCode)
  await fill('#name', 'Danh mục mới ' + suffix)
  await evaluate(dialogButton('Thêm danh mục') + '.click()')
  await until("document.body.innerText.includes('Thêm danh mục thành công.')", 'create success')
  await until("document.body.innerText.includes('Danh mục mới chưa xuất hiện')", 'created category excluded by existing filter')
  await until("document.querySelector('.category-counts')?.innerText.includes('Tổng danh mục: 55')", 'statistics after POST')
  assert.equal(await evaluate("new URLSearchParams(location.search).get('keyword')"), firstGroup)
  assert.equal(await evaluate("new URLSearchParams(location.search).get('status')"), 'ACTIVE')

  const firstCode = (await rowCodes())[0]
  await evaluate("document.querySelector('tbody button[aria-label=\"Chỉnh sửa danh mục\"]').click()")
  await until(dialogButton('Lưu thay đổi'), 'edit dialog')
  await fill('#name', 'Tên đã cập nhật ' + suffix)
  await evaluate(dialogButton('Lưu thay đổi') + '.click()')
  await until("document.body.innerText.includes('Cập nhật danh mục thành công.')", 'edit success')
  await rowsCount(4)
  assert.ok(!(await rowCodes()).includes(firstCode))
  assert.equal(await evaluate("new URLSearchParams(location.search).get('keyword')"), firstGroup)

  // Modify outgoing PATCH requests at the browser boundary; MySQL-backed Spring Security and MVC return the errors.
  const [head, body] = adminToken.split('.')
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString())
  claims.exp = Math.floor(Date.now() / 1000) - 60
  const expiredBody = Buffer.from(JSON.stringify(claims)).toString('base64url')
  const unsigned = head + '.' + expiredBody
  const expiredToken = unsigned + '.' + createHmac('sha256', Buffer.from(process.env.JWT_SECRET, 'base64'))
    .update(unsigned).digest('base64url')
  let fault = 'forbidden'
  intercept(params => {
    const { request, requestId } = params
    if (request.method !== 'PATCH') {
      void command('Fetch.continueRequest', { requestId })
      return
    }
    if (fault === 'missing') {
      void command('Fetch.continueRequest', { requestId, url: api + '/categories/9223372036854775807/status' })
      return
    }
    const headers = Object.entries(request.headers).filter(([name]) => name.toLowerCase() !== 'authorization')
      .map(([name, value]) => ({ name, value }))
    headers.push({ name: 'Authorization', value: 'Bearer ' + (fault === 'expired' ? expiredToken : staffToken) })
    // Align Axios's original Authorization header with the expired session before returning the real 401.
    void command('Fetch.continueRequest', { requestId, headers })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: api + '/categories/*/status' }] })
  await openDeactivate()
  await evaluate(dialogButton('Ngừng sử dụng') + '.click()')
  await until("document.body.innerText.includes('Bạn không có quyền đổi trạng thái danh mục.')", 'real HTTP 403 feedback')
  assert.equal(await evaluate('location.pathname'), '/admin/categories')
  await cancelModal()
  fault = 'missing'
  await openDeactivate()
  await evaluate(dialogButton('Ngừng sử dụng') + '.click()')
  await until("document.body.innerText.includes('Danh mục không còn tồn tại.')", 'real HTTP 404 feedback')
  await cancelModal()
  fault = 'expired'
  // Reload the authorized test session with an expired JWT only at the status request boundary.
  // Axios compares the original header to storage, so issue the status request with the expired token in place.
  await openDeactivate()
  await evaluate(`{
    const button = ${dialogButton('Ngừng sử dụng')};
    button.click();
    sessionStorage.setItem('stockflow.accessToken', ${JSON.stringify(expiredToken)});
  }`)
  await until("location.pathname === '/login'", 'expired PATCH redirects to login')
  await command('Fetch.disable')
  intercept(undefined)
  for (const status of [401, 403, 404]) assert.ok(patchResponses.includes(status), 'observed PATCH HTTP ' + status)
  role = 'STAFF'
  await loginInBrowser(staffEmail, 'staff', false)
  await navigate('/staff/categories', { keyword: suffix })
  await rowsCount(10)
  assert.equal(await evaluate("document.querySelector('[aria-label=\"Lọc trạng thái\"]') === null"), true)
  assert.equal(await evaluate("document.querySelector('.category-counts').innerText.includes('Ngừng sử dụng')"), false)
  assert.ok(await evaluate(`${rows}.every(row => row.cells[4].textContent.trim() === 'Đang sử dụng')`))
  await screenshot('category-query-staff')

  let pausedLogout
  intercept(params => {
    if (params.request.method === 'GET' && new URL(params.request.url).searchParams.get('keyword') === 'logout-pending') {
      pausedLogout = params.requestId
      return
    }
    void command('Fetch.continueResponse', { requestId: params.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: api + '/categories?*', requestStage: 'Response' }] })
  await setSearch('logout-pending')
  for (let attempt = 0; attempt < 60 && !pausedLogout; attempt += 1) await delay(100)
  assert.ok(pausedLogout, 'list GET response held during logout')
  await evaluate("document.querySelector('.dashboard-logout').click()")
  await until(dialogButton('Đăng xuất'), 'staff logout confirmation')
  await evaluate(dialogButton('Đăng xuất') + '.click()')
  await until("location.pathname === '/login'", 'logout while list is loading')
  const pendingAtLogout = listRequests.find(request => request.url.searchParams.get('keyword') === 'logout-pending')
  for (let attempt = 0; attempt < 30 && !canceled.has(pendingAtLogout?.id); attempt += 1) await delay(100)
  assert.ok(pendingAtLogout && canceled.has(pendingAtLogout.id), 'list request canceled on logout')
  await command('Fetch.disable')
  intercept(undefined)
  await writeFile(output + '/phase-2-browser-console.json', JSON.stringify({ consoleEvidence, patchResponses }, null, 2))
  assert.deepEqual(consoleEvidence.filter(entry => entry.channel !== 'network'), [], 'no non-network browser warnings, errors or exceptions')
  await writeFile(output + '/category-query-result.txt',
    'PASS 53 query fixtures, one status fixture and one UI-created category. Default ordering, tie-break, pagination, URL reload/history, search, debounce, abort on page/status/keyword change and logout, last-page recovery, statistics, STAFF visibility, POST/PUT/PATCH, real PATCH 403/404/401, browser console.\n')
  console.log('PASS: Task 19 Edge checks with 53 query fixtures, one status fixture and one UI-created category')
}
