import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function runProductPageChecks({
  command, evaluate, until, screenshot, loginInBrowser, api, suffix, output, observe, intercept, staffEmail,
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
  const firstCategory = Number(sql(`SELECT id FROM categories WHERE code='PRODCAT-QA-${suffix}'`))
  sql(`INSERT INTO categories(code,name,status,created_at,updated_at)
    VALUES ('DETAILCAT-QA-${suffix}-PAGE','Danh mục phân trang QA','ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))`)
  const secondCategory = Number(sql(`SELECT id FROM categories WHERE code='DETAILCAT-QA-${suffix}-PAGE'`))
  assert.ok(firstCategory && secondCategory)
  const values = Array.from({ length: 24 }, (_, index) => {
    const category = index < 6 ? secondCategory : firstCategory
    return `('PROD-QA-${suffix}-P${index}','Sản phẩm QA ${index % 3}',${category},'Hộp',${index % 5},${index % 7},
      'ACTIVE','2026-02-01 00:00:00','2026-02-01 00:00:00')`
  })
  sql(`INSERT INTO products(code,name,category_id,unit,purchase_price,selling_price,status,created_at,updated_at)
    VALUES ${values.join(',')}`)
  const from = 'FROM products p JOIN categories c ON c.id=p.category_id'
  const scope = `p.status='ACTIVE' AND p.category_id=${secondCategory} AND
    (p.code LIKE '%QA%' ESCAPE '!' OR p.name LIKE '%QA%' ESCAPE '!')`
  const plans = {
    newest: sql(`EXPLAIN SELECT p.*,c.* ${from} ORDER BY p.created_at DESC,p.id DESC LIMIT 10`),
    staff: sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE p.status='ACTIVE' ORDER BY p.created_at DESC,p.id DESC LIMIT 10 OFFSET 10`),
    category: sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE p.category_id=${secondCategory} ORDER BY p.created_at DESC,p.id DESC LIMIT 5 OFFSET 5`),
    status: sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE p.status='INACTIVE' ORDER BY p.created_at DESC,p.id DESC LIMIT 5`),
    combined: sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE ${scope} ORDER BY p.selling_price,p.id DESC LIMIT 5 OFFSET 5`),
    name: sql(`EXPLAIN SELECT p.*,c.* ${from} ORDER BY p.name,p.id DESC LIMIT 10`),
    code: sql(`EXPLAIN SELECT p.*,c.* ${from} ORDER BY p.code,p.id DESC LIMIT 10`),
    purchasePrice: sql(`EXPLAIN SELECT p.*,c.* ${from} ORDER BY p.purchase_price,p.id DESC LIMIT 10`),
    sellingPrice: sql(`EXPLAIN SELECT p.*,c.* ${from} ORDER BY p.selling_price,p.id DESC LIMIT 10`),
    count: sql(`EXPLAIN SELECT COUNT(*) FROM products p WHERE ${scope}`),
    deepFixturePage: sql(`EXPLAIN SELECT p.*,c.* ${from} ORDER BY p.created_at DESC,p.id DESC LIMIT 5 OFFSET 25`),
  }
  await writeFile(output + '/mysql-explain.json', JSON.stringify(plans, null, 2))

  const list = api + '/products'
  const stats = list + '/statistics'
  const options = list + '/filter-options/categories'
  const input = "document.querySelector('input[aria-label=\"Tìm theo mã hoặc tên sản phẩm\"]')"
  const text = value => `document.body.innerText.includes(${JSON.stringify(value)})`
  const button = label => `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)})`
  const select = label => `document.querySelector('[aria-label="${label}"]')?.closest('.ant-select')`
  const category = select('Lọc theo danh mục')
  const status = select('Lọc theo trạng thái')
  const sort = select('Sắp xếp')
  const rows = "[...document.querySelectorAll('tbody tr[data-row-key]')]"
  const requests = []
  const canceled = new Set()
  const consoleErrors = { admin: [], staff: [] }
  let role = 'admin'
  await command('Runtime.enable')
  observe(message => {
    if (message.method === 'Network.requestWillBeSent') {
      const { url, method } = message.params.request
      requests.push({ url, method })
    }
    if (message.method === 'Network.loadingFailed' && message.params.canceled) canceled.add(message.params.requestId)
    if (message.method === 'Runtime.exceptionThrown' ||
        (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error', 'assert'].includes(message.params.type))) {
      consoleErrors[role].push(message.method)
    }
  })
  async function waitFor(predicate, label) {
    for (let index = 0; index < 100; index++) {
      if (predicate()) return
      await delay(100)
    }
    throw new Error('Timed out: ' + label)
  }
  async function click(element, label) {
    await until(element, label)
    await evaluate(`(${element}).click()`)
  }
  async function openSelect(selector) {
    await until(selector, 'select control')
    const combobox = `(${selector})?.querySelector('[role="combobox"]')`
    await until(combobox, 'select combobox')
    await evaluate(`{${combobox}.scrollIntoView({ block: 'nearest' }); ${combobox}.focus()}`)
    if (!await evaluate(`${combobox}.getAttribute('aria-expanded') === 'true'`)) {
      await command('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 })
      await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 })
    }
    await until(`${combobox}?.getAttribute('aria-expanded') === 'true'`, 'select expanded')
  }
  const visibleOption = label => `[...document.querySelectorAll('.ant-select-item-option')].find(option =>
      option.getClientRects().length && option.textContent.trim() === ${JSON.stringify(label)})`
  async function choose(selector, label) {
    await openSelect(selector)
    await click(visibleOption(label), label)
  }
  async function waitPage(start, end, total) {
    await until(text(`Hiển thị ${start}–${end} trên ${total} sản phẩm`), 'page summary')
    if (end > 0) await until(`${rows}[0]?.cells[0].innerText === '${start}'`, 'first visible row number')
  }
  async function page(number) {
    await click(`document.querySelector('.ant-pagination-item[title="${number}"] a')`, 'page ' + number)
  }
  async function reload() {
    await evaluate('window.stockflowQaReload = true')
    await command('Page.reload')
    await until(`!window.stockflowQaReload && ${input}`, 'product page reloaded')
  }
  function hold(predicate, held, patterns) {
    intercept(event => {
      if (event.request.method === 'GET' && predicate(event.request.url)) held.push(event)
      else void command('Fetch.continueResponse', { requestId: event.requestId })
    })
    return command('Fetch.enable', { patterns: patterns.map(urlPattern => ({ urlPattern, requestStage: 'Response' })) })
  }
  async function release() {
    await command('Fetch.disable')
    intercept(undefined)
  }
  async function fill(field, value) {
    await evaluate(`{const control = document.getElementById('${field}'); control.focus(); control.select()}`)
    await command('Input.insertText', { text: value })
  }
  function dialogButton(label) {
    return button(label).replace("querySelectorAll('button')", "querySelectorAll('[role=dialog] button')")
  }
  async function fillCreate(code) {
    await click(button('Thêm sản phẩm'), 'open create')
    await until("document.querySelector('[role=dialog] #code')", 'create form loaded')
    await fill('code', code)
    await fill('name', 'Sản phẩm mới qua phân trang')
    await fill('unit', 'Hộp')
    await fill('purchasePrice', '10')
    await fill('sellingPrice', '20')
    await fill('categoryId', 'Danh mục phân trang QA')
    await click("[...document.querySelectorAll('.ant-select-item-option')].find(item => item.getClientRects().length && item.textContent.includes('Danh mục phân trang QA'))",
      'choose active form category')
  }

  await reload()
  await waitPage(1, 10, 27)
  const beforeNavigation = requests.filter(request => [stats, options].includes(request.url)).length
  await screenshot('admin-first-page')
  await page(2)
  await waitPage(11, 20, 27)
  assert.equal(await evaluate('new URLSearchParams(location.search).get("page")'), '1')
  await screenshot('admin-second-page')
  await page(1)
  await waitPage(1, 10, 27)
  const heldPage = []
  await hold(url => new URL(url).searchParams.get('page') === '1', heldPage, [list + '?*'])
  await page(2)
  await waitFor(() => heldPage.length, 'page two response held')
  await page(3)
  await waitPage(21, 27, 27)
  await waitFor(() => canceled.has(heldPage[0].networkId), 'page two request canceled')
  await release()
  await choose(sort, 'Giá bán tăng dần')
  await waitPage(1, 10, 27)
  assert.equal(await evaluate('new URLSearchParams(location.search).get("sort")'), 'sellingPrice,asc')
  await screenshot('admin-selling-price-asc')
  await choose(sort, 'Tên sản phẩm A–Z')
  await waitPage(1, 10, 27)
  await screenshot('admin-name-asc')
  assert.equal(requests.filter(request => [stats, options].includes(request.url)).length, beforeNavigation)
  await choose("document.querySelector('.ant-pagination-options .ant-select')", '20 / trang')
  await waitPage(1, 20, 27)
  await screenshot('admin-size-20')
  await reload()
  await waitPage(1, 20, 27)
  await evaluate('history.back()')
  await waitPage(1, 10, 27)
  await evaluate('history.forward()')
  await waitPage(1, 20, 27)
  await click(button('Đặt lại'), 'reset keeps size')
  await until("location.search === '?size=20'", 'reset query preserves size only')
  await waitPage(1, 20, 27)
  assert.equal(await evaluate('location.search'), '?size=20')
  await choose("document.querySelector('.ant-pagination-options .ant-select')", '5 / trang')
  await waitPage(1, 5, 27)

  // POST returns to page zero. PUT keeps a valid page even when the row is updated.
  await choose(category, 'Danh mục phân trang QA')
  await waitPage(1, 5, 6)
  await page(2)
  await waitPage(6, 6, 6)
  const createdCode = 'PROD-QA-' + suffix + '-NEW'
  await fillCreate(createdCode)
  await click(dialogButton('Thêm sản phẩm'), 'create under pagination')
  await until(text('Thêm sản phẩm thành công.'), 'POST succeeds')
  await waitPage(1, 5, 7)
  assert.equal(await evaluate('new URLSearchParams(location.search).get("page")'), null)
  await page(2)
  await waitPage(6, 7, 7)
  await click(`${rows}[0]?.querySelector('button[aria-label="Chỉnh sửa sản phẩm"]')`, 'edit page two')
  await until("document.querySelector('[role=dialog] #name')", 'edit form ready')
  await fill('name', 'Sản phẩm QA đã sửa')
  await click(dialogButton('Lưu thay đổi'), 'save edit on page two')
  await until(text('Cập nhật sản phẩm thành công.'), 'PUT succeeds')
  await waitPage(6, 7, 7)
  assert.equal(await evaluate('new URLSearchParams(location.search).get("page")'), '1')
  const uncertainCode = 'PROD-QA-' + suffix + '-LOST'
  await fillCreate(uncertainCode)
  const posts = () => requests.filter(request => request.method === 'POST' && request.url === list).length
  const beforePost = posts()
  let committed
  intercept(event => {
    if (event.request.method === 'POST' && event.responseStatusCode === 201) committed = event.requestId
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: list, requestStage: 'Response' }] })
  await click(dialogButton('Thêm sản phẩm'), 'create with lost response')
  await waitFor(() => committed, 'POST committed before losing response')
  await command('Fetch.failRequest', { requestId: committed, errorReason: 'ConnectionReset' })
  await release()
  await until(text('Chưa xác nhận được kết quả tạo sản phẩm.'), 'POST ambiguity shown')
  await click(dialogButton('Kiểm tra danh sách'), 'resolve by exact code')
  await until(text('Danh sách đã có mã sản phẩm này.'), 'exact lookup confirmed POST')
  assert.equal(posts(), beforePost + 1)
  assert.ok(requests.some(request => request.method === 'GET' && request.url.startsWith(list + '/code-exists?')))
  await click(dialogButton('Hủy'), 'close after exact-code lookup')
  sql(`DELETE FROM products WHERE code IN ('${createdCode}','${uncertainCode}')`)
  await click(button('Đặt lại'), 'reset after mutation checks')
  await waitPage(1, 5, 27)

  // REG-T26-01: hold the first category response while the second category resolves.
  const heldCategory = []
  await hold(url => new URL(url).searchParams.get('categoryId') === String(firstCategory), heldCategory, [list + '?*'])
  await choose(category, 'Đồ uống QA (Ngừng sử dụng)')
  await waitFor(() => heldCategory.length, 'first category request held')
  await choose(category, 'Danh mục phân trang QA')
  await waitPage(1, 5, 6)
  await waitFor(() => canceled.has(heldCategory[0].networkId), 'old category canceled')
  assert.equal(await evaluate('new URLSearchParams(location.search).get("categoryId")'), String(secondCategory))
  await screenshot('reg-t26-01-rapid-category')
  await release()

  // REG-T26-02: isolate ACTIVE and INACTIVE responses.
  const heldStatus = []
  await hold(url => new URL(url).searchParams.get('status') === 'ACTIVE', heldStatus, [list + '?*'])
  await choose(status, 'Đang kinh doanh')
  await waitFor(() => heldStatus.length, 'ACTIVE response held')
  await choose(status, 'Ngừng kinh doanh')
  await waitPage(0, 0, 0)
  await waitFor(() => canceled.has(heldStatus[0].networkId), 'ACTIVE request canceled')
  await screenshot('reg-t26-02-rapid-status')
  await release()

  // REG-T26-03: commit the input and a new Select in the same debounce window.
  await openSelect(status)
  await until(visibleOption('Đang kinh doanh'), 'ACTIVE option visible before typing')
  const requestStart = requests.length
  const timing = await command('Runtime.evaluate', {
    expression: `(async () => {
      const field = ${input}
      const option = ${visibleOption('Đang kinh doanh')}
      const start = performance.now()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'QA')
      field.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise(resolve => requestAnimationFrame(resolve))
      option.click()
      return performance.now() - start
    })()`,
    awaitPromise: true, returnByValue: true,
  })
  assert.ok(timing.result.value < 350, 'Select changed inside debounce')
  await waitPage(1, 5, 6)
  await delay(420)
  const finalRequests = requests.slice(requestStart).filter(request => request.method === 'GET' && request.url.startsWith(list + '?'))
  assert.equal(finalRequests.length, 1, JSON.stringify(finalRequests.map(request => new URL(request.url).search)))
  const finalQuery = new URL(finalRequests[0].url).searchParams
  assert.equal(finalQuery.get('keyword'), 'QA')
  assert.equal(finalQuery.get('status'), 'ACTIVE')
  assert.equal(finalQuery.get('categoryId'), String(secondCategory))
  assert.equal(finalQuery.has('page'), false)
  await screenshot('reg-t26-03-select-during-debounce')
  await choose(sort, 'Giá bán tăng dần')
  await waitPage(1, 5, 6)
  await screenshot('admin-combined-query')

  await page(2)
  await waitPage(6, 6, 6)
  await click(`${rows}[0]?.querySelector('button[aria-label="Ngừng kinh doanh"]')`, 'deactivate last row')
  await click(button('Ngừng kinh doanh'), 'confirm last-row PATCH')
  await waitPage(1, 5, 5)
  assert.equal(await evaluate('new URLSearchParams(location.search).get("page")'), null)
  assert.equal(await evaluate('new URLSearchParams(location.search).get("size")'), '5')
  assert.equal(await evaluate('new URLSearchParams(location.search).get("keyword")'), 'QA')
  assert.equal(requests.filter(request => request.method === 'PATCH' && request.url.endsWith('/status')).length, 1)
  await screenshot('admin-page-recovery')

  // REG-T26-04/05: hold independent ADMIN responses across logout.
  const heldAdmin = []
  await hold(url => [stats, options].includes(url), heldAdmin, [stats, options])
  await reload()
  await waitFor(() => heldAdmin.length === 2, 'ADMIN stats and options held')
  await click("document.querySelector('.dashboard-logout')", 'logout')
  await click(dialogButton('Đăng xuất'), 'confirm logout')
  await until("location.pathname === '/login'", 'logout reached login')
  await waitFor(() => heldAdmin.every(event => canceled.has(event.networkId)), 'old ADMIN reads canceled')
  await release()
  role = 'staff'
  await loginInBrowser(staffEmail, 'staff', false)
  await click("[...document.querySelectorAll('.dashboard-sidebar .ant-menu-item')].find(item => item.innerText.trim() === 'Sản phẩm')",
    'STAFF products')
  await waitPage(1, 10, 25)
  await until(text('Đang kinh doanh: 25'), 'STAFF active count')
  assert.equal(await evaluate(text('Ngừng kinh doanh:')), false)
  await choose(category, 'Đồ uống QA')
  await waitPage(1, 10, 20)
  assert.equal(await evaluate(text('Đồ uống QA (Ngừng sử dụng)')), false)
  await page(2)
  await waitPage(11, 20, 20)
  await screenshot('staff-pagination')
  assert.deepEqual(consoleErrors, { admin: [], staff: [] })
  await writeFile(output + '/task27-evidence.json', JSON.stringify({
    result: 'PASS', consoleErrors, regressions: ['REG-T26-01', 'REG-T26-02', 'REG-T26-03', 'REG-T26-04', 'REG-T26-05'],
  }, null, 2))
  console.log('PASS: product pagination, recovery and REG-T26-01 through REG-T26-05')
}
