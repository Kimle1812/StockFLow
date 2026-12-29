import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

export async function runProductUpdateChecks({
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
  const productCode = ('PROD-QA-' + suffix + '-2').toUpperCase()
  const id = Number(sql(`SELECT id FROM products WHERE code='${productCode}';`))
  const target = Number(sql(`SELECT id FROM categories WHERE code='STATUS-QA-${suffix}';`))
  assert.ok(id > 0 && target > 0)
  const products = api + '/products'
  const endpoint = products + '/' + id
  const token = await evaluate("sessionStorage.getItem('stockflow.accessToken')")
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  const requests = []
  const statuses = []
  const consoleErrors = []
  observe(message => {
    if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request)
    if (message.method === 'Network.responseReceived' && message.params.response.url === endpoint) {
      statuses.push(message.params.response.status)
    }
    if (message.method === 'Runtime.exceptionThrown'
      || (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error', 'assert'].includes(message.params.type))) {
      consoleErrors.push(message.method)
    }
  })
  const contains = text => `document.body.innerText.includes(${JSON.stringify(text)})`
  const button = text => `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === '${text}')`
  const edit = `document.querySelector('tr[data-row-key="${id}"] button[aria-label="Chỉnh sửa sản phẩm"]')`
  const puts = () => requests.filter(request => request.method === 'PUT' && request.url === endpoint)
  async function openEdit() {
    await until(edit, 'admin edit action')
    await evaluate(edit + '.click()')
    await until("document.querySelector('[role=dialog] #name')", 'fresh edit form')
  }
  async function fill(field, value) {
    await evaluate(`document.getElementById('${field}').focus(); document.getElementById('${field}').select()`)
    await command('Input.insertText', { text: value })
    await until(`document.getElementById('${field}').value === ${JSON.stringify(value)}`, 'input updated: ' + field)
  }
  async function selectTarget() {
    await fill('categoryId', 'Danh mục kiểm thử')
    const option = "[...document.querySelectorAll('.ant-select-item-option')].find(item => item.textContent.includes('Danh mục kiểm thử'))"
    await until(option, 'ACTIVE target option')
    await evaluate(option + '.click()')
  }

  sql(`UPDATE products SET name='Tên vừa đổi trong MySQL' WHERE id=${id};`)
  await openEdit()
  assert.equal(await evaluate("document.getElementById('name').value"), 'Tên vừa đổi trong MySQL')
  assert.equal(await evaluate("document.getElementById('code').readOnly"), true)
  assert.ok(await evaluate(contains('Đồ uống QA (Ngừng sử dụng)')))
  assert.ok(await evaluate(button('Lưu thay đổi') + '.disabled'))
  await screenshot('product-edit-inactive-category')
  await fill('name', 'Bản nháp sẽ bỏ')
  await until('!' + button('Lưu thay đổi') + '.disabled', 'dirty form enables save')
  await evaluate(button('Hủy') + '.click()')
  await until(button('Bỏ thay đổi'), 'confirm discard')
  await evaluate(button('Bỏ thay đổi') + '.click()')
  await until("!document.querySelector('[role=dialog]')", 'discarded edit')
  assert.equal(puts().length, 0)

  await openEdit()
  await fill('name', 'Sản phẩm đã sửa qua Edge')
  await fill('purchasePrice', '123.45')
  intercept(event => {
    const fail = event.request.method === 'GET' && event.request.url === products
    void command(fail ? 'Fetch.failRequest' : 'Fetch.continueRequest',
      fail ? { requestId: event.requestId, errorReason: 'ConnectionRefused' } : { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: products }] })
  await evaluate(`{ const save = ${button('Lưu thay đổi')}; save.click(); save.click() }`)
  await until(contains('Cập nhật sản phẩm thành công.'), 'PUT acknowledged')
  await until(contains('Không thể tải danh sách sản phẩm.'), 'refresh GET failed')
  await command('Fetch.disable')
  intercept(undefined)
  await evaluate(button('Thử lại') + '.click()')
  await until(contains('Sản phẩm đã sửa qua Edge'), 'refresh retry rendered edit')
  assert.equal(puts().length, 1)
  const payload = JSON.parse(puts()[0].postData)
  assert.equal(payload.purchasePrice, '123.45')
  assert.equal(Object.hasOwn(payload, 'code'), false)
  assert.equal(Object.hasOwn(payload, 'status'), false)
  assert.equal(sql(`SELECT status FROM products WHERE id=${id};`), 'INACTIVE')
  await screenshot('product-edit-success')
  await evaluate(`document.querySelector('tr[data-row-key="${id}"] button[aria-label="Xem chi tiết"]').click()`)
  await until("document.querySelector('[role=dialog] h4')?.textContent === 'Sản phẩm đã sửa qua Edge'", 'detail shows saved name')
  await evaluate(button('Đóng') + '.click()')
  await until("!document.querySelector('[role=dialog]')", 'updated detail closed')

  await openEdit()
  await selectTarget()
  await fill('description', 'Mô tả giữ lại khi danh mục thay đổi')
  const transition = async status => fetch(api + '/categories/' + target + '/status', {
    method: 'PATCH', headers, body: JSON.stringify({ status }),
  })
  assert.equal((await transition('INACTIVE')).status, 200)
  await evaluate(button('Lưu thay đổi') + '.click()')
  await until(contains('Danh mục này không còn được sử dụng.'), 'inactive target rejected')
  assert.equal(await evaluate("document.getElementById('description').value"), 'Mô tả giữ lại khi danh mục thay đổi')
  assert.equal(sql(`SELECT COUNT(*) FROM products WHERE id=${id} AND category_id=${target};`), '0')
  await evaluate(button('Hủy') + '.click()')
  await until(button('Bỏ thay đổi'), 'discard failed draft')
  await evaluate(button('Bỏ thay đổi') + '.click()')
  await until("!document.querySelector('[role=dialog]')", 'failed form closed')

  assert.equal(sql("SELECT COUNT(*) FROM categories WHERE status='ACTIVE';"), '0')
  await openEdit()
  assert.ok(await evaluate(contains('Đồ uống QA (Ngừng sử dụng)')))
  await fill('description', 'Giữ nguyên danh mục khi không có danh mục đang sử dụng')
  await evaluate(button('Lưu thay đổi') + '.click()')
  await until(contains('Cập nhật sản phẩm thành công.'), 'same inactive category works without active choices')
  assert.equal(puts().length, 3)
  assert.equal((await transition('ACTIVE')).status, 200)

  await openEdit()
  await selectTarget()
  let committed
  intercept(event => {
    if (event.request.method === 'PUT' && event.responseStatusCode === 200) committed = event.requestId
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: endpoint, requestStage: 'Response' }] })
  await evaluate(button('Lưu thay đổi') + '.click()')
  for (let index = 0; !committed && index < 60; index++) await delay(100)
  assert.ok(committed, 'PUT committed before response loss')
  await command('Fetch.failRequest', { requestId: committed, errorReason: 'ConnectionReset' })
  await until(contains('Chưa xác nhận được kết quả cập nhật.'), 'ambiguous PUT warning')
  await command('Fetch.disable')
  intercept(undefined)
  await evaluate(button('Kiểm tra sản phẩm') + '.click()')
  await until(contains('Dữ liệu hiện tại khớp'), 'GET confirmed committed update')
  assert.equal(puts().length, 4)
  assert.equal(sql(`SELECT COUNT(*) FROM products WHERE id=${id} AND category_id=${target} AND status='INACTIVE';`), '1')
  await evaluate(button('Hủy') + '.click()')
  await until(button('Bỏ thay đổi'), 'discard confirmation after checking')
  await evaluate(button('Bỏ thay đổi') + '.click()')
  await until("!document.querySelector('[role=dialog]')", 'edit modal closed')

  await openEdit()
  await fill('name', 'Cập nhật trước khi đăng xuất')
  committed = undefined
  intercept(event => {
    if (event.request.method === 'PUT' && event.responseStatusCode === 200) committed = event.requestId
    else void command('Fetch.continueResponse', { requestId: event.requestId })
  })
  await command('Fetch.enable', { patterns: [{ urlPattern: endpoint, requestStage: 'Response' }] })
  await evaluate(button('Lưu thay đổi') + '.click()')
  for (let index = 0; !committed && index < 60; index++) await delay(100)
  assert.ok(committed, 'PUT response held after commit')
  await evaluate("document.querySelector('.dashboard-logout').click()")
  const logout = "[...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent.trim() === 'Đăng xuất')"
  await until(logout, 'logout confirmation')
  await evaluate(logout + '.click()')
  await until("location.pathname === '/login'", 'admin logout')
  await loginInBrowser(staffEmail, 'staff', false)
  await command('Fetch.continueResponse', { requestId: committed })
  await command('Fetch.disable')
  intercept(undefined)
  assert.equal(await evaluate(contains('Cập nhật sản phẩm thành công.')), false)
  assert.equal(sql(`SELECT name FROM products WHERE id=${id};`), 'Cập nhật trước khi đăng xuất')
  assert.equal(puts().length, 5)
  const nav = "[...document.querySelectorAll('.dashboard-sidebar .ant-menu-item')].find(item => item.innerText.trim() === 'Sản phẩm')"
  await until(nav, 'STAFF sidebar')
  await evaluate(nav + '.click()')
  await until("document.querySelector('tbody button[aria-label=\"Xem chi tiết\"]')", 'staff allowed detail')
  assert.equal(await evaluate("document.querySelectorAll('tbody button[aria-label=\"Chỉnh sửa sản phẩm\"]').length"), 0)
  assert.ok(statuses.includes(409))
  assert.deepEqual(consoleErrors, [])
  await writeFile(output + '/task23-evidence.json', JSON.stringify({ statuses, putRequests: puts().length, consoleErrors }, null, 2))
  console.log('PASS: fresh edit, immutable fields, inactive category, PUT once, GET retry, stale category, ambiguous PUT, logout race and STAFF visibility')
}
