import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Card, Input, Modal, Select, Skeleton, Space, Table, Tag } from 'antd'
import { isAxiosError } from 'axios'
import { axiosClient } from '../api/axiosClient'
import { readToken } from '../api/sessionToken'
import { changeStaffAccess, staffAccountsEndpoint as endpoint } from '../api/staffAccountApi'
import { useAuth } from '../auth/AuthContext'
import CreateStaffAccountModal from '../components/staff/CreateStaffAccountModal'
import EditStaffAccountModal from '../components/staff/EditStaffAccountModal'
import { staffPageSizes, useStaffQuery } from '../components/staff/useStaffQuery'
import DashboardLayout from '../layouts/DashboardLayout'
import '../styles/staff-accounts.css'

const statuses = {
  PENDING: { label: 'Chờ phê duyệt', color: '#92400E', background: '#FEF3C7' },
  ACTIVE: { label: 'Đang hoạt động', color: '#197638', background: '#DDF2E3' },
  REJECTED: { label: 'Đã từ chối', color: '#64748B', background: '#F1F5F9' },
  LOCKED: { label: 'Đã khóa', color: '#B91C1C', background: '#FEE2E2' },
}
type Status = keyof typeof statuses
type Account = {
  id: number
  fullName: string
  email: string
  phone: string | null
  status: Status
  createdAt: string
  approvedAt: string | null
  rejectionReason: string | null
}
type AccountPage = { items: Account[]; total: number; totalPages: number }
type Statistics = { total: number; active: number; pending: number; locked: number; rejected: number }
const summaries = [
  ['total', 'Tổng nhân viên'], ['active', statuses.ACTIVE.label], ['pending', statuses.PENDING.label],
  ['locked', statuses.LOCKED.label], ['rejected', statuses.REJECTED.label],
] as const
const actions = { approve: 'Phê duyệt', reject: 'Từ chối', lock: 'Khóa', unlock: 'Mở khóa' }
type Action = keyof typeof actions
const availableActions: Record<Status, Action[]> = {
  PENDING: ['approve', 'reject'], ACTIVE: ['lock'], REJECTED: [], LOCKED: ['unlock'],
}

function errorMessage(error: unknown) {
  if (isAxiosError<{ message?: string }>(error)) {
    if (error.response?.status === 403) return 'Bạn không có quyền thực hiện thao tác này.'
    if (!error.response) return 'Không thể kết nối máy chủ.'
    return error.response.data?.message ?? 'Không thể thực hiện thao tác.'
  }
  return 'Không thể thực hiện thao tác.'
}

function displayDate(value: string | null) {
  const date = value ? new Date(value + 'Z') : undefined
  return date && Number.isFinite(date.getTime()) ? date.toLocaleDateString('vi-VN') : '—'
}

export default function StaffAccountsPage() {
  const { accessToken } = useAuth()
  return accessToken ? <StaffAccounts key={accessToken} token={accessToken} /> : null
}

function StaffAccounts({ token }: { token: string }) {
  const filters = useStaffQuery(token)
  const { query, ready, recover } = filters
  const { page, size: pageSize, status } = query
  const [revision, setRevision] = useState(0)
  const [list, setList] = useState<{ query: typeof query; revision: number; data?: AccountPage; error?: string }>()
  const result = ready && list?.query === query && list.revision === revision ? list : undefined
  const loading = !result
  const error = result?.error
  const accounts = result?.data?.items ?? []
  const total = result?.data?.total ?? (list?.query.keyword === query.keyword && list?.query.status === status
    && list?.query.size === pageSize ? list?.data?.total ?? 0 : 0)
  const [statistics, setStatistics] = useState<Statistics>()
  const [statisticsError, setStatisticsError] = useState('')
  const [statisticsRevision, setStatisticsRevision] = useState(0)
  const [createOpen, setCreateOpen] = useState(false)
  const [editingId, setEditingId] = useState<number>()
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState<{ account: Account; action: Action }>()
  const [reason, setReason] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionNeedsRefresh, setActionNeedsRefresh] = useState(false)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const listRequestId = useRef(0)
  const statisticsRequestId = useRef(0)
  const write = useRef<AbortController | null>(null)
  const recovery = useRef<{ query: typeof query; page: number } | undefined>(undefined)

  useEffect(() => {
    if (!ready) return
    const request = new AbortController()
    const id = ++listRequestId.current
    const isCurrent = () => !request.signal.aborted && id === listRequestId.current && readToken() === token
    const target = recovery.current
    const recovering = target?.page === query.page && target.query.keyword === query.keyword
      && target.query.status === query.status && target.query.size === query.size
    if (!recovering) recovery.current = undefined
    axiosClient.get<AccountPage>(endpoint, { params: query, signal: request.signal }).then(({ data }) => {
      if (!isCurrent()) return
      const lastPage = Math.max(0, data.totalPages - 1)
      if (!recovering && query.page > lastPage) {
        recovery.current = { query, page: lastPage }
        recover(lastPage)
        return
      }
      if (query.page <= lastPage) recovery.current = undefined
      setList({ query, revision, data })
    }).catch((failure: unknown) => {
      if (isCurrent() && !(isAxiosError(failure) && failure.response?.status === 401)) {
        const status = isAxiosError(failure) ? failure.response?.status : undefined
        setList({ query, revision, error: status === 403 ? 'Bạn không có quyền xem danh sách nhân viên.'
          : status === 400 ? 'Điều kiện tìm kiếm hoặc phân trang không hợp lệ.' : 'Không thể tải danh sách nhân viên.' })
      }
    })
    return () => request.abort()
  }, [query, ready, recover, revision, token])

  useEffect(() => {
    const request = new AbortController()
    const id = ++statisticsRequestId.current
    const isCurrent = () => !request.signal.aborted && id === statisticsRequestId.current && readToken() === token
    axiosClient.get<Statistics>(endpoint + '/statistics', { signal: request.signal }).then(({ data }) => {
      if (isCurrent()) setStatistics(data)
    }).catch((failure: unknown) => {
      if (isCurrent() && !(isAxiosError(failure) && failure.response?.status === 401)) {
        setStatisticsError(isAxiosError(failure) && failure.response?.status === 403
          ? 'Bạn không có quyền xem thống kê nhân viên.' : 'Không thể tải thống kê nhân viên.')
      }
    })
    return () => request.abort()
  }, [statisticsRevision, token])

  useEffect(() => () => write.current?.abort(), [])

  function refreshStatistics() {
    setStatistics(undefined)
    setStatisticsError('')
    setStatisticsRevision(current => current + 1)
  }

  function refreshAccounts() {
    recovery.current = undefined
    setRevision(current => current + 1)
    refreshStatistics()
  }

  async function confirm() {
    if (!selected || savingRef.current || actionNeedsRefresh || readToken() !== token) return
    const { account, action } = selected
    if (!Number.isSafeInteger(account.id) || account.id < 1) {
      setActionError('ID nhân viên không hợp lệ.')
      return
    }
    if (action === 'reject' && !reason.trim()) {
      setActionError('Vui lòng nhập lý do từ chối.')
      return
    }
    savingRef.current = true
    const request = new AbortController()
    write.current = request
    const isCurrent = () => !request.signal.aborted && write.current === request && readToken() === token
    setSaving(true)
    setActionError('')
    try {
      if (action === 'lock' || action === 'unlock') {
        await changeStaffAccess(account.id, action, request.signal)
      } else {
        await axiosClient.patch(endpoint + '/' + account.id + '/' + action,
          action === 'reject' ? { reason: reason.trim() } : undefined, { signal: request.signal })
      }
      if (!isCurrent()) return
      setSelected(undefined)
      setNotice(actions[action] + ' tài khoản thành công.')
      refreshAccounts()
    } catch (failure) {
      if (!isCurrent()) return
      const status = isAxiosError(failure) ? failure.response?.status : undefined
      if (action === 'lock' || action === 'unlock') {
        if (!status || status >= 500) {
          setActionNeedsRefresh(true)
          setActionError('Chưa thể xác nhận kết quả thao tác. Vui lòng tải lại thông tin tài khoản để kiểm tra.')
        } else if (status !== 401) {
          setActionNeedsRefresh(status === 404 || status === 409)
          setActionError(errorMessage(failure))
        }
      } else {
        setActionError(errorMessage(failure))
        if (status === 409) refreshAccounts()
      }
    } finally {
      if (isCurrent()) {
        write.current = null
        savingRef.current = false
        setSaving(false)
      }
    }
  }

  const accessAction = selected?.action === 'lock' || selected?.action === 'unlock'
  const locking = selected?.action === 'lock'

  return <DashboardLayout variant="admin">
    <div className="employee-page">
      <header className="employee-heading">
        <div>
          <h2>Quản lý nhân viên</h2>
          <p>Quản lý thông tin và tài khoản nhân viên kho.</p>
        </div>
        <Button type="primary" onClick={() => { setNotice(''); setCreateOpen(true) }}>Thêm nhân viên</Button>
      </header>
      <section className="employee-statistics" aria-label="Thống kê nhân viên">
        {summaries.map(([key, label]) => <Card key={key} size="small">
          <span>{label}</span>
          {statistics ? <strong>{statistics[key]}</strong>
            : statisticsError ? <strong>—</strong> : <Skeleton.Input active size="small" />}
        </Card>)}
      </section>
      {statisticsError && <Alert type="warning" title={statisticsError} showIcon
        action={<Button onClick={refreshStatistics}>Thử lại thống kê</Button>} />}
      <Space wrap>
        <Input.Search aria-label="Tìm nhân viên" placeholder="Tìm theo tên, email, SĐT..." allowClear
          value={filters.searchText} onChange={event => filters.type(event.target.value)} onSearch={filters.search} />
        <Select<Status | 'ALL'> aria-label="Lọc trạng thái" style={{ minWidth: 180 }}
          options={[{ value: 'ALL', label: 'Tất cả trạng thái' },
            ...Object.entries(statuses).map(([value, { label }]) => ({ value: value as Status, label }))]}
          value={status ?? 'ALL'} onChange={value => filters.filter(value === 'ALL' ? undefined : value)} />
        <Button onClick={filters.reset}>Đặt lại bộ lọc</Button>
      </Space>
      {error && <Alert type={notice ? 'warning' : 'error'} title={error} showIcon
        action={<Button loading={loading} onClick={() => {
          recovery.current = undefined
          setRevision(current => current + 1)
        }}>Thử lại</Button>} />}
      {notice && <Alert type="success" title={notice} showIcon closable onClose={() => setNotice('')} />}
      {result?.data && <span className="employee-result-count">Tìm thấy {result.data.total} nhân viên</span>}
      {!error && <Table<Account> rowKey="id" dataSource={accounts} loading={loading} scroll={{ x: 1100 }}
        locale={{ emptyText: loading ? null : query.keyword || status ? 'Không tìm thấy nhân viên phù hợp.' : 'Chưa có nhân viên.' }}
        pagination={{ current: page + 1, pageSize, total, showSizeChanger: true, pageSizeOptions: staffPageSizes,
          onChange: filters.paginate }}
        columns={[
          { title: 'STT', width: 66, align: 'center', className: 'employee-row-number',
            render: (_, __, index) => page * pageSize + index + 1 },
          { title: 'Họ và tên', dataIndex: 'fullName', ellipsis: true },
          { title: 'Email', dataIndex: 'email', ellipsis: true },
          { title: 'Số điện thoại', dataIndex: 'phone', width: 140,
            render: (value: string | null) => value ?? '—', ellipsis: true },
          { title: 'Ngày tạo', dataIndex: 'createdAt', render: displayDate },
          { title: 'Trạng thái', width: 141, render: (_, { status }) => <Tag bordered={false}
            style={{ color: statuses[status].color, background: statuses[status].background }}>{statuses[status].label}</Tag> },
          { title: 'Ngày phê duyệt', dataIndex: 'approvedAt', render: displayDate },
          { title: 'Lý do từ chối', dataIndex: 'rejectionReason', ellipsis: true, render: (value: string | null) => value ?? '—' },
          { title: 'Thao tác', width: 160, render: (_, account) => <Space wrap>
            <Button size="small" onClick={() => { setNotice(''); setEditingId(account.id) }}>Chỉnh sửa</Button>
            {availableActions[account.status].map(action => <Button key={action} size="small"
              type={action === 'approve' ? 'primary' : 'default'} danger={action === 'lock' || action === 'reject'}
              onClick={() => {
                setReason('')
                setActionError('')
                setActionNeedsRefresh(false)
                setNotice('')
                setSelected({ account, action })
              }}>{actions[action]}</Button>)}
          </Space> },
        ]} />}
    </div>
    {createOpen && <CreateStaffAccountModal token={token} onClose={() => setCreateOpen(false)}
      onRefresh={refreshAccounts} onCreated={() => {
        setCreateOpen(false)
        filters.resetPageAfterCreate()
        setNotice(status && status !== 'ACTIVE'
          ? 'Đã tạo tài khoản. Nhân viên mới ở trạng thái đang hoạt động nên không nằm trong bộ lọc hiện tại.'
          : 'Tạo tài khoản nhân viên thành công.')
        refreshAccounts()
      }} />}
    {editingId !== undefined && <EditStaffAccountModal key={editingId} id={editingId} token={token}
      statusLabel={value => statuses[value].label} onClose={() => setEditingId(undefined)}
      onRefreshList={() => {
        setEditingId(undefined)
        refreshAccounts()
      }} onUpdated={() => {
        setEditingId(undefined)
        setNotice('Cập nhật thông tin nhân viên thành công.')
        refreshAccounts()
      }} />}
    <Modal open={!!selected} centered={accessAction} width={accessAction ? 500 : undefined}
      title={selected && actions[selected.action] + (accessAction ? ' tài khoản nhân viên' : ' tài khoản')}
      okText={accessAction ? locking ? 'Xác nhận khóa' : 'Xác nhận mở khóa' : 'Xác nhận'}
      okButtonProps={{ danger: locking, disabled: saving || actionNeedsRefresh }}
      cancelText="Hủy" cancelButtonProps={{ className: 'stockflow-cancel-button', disabled: saving }}
      closable={!saving} keyboard={!saving} mask={{ closable: !saving }}
      confirmLoading={saving} onOk={() => void confirm()} onCancel={() => {
        if (!savingRef.current) setSelected(undefined)
      }}>
      {accessAction && selected ? <>
        <strong>{selected.account.fullName}</strong>
        <p>{selected.account.email} · STAFF</p>
        <Tag>{statuses[selected.account.status].label}</Tag>
        <p>{locking ? 'Bạn có chắc chắn muốn khóa tài khoản nhân viên này không?'
          : 'Bạn có muốn cho phép nhân viên này truy cập lại hệ thống không?'}</p>
        <Alert type={locking ? 'warning' : 'info'} showIcon title={locking
          ? 'Nhân viên sẽ không thể đăng nhập. Các phiên hiện tại sẽ bị thu hồi. Sau khi được mở khóa, nhân viên cần đăng nhập lại.'
          : 'Tài khoản sẽ trở về trạng thái đang hoạt động. Nhân viên cần đăng nhập lại để sử dụng hệ thống.'} />
      </> : <p>{selected?.account.email}</p>}
      {selected?.action === 'reject' && <Input.TextArea aria-label="Lý do từ chối" placeholder="Lý do từ chối"
        value={reason} maxLength={500} showCount onChange={event => setReason(event.target.value)} />}
      {actionError && <Alert type="error" title={actionError} showIcon
        action={actionNeedsRefresh && <Button onClick={() => { setSelected(undefined); refreshAccounts() }}>
          Tải lại thông tin tài khoản
        </Button>} />}
    </Modal>
  </DashboardLayout>
}

