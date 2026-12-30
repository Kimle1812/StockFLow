import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Input, Modal, Select, Space, Table, Tag } from 'antd'
import { isAxiosError } from 'axios'
import { axiosClient } from '../api/axiosClient'
import DashboardLayout from '../layouts/DashboardLayout'

const endpoint = '/admin/staff-accounts'
const statuses = {
  PENDING: { label: 'Chờ phê duyệt', color: 'gold' },
  ACTIVE: { label: 'Đang hoạt động', color: 'green' },
  REJECTED: { label: 'Đã từ chối', color: 'red' },
  LOCKED: { label: 'Đã khóa', color: 'default' },
}
type Status = keyof typeof statuses
type Account = {
  id: number
  fullName: string
  email: string
  status: Status
  createdAt: string
  approvedAt: string | null
  rejectionReason: string | null
}
type AccountPage = { items: Account[]; total: number }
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
  return value ? new Date(value + 'Z').toLocaleDateString('vi-VN') : '—'
}

export default function StaffAccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<Status>()
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState<{ account: Account; action: Action }>()
  const [reason, setReason] = useState('')
  const [actionError, setActionError] = useState('')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const pageSize = 10

  useEffect(() => {
    const request = new AbortController()
    axiosClient.get<AccountPage>(endpoint, {
      params: { page: page - 1, size: pageSize, search, status },
      signal: request.signal,
    }).then(({ data }) => {
      if (request.signal.aborted) return
      const lastPage = Math.max(1, Math.ceil(data.total / pageSize))
      if (page > lastPage) setPage(lastPage)
      setAccounts(data.items)
      setTotal(data.total)
      setError('')
    }).catch((failure: unknown) => {
      if (!request.signal.aborted) setError(errorMessage(failure))
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false)
    })
    return () => request.abort()
  }, [page, revision, search, status])

  async function confirm() {
    if (!selected || savingRef.current) return
    const { account, action } = selected
    if (action === 'reject' && !reason.trim()) {
      setActionError('Vui lòng nhập lý do từ chối.')
      return
    }
    savingRef.current = true
    setSaving(true)
    setActionError('')
    try {
      await axiosClient.patch(endpoint + '/' + account.id + '/' + action,
        action === 'reject' ? { reason: reason.trim() } : undefined)
      setSelected(undefined)
      setNotice(actions[action] + ' tài khoản thành công.')
      setLoading(true)
      setRevision(current => current + 1)
    } catch (failure) {
      setActionError(errorMessage(failure))
      if (isAxiosError(failure) && failure.response?.status === 409) setRevision(current => current + 1)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return <DashboardLayout variant="admin">
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Space wrap>
        <Input.Search aria-label="Tìm nhân viên" placeholder="Tìm theo tên hoặc email" maxLength={254} onSearch={value => {
          if (value.trim() !== search || page !== 1) setLoading(true)
          setSearch(value.trim())
          setPage(1)
        }} />
        <Select<Status> allowClear aria-label="Lọc trạng thái" placeholder="Tất cả trạng thái" style={{ minWidth: 180 }}
          options={Object.entries(statuses).map(([value, { label }]) => ({ value: value as Status, label }))}
          value={status} onChange={value => {
            setLoading(true)
            setStatus(value)
            setPage(1)
          }} />
      </Space>
      {error && <Alert type="error" title={error} showIcon />}
      {notice && <Alert type="success" title={notice} showIcon closable onClose={() => setNotice('')} />}
      <Table<Account> rowKey="id" dataSource={accounts} loading={loading} scroll={{ x: 760 }}
        locale={{ emptyText: 'Không tìm thấy tài khoản nhân viên.' }}
        pagination={{ current: page, pageSize, total, showSizeChanger: false, onChange: next => {
          if (next !== page) setLoading(true)
          setPage(next)
        } }}
        columns={[
          { title: 'Họ và tên', dataIndex: 'fullName' },
          { title: 'Email', dataIndex: 'email' },
          { title: 'Ngày đăng ký', dataIndex: 'createdAt', render: displayDate },
          { title: 'Trạng thái', render: (_, account) => <Tag color={statuses[account.status].color}>{statuses[account.status].label}</Tag> },
          { title: 'Ngày phê duyệt', dataIndex: 'approvedAt', render: displayDate },
          { title: 'Lý do từ chối', dataIndex: 'rejectionReason', render: (value: string | null) => value ?? '—' },
          { title: 'Thao tác', render: (_, account) => <Space wrap>
            {availableActions[account.status].map(action => <Button key={action} size="small"
              type={action === 'approve' ? 'primary' : 'default'} danger={action === 'lock' || action === 'reject'}
              onClick={() => {
                setReason('')
                setActionError('')
                setNotice('')
                setSelected({ account, action })
              }}>{actions[action]}</Button>)}
          </Space> },
        ]} />
    </Space>
    <Modal open={!!selected} title={selected && actions[selected.action] + ' tài khoản'} okText="Xác nhận"
      cancelText="Hủy" cancelButtonProps={{ className: 'stockflow-cancel-button' }} confirmLoading={saving} onOk={() => void confirm()} onCancel={() => {
        if (!savingRef.current) setSelected(undefined)
      }}>
      <p>{selected?.account.email}</p>
      {selected?.action === 'reject' && <Input.TextArea aria-label="Lý do từ chối" placeholder="Lý do từ chối"
        value={reason} maxLength={500} showCount onChange={event => setReason(event.target.value)} />}
      {actionError && <Alert type="error" title={actionError} showIcon />}
    </Modal>
  </DashboardLayout>
}

