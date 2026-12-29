import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'

export async function runProductListChecks({ command, evaluate, until, screenshot, loginInBrowser,
  api, frontend, email, staffEmail, code, output, observe, intercept }) {
  const suffix = /^STATUS-QA-([a-f0-9]{12})$/.exec(code)?.[1]
  assert.ok(suffix)
  assert.equal(process.env.DB_USERNAME, 'stockflow_test')
  assert.ok(/^jdbc:mysql:\/\/(?:localhost|127\.0\.0\.1):3306\/stockflow_mini_test(?:\?|$)/.test(process.env.DB_URL ?? ''))
  const endpoint = api + '/products'
  const events = []
  let createRequests = 0
  const testCreate = process.env.STOCKFLOW_QA_PRODUCT_CREATE === '1'
  const testDetail = process.env.STOCKFLOW_QA_PRODUCT_DETAIL === '1'
  const testUpdate = process.env.STOCKFLOW_QA_PRODUCT_UPDATE === '1'
  const testStatus = process.env.STOCKFLOW_QA_PRODUCT_STATUS === '1'
  const unexpected = []
  let heldNetworkId
  let canceledOnLogout = false
  await command('Runtime.enable')
  await command('Log.enable')
  observe(message => {
    if (message.method === 'Runtime.exceptionThrown'
      || (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error', 'assert'].includes(message.params.type))
      || (message.method === 'Log.entryAdded' && message.params.entry.source !== 'network'
        && ['warning', 'error'].includes(message.params.entry.level))) unexpected.push(message.method)
    if (message.method === 'Network.responseReceived' && message.params.response.url === endpoint) {
      events.push(message.params.response.status)
    }
    if (message.method === 'Network.requestWillBeSent'
        && message.params.request.url === endpoint && message.params.request.method === 'POST') createRequests++
    if (heldNetworkId && message.method === 'Network.loadingFailed' && message.params.requestId === heldNetworkId) {
      canceledOnLogout = Boolean(message.params.canceled)
    }
  })
  const rows = "document.querySelectorAll('tbody tr[data-row-key]')"
  async function clickMenu(label) {
    const item = `[...document.querySelectorAll('.dashboard-sidebar .ant-menu-item')].find(item => item.innerText.trim() === ${JSON.stringify(label)})`
    await until(item, 'sidebar item ' + label)
    await evaluate(item + '.click()')
  }
  const contains = text => `document.body.innerText.includes(${JSON.stringify(text)})`
  const waitRows = count => until(`${rows}.length === ${count}`, count + ' product rows')

  await loginInBrowser(email, 'admin')
  await clickMenu('Sản phẩm')
  await until("location.pathname === '/admin/products'", 'admin products route')
  await until(contains('Chưa có sản phẩm'), 'empty products')
  await screenshot('products-empty')

  const sql = spawnSync('C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe',
    ['--protocol=TCP', '-h', '127.0.0.1', '-P', '3306', '-u', 'stockflow_test', '-D', 'stockflow_mini_test', '--default-character-set=utf8mb4'],
    { input: `
      INSERT INTO categories(code,name,status,created_at,updated_at)
        VALUES ('PRODCAT-QA-${suffix}','Đồ uống QA','INACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
      SET @category_id=LAST_INSERT_ID();
      INSERT INTO products(code,name,category_id,unit,purchase_price,selling_price,status,created_at,updated_at)
        VALUES ('PROD-QA-${suffix}-1','Nước uống tiếng Việt có tên dài dùng để kiểm tra bảng sản phẩm',@category_id,'Chai',1234.50,3456.75,'ACTIVE','2026-01-01',UTC_TIMESTAMP(6)),
               ('PROD-QA-${suffix}-2','Sản phẩm đã ngừng kinh doanh',@category_id,'Hộp',20.00,10.50,'INACTIVE','2026-01-01',UTC_TIMESTAMP(6)),
               ('PROD-QA-${suffix}-3','Nước khoáng',@category_id,'Chai',1000,2000,'ACTIVE','2026-01-02',UTC_TIMESTAMP(6));
    `, encoding: 'utf8' })
  assert.equal(sql.status, 0, 'product fixture SQL')
  const testSearch = process.env.STOCKFLOW_QA_PRODUCT_SEARCH === '1'
  const testFilter = process.env.STOCKFLOW_QA_PRODUCT_FILTER === '1'
  const testPage = process.env.STOCKFLOW_QA_PRODUCT_PAGE === '1'
  const testMinimum = process.env.STOCKFLOW_QA_MINIMUM_STOCK === '1'
  const testMetrics = process.env.STOCKFLOW_QA_PHASE3_METRICS === '1'
  if (testCreate || testDetail || testUpdate || testStatus || testSearch || testFilter || testPage || testMinimum || testMetrics) {
    await evaluate('window.stockflowQaBeforeReload = true')
    await command('Page.reload')
    await until("!window.stockflowQaBeforeReload && document.readyState !== 'loading'", 'new product document')
  } else {
    let paused
    intercept(params => {
      if (params.request.method === 'GET' && params.request.url.split('?')[0] === endpoint) paused = params.requestId
      else void command('Fetch.continueResponse', { requestId: params.requestId })
    })
    await command('Fetch.enable', { patterns: [{ urlPattern: endpoint + '*', requestStage: 'Response' }] })
    await evaluate('window.stockflowQaBeforeReload = true')
    await command('Page.reload')
    await until("!window.stockflowQaBeforeReload && document.querySelector('[aria-label=\"Đang tải sản phẩm\"]')",
      'fresh Product loading state')
    for (let i = 0; !paused && i < 60; i++) await new Promise(resolve => setTimeout(resolve, 100))
    assert.ok(paused)
    await command('Fetch.failRequest', { requestId: paused, errorReason: 'ConnectionRefused' })
    await command('Fetch.disable')
    intercept(undefined)
    await until(contains('Không thể tải danh sách sản phẩm.'), 'failed request')
    await screenshot('products-error')
    await evaluate("[...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Thử lại').click()")
  }
  await waitRows(3)
  await until(contains('Tổng sản phẩm: 3'), 'admin total')
  assert.ok(await evaluate(contains('Đồ uống QA')))
  assert.ok(await evaluate(contains('Ngừng kinh doanh: 1')))
  const amount = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 }).format(1234.50)
  assert.ok(await evaluate(contains(amount)))
  await screenshot('products-admin')
  if (testMetrics) {
    const { runPhase3Metrics } = await import('./phase3-metrics.mjs')
    await runPhase3Metrics({ api, email, staffEmail, suffix, output })
    const { runPhase3SessionChecks } = await import('./phase3-session-browser.mjs')
    await runPhase3SessionChecks({ command, evaluate, until, screenshot, loginInBrowser, api, email, staffEmail,
      suffix, output, observe, intercept })
    return
  }
  if (testMinimum) {
    const { runMinimumStockChecks } = await import('./product-minimum-stock-browser.mjs')
    await runMinimumStockChecks({ command, evaluate, until, screenshot, loginInBrowser, api,
      suffix, output, observe, intercept, staffEmail })
    return
  }
  if (testPage) {
    const { runProductPageChecks } = await import('./product-page-browser.mjs')
    await runProductPageChecks({ command, evaluate, until, screenshot, loginInBrowser, api,
      suffix, output, observe, intercept, staffEmail })
    return
  }
  if (testFilter) {
    const { runProductFilterChecks } = await import('./product-filter-browser.mjs')
    await runProductFilterChecks({ command, evaluate, until, screenshot, loginInBrowser, api, email, staffEmail,
      suffix, output, observe, intercept })
    return
  }
  if (testSearch) {
    const { runProductSearchChecks } = await import('./product-search-browser.mjs')
    await runProductSearchChecks({ command, evaluate, until, screenshot, loginInBrowser, api, frontend,
      email, staffEmail, suffix, output, observe, intercept })
    return
  }
  if (testStatus) {
    const { runProductStatusChecks } = await import('./product-status-browser.mjs')
    await runProductStatusChecks({ command, evaluate, until, screenshot, loginInBrowser, api, staffEmail,
      suffix, output, observe, intercept })
    return
  }
  if (testUpdate) {
    const { runProductUpdateChecks } = await import('./product-update-browser.mjs')
    await runProductUpdateChecks({ command, evaluate, until, screenshot, loginInBrowser, api, staffEmail,
      suffix, output, observe, intercept })
    return
  }
  if (testDetail) {
    const { runProductDetailChecks } = await import('./product-detail-browser.mjs')
    await runProductDetailChecks({ command, evaluate, until, screenshot, loginInBrowser, api, frontend,
      staffEmail, suffix, output, observe, intercept })
    return
  }
  if (testCreate) {
    const createButton = "[...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Thêm sản phẩm')"
    const modalButton = label => `[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent.trim() === '${label}')`
    const openCreate = async () => {
      await until(createButton, 'admin create button')
      await evaluate(createButton + '.click()')
      await until("document.querySelector('[role=dialog] #code')", 'product form')
    }
    async function fill(id, value) {
      const input = `document.querySelector('[role=dialog] #${id}')`
      await until(`${input}?.getClientRects().length`, 'visible input ' + id)
      await evaluate(`{ const control = ${input}; control.focus(); control.select() }`)
      await command('Input.insertText', { text: value })
      await until(`${input}?.value === ${JSON.stringify(value)}`, 'filled input ' + id)
    }
    const createdCode = 'prod-qa-' + suffix + '-4'
    const fillDraft = async (draftCode = createdCode) => {
      await fill('code', draftCode)
      await fill('name', 'Sản phẩm thêm từ Edge')
      await fill('unit', 'Chai')
      await fill('purchasePrice', '12345.67')
      await fill('sellingPrice', '0')
      await fill('categoryId', 'Danh mục kiểm thử')
      const option = "[...document.querySelectorAll('.ant-select-item-option')].find(option => option.getClientRects().length && option.textContent.includes('Danh mục kiểm thử'))"
      await until(option, 'active category option from API')
      await evaluate(option + '.click()')
      await until(modalButton('Thêm sản phẩm') + '?.disabled === false', 'creation form can submit')
    }
    await openCreate()
    await screenshot('products-create-modal')
    await evaluate(modalButton('Hủy') + '.click()')
    await until("!document.querySelector('[role=dialog]')", 'cancel closes creation modal')
    await waitRows(3)
    await openCreate()
    await fillDraft()
    await evaluate(`{ const button = ${modalButton('Thêm sản phẩm')}; button.click(); button.click() }`)
    try {
      await until(contains('Thêm sản phẩm thành công.'), 'product creation succeeded')
    } catch (error) {
      await screenshot('products-create-submit-failure')
      console.log('Product POST count:', createRequests)
      console.log('Invalid form fields:', await evaluate("[...document.querySelectorAll('[role=dialog] .ant-form-item-has-error label')].map(label => label.textContent)"))
      throw error
    }
    assert.equal(createRequests, 1)
    await waitRows(4)
    assert.ok(await evaluate(contains('Sản phẩm thêm từ Edge')))
    await screenshot('products-create-success')
    await openCreate()
    await fillDraft()
    await evaluate(modalButton('Thêm sản phẩm') + '.click()')
    await until(contains('Mã sản phẩm đã tồn tại.'), 'duplicate error at code field')
    assert.equal(await evaluate("document.getElementById('name').value"), 'Sản phẩm thêm từ Edge')
    await evaluate(modalButton('Hủy') + '.click()')
    await until("!document.querySelector('[role=dialog]')", 'error form closed')

    await openCreate()
    await fillDraft('prod-qa-' + suffix + '-5')
    let committedResponse
    intercept(params => {
      if (params.request.method === 'POST' && params.responseStatusCode === 201) committedResponse = params.requestId
      else void command('Fetch.continueResponse', { requestId: params.requestId })
    })
    await command('Fetch.enable', { patterns: [{ urlPattern: endpoint, requestStage: 'Response' }] })
    await evaluate(modalButton('Thêm sản phẩm') + '.click()')
    for (let i = 0; !committedResponse && i < 60; i++) await new Promise(resolve => setTimeout(resolve, 100))
    assert.ok(committedResponse, 'server committed before response loss')
    await command('Fetch.failRequest', { requestId: committedResponse, errorReason: 'ConnectionReset' })
    await until(contains('Chưa xác nhận được kết quả tạo sản phẩm.'), 'ambiguous POST warning')
    await command('Fetch.disable')
    intercept(undefined)
    await evaluate(modalButton('Kiểm tra danh sách') + '.click()')
    await until(contains('Danh sách đã có mã sản phẩm này.'), 'GET confirmed earlier commit')
    assert.equal(createRequests, 3)
    await evaluate(modalButton('Hủy') + '.click()')
    await until("!document.querySelector('[role=dialog]')", 'ambiguity form closed')
  }
  await evaluate('window.stockflowQaBeforeReload = true')
  await command('Page.reload')
  await until("!window.stockflowQaBeforeReload && document.readyState !== 'loading'", 'new document after reload')
  await waitRows(testCreate ? 5 : 3)
  await clickMenu('Danh mục')
  await until("location.pathname === '/admin/categories'", 'category sidebar regression')
  await evaluate('history.back()')
  await until("location.pathname === '/admin/products'", 'browser Back')
  await waitRows(testCreate ? 5 : 3)
  await evaluate('history.forward()')
  await until("location.pathname === '/admin/categories'", 'browser Forward')
  if (!testCreate) {
    intercept(params => {
      if (params.request.method === 'GET') heldNetworkId = params.networkId
      else void command('Fetch.continueResponse', { requestId: params.requestId })
    })
    await command('Fetch.enable', { patterns: [{ urlPattern: endpoint, requestStage: 'Response' }] })
    await clickMenu('Sản phẩm')
    for (let i = 0; !heldNetworkId && i < 60; i++) await new Promise(resolve => setTimeout(resolve, 100))
    assert.ok(heldNetworkId, 'held product response during logout')
  }
  await evaluate("document.querySelector('.dashboard-logout').click()")
  await until("document.querySelector('[role=dialog]')", 'logout confirmation')
  await evaluate("[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent.trim() === 'Đăng xuất').click()")
  await until("location.pathname === '/login'", 'admin logout')
  if (!testCreate) {
    for (let i = 0; !canceledOnLogout && i < 30; i++) await new Promise(resolve => setTimeout(resolve, 100))
    assert.ok(canceledOnLogout, 'logout canceled held product GET')
    await command('Fetch.disable')
    intercept(undefined)
  }
  await loginInBrowser(staffEmail, 'staff', false)
  await clickMenu('Sản phẩm')
  await until("location.pathname === '/staff/products'", 'staff products route')
  await waitRows(testCreate ? 4 : 2)
  assert.ok(await evaluate(contains(testCreate ? 'Đang kinh doanh: 4' : 'Đang kinh doanh: 2')))
  if (testCreate) {
    assert.ok(await evaluate(contains('Sản phẩm thêm từ Edge')))
    assert.equal(await evaluate(contains('Thêm sản phẩm')), false)
  }
  assert.equal(await evaluate(contains('Sản phẩm đã ngừng kinh doanh')), false)
  assert.equal(await evaluate(contains('Tổng sản phẩm:')), false)
  await screenshot('products-staff')
  await command('Page.navigate', { url: frontend + '/admin/products' })
  await until("location.pathname === '/staff/dashboard'", 'staff blocked from admin route')
  const staffToken = await evaluate("sessionStorage.getItem('stockflow.accessToken')")
  assert.equal((await fetch(api + '/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + staffToken } })).status, 200)
  await command('Page.navigate', { url: frontend + '/staff/products' })
  await until("location.pathname === '/login'", 'revoked session redirected to login')
  assert.ok(events.includes(200))
  await writeFile(output + '/product-browser-evidence.json', JSON.stringify({ productHttpStatuses: events, createRequests, unexpected }, null, 2))
  assert.deepEqual(unexpected, [])
  console.log(testCreate
    ? 'PASS: Product creation Edge, role separation, duplicate prevention, ambiguous POST, VND, navigation, revocation and console'
    : 'PASS: Product Edge ADMIN/STAFF, empty/loading/error and retry, VND, navigation, logout race, revocation, role guard and console')
}
