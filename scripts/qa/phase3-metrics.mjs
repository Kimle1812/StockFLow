import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'

export async function runPhase3Metrics({ api, email, staffEmail, suffix, output }) {
  assert.equal(api, 'http://127.0.0.1:20611/api/v1')
  assert.match(suffix, /^[0-9a-f]{12}$/)
  assert.equal(process.env.DB_USERNAME, 'stockflow_test')
  assert.match(process.env.DB_URL, /^jdbc:mysql:\/\/(localhost|127\.0\.0\.1):3306\/stockflow_mini_test(?:\?|$)/)
  function sql(statement) {
    const result = spawnSync('C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe',
      ['--protocol=TCP', '-h', '127.0.0.1', '-P', '3306', '-u', 'stockflow_test', '-D',
        'stockflow_mini_test', '--default-character-set=utf8mb4', '-N', '-B'], { input: statement, encoding: 'utf8' })
    assert.equal(result.status, 0, 'StockFlow Test SQL')
    return result.stdout.trim()
  }
  async function login(account) {
    const response = await fetch(api + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: account, password: process.env.ADMIN_BOOTSTRAP_PASSWORD }),
    })
    assert.equal(response.status, 200)
    return (await response.json()).accessToken
  }
  const admin = await login(email)
  const staff = await login(staffEmail)
  const [category, inactiveCategory] = sql(`SELECT id FROM categories
    WHERE code IN ('STATUS-QA-${suffix}','PRODCAT-QA-${suffix}') ORDER BY status,id`).split(/\s+/).map(Number)
  assert.ok(category && inactiveCategory)
  const records = Array.from({ length: 320 }, (_, i) =>
    `('PROD-QA-${suffix}-AUD${i}','Audit item ${i % 32}',${i % 2 ? category : inactiveCategory},'Box',
      ${i % 40},${i % 45},${i % 20},'${i % 5 ? 'ACTIVE' : 'INACTIVE'}','2026-01-03','2026-01-03')`)
  sql(`INSERT INTO products(code,name,category_id,unit,purchase_price,selling_price,minimum_stock,status,created_at,updated_at)
    VALUES ${records.join(',')}`)
  const code = `PROD-QA-${suffix}-AUD1`.toUpperCase()
  const id = Number(sql(`SELECT id FROM products WHERE code='${code}'`))
  const count = Number(sql('SELECT COUNT(*) FROM products'))
  const activeCount = Number(sql("SELECT COUNT(*) FROM products WHERE status='ACTIVE'"))
  assert.equal(count, 323)
  const endpoints = [
    ['GET', '/products'], ['GET', '/products/' + id], ['GET', '/products/statistics'],
    ['GET', '/products/filter-options/categories'], ['GET', '/products/code-exists?code=' + code],
    ['POST', '/products'], ['PUT', '/products/' + id], ['PATCH', '/products/' + id + '/status'],
  ]
  const security = []
  for (const [method, path] of endpoints) {
    for (const [mode, headers] of [['anonymous', {}], ['invalid', { Authorization: 'Bearer invalid' }]]) {
      const response = await fetch(api + path, { method, headers })
      assert.equal(response.status, 401, mode + ' ' + path)
      security.push({ method, path, mode, status: response.status })
    }
    if (method !== 'GET' || path.includes('/code-exists')) {
      const response = await fetch(api + path, { method, headers: { Authorization: 'Bearer ' + staff } })
      assert.equal(response.status, 403, 'STAFF ' + path)
      security.push({ method, path, mode: 'staff', status: response.status })
    }
  }
  for (const origin of ['http://127.0.0.1:20610', 'http://127.0.0.1:19999']) {
    const response = await fetch(api + '/products/' + id + '/status', {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'PATCH', 'Access-Control-Request-Headers': 'Authorization,Content-Type' },
    })
    const allowed = origin.endsWith(':20610')
    assert.equal(response.status, allowed ? 200 : 403)
    assert.equal(response.headers.get('access-control-allow-origin'), allowed ? origin : null)
    security.push({ method: 'OPTIONS', path: '/products/{id}/status', mode: allowed ? 'configured-origin' : 'other-origin',
      status: response.status })
  }
  const cases = [
    ['adminList', '/products', admin, count], ['staffList', '/products', staff, activeCount],
    ['detail', '/products/' + id, admin], ['keyword', '/products?keyword=Audit', staff],
    ['category', '/products?categoryId=' + inactiveCategory, staff],
    ['status', '/products?status=INACTIVE', admin],
    ['combined', '/products?keyword=Audit&categoryId=' + category + '&status=ACTIVE', staff],
    ['offset', '/products?page=30&size=10', admin, count],
    ['statistics', '/products/statistics', staff], ['filterOptions', '/products/filter-options/categories', staff],
    ['codeExists', '/products/code-exists?code=' + code, admin],
  ]
  const sorts = { createdAt: 'created_at', code: 'code', name: 'name', purchasePrice: 'purchase_price', sellingPrice: 'selling_price' }
  for (const sort of Object.keys(sorts)) cases.push([sort, '/products?sort=' + sort + ',asc', admin, count])
  const http = {}
  for (const [name, path, token, total] of cases) {
    const times = []
    let bytes
    for (let run = 0; run < 4; run++) {
      const start = performance.now()
      const response = await fetch(api + path, { headers: { Authorization: 'Bearer ' + token } })
      const body = await response.text()
      const elapsed = performance.now() - start
      assert.equal(response.status, 200, name)
      const data = JSON.parse(body)
      if (total !== undefined) assert.equal(data.totalElements, total, name)
      if (data.content && token === staff) assert.ok(data.content.every(row => row.status === 'ACTIVE'), name)
      if (name === 'statistics') assert.deepEqual(data, { total: activeCount, active: activeCount })
      if (name === 'filterOptions') assert.ok(data.every(row => Object.keys(row).sort().join(',') === 'id,name'))
      if (name === 'codeExists') assert.equal(data, true)
      if (run > 0) times.push(Math.round(elapsed * 10) / 10)
      bytes = Buffer.byteLength(body)
    }
    http[name] = { milliseconds: times, responseBytes: bytes }
  }
  const from = 'FROM products p JOIN categories c ON c.id=p.category_id'
  const scope = `p.status='ACTIVE' AND p.category_id=${category} AND (p.code LIKE '%Audit%' OR p.name LIKE '%Audit%')`
  const explain = {
    list: sql(`EXPLAIN SELECT p.*,c.* ${from} ORDER BY p.created_at DESC,p.id DESC LIMIT 10`),
    detail: sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE p.id=${id}`),
    combined: sql(`EXPLAIN SELECT p.*,c.* ${from} WHERE ${scope} ORDER BY p.created_at DESC,p.id DESC LIMIT 10`),
    offset: sql(`EXPLAIN SELECT p.*,c.* ${from} ORDER BY p.created_at DESC,p.id DESC LIMIT 10 OFFSET 300`),
    count: sql(`EXPLAIN SELECT COUNT(*) FROM products p WHERE ${scope}`),
    statistics: sql("EXPLAIN SELECT COUNT(*) FROM products WHERE status='ACTIVE'"),
    options: sql("EXPLAIN SELECT c.id,c.name FROM categories c WHERE c.status='ACTIVE' OR EXISTS (SELECT 1 FROM products p WHERE p.category_id=c.id AND p.status='ACTIVE') ORDER BY c.name,c.id"),
    codeExists: sql(`EXPLAIN SELECT id FROM products WHERE code='${code}' LIMIT 1`),
  }
  for (const [name, column] of Object.entries(sorts)) {
    explain[name] = sql(`EXPLAIN SELECT p.*,c.* ${from} ORDER BY p.${column} ASC,p.id DESC LIMIT 10`)
  }
  await writeFile(output + '/phase3-metrics.json', JSON.stringify({ totalProducts: count, activeCount, http, explain, security }, null, 2))
  console.log('PASS: phase 3 performance observations on 323 MySQL Test products')
}
