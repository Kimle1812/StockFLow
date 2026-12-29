import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircleOutlined, EditOutlined, PlusOutlined, StopOutlined } from '@ant-design/icons'
import { Alert, Breadcrumb, Button, Card, Empty, Input, Pagination, Select, Skeleton, Space, Table, Tag, Tooltip } from 'antd'
import type { TableColumnsType } from 'antd'
import { isAxiosError } from 'axios'
import { Link, useSearchParams } from 'react-router-dom'
import { getCategories, getCategoryStatistics } from '../api/categoryApi'
import type { Category, CategoryQuery, CategoryStatistics, PageResponse } from '../api/categoryApi'
import { readToken } from '../api/sessionToken'
import { useAuth } from '../auth/AuthContext'
import DashboardLayout from '../layouts/DashboardLayout'
import type { DashboardVariant } from '../layouts/DashboardLayout'
import CategoryFormModal from './CreateCategoryModal'
import CategoryStatusModal from './CategoryStatusModal'

const successMessages = {
  create: 'Thêm danh mục thành công.',
  update: 'Cập nhật danh mục thành công.',
  deactivate: 'Ngừng sử dụng danh mục thành công.',
  reactivate: 'Kích hoạt lại danh mục thành công.',
}

type Result<T> = { token: string; attempt: number } &
  ({ state: 'loaded'; data: T } | { state: 'error'; message: string })

const pageSizes = [5, 10, 20, 50]
const defaultQuery: CategoryQuery = { page: 0, size: 10 }

function readQuery(params: URLSearchParams, isAdmin: boolean): CategoryQuery {
  const sizeValue = Number(params.get('size'))
  const size = pageSizes.includes(sizeValue) ? sizeValue : defaultQuery.size
  const pageValue = params.get('page') ?? '0'
  const page = /^[0-9]+$/.test(pageValue) && Number(pageValue) * size <= 2147483647 ? Number(pageValue) : 0
  const keyword = [...(params.get('keyword') ?? '').trim()].slice(0, 100).join('').trim()
  const status = params.get('status')
  return { keyword: keyword || undefined, status: isAdmin && (status === 'ACTIVE' || status === 'INACTIVE')
    ? status : undefined, page, size }
}

function writeQuery(query: CategoryQuery) {
  const params = new URLSearchParams()
  if (query.keyword) params.set('keyword', query.keyword)
  if (query.status) params.set('status', query.status)
  if (query.page) params.set('page', String(query.page))
  if (query.size !== defaultQuery.size) params.set('size', String(query.size))
  return params
}

const dateFormat = new Intl.DateTimeFormat('vi-VN')

function loadMessage(error: unknown) {
  if (isAxiosError(error)) {
    if (error.response?.status === 403) return 'Bạn không có quyền xem danh mục.'
    if (!error.response) return 'Không thể kết nối máy chủ để tải danh mục.'
  }
  return 'Không thể tải danh mục. Vui lòng thử lại.'
}

export default function CategoryPage({ variant }: { variant: DashboardVariant }) {
  const { accessToken, user } = useAuth()
  const [params, setParams] = useSearchParams()
  const isAdmin = user?.role === 'ADMIN'
  const query = useMemo(() => readQuery(params, isAdmin), [params, isAdmin])
  const [draft, setDraft] = useState<{ params: URLSearchParams; text: string }>()
  const searchText = draft?.params === params ? draft.text : query.keyword ?? ''
  const normalizedSearch = searchText.trim() || undefined
  const [result, setResult] = useState<Result<PageResponse<Category>> & { query: CategoryQuery }>()
  const [statistics, setStatistics] = useState<Result<CategoryStatistics>>()
  const [attempt, setAttempt] = useState(0)
  const generation = useRef(0)
  const [modal, setModal] = useState<{ token: string; category?: Category }>()
  const [statusModal, setStatusModal] = useState<{ token: string; category: Category }>()
  const [saved, setSaved] = useState<{ token: string; kind: keyof typeof successMessages; visible: boolean; createdId?: number }>()
  const current = result?.token === accessToken && result.query === query && result.attempt === attempt ? result : undefined
  const currentStats = statistics?.token === accessToken && statistics.attempt === attempt ? statistics : undefined
  const confirmed = saved?.token === accessToken ? saved : undefined
  const pagination = result?.token === accessToken && result.state === 'loaded'
    && result.attempt === attempt && result.query.keyword === query.keyword
    && result.query.status === query.status && result.query.size === query.size ? result.data : undefined

  useEffect(() => {
    if (!accessToken || normalizedSearch === query.keyword) return
    const timer = window.setTimeout(() => {
      if (readToken() === accessToken) setParams(writeQuery({ ...query, keyword: normalizedSearch, page: 0 }))
    }, 350)
    return () => window.clearTimeout(timer)
  }, [accessToken, normalizedSearch, query, setParams])

  useEffect(() => {
    if (!accessToken) return
    const request = new AbortController()
    const isCurrent = () => !request.signal.aborted && readToken() === accessToken && generation.current === attempt
    getCategories(query, request.signal).then(data => {
      if (!isCurrent()) return
      const lastPage = Math.max(0, data.totalPages - 1)
      if (query.page > lastPage) {
        setParams(writeQuery({ ...query, page: lastPage }), { replace: true })
        return
      }
      setResult({ token: accessToken, attempt, query, state: 'loaded', data })
    }).catch((failure: unknown) => {
      if (isCurrent()) setResult({ token: accessToken, attempt, query, state: 'error', message: loadMessage(failure) })
    })
    return () => request.abort()
  }, [accessToken, attempt, query, setParams])

  useEffect(() => {
    if (!accessToken) return
    const request = new AbortController()
    const isCurrent = () => !request.signal.aborted && readToken() === accessToken && generation.current === attempt
    getCategoryStatistics(request.signal).then(data => {
      if (isCurrent()) setStatistics({ token: accessToken, attempt, state: 'loaded', data })
    }).catch(() => {
      if (isCurrent()) setStatistics({ token: accessToken, attempt, state: 'error', message: 'Không thể tải thống kê danh mục.' })
    })
    return () => request.abort()
  }, [accessToken, attempt])

  function refresh() {
    generation.current += 1
    setAttempt(generation.current)
  }

  function changeQuery(next: CategoryQuery) {
    setDraft(undefined)
    const nextParams = writeQuery(next)
    if (nextParams.toString() !== params.toString()) setParams(nextParams)
  }

  const editColumn: TableColumnsType<Category> = isAdmin && accessToken ? [{
    title: 'Thao tác', width: 120, align: 'center',
    render: (_, row) => {
      const active = row.status === 'ACTIVE'
      const label = active ? 'Ngừng sử dụng danh mục' : 'Kích hoạt lại danh mục'
      return <>
        <Tooltip title="Chỉnh sửa danh mục">
          <Button type="text" icon={<EditOutlined />} aria-label="Chỉnh sửa danh mục" onClick={() => {
            setSaved(undefined)
            setModal({ token: accessToken, category: row })
          }} />
        </Tooltip>
        <Tooltip title={label}>
          <Button type="text" danger={active} aria-label={label}
            icon={active ? <StopOutlined /> : <CheckCircleOutlined />} onClick={() => {
              setSaved(undefined)
              setStatusModal({ token: accessToken, category: row })
            }} />
        </Tooltip>
      </>
    },
  }] : []

  return <DashboardLayout variant={variant}>
    <Breadcrumb items={[
      { title: <Link to={'/' + variant + '/dashboard'}>Tổng quan</Link> },
      { title: 'Danh mục' },
    ]} />
    <div className="category-toolbar">
      <p>Danh sách nhóm dùng để phân loại sản phẩm trong kho.</p>
      {isAdmin && accessToken && <Button type="primary" icon={<PlusOutlined />} onClick={() => {
        setSaved(undefined)
        setModal({ token: accessToken })
      }}>
        Thêm danh mục
      </Button>}
    </div>
    <Space wrap className="category-query-toolbar">
      <Input aria-label="Tìm theo mã, tên danh mục" placeholder="Tìm theo mã, tên danh mục..."
        value={searchText} allowClear onChange={event => {
          const text = [...event.target.value].slice(0, 100).join('')
          setDraft({ params, text })
        }} />
      {isAdmin && <Select<'ALL' | 'ACTIVE' | 'INACTIVE'> aria-label="Lọc trạng thái" style={{ minWidth: 170 }}
        value={query.status ?? 'ALL'} options={[
          { value: 'ALL', label: 'Tất cả trạng thái' },
          { value: 'ACTIVE', label: 'Đang sử dụng' },
          { value: 'INACTIVE', label: 'Ngừng sử dụng' },
        ]} onChange={status => changeQuery({ ...query, keyword: normalizedSearch, page: 0,
          status: status === 'ALL' ? undefined : status })} />}
      <Button onClick={() => { changeQuery(defaultQuery); setSaved(undefined) }}>Đặt lại</Button>
    </Space>
    {confirmed?.visible && <Alert className="profile-feedback" type="success" showIcon closable
      onClose={() => setSaved({ ...confirmed, visible: false })}
      title={successMessages[confirmed.kind]} />}
    {confirmed?.visible && confirmed.createdId !== undefined && current?.state === 'loaded' && query.page === 0 &&
      (query.keyword || query.status) && !current.data.content.some(row => row.id === confirmed.createdId) &&
      <Alert type="info" title="Danh mục mới chưa xuất hiện trong kết quả đang hiển thị. Bạn có thể đặt lại bộ lọc để xem." />}
    {currentStats?.state === 'loaded' && <p className="category-counts">
      {isAdmin && <>Tổng danh mục: {currentStats.data.total} · </>}
      Đang sử dụng: {currentStats.data.active}
      {isAdmin && <> · Ngừng sử dụng: {currentStats.data.inactive}</>}
    </p>}
    {currentStats?.state === 'error' && <Alert type="error" title={currentStats.message}
      action={<Button onClick={refresh}>Thử lại thống kê</Button>} />}
    <Card>
      {!current && <div aria-busy="true" aria-label="Đang tải danh mục"><Skeleton active /></div>}
      {current?.state === 'error' && <Alert type="error" showIcon
        title={confirmed
          ? successMessages[confirmed.kind] + ' Chưa tải lại được danh sách.'
          : current.message}
        action={<Button onClick={refresh}>Thử lại</Button>} />}
      {current?.state === 'loaded' && <Table<Category> rowKey="id" dataSource={current.data.content}
        pagination={false} scroll={{ x: isAdmin ? 860 : 740 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={(query.keyword || query.status) && currentStats?.state === 'loaded' && currentStats.data.total > 0
            ? 'Không tìm thấy danh mục phù hợp' : 'Chưa có danh mục'} /> }}
        columns={[
          { title: 'STT', width: 64, render: (_, _row, index) => query.page * query.size + index + 1 },
          { title: 'Mã danh mục', dataIndex: 'code', width: 140, ellipsis: true },
          { title: 'Tên danh mục', dataIndex: 'name', width: 200, ellipsis: true },
          { title: 'Mô tả', dataIndex: 'description', ellipsis: true, render: (value: string | null) => value ?? '—' },
          { title: 'Trạng thái', width: 145, render: (_, row) => row.status === 'ACTIVE'
            ? <Tag color="green">Đang sử dụng</Tag>
            : <Tag>Ngừng sử dụng</Tag> },
          { title: 'Ngày tạo', dataIndex: 'createdAt', width: 132, render: (value: string) => {
            const utc = value + 'Z'
            return <time dateTime={utc} style={{ whiteSpace: 'nowrap' }}>{dateFormat.format(new Date(utc))}</time>
          } },
          ...editColumn,
        ]} />}
      {pagination && <Pagination className="category-pagination" current={query.page + 1} pageSize={query.size}
          total={pagination.totalElements} showSizeChanger pageSizeOptions={pageSizes}
          showTotal={total => `Tổng ${total} kết quả`}
          onChange={(page, size) => changeQuery({ ...query, keyword: normalizedSearch, size,
            page: size === query.size && normalizedSearch === query.keyword ? page - 1 : 0 })} />}
    </Card>
    {isAdmin && accessToken && modal?.token === accessToken && <CategoryFormModal key={modal.category?.id ?? 'create'}
      category={modal.category} sessionToken={accessToken} onRefresh={refresh} onClose={() => setModal(undefined)}
      onSaved={category => {
        setSaved({ token: accessToken, kind: modal.category ? 'update' : 'create', visible: true,
          createdId: modal.category ? undefined : category.id })
        setModal(undefined)
        if (!modal.category) changeQuery({ ...query, page: 0 })
        refresh()
      }} />}
    {isAdmin && accessToken && statusModal?.token === accessToken &&
      <CategoryStatusModal key={statusModal.category.id} category={statusModal.category} sessionToken={accessToken}
        onClose={() => setStatusModal(undefined)} onRefresh={refresh} onSaved={status => {
          setSaved({ token: accessToken, kind: status === 'ACTIVE' ? 'reactivate' : 'deactivate', visible: true })
          setStatusModal(undefined)
          refresh()
        }} />}
  </DashboardLayout>
}
