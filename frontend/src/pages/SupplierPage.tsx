import { useState } from 'react'
import { Alert, Button, Card, Input, Pagination, Select, Space, Table, Tag, Tooltip } from 'antd'
import { CheckCircleOutlined, EditOutlined, EyeOutlined, PlusOutlined, SearchOutlined, StopOutlined } from '@ant-design/icons'
import type { TableProps } from 'antd'
import type { Supplier, SupplierStatus } from '../api/supplierApi'
import { useAuth } from '../auth/AuthContext'
import CreateSupplierModal from '../components/supplier/CreateSupplierModal'
import SupplierDetailModal from '../components/supplier/SupplierDetailModal'
import EditSupplierModal from '../components/supplier/EditSupplierModal'
import SupplierStatusModal from '../components/supplier/SupplierStatusModal'
import { useSupplierList } from '../components/supplier/useSupplierList'
import DashboardLayout from '../layouts/DashboardLayout'
import type { DashboardVariant } from '../layouts/DashboardLayout'
import '../styles/supplier.css'

const statusLabels = { ACTIVE: 'Đang hoạt động', INACTIVE: 'Ngừng sử dụng' }
const optionalText = (value: string | null) => value ?? '—'

const columns: NonNullable<TableProps<Supplier>['columns']> = [
  { title: 'Mã NCC', dataIndex: 'code', width: 110, ellipsis: true },
  { title: 'Tên nhà cung cấp', dataIndex: 'name', width: 190, ellipsis: true },
  { title: 'Người liên hệ', dataIndex: 'contactName', width: 132, ellipsis: true, render: optionalText },
  { title: 'Số điện thoại', dataIndex: 'phone', width: 130, render: optionalText },
  { title: 'Email', dataIndex: 'email', width: 146, ellipsis: true, render: optionalText },
  {
    title: 'Trạng thái', dataIndex: 'status', width: 132,
    render: (status: Supplier['status']) => <Tag className={`supplier-status supplier-status-${status}`}>{statusLabels[status]}</Tag>,
  },
]

export default function SupplierPage({ variant }: { variant: DashboardVariant }) {
  const { accessToken, user } = useAuth()
  const admin = user?.role === 'ADMIN'
  const list = useSupplierList(accessToken, admin)
  const { query, result, statistics, pagination, refreshList, refreshStats, refreshAfterMutation } = list
  const [createToken, setCreateToken] = useState<string>()
  const [detail, setDetail] = useState<{ id: number; token: string }>()
  const [edit, setEdit] = useState<{ id: number; token: string }>()
  const [statusChange, setStatusChange] = useState<{
    supplier: Pick<Supplier, 'id' | 'code' | 'name'>; target: SupplierStatus; token: string
  }>()
  const [notice, setNotice] = useState<{ token: string; text: string }>()
  const loading = !result
  const page = result?.data
  const error = result?.error
  const mayManage = admin && Boolean(accessToken)
  const success = notice?.token === accessToken ? notice?.text : undefined
  const tableColumns: TableProps<Supplier>['columns'] = [{
    title: 'STT', align: 'center', width: 64, className: 'supplier-row-number',
    render: (_, __, index) => query.page * query.size + index + 1,
  }, ...columns, {
    title: 'Thao tác', key: 'actions', align: 'center', width: mayManage ? 152 : 96,
    render: (_, supplier) => <Space size={4}>
      <Tooltip title="Xem chi tiết">
        <Button type="text" aria-label="Xem chi tiết" icon={<EyeOutlined />}
          onClick={() => { if (accessToken) setDetail({ id: supplier.id, token: accessToken }) }} />
      </Tooltip>
      {mayManage && accessToken && <Tooltip title="Chỉnh sửa">
        <Button type="text" aria-label="Chỉnh sửa" icon={<EditOutlined />}
          onClick={() => {
            setNotice(undefined)
            setEdit({ id: supplier.id, token: accessToken })
          }} />
      </Tooltip>}
      {mayManage && accessToken && <Tooltip title={supplier.status === 'ACTIVE' ? 'Ngừng sử dụng' : 'Kích hoạt lại'}>
        <Button type="text" danger={supplier.status === 'ACTIVE'}
          aria-label={supplier.status === 'ACTIVE' ? 'Ngừng sử dụng' : 'Kích hoạt lại'}
          icon={supplier.status === 'ACTIVE' ? <StopOutlined /> : <CheckCircleOutlined />}
          onClick={() => {
            setNotice(undefined)
            setStatusChange({
              supplier: { id: supplier.id, code: supplier.code, name: supplier.name },
              token: accessToken, target: supplier.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
            })
          }} />
      </Tooltip>}
    </Space>,
  }]
  const stats = statistics?.data
  const summary = admin
    ? [['Tổng nhà cung cấp', stats?.total], ['Đang hoạt động', stats?.active], ['Ngừng sử dụng', stats?.inactive]]
    : [['Nhà cung cấp đang hoạt động', stats?.active]]
  const filtered = Boolean(query.keyword || query.status)

  return (
    <DashboardLayout variant={variant}>
      <div className="supplier-page">
        <header className="supplier-heading">
          <div>
            <h2>Nhà cung cấp</h2>
            <p>Quản lý thông tin các nhà cung cấp hàng hóa.</p>
          </div>
          {mayManage && accessToken && <Button type="primary" icon={<PlusOutlined />}
            onClick={() => { setNotice(undefined); setCreateToken(accessToken) }}>Thêm nhà cung cấp</Button>}
        </header>
        {success && <Alert type="success" showIcon title={success} />}
        <div className="supplier-summary">
          {summary.map(([label, value]) => (
            <Card key={label}><span>{label}</span><strong>{value ?? '—'}</strong></Card>
          ))}
        </div>
        {statistics?.error && <Alert className="supplier-statistics-error" type="warning" showIcon title={statistics.error}
          action={<Button onClick={refreshStats}>Thử lại thống kê</Button>} />}
        <Card className="supplier-list">
          <div className="supplier-toolbar">
            <Input value={list.searchText} allowClear prefix={<SearchOutlined />}
              aria-label="Tìm kiếm nhà cung cấp" placeholder="Tìm theo mã, tên, số điện thoại hoặc email"
              onChange={event => list.setSearchText([...event.target.value].slice(0, 100).join(''))} />
            {admin && <Select<SupplierStatus | 'ALL'> aria-label="Trạng thái nhà cung cấp"
              value={query.status ?? 'ALL'} onChange={value => list.setStatus(value === 'ALL' ? undefined : value)}
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: 'ACTIVE', label: statusLabels.ACTIVE },
                { value: 'INACTIVE', label: statusLabels.INACTIVE },
              ]} />}
            <Button onClick={list.reset}>Đặt lại bộ lọc</Button>
          </div>
          {page && <p className="supplier-result-count">Tìm thấy {page.totalElements} nhà cung cấp</p>}
          {error ? (
            <Alert type={success ? 'warning' : 'error'} showIcon title={error}
              action={<Button onClick={refreshList}>Thử lại</Button>} />
          ) : (
            <Table<Supplier> rowKey="id" columns={tableColumns} dataSource={page?.content ?? []} loading={loading}
              pagination={false} scroll={{ x: 1056 }}
              locale={{ emptyText: loading ? null : filtered ? 'Không tìm thấy nhà cung cấp phù hợp.'
                : admin ? 'Chưa có nhà cung cấp.' : 'Chưa có nhà cung cấp đang hoạt động.' }} />
          )}
          {!error && pagination && <Pagination className="supplier-pagination" current={query.page + 1}
            pageSize={query.size} total={pagination.totalElements} showSizeChanger pageSizeOptions={[5, 10, 20, 50]}
            onChange={list.paginate} />}
        </Card>
        {detail && detail.token === accessToken && <SupplierDetailModal key={detail.id}
          id={detail.id} token={detail.token} onClose={() => setDetail(undefined)}
          onRefreshList={() => { setDetail(undefined); refreshList() }} />}
        {mayManage && edit && edit.token === accessToken && <EditSupplierModal key={edit.id}
          id={edit.id} token={edit.token} onClose={() => setEdit(undefined)} onRefresh={() => refreshAfterMutation()}
          onUpdated={() => {
            setEdit(undefined)
            setNotice({ token: edit.token, text: 'Cập nhật nhà cung cấp thành công.' })
            refreshAfterMutation()
          }} />}
        {mayManage && statusChange && statusChange.token === accessToken && <SupplierStatusModal
          key={statusChange.supplier.id} {...statusChange} onClose={() => setStatusChange(undefined)}
          onRefresh={() => { setStatusChange(undefined); refreshAfterMutation() }} onSaved={status => {
            setStatusChange(undefined)
            setNotice({ token: statusChange.token, text: status === 'INACTIVE'
              ? 'Nhà cung cấp hiện đã ngừng sử dụng.' : 'Nhà cung cấp hiện đang sử dụng.' })
            refreshAfterMutation()
          }} />}
        {mayManage && accessToken && createToken === accessToken && <CreateSupplierModal
          key={createToken} token={accessToken} onClose={() => setCreateToken(undefined)}
          onRefresh={() => refreshAfterMutation()} onCreated={() => {
            setCreateToken(undefined)
            setNotice({ token: accessToken, text: 'Thêm nhà cung cấp thành công.' })
            refreshAfterMutation(true)
          }} />}
      </div>
    </DashboardLayout>
  )
}
