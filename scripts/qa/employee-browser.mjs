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
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data)
  if (message.id) {
    pending.get(message.id)?.(message)
    pending.delete(message.id)
  }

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
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'Browser expression failed')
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
const click=async expression=>{await until(expression,'control');await evaluate('('+expression+').click()')}
const button=(scope,label)=>`[...document.querySelectorAll(${JSON.stringify(scope)})].find(item=>item.textContent.trim()===${JSON.stringify(label)})`
const employeeApi=api+'/admin/staff-accounts'
const prefix='task35-'+code
const stats=()=>evaluate("[...document.querySelectorAll('.employee-statistics strong')].map(x=>x.textContent)")
const employeeMenu="[...document.querySelectorAll('.ant-menu-item')].find(node=>node.textContent.trim()==='Nhân viên')"
const waitStats=async (count)=>await until("document.querySelector('.employee-statistics strong')?.textContent==="+JSON.stringify(String(count)),'statistics '+count)
async function loginBrowser(account,role,navigate=true) {
  if(navigate) await command('Page.navigate',{url:frontend+'/login'})
  await until("document.querySelector('#email')",'login form')
  await evaluate("document.querySelector('#email').focus()")
  await command('Input.insertText',{text:account})
  await evaluate("document.querySelector('#password').focus()")
  await command('Input.insertText',{text:password})
  await click("document.querySelector('button[type=submit]')")
  await until(`location.pathname==='/${role}/dashboard'`,'dashboard '+role)
}
async function openEmployees(){
  await click(employeeMenu)
  await until("location.pathname==='/admin/accounts' && document.querySelector('.employee-page')",'employee route')
}

try{
  await command('Network.enable')
  await command('Page.enable')
  await command('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false})
  const adminLogin=await fetch(api+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})})
  assert.equal(adminLogin.status,200)
  const authorization='Bearer '+(await adminLogin.json()).accessToken
  const headers={Authorization:authorization,'Content-Type':'application/json'}
  const zero=await(await fetch(employeeApi+'/statistics',{headers})).json()
  assert.deepEqual(zero,{total:0,active:0,pending:0,locked:0,rejected:0})
  await loginBrowser(email,'admin')
  await openEmployees()
  await waitStats(0)
  await until("document.querySelector('.employee-page .ant-table')?.textContent.includes('Chưa có nhân viên.')",'empty page')
  await screenshot('employee-empty')
  const states=[['active',staffEmail],['pending',prefix+'-pending@example.invalid'],['locked',prefix+'-locked@example.invalid'],['rejected',prefix+'-rejected@example.invalid']]
  for(const [status,account] of states){
    const result=await fetch(api+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({fullName:'Nguyễn Văn '+status,email:account,password,confirmPassword:password,agreeTerms:true})})
    assert.equal(result.status,201)
  }
  const records=await(await fetch(employeeApi,{headers})).json()
  for(const [status,account] of states){
    const row=records.items.find(item=>item.email===account)
    if(status==='active' || status==='locked') assert.equal((await fetch(employeeApi+'/'+row.id+'/approve',{method:'PATCH',headers})).status,200)
    if(status==='locked') assert.equal((await fetch(employeeApi+'/'+row.id+'/lock',{method:'PATCH',headers})).status,200)
    if(status==='rejected') assert.equal((await fetch(employeeApi+'/'+row.id+'/reject',{method:'PATCH',headers,body:JSON.stringify({reason:'Fixture kiểm thử'})})).status,200)
  }
  const staffLogin=await fetch(api+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:staffEmail,password})})
  assert.equal(staffLogin.status,200)
  const staffToken='Bearer '+(await staffLogin.json()).accessToken
  assert.equal((await fetch(api+'/users/me',{method:'PUT',headers:{Authorization:staffToken,'Content-Type':'application/json'},body:JSON.stringify({fullName:'Nguyễn Văn An',phone:'0901234567'})})).status,200)
  let held
  await command('Fetch.enable',{patterns:[{urlPattern:employeeApi+'?*',requestStage:'Response'}]})
  socket.addEventListener('message',(event)=>{
    const entry=JSON.parse(event.data)
    if(entry.method==='Fetch.requestPaused') held=entry.params.requestId
  })
  await command('Page.reload')
  await until("document.querySelector('.employee-page .ant-spin')",'loading list')
  await screenshot('employee-loading')
  for(let attempt=0;attempt<50&&!held;attempt++)await delay(100)
  assert.ok(held)
  await command('Fetch.continueResponse',{requestId:held})
  await command('Fetch.disable')
  await waitStats(4)
  await until("document.querySelectorAll('.employee-page tr[data-row-key]').length===4",'all four employees')
  assert.deepEqual(await stats(),['4','1','1','1','1'])
  for(const label of ['Đang hoạt động','Chờ phê duyệt','Đã khóa','Đã từ chối','0901234567']){
    assert.equal(await evaluate(`document.querySelector('.employee-page .ant-table').textContent.includes(${JSON.stringify(label)})`),true)
  }
  assert.equal(await evaluate('document.documentElement.clientWidth===document.documentElement.scrollWidth'),true)
  await screenshot('employee-admin')
  await command('Network.setBlockedURLs',{urls:[employeeApi+'?*']})
  await command('Page.reload')
  await waitStats(4)
  await until("document.querySelector('.employee-page .ant-alert-error')?.textContent.includes('Không thể tải danh sách nhân viên.')",'list error')
  await screenshot('employee-list-error')
  await command('Network.setBlockedURLs',{urls:[]})
  await click(button('.employee-page button','Thử lại'))
  await until("document.querySelectorAll('.employee-page tr[data-row-key]').length===4",'retry loads list')
  await command('Network.setBlockedURLs',{urls:[employeeApi+'/statistics']})
  await command('Page.reload')
  await until("document.querySelector('.employee-page .ant-alert-warning')?.textContent.includes('Không thể tải thống kê') && document.querySelectorAll('.employee-page tr[data-row-key]').length===4",'stats error is independent')
  await screenshot('employee-statistics-error')
  await command('Network.setBlockedURLs',{urls:[]})
  await click(button('.employee-page button','Thử lại thống kê'))
  await waitStats(4)
  const lockedRow="[...document.querySelectorAll('.employee-page tr[data-row-key]')].find(row=>row.textContent.includes('"+prefix+"-locked'))"
  await click("[...(" + lockedRow + ")?.querySelectorAll('button') ?? []].find(item=>item.textContent.trim()==='Mở khóa')")
  await click(button('[role=dialog] button','Xác nhận mở khóa'))
  await until("document.querySelector('.employee-page .ant-alert-success')",'existing unlock modal')
  await until("document.querySelectorAll('.employee-statistics strong')[1]?.textContent==='2'",'statistics refreshed after unlock')
  for(let index=1;index<=7;index++){
    const registration=await fetch(api+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({fullName:'Nhân viên phân trang '+index,email:prefix+'-page-'+index+'@example.invalid',
        password,confirmPassword:password,agreeTerms:true})})
    assert.equal(registration.status,201)
  }
  await command('Page.reload')
  await waitStats(11)
  await click("document.querySelector('.employee-page .ant-pagination-item-2 a')")
  await until("document.querySelector('.employee-page td.employee-row-number')?.textContent==='11'",'absolute row number on second page')
  assert.equal(await evaluate("document.querySelectorAll('.employee-page tr[data-row-key]').length"),1)
  assert.deepEqual(await stats(),['11','2','8','0','1'])
  await screenshot('employee-page-two')
  if (process.env.STOCKFLOW_QA_EMPLOYEE_CREATE === '1') {
    const createButton = button('.employee-page button', 'Thêm nhân viên')
    const submitButton = button('[role=dialog] button', 'Tạo tài khoản')
    const staffAddress = prefix + '-created@example.invalid'
    const type = async (field, value) => {
      const selector = "document.querySelector('.employee-create-form #" + field + "')"
      await until(selector, field)
      await evaluate(selector + '.focus()')
      await command('Input.insertText', { text: value })
    }
    const fill = async (email = staffAddress) => {
      await type('fullName', 'Nhân viên mới')
      await type('email', email)
      await type('phone', '0901234567')
      await type('password', password)
      await type('confirmPassword', password)
    }
    let posts = 0
    socket.addEventListener('message', event => {
      const packet = JSON.parse(event.data)
      if (packet.method === 'Network.requestWillBeSent' && packet.params.request.method === 'POST'
        && packet.params.request.url === employeeApi) posts++
    })
    await click(createButton)
    await until("document.querySelector('.employee-create-form')",'create staff modal')
    await screenshot('employee-create')
    await fill()
    await evaluate('(' + submitButton + ').click(); (' + submitButton + ').click()')
    await until("document.querySelector('.employee-page .ant-alert-success')?.textContent.includes('Tạo tài khoản')",'created confirmation')
    await waitStats(12)
    await until("document.querySelector('.employee-page td.employee-row-number')?.textContent==='1' && document.querySelector('.employee-page .ant-table').textContent.includes('Nhân viên mới')",'page one after create')
    assert.equal(posts, 1)
    await screenshot('employee-created')
    await click(createButton)
    await until("document.querySelector('.employee-create-form #password')?.value === ''",'password cleared')
    await fill()
    await click(submitButton)
    await until("document.querySelector('.employee-create-form')?.textContent.includes('Email đã được sử dụng.')",'duplicate email')
    await click(button('[role=dialog] button','Hủy'))
    await click(button('[role=dialog] button','Bỏ thay đổi'))
    await until("!document.querySelector('.employee-create-form')",'discard closes modal')
    assert.equal(posts, 2)
    await click(createButton)
    await fill(prefix + '-lost@example.invalid')
    await command('Fetch.enable',{patterns:[{urlPattern:employeeApi,requestStage:'Response'}]})
    const intercept = event => {
      const packet = JSON.parse(event.data)
      if (packet.method !== 'Fetch.requestPaused') return
      const { request, requestId, responseStatusCode } = packet.params
      if (request.method === 'POST' && responseStatusCode === 201) {
        void command('Fetch.failRequest', { requestId, errorReason: 'ConnectionReset' })
      } else {
        void command('Fetch.continueResponse', { requestId })
      }
    }
    socket.addEventListener('message', intercept)
    await click(submitButton)
    await until("document.querySelector('[role=dialog] .ant-alert')?.textContent.includes('Chưa thể xác nhận')",'lost POST response')
    await command('Fetch.disable')
    socket.removeEventListener('message', intercept)
    await screenshot('employee-create-uncertain')
    await click(button('[role=dialog] button','Tải lại danh sách'))
    await waitStats(13)
    assert.equal(posts, 3)
    console.log('PASS: employee creation, double-submit guard, page reset, duplicate handling and lost POST refresh by GET only')
  }
  if (process.env.STOCKFLOW_QA_EMPLOYEE_EDIT === '1') {
    await click("document.querySelector('.employee-page .ant-pagination-item-2 a')")
    await until("document.querySelector('.employee-page td.employee-row-number')?.textContent==='11'",'page two before edit')
    const profileRow = "document.querySelector('.employee-page tr[data-row-key]')"
    const id = await evaluate(profileRow + '.dataset.rowKey')
    const edit = "[...document.querySelectorAll('.employee-page tr[data-row-key=\"" + id
      + "\"] button')].find(node=>node.textContent.trim()==='Chỉnh sửa')"
    const fullName = "document.querySelector('.employee-edit-form #fullName')"
    const save = button('[role=dialog] button', 'Lưu thay đổi')
    await click(edit)
    await until(fullName + '?.value','fresh employee detail')
    assert.equal(await evaluate("document.querySelector('.employee-edit-form input[aria-label=Email]').readOnly"),true)
    assert.equal(await evaluate('(' + save + ').disabled'),true)
    await screenshot('employee-edit')
    await evaluate(fullName + '.focus();' + fullName + '.select()')
    await command('Input.insertText',{text:'Nhân viên trang hai'})
    await click(save)
    await until("document.querySelector('.employee-page .ant-alert-success')?.textContent.includes('Cập nhật')"
      + " && document.querySelector('.employee-page td.employee-row-number')?.textContent==='11'"
      + " && document.querySelector('.employee-page .ant-table').textContent.includes('Nhân viên trang hai')",'page two after edit')
    await screenshot('employee-edit-page-two')
    await click(edit)
    await until(fullName + "?.value==='Nhân viên trang hai'",'fresh name after edit')
    await evaluate(fullName + '.focus();' + fullName + '.select()')
    await command('Input.insertText',{text:'Tên lưu khi mất phản hồi'})
    await command('Fetch.enable',{patterns:[{urlPattern:employeeApi+'/'+id,requestStage:'Response'}]})
    let failed = 0
    const dropPut = event => {
      const packet = JSON.parse(event.data)
      if (packet.method !== 'Fetch.requestPaused') return
      const { request, requestId, responseStatusCode } = packet.params
      if (request.method === 'PUT' && responseStatusCode === 200) {
        failed++
        void command('Fetch.failRequest',{requestId,errorReason:'ConnectionReset'})
      } else void command('Fetch.continueResponse',{requestId})
    }
    socket.addEventListener('message',dropPut)
    await click(save)
    await until("document.querySelector('[role=dialog] .ant-alert-warning')?.textContent.includes('Chưa thể xác nhận')",'lost PUT notice')
    await screenshot('employee-edit-uncertain')
    await command('Fetch.disable')
    socket.removeEventListener('message',dropPut)
    await click(button('[role=dialog] button','Tải lại thông tin'))
    await until(fullName + "?.value==='Tên lưu khi mất phản hồi' && (" + save + ').disabled','fresh GET after lost PUT')
    assert.equal(failed,1)
    await click(button('[role=dialog] button','Hủy'))
    await until("!document.querySelector('.employee-edit-form')",'edit closes')
    console.log('PASS: fresh detail, read-only email, edit retains page two and GET-only recovery after lost PUT')
  }
  if (process.env.STOCKFLOW_QA_EMPLOYEE_ACCESS === '1') {
    const search = "document.querySelector('.employee-page input[aria-label]')"
    await evaluate(search + '.focus();' + search + '.select()')
    await command('Input.insertText',{text:staffEmail})
    await command('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
    await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
    await until("document.querySelectorAll('.employee-page tr[data-row-key]').length===1"
      + " && document.querySelector('.employee-page .ant-table').textContent.includes(" + JSON.stringify(staffEmail) + ")",'STAFF search')
    const countBefore = (await stats()).map(Number)
    const id = await evaluate("document.querySelector('.employee-page tr[data-row-key]').dataset.rowKey")
    const rowAction = label => button('.employee-page tr[data-row-key] button', label)
    let writes=0
    socket.addEventListener('message',event=>{
      const packet=JSON.parse(event.data)
      if(packet.method==='Network.requestWillBeSent' && packet.params.request.method==='PATCH'
        && packet.params.request.url.startsWith(employeeApi+'/'+id+'/')) writes++
    })
    await click(rowAction('Khóa'))
    await screenshot('employee-lock-confirmation')
    await click(button('[role=dialog] button','Hủy'))
    assert.equal(writes,0)
    await click(rowAction('Khóa'))
    const lock = button('[role=dialog] button','Xác nhận khóa')
    await evaluate('('+lock+').click();('+lock+').click()')
    await until(rowAction('Mở khóa'),'LOCKED action after refresh')
    await until("document.querySelectorAll('.employee-statistics strong')[1]?.textContent==="
      + JSON.stringify(String(countBefore[1]-1)),'ACTIVE decreases')
    assert.deepEqual((await stats()).map(Number),[countBefore[0],countBefore[1]-1,countBefore[2],countBefore[3]+1,countBefore[4]])
    assert.equal(writes,1)
    assert.equal((await fetch(api+'/auth/me',{headers:{Authorization:staffToken}})).status,401)
    const lockedLogin = await fetch(api+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:staffEmail,password})})
    assert.equal(lockedLogin.status,403)
    assert.equal((await lockedLogin.json()).code,'ACCOUNT_LOCKED')
    await click(rowAction('Mở khóa'))
    await screenshot('employee-unlock-confirmation')
    const unlockUrl=employeeApi+'/'+id+'/unlock'
    await command('Fetch.enable',{patterns:[{urlPattern:unlockUrl,requestStage:'Response'}]})
    const drop = event => {
      const packet=JSON.parse(event.data)
      if(packet.method!=='Fetch.requestPaused') return
      const {request,requestId,responseStatusCode}=packet.params
      if(request.method==='PATCH' && responseStatusCode===200) void command('Fetch.failRequest',{requestId,errorReason:'ConnectionReset'})
      else void command('Fetch.continueResponse',{requestId})
    }
    socket.addEventListener('message',drop)
    await click(button('[role=dialog] button','Xác nhận mở khóa'))
    await until("document.querySelector('[role=dialog]')?.textContent.includes('Chưa thể xác nhận')",'lost unlock response')
    await screenshot('employee-unlock-uncertain')
    await command('Fetch.disable')
    socket.removeEventListener('message',drop)
    await click(button('[role=dialog] button','Tải lại thông tin tài khoản'))
    await until(rowAction('Khóa'),'reconciled ACTIVE account')
    await until("document.querySelectorAll('.employee-statistics strong')[1]?.textContent==="
      + JSON.stringify(String(countBefore[1])),'statistics recovered')
    assert.deepEqual((await stats()).map(Number),countBefore)
    assert.equal(writes,2)
    assert.equal((await fetch(api+'/auth/me',{headers:{Authorization:staffToken}})).status,401)
    assert.equal((await fetch(api+'/auth/me',{headers})).status,200)
    await screenshot('employee-unlocked')
    console.log('PASS: cancel, one PATCH on double click, revoked STAFF JWT stays invalid, ADMIN survives and lost unlock refresh uses GET')
    const latePatch = await command('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`
      import('/src/api/axiosClient.ts').then(async({axiosClient})=>{
        const {AxiosError}=await import('/node_modules/.vite/deps/axios.js')
        const original=axiosClient.patch.bind(axiosClient)
        window.__oldAccess={}
        axiosClient.patch=(url,data,config)=>url==='/admin/staff-accounts/${id}/lock'
          ?original(url,data,{...config,signal:undefined,adapter:request=>new Promise((resolve,reject)=>{
            window.__oldAccess.release=()=>reject(new AxiosError('QA late access 401','ERR_BAD_REQUEST',request,
              undefined,{status:401,statusText:'Unauthorized',data:{},headers:{},config:request}))
          })}):original(url,data,config)
        return true
      })`})
    assert.equal(latePatch.result.value,true)
    await click(rowAction('Khóa'))
    await click(button('[role=dialog] button','Xác nhận khóa'))
    await until('window.__oldAccess.release','old PATCH held')
    await click("document.querySelector('.dashboard-logout')")
    await click(button('[role=dialog] button','Đăng xuất'))
    await until("location.pathname==='/login'",'ADMIN logout with pending PATCH')
    await loginBrowser(staffEmail,'staff',false)
    await evaluate('window.__oldAccess.release(); true')
    await delay(250)
    assert.equal(await evaluate("location.pathname==='/staff/dashboard' && Boolean(sessionStorage.getItem('stockflow.accessToken')) && !document.querySelector('[role=dialog]')"),true)
    console.log('PASS: late lock PATCH 401 preserved the new STAFF session')
    await click("document.querySelector('.dashboard-logout')")
    await click(button('[role=dialog] button','Đăng xuất'))
    await until("location.pathname==='/login'",'STAFF logout after delayed PATCH')
    await loginBrowser(email,'admin',false)
    await openEmployees()
  }
  if (process.env.STOCKFLOW_QA_EMPLOYEE_SEARCH === '1') {
    const search = "document.querySelector('.employee-page input[aria-label]')"
    const params = values => new URLSearchParams(values).toString()
    const count = n => until("document.querySelector('.employee-result-count')?.textContent==="
      + JSON.stringify('Tìm thấy '+n+' nhân viên'),'result count '+n)
    const searchReads = []
    let statisticsReads = 0
    socket.addEventListener('message', event => {
      const packet = JSON.parse(event.data)
      if (packet.method !== 'Network.requestWillBeSent' || packet.params.request.method !== 'GET') return
      const url = new URL(packet.params.request.url)
      if (url.pathname.endsWith('/staff-accounts')) searchReads.push(url.searchParams.get('keyword'))
      if (url.pathname.endsWith('/staff-accounts/statistics')) statisticsReads++
    })
    await count(13)
    await waitStats(13)
    const baseline = statisticsReads
    await evaluate(search+'.focus();'+search+'.select()')
    await command('Input.insertText',{text:'090'})
    await command('Input.insertText',{text:'1234567'})
    await until("new URLSearchParams(location.search).get('keyword')==='0901234567'",'debounced phone in URL')
    await count(3)
    assert.deepEqual(searchReads,['0901234567'])
    assert.equal(statisticsReads,baseline)
    await screenshot('employee-search-phone')
    await command('Page.navigate',{url:frontend+'/admin/accounts?'+params({keyword:'Nhân viên phân trang',status:'PENDING',page:'1',size:'5'})})
    await until("new URLSearchParams(location.search).get('page')==='1' && document.querySelector('.employee-page td.employee-row-number')?.textContent==='6'",'page two from URL')
    await count(7)
    await screenshot('employee-search-filter-page-two')
    const time = await evaluate('performance.timeOrigin')
    await command('Page.reload')
    await until('performance.timeOrigin!=='+time,'document reloaded')
    await count(7)
    assert.equal(await evaluate("new URLSearchParams(location.search).get('size')"),'5')
    await click(button('.employee-page button','Đặt lại bộ lọc'))
    await count(13)
    assert.equal(await evaluate('location.search'),'?size=5')
    await evaluate('history.back(); true')
    await count(7)
    await evaluate('history.forward(); true')
    await count(13)
    console.log('PASS: phone debounce, one filtered GET, independent statistics, URL pagination, reload, reset and Back/Forward')
  }
  const adapter = await command('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`
    import('/src/api/axiosClient.ts').then(async({axiosClient})=>{
      const {AxiosError}=await import('/node_modules/.vite/deps/axios.js')
      const original=axiosClient.get.bind(axiosClient)
      const originalPost=axiosClient.post.bind(axiosClient)
      window.__employeeOldRead={}
      axiosClient.get=(url,config)=>url==='/admin/staff-accounts' && config.params?.keyword==='hold old employee request'
        ?original(url,{...config,signal:undefined,adapter:request=>new Promise((resolve,reject)=>{
          window.__employeeOldRead.release=()=>reject(new AxiosError('QA late employee 401','ERR_BAD_REQUEST',request,
            undefined,{status:401,statusText:'Unauthorized',data:{},headers:{},config:request}))
        })}):original(url,config)
      axiosClient.post=(url,data,config)=>url==='/admin/staff-accounts' && data.email.includes('-late-401@')
        ?originalPost(url,data,{...config,signal:undefined,adapter:request=>new Promise((resolve,reject)=>{
          window.__employeeOldRead.releasePost=()=>reject(new AxiosError('QA late POST 401','ERR_BAD_REQUEST',request,
            undefined,{status:401,statusText:'Unauthorized',data:{},headers:{},config:request}))
        })}):originalPost(url,data,config)
      return true
    })`})
  assert.equal(adapter.result.value,true)
  await evaluate("document.querySelector('.employee-page input[aria-label]').focus(); document.querySelector('.employee-page input[aria-label]').select()")
  await command('Input.insertText',{text:'hold old employee request'})
  await command('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
  await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
  await until('window.__employeeOldRead.release','old GET held in Axios QA adapter')
  if (process.env.STOCKFLOW_QA_EMPLOYEE_EDIT === '1') {
    await click(button('.employee-page button','Thêm nhân viên'))
    const fields = { fullName:'Kiểm tra phiên cũ', email:prefix+'-late-401@example.invalid', password, confirmPassword:password }
    for (const [field,value] of Object.entries(fields)) {
      const input = "document.querySelector('.employee-create-form #" + field + "')"
      await until(input, field)
      await evaluate(input + '.focus()')
      await command('Input.insertText',{text:value})
    }
    await click(button('[role=dialog] button','Tạo tài khoản'))
    await until('window.__employeeOldRead.releasePost','old POST held in Axios QA adapter')
  }
  await click("document.querySelector('.dashboard-logout')")
  await click(button('[role=dialog] button','Đăng xuất'))
  await until("location.pathname==='/login'",'admin logout')
  await loginBrowser(staffEmail,'staff',false)
  await evaluate('window.__employeeOldRead.release(); window.__employeeOldRead.releasePost?.(); true')
  await delay(250)
  assert.equal(await evaluate("location.pathname==='/staff/dashboard' && Boolean(sessionStorage.getItem('stockflow.accessToken'))"),true)
  assert.equal(await evaluate("Boolean(document.querySelector('.employee-create-form, .employee-edit-form'))"),false)
  console.log('PASS: late ADMIN 401 preserved the new STAFF session')
  assert.equal(await evaluate(`Boolean(${employeeMenu})`),false)
  await command('Page.navigate',{url:frontend+'/admin/accounts'})
  await until("location.pathname==='/staff/dashboard'",'staff rejected by admin route')
  assert.equal(await evaluate("Boolean(document.querySelector('.employee-page'))"),false)
  await screenshot('employee-staff')
  console.log('PASS: employee list, four states, zero and populated statistics, loading, empty, list and stats retry, unlock refresh, STAFF menu and route guard')
}finally{socket.close()}
