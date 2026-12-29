import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function runMinimumStockChecks({
  command, evaluate, until, screenshot, loginInBrowser, api, suffix, output, observe, intercept, staffEmail,
}) {
  assert.match(suffix, /^[0-9a-f]{12}$/)
  assert.equal(process.env.DB_USERNAME, 'stockflow_test')
  assert.match(process.env.DB_URL, /^jdbc:mysql:\/\/(?:localhost|127\.0\.0\.1):3306\/stockflow_mini_test(?:\?|$)/)
  const list = api + '/products'
  const browserErrors = { admin: [], staff: [] }
  const requests = []
  const responses = []
  const canceled = new Set()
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
      const diagnostic = message.params.args?.[0]?.value
      browserErrors[role].push(typeof diagnostic === 'string' && /^(Warning:|\[antd:)/.test(diagnostic)
        ? diagnostic.split('\n')[0].slice(0, 240) : message.method)
    }
  })
  function sql(statement) {
    const result = spawnSync('C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe',
      ['--protocol=TCP', '-h', '127.0.0.1', '-P', '3306', '-u', 'stockflow_test', '-D',
        'stockflow_mini_test', '--default-character-set=utf8mb4', '-N', '-B'], { input: statement, encoding: 'utf8' })
    assert.equal(result.status, 0, 'StockFlow Test SQL')
    return result.stdout.trim()
  }
  const category = Number(sql(`SELECT id FROM categories WHERE code='STATUS-QA-${suffix}'`))
  const values = Array.from({ length: 52 }, (_, index) =>
    `('PROD-QA-${suffix}-M${index}','${index < 6 ? 'Ngưỡng riêng' : 'Sản phẩm QA'} ${index % 3}',
      ${category},'Hộp',${index % 5},${index % 7},${index % 4},'ACTIVE','2026-02-01','2026-02-01')`)
  assert.ok(category)
  sql(`INSERT INTO products(code,name,category_id,unit,purchase_price,selling_price,minimum_stock,status,created_at,updated_at)
    VALUES ${values.join(',')}`)
  const input = "document.querySelector('input[aria-label=\"Tìm theo mã hoặc tên sản phẩm\"]')"
  const sort = "document.querySelector('[aria-label=\"Sắp xếp\"]')?.closest('.ant-select')"
  const size = "document.querySelector('.ant-pagination-options .ant-select')"
  const rows = "[...document.querySelectorAll('tbody tr[data-row-key]')]"
  const text = value => `document.body.innerText.includes(${JSON.stringify(value)})`
  const button = label => `[...document.querySelectorAll('button')].find(item => item.textContent.trim() === ${JSON.stringify(label)})`
  const dialog = label => button(label).replace("querySelectorAll('button')", "querySelectorAll('[role=dialog] button')")
  const rowAction = (id, action) => `document.querySelector('tr[data-row-key="${id}"] button[aria-label="${action}"]')`
  function productsRequests() {
    return requests.filter(request => request.method === 'GET' && request.url.split('?')[0] === list)
  }
  async function waitFor(predicate, label) {
    for (let index = 0; index < 100; index++) {
      if (predicate()) return
      await delay(100)
    }
    throw new Error('Timed out: ' + label)
  }
  async function click(expression, label) {
    await until(expression, label)
    await evaluate(`(${expression}).click()`)
  }
  async function fill(expression, value) {
    await until(expression, 'input available')
    await evaluate(`{ const field = (${expression}); field.focus(); field.select() }`)
    if (value) await command('Input.insertText', { text: value })
    else {
      await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', windowsVirtualKeyCode: 8 })
      await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', windowsVirtualKeyCode: 8 })
    }
  }
  const field = id => `document.querySelector('[role=dialog] #${id}')`
  const option = label => `[...document.querySelectorAll('.ant-select-item-option')].find(item =>
    item.getClientRects().length && item.textContent.trim() === ${JSON.stringify(label)})`
  async function choose(selector, label) {
    await until(selector, 'select available')
    const point = await evaluate(`{ const control = (${selector}); control.scrollIntoView({block:'nearest'});
      const box = control.getBoundingClientRect(); ({ x: box.x+20, y: box.y+box.height/2 }) }`)
    await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
    await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
    await click(option(label), 'option ' + label)
  }
  const summary = (start, end, total) => text(`Hiển thị ${start}–${end} trên ${total} sản phẩm`)
  async function page(number) {
    await click(`document.querySelector('.ant-pagination-item[title="${number}"] a')`, 'page ' + number)
  }
  async function reload() {
    await evaluate('window.stockflowQaReload = true')
    await command('Page.reload')
    await until(`!window.stockflowQaReload && ${input}`, 'reloaded products')
  }
  async function release() {
    await command('Fetch.disable')
    intercept(undefined)
  }
  async function hold(predicate) {
    const held = []
    intercept(event => {
      if (predicate(event.request.url) && event.request.method === 'GET') held.push(event)
      else void command('Fetch.continueResponse', { requestId: event.requestId })
    })
    await command('Fetch.enable', { patterns: [{ urlPattern: list, requestStage: 'Response' },
      { urlPattern: list + '?*', requestStage: 'Response' }] })
    return held
  }
  async function openProducts() {
    await click("[...document.querySelectorAll('.dashboard-sidebar .ant-menu-item')].find(item => item.innerText.trim() === 'Sản phẩm')",
      'product menu')
  }

  await reload()
  await until(summary(1, 10, 55), 'seeded product page')
  const sortCases = [
    ['Cũ nhất', 'createdAt,asc', 'created_at ASC'], ['Mới nhất', 'createdAt,desc', 'created_at DESC'],
    ['Mã sản phẩm A–Z', 'code,asc', 'code ASC'], ['Mã sản phẩm Z–A', 'code,desc', 'code DESC'],
    ['Tên sản phẩm A–Z', 'name,asc', 'name ASC'], ['Tên sản phẩm Z–A', 'name,desc', 'name DESC'],
    ['Giá nhập tăng dần', 'purchasePrice,asc', 'purchase_price ASC'],
    ['Giá nhập giảm dần', 'purchasePrice,desc', 'purchase_price DESC'],
    ['Giá bán tăng dần', 'sellingPrice,asc', 'selling_price ASC'],
    ['Giá bán giảm dần', 'sellingPrice,desc', 'selling_price DESC'],
  ]
  for (const [label, key, order] of sortCases) {
    const before = productsRequests().length
    await choose(sort, label)
    await waitFor(() => productsRequests().length > before, 'sort request')
    assert.equal(new URL(productsRequests().at(-1).url).searchParams.get('sort') ?? 'createdAt,desc', key)
    const ids = sql(`SELECT id FROM products ORDER BY ${order},id DESC LIMIT 10`).split(/\s+/)
    await until(`JSON.stringify(${rows}.map(row => row.dataset.rowKey)) === ${JSON.stringify(JSON.stringify(ids))}`,
      'MySQL sort order ' + label)
  }
  await screenshot('reg-t27-01-all-sorts')
  await choose(size, '50 / trang')
  await until(summary(1, 50, 55), 'size 50 summary')
  await until(`${rows}.length === 50`, 'only one server page of fifty rows')
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), true)
  await screenshot('reg-t27-02-size-50')

  const sortPending = await hold(url => new URL(url).searchParams.get('sort') === 'name,asc')
  await choose(sort, 'Tên sản phẩm A–Z')
  await waitFor(() => sortPending.length, 'sort A held')
  await choose(sort, 'Mã sản phẩm Z–A')
  const descCodes = sql('SELECT id FROM products ORDER BY code DESC,id DESC LIMIT 50').split(/\s+/)
  await until(`JSON.stringify(${rows}.map(row => row.dataset.rowKey)) === ${JSON.stringify(JSON.stringify(descCodes))}`,
    'only sort B renders')
  await waitFor(() => canceled.has(sortPending[0].networkId), 'sort A canceled')
  await release()
  await screenshot('reg-t27-03-sort-race')

  const sizePending = await hold(url => !new URL(url).searchParams.has('size'))
  await choose(size, '10 / trang')
  await waitFor(() => sizePending.length, 'size ten held')
  await choose(size, '20 / trang')
  await until(summary(1, 20, 55), 'size twenty renders at page zero')
  await waitFor(() => canceled.has(sizePending[0].networkId), 'size ten canceled')
  assert.equal(await evaluate('new URLSearchParams(location.search).has("page")'), false)
  await release()
  await screenshot('reg-t27-04-size-race')

  // A real GET is replaced only at the browser boundary to exercise forbidden UI.
  intercept(event => {
    if (event.request.method !== 'GET') {
      void command('Fetch.continueResponse', { requestId: event.requestId })
      return
    }
    void command('Fetch.fulfillRequest', {
      requestId: event.requestId, responseCode: 403,
      responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: 'http://127.0.0.1:20610' },
        { name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from('{"code":"FORBIDDEN","errors":{}}').toString('base64'),
    })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: list + '?*', requestStage: 'Response' }] })
  const writeCount = () => requests.filter(request => request.url.startsWith(list) && ['POST', 'PUT', 'PATCH'].includes(request.method)).length
  const writesBefore403 = writeCount()
  await page(2)
  await until(text('Bạn không có quyền xem sản phẩm.'), 'paginated 403 message')
  assert.equal(await evaluate('Boolean(sessionStorage.getItem("stockflow.accessToken"))'), true)
  await screenshot('reg-t27-07-paginated-403')
  await release()
  await click(button('Thử lại'), 'retry paginated query')
  await until(summary(21, 40, 55), 'page two recovered')
  assert.equal(writeCount(), writesBefore403)

  await choose(size, '5 / trang')
  await until(summary(1, 5, 55), 'size five settled before typing')
  await fill(input, 'Ngưỡng riêng')
  try {
    await until(summary(1, 5, 6), 'keyword fixture has two pages')
  } catch (error) {
    await screenshot('minimum-stock-query-failure')
    console.log('Search query:', await evaluate('location.search'))
    throw error
  }
  await page(2)
  await until(summary(6, 6, 6), 'last page with one row')
  const lastId = await evaluate(`${rows}[0].dataset.rowKey`)
  await click(rowAction(lastId, 'Chỉnh sửa sản phẩm'), 'edit only row on last page')
  await fill(field('name'), 'Tên đã chuyển khỏi bộ lọc')
  await fill(field('minimumStock'), '25')
  const oldWrites = writeCount()
  await click(dialog('Lưu thay đổi'), 'save threshold and remove row from search')
  await until(summary(1, 5, 5), 'automatic last page recovery after PUT')
  assert.equal(await evaluate('new URLSearchParams(location.search).has("page")'), false)
  assert.equal(await evaluate('new URLSearchParams(location.search).get("keyword")'), 'Ngưỡng riêng')
  assert.equal(await evaluate('new URLSearchParams(location.search).get("size")'), '5')
  assert.equal(writeCount(), oldWrites + 1)
  await screenshot('reg-t27-05-put-page-recovery')

  await click(button('Thêm sản phẩm'), 'open create threshold form')
  await until(`${field('minimumStock')}?.value === '0'`, 'default threshold zero')
  await evaluate(`${field('minimumStock')}.scrollIntoView({ block: 'nearest' })`)
  assert.equal(await evaluate(`${dialog('Thêm sản phẩm')}.getBoundingClientRect().bottom <= innerHeight`), true)
  await screenshot('minimum-stock-create')
  const createdCode = 'PROD-QA-' + suffix + '-MIN'
  await fill(field('code'), createdCode)
  await fill(field('name'), 'Sản phẩm kiểm tra ngưỡng')
  await fill(field('unit'), 'Chai')
  await fill(field('purchasePrice'), '12')
  await fill(field('sellingPrice'), '20')
  await fill(field('categoryId'), 'Danh mục kiểm thử')
  await click(`[...document.querySelectorAll('.ant-select-item-option')].find(item => item.getClientRects().length &&
    item.textContent.includes('Danh mục kiểm thử'))`, 'choose create category')
  const beforeInvalid = writeCount()
  for (const invalid of ['', '-1', '1.5', '2147483648', 'abc']) {
    await fill(field('minimumStock'), invalid)
    await click(dialog('Thêm sản phẩm'), 'attempt invalid form')
    await until(text(invalid ? 'Nhập số nguyên từ 0 đến 2147483647.' : 'Vui lòng nhập ngưỡng tồn kho tối thiểu.'),
      'invalid threshold error')
  }
  assert.equal(writeCount(), beforeInvalid)
  await fill(field('minimumStock'), '20')
  await click(dialog('Thêm sản phẩm'), 'submit valid threshold')
  await until(text('Thêm sản phẩm thành công.'), 'threshold created')
  assert.equal(sql(`SELECT minimum_stock FROM products WHERE code='${createdCode}'`), '20')
  const productId = Number(sql(`SELECT id FROM products WHERE code='${createdCode}'`))
  assert.ok(productId)
  await fill(input, createdCode)
  await until(summary(1, 1, 1), 'search created product')
  await until(`${rows}.some(row => [...row.cells].some(cell => cell.innerText.trim() === '20'))`, 'list threshold value')
  await click(rowAction(productId, 'Chỉnh sửa sản phẩm'), 'open edit')
  await until(`${field('minimumStock')}?.value === '20'`, 'fresh threshold populated')
  await fill(field('unit'), 'Hộp')
  await until(text('Hãy kiểm tra lại ngưỡng tồn kho theo đơn vị tính mới.'), 'unit change message')
  await fill(field('minimumStock'), '0')
  await click(dialog('Lưu thay đổi'), 'save zero threshold')
  await until(text('Cập nhật sản phẩm thành công.'), 'threshold edit succeeds')
  await until(`${rows}.some(row => [...row.cells].some(cell => cell.innerText.trim() === 'Chưa đặt'))`, 'list zero threshold label')
  await click(rowAction(productId, 'Xem chi tiết'), 'show zero threshold')
  await until(text('Chưa thiết lập ngưỡng'), 'zero detail formatting')
  await screenshot('minimum-stock-detail-zero')
  await click(dialog('Đóng'), 'close detail')
  await click(rowAction(productId, 'Chỉnh sửa sản phẩm'), 'open edit again')
  await until(`${field('minimumStock')}?.value === '0'`, 'updated threshold populated')
  await fill(field('minimumStock'), '30')
  await click(dialog('Lưu thay đổi'), 'save positive threshold')
  await until(text('Cập nhật sản phẩm thành công.'), 'positive threshold saved')
  await click(rowAction(productId, 'Xem chi tiết'), 'show positive threshold')
  await until(text('30 Hộp'), 'positive threshold and unit')
  await screenshot('minimum-stock-detail-positive')
  await click(dialog('Đóng'), 'close positive detail')
  await click(rowAction(productId, 'Chỉnh sửa sản phẩm'), 'open edit for cancellation')
  await until(`${field('minimumStock')}?.value === '30'`, 'positive value after reopen')
  await fill(field('minimumStock'), '40')
  await click(dialog('Hủy'), 'cancel unsaved threshold')
  await click(dialog('Bỏ thay đổi'), 'discard the draft')
  await until("!document.querySelector('[role=dialog]')", 'edit form closed')
  assert.equal(sql(`SELECT minimum_stock FROM products WHERE id=${productId}`), '30')

  await click("document.querySelector('.dashboard-logout')", 'logout ADMIN')
  await click(dialog('Đăng xuất'), 'confirm logout')
  await until("location.pathname === '/login'", 'login screen')
  role = 'staff'
  await loginInBrowser(staffEmail, 'staff', false)
  await openProducts()
  await until(summary(1, 10, 55), 'staff paginated list')
  await fill(input, createdCode)
  await until(summary(1, 1, 1), 'staff sees created product')
  assert.equal(await evaluate(`Boolean(${rowAction(productId, 'Chỉnh sửa sản phẩm')})`), false)
  await click(rowAction(productId, 'Xem chi tiết'), 'staff read threshold')
  await until(text('30 Hộp'), 'staff detail contains threshold')
  await screenshot('minimum-stock-staff-detail')
  await click(dialog('Đóng'), 'close staff detail')
  await click(button('Đặt lại'), 'clear search before checking revoked JWT')
  await until(summary(1, 10, 55), 'staff first page available')
  const token = await evaluate("sessionStorage.getItem('stockflow.accessToken')")
  const revoked = await fetch(api + '/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } })
  assert.equal(revoked.status, 200)
  await page(2)
  await until("location.pathname === '/login'", 'paginated 401 clears revoked session')
  assert.ok(responses.some(response => response.url.startsWith(list + '?') && response.status === 401))
  assert.equal(await evaluate("sessionStorage.getItem('stockflow.accessToken') === null"), true)
  await screenshot('reg-t27-06-paginated-401')
  assert.deepEqual(browserErrors, { admin: [], staff: [] })
  const regressions = Array.from({ length: 7 }, (_, index) => 'REG-T27-0' + (index + 1))
  await writeFile(output + '/task28-evidence.json', JSON.stringify({
    result: 'PASS', browserErrors, regressions,
  }, null, 2))
  console.log('PASS: product minimum stock and REG-T27-01 through REG-T27-07')
}
