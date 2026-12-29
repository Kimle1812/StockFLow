import { useEffect, useRef, useState } from 'react'
import { Alert, Breadcrumb, Button, Card, Empty, Input, Pagination, Select, Skeleton, Space, Table, Tag, Tooltip } from 'antd'
import type { TableColumnsType } from 'antd'
import { isAxiosError } from 'axios'
import { Link, useSearchParams } from 'react-router-dom'
import { getProducts, getProductCategoryOptions, getProductStatistics } from '../api/productApi'
import type { Product, ProductCategoryOption, ProductPageResponse, ProductQuery, ProductStatistics, ProductStatus } from '../api/productApi'
import { readToken } from '../api/sessionToken'
import { useAuth } from '../auth/AuthContext'
import { CheckCircleOutlined, EditOutlined, EyeOutlined, PlusOutlined, SearchOutlined, StopOutlined } from '@ant-design/icons'
import CreateProductModal from './CreateProductModal'
import ProductDetailModal from './ProductDetailModal'
import EditProductModal from './EditProductModal'
import ProductStatusModal from './ProductStatusModal'
import { productCurrency } from './productFormatting'
import DashboardLayout from '../layouts/DashboardLayout'
import type { DashboardVariant } from '../layouts/DashboardLayout'

const columns: TableColumnsType<Product> = [
  { title: 'Mã sản phẩm', dataIndex: 'code', width: 132, ellipsis: true },
  { title: 'Tên sản phẩm', dataIndex: 'name', width: 174, ellipsis: true },
  { title: 'Danh mục', dataIndex: 'categoryName', width: 126, ellipsis: true },
  { title: 'Đơn vị tính', dataIndex: 'unit', width: 112, ellipsis: true },
  { title: 'Tồn tối thiểu', dataIndex: 'minimumStock', width: 132, align: 'right',
    render: (value: number) => value === 0 ? 'Chưa đặt' : value },
  { title: 'Giá nhập tham chiếu', dataIndex: 'purchasePrice', width: 160, align: 'right',
    render: (price: number) => productCurrency.format(price) },
  { title: 'Giá bán', dataIndex: 'sellingPrice', width: 108, align: 'right',
    render: (price: number) => productCurrency.format(price) },
  { title: 'Trạng thái', width: 160, fixed: 'right', render: (_, row) => row.status === 'ACTIVE'
    ? <Tag color="green">Đang kinh doanh</Tag> : <Tag>Ngừng kinh doanh</Tag> },
]

type Result<T> = { token: string; attempt: number } & ({ data: T } | { error: string })
const successMessages = {
  create: 'Thêm sản phẩm thành công.',
  edit: 'Cập nhật sản phẩm thành công.',
  deactivate: 'Ngừng kinh doanh sản phẩm thành công.',
  reactivate: 'Kinh doanh trở lại sản phẩm thành công.',
}

const defaultSort = 'createdAt,desc'
const pageSizes = [5, 10, 20, 50]
const sortOptions = [
  { value: defaultSort, label: 'Mới nhất' },
  { value: 'createdAt,asc', label: 'Cũ nhất' },
  { value: 'code,asc', label: 'Mã sản phẩm A–Z' },
  { value: 'code,desc', label: 'Mã sản phẩm Z–A' },
  { value: 'name,asc', label: 'Tên sản phẩm A–Z' },
  { value: 'name,desc', label: 'Tên sản phẩm Z–A' },
  { value: 'purchasePrice,asc', label: 'Giá nhập tăng dần' },
  { value: 'purchasePrice,desc', label: 'Giá nhập giảm dần' },
  { value: 'sellingPrice,asc', label: 'Giá bán tăng dần' },
  { value: 'sellingPrice,desc', label: 'Giá bán giảm dần' },
]

function numericParam(params: URLSearchParams, key: string, fallback: number) {
  const raw = params.get(key)
  return raw === null ? fallback : /^\d+$/.test(raw) ? Number(raw) : Number.NaN
}

function categoryFromUrl(raw: string | null) {
  if (raw === null || !/^\d+$/.test(raw)) return undefined
  const id = raw.replace(/^0+/, '')
  const max = '9223372036854775807'
  return id && (id.length < max.length || (id.length === max.length && id <= max)) ? id : undefined
}

function queryParams(query: ProductQuery) {
  const next = new URLSearchParams()
  if (query.keyword) next.set('keyword', query.keyword)
  if (query.categoryId) next.set('categoryId', query.categoryId)
  if (query.status) next.set('status', query.status)
  if (query.page) next.set('page', String(query.page))
  if (query.size && query.size !== 10) next.set('size', String(query.size))
  if (query.sort && query.sort !== defaultSort) next.set('sort', query.sort)
  return next
}

export default function ProductPage({ variant }: { variant: DashboardVariant }) {
  const { accessToken, user } = useAuth()
  const [params, setParams] = useSearchParams()
  const keyword = (params.get('keyword') ?? '').trim()
  const categoryId = categoryFromUrl(params.get('categoryId'))
  const rawStatus = params.get('status')
  const status = rawStatus === 'ACTIVE' || rawStatus === 'INACTIVE' ? rawStatus : undefined
  const page = numericParam(params, 'page', 0)
  const size = numericParam(params, 'size', 10)
  const sort = params.get('sort') ?? defaultSort
  const validSize = size >= 1 && size <= 100
  const isAdmin = user?.role === 'ADMIN'
  const invalidQuery = (params.has('categoryId') && !categoryId) || (params.has('status') && !status)
    || !validSize || !Number.isSafeInteger(page) || page < 0 || page * size > 2147483647
    || params.getAll('sort').length > 1 || !sortOptions.some(option => option.value === sort)
  const forbiddenQuery = !isAdmin && status === 'INACTIVE'
  const filtered = Boolean(keyword || categoryId || status)
  const scopeKey = queryParams({ keyword, categoryId, status }).toString()
  const queryKey = queryParams({ keyword, categoryId, status, page, size, sort }).toString()
  const [draft, setDraft] = useState<{ params: URLSearchParams; text: string }>()
  const searchText = draft?.params === params ? draft.text : keyword
  const pendingKeyword = searchText.trim()
  const requestId = useRef(0)
  const debounceTimer = useRef<number | undefined>(undefined)
  const recovery = useRef<{ queryKey: string; attempt: number } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [statsAttempt, setStatsAttempt] = useState(0)
  const [result, setResult] = useState<Result<ProductPageResponse> & { queryKey: string; scopeKey: string }>()
  const [statistics, setStatistics] = useState<Result<ProductStatistics>>()
  const [optionsAttempt, setOptionsAttempt] = useState(0)
  const [categoryOptions, setCategoryOptions] = useState<Result<ProductCategoryOption[]>>()
  const [modalToken, setModalToken] = useState<string>()
  const [saved, setSaved] = useState<{ token: string; mode: keyof typeof successMessages }>()
  const [detail, setDetail] = useState<{ id: number; token: string }>()
  const [editing, setEditing] = useState<{ id: number; token: string }>()
  const [statusChange, setStatusChange] = useState<{ product: Product; token: string }>()
  const current = !invalidQuery && !forbiddenQuery && result?.token === accessToken && result.attempt === attempt
    && result.queryKey === queryKey && pendingKeyword === keyword ? result : undefined
  const pageData = current && 'data' in current ? current.data : undefined
  const paginationData = result?.token === accessToken && result.scopeKey === scopeKey && 'data' in result
    ? result.data : undefined
  const products = pageData?.content
  const currentStats = statistics?.token === accessToken && statistics.attempt === statsAttempt ? statistics : undefined
  const currentOptions = categoryOptions?.token === accessToken && categoryOptions.attempt === optionsAttempt
    ? categoryOptions : undefined
  const categoryChoices = currentOptions && 'data' in currentOptions
    ? currentOptions.data.map(item => ({ value: String(item.id),
      label: item.name + (item.status === 'INACTIVE' ? ' (Ngừng sử dụng)' : '') })) : []
  if (categoryId && !categoryChoices.some(option => option.value === categoryId)) {
    categoryChoices.push({ value: categoryId, label: 'Danh mục đã chọn' })
  }
  const confirmed = saved?.token === accessToken ? saved : undefined

  useEffect(() => {
    if (!accessToken || invalidQuery || forbiddenQuery || pendingKeyword === keyword) return
    const timer = window.setTimeout(() => {
      if (readToken() === accessToken) setParams(queryParams({ keyword: pendingKeyword, categoryId, status, size, sort }))
    }, 350)
    debounceTimer.current = timer
    return () => window.clearTimeout(timer)
  }, [accessToken, categoryId, forbiddenQuery, invalidQuery, keyword, pendingKeyword, setParams, size, sort, status])

  useEffect(() => {
    if (!accessToken || invalidQuery || forbiddenQuery || pendingKeyword !== keyword) return
    const request = new AbortController()
    const id = ++requestId.current
    const isCurrent = () => !request.signal.aborted && readToken() === accessToken && requestId.current === id
    const query: ProductQuery = { keyword: keyword || undefined, categoryId, status, page, size, sort }
    const alreadyRecovered = recovery.current?.queryKey === queryKey && recovery.current.attempt === attempt
    if (!alreadyRecovered) recovery.current = null
    getProducts(request.signal, { ...query, page: page || undefined, size: size === 10 ? undefined : size,
      sort: sort === defaultSort ? undefined : sort }).then(data => {
      if (!isCurrent()) return
      const lastPage = Math.max(0, data.totalPages - 1)
      if (data.page > lastPage) {
        if (!alreadyRecovered) {
          const next = queryParams({ ...query, page: lastPage })
          recovery.current = { queryKey: next.toString(), attempt }
          setParams(next, { replace: true })
        } else {
          setResult({ token: accessToken, attempt, queryKey, scopeKey, error: 'Trang này đã thay đổi. Vui lòng tải lại danh sách.' })
        }
        return
      }
      recovery.current = null
      setResult({ token: accessToken, attempt, queryKey, scopeKey, data })
    }).catch((failure: unknown) => {
      const httpStatus = isAxiosError(failure) ? failure.response?.status : undefined
      const error = httpStatus === 400 ? 'Điều kiện tìm kiếm hoặc bộ lọc không hợp lệ.'
        : httpStatus === 403 ? 'Bạn không có quyền xem sản phẩm.' : 'Không thể tải danh sách sản phẩm.'
      if (isCurrent()) setResult({ token: accessToken, attempt, queryKey, scopeKey, error })
    })
    return () => request.abort()
  }, [accessToken, attempt, categoryId, forbiddenQuery, invalidQuery, keyword, page, pendingKeyword, queryKey, scopeKey, setParams, size, sort, status])

  useEffect(() => {
    if (!accessToken) return
    const request = new AbortController()
    const isCurrent = () => !request.signal.aborted && readToken() === accessToken
    getProductStatistics(request.signal).then(data => {
      if (isCurrent()) setStatistics({ token: accessToken, attempt: statsAttempt, data })
    }).catch(() => {
      if (isCurrent()) setStatistics({ token: accessToken, attempt: statsAttempt, error: 'Không thể tải thống kê sản phẩm.' })
    })
    return () => request.abort()
  }, [accessToken, statsAttempt])

  useEffect(() => {
    if (!accessToken) return
    const request = new AbortController()
    const isCurrent = () => !request.signal.aborted && readToken() === accessToken
    getProductCategoryOptions(request.signal).then(data => {
      if (isCurrent()) setCategoryOptions({ token: accessToken, attempt: optionsAttempt, data })
    }).catch(() => {
      if (isCurrent()) setCategoryOptions({ token: accessToken, attempt: optionsAttempt, error: 'Không thể tải danh mục bộ lọc.' })
    })
    return () => request.abort()
  }, [accessToken, optionsAttempt])

  function refresh() {
    setAttempt(value => value + 1)
    setStatsAttempt(value => value + 1)
    setOptionsAttempt(value => value + 1)
  }

  function commitQuery(query: ProductQuery) {
    window.clearTimeout(debounceTimer.current)
    const next = queryParams(query)
    if (next.toString() === params.toString()) {
      setDraft({ params, text: query.keyword ?? '' })
    } else {
      setParams(next)
    }
  }

  function changeFilters(nextCategory: string | undefined, nextStatus: ProductStatus | undefined) {
    commitQuery({ keyword: pendingKeyword, categoryId: nextCategory, status: nextStatus, size, sort })
  }

  function resetFilters() {
    commitQuery({ size: validSize ? size : 10 })
  }

  function changeKeyword(text: string) {
    setDraft({ params, text })
    if (!text.trim() && params.has('keyword')) commitQuery({ categoryId, status, size, sort })
  }

  return <DashboardLayout variant={variant}>
    <Breadcrumb items={[
      { title: <Link to={`/${variant}/dashboard`}>Tổng quan</Link> },
      { title: 'Sản phẩm' },
    ]} />
    <div className="category-toolbar">
      <p>Theo dõi danh sách sản phẩm trong kho.</p>
      {isAdmin && accessToken && <Button type="primary" icon={<PlusOutlined />}
        onClick={() => { setSaved(undefined); setModalToken(accessToken) }}>Thêm sản phẩm</Button>}
    </div>
    <Space wrap>
    <Input aria-label="Tìm theo mã hoặc tên sản phẩm" placeholder="Tìm theo mã hoặc tên sản phẩm..."
      prefix={<SearchOutlined />} allowClear value={searchText} style={{ width: 'min(360px, 70vw)' }}
      count={{ max: 100, strategy: value => Array.from(value.trim()).length,
        exceedFormatter: value => Array.from(value.trim()).slice(0, 100).join('') }}
      onChange={event => changeKeyword(event.target.value)} />
    <Select<string | undefined> aria-label="Lọc theo danh mục" placeholder="Tất cả danh mục" allowClear
      style={{ width: 220 }} value={categoryId} options={categoryChoices} loading={!currentOptions}
      onChange={value => changeFilters(value, forbiddenQuery ? undefined : status)} />
    {isAdmin && <Select<ProductStatus | undefined> aria-label="Lọc theo trạng thái" placeholder="Tất cả trạng thái" allowClear
      style={{ width: 186 }} value={status} options={[
        { value: 'ACTIVE', label: 'Đang kinh doanh' }, { value: 'INACTIVE', label: 'Ngừng kinh doanh' },
      ]} onChange={value => changeFilters(categoryId, value)} />}
    <Select aria-label="Sắp xếp" value={sortOptions.some(option => option.value === sort) ? sort : undefined}
      placeholder="Sắp xếp" options={sortOptions} style={{ width: 188 }}
      onChange={value => commitQuery({ keyword: pendingKeyword, categoryId, status, size, sort: value })} />
    <Button onClick={resetFilters} disabled={!params.size && !searchText}>Đặt lại</Button>
    </Space>
    {currentOptions && 'error' in currentOptions && <Alert type="error" showIcon title={currentOptions.error}
      action={<Button onClick={() => setOptionsAttempt(value => value + 1)}>Tải lại danh mục</Button>} />}
    {confirmed && <Alert type="success" showIcon title={successMessages[confirmed.mode]} />}
    {currentStats && 'data' in currentStats && <p className="category-counts">
      {isAdmin && <>Tổng sản phẩm: {currentStats.data.total} · </>}
      Đang kinh doanh: {currentStats.data.active}
      {isAdmin && <> · Ngừng kinh doanh: {currentStats.data.inactive}</>}
    </p>}
    {currentStats && 'error' in currentStats && <Alert type="error" showIcon title={currentStats.error}
      action={<Button onClick={() => setStatsAttempt(value => value + 1)}>Tải lại thống kê</Button>} />}
    {pageData && <p aria-live="polite">Hiển thị {products?.length ? pageData.page * pageData.size + 1 : 0}–{
      products?.length ? pageData.page * pageData.size + products.length : 0} trên {pageData.totalElements} sản phẩm</p>}
    <Card style={{ minWidth: 0 }}>
      {(invalidQuery || forbiddenQuery) && <Alert type="error" showIcon title={invalidQuery
        ? 'Bộ lọc trong đường dẫn không hợp lệ.' : 'Bạn không có quyền xem sản phẩm ngừng kinh doanh.'} />}
      {!current && !invalidQuery && !forbiddenQuery &&
        <div aria-busy="true" aria-label="Đang tải sản phẩm"><Skeleton active /></div>}
      {current && 'error' in current && <Alert type="error" showIcon title={current.error}
        action={<Button onClick={() => setAttempt(value => value + 1)}>Thử lại</Button>} />}
      {products && pageData && <Table<Product> rowKey="id" dataSource={products} columns={[{
        title: 'STT', width: 68, render: (_, _row, index) => pageData.page * pageData.size + index + 1,
      }, ...columns, {
        title: 'Thao tác', width: isAdmin ? 132 : 88, align: 'center', fixed: 'right', render: (_, row) => <>
          <Tooltip title="Xem chi tiết"><Button type="text" icon={<EyeOutlined />} aria-label="Xem chi tiết"
            onClick={() => { if (accessToken) setDetail({ id: row.id, token: accessToken }) }} /></Tooltip>
          {isAdmin && accessToken && <Tooltip title="Chỉnh sửa sản phẩm">
            <Button type="text" icon={<EditOutlined />} aria-label="Chỉnh sửa sản phẩm"
              onClick={() => { setSaved(undefined); setEditing({ id: row.id, token: accessToken }) }} />
          </Tooltip>}
          {isAdmin && accessToken && <Tooltip title={row.status === 'ACTIVE' ? 'Ngừng kinh doanh' : 'Kinh doanh trở lại'}>
            <Button type="text" danger={row.status === 'ACTIVE'}
              icon={row.status === 'ACTIVE' ? <StopOutlined /> : <CheckCircleOutlined />}
              aria-label={row.status === 'ACTIVE' ? 'Ngừng kinh doanh' : 'Kinh doanh trở lại'}
              onClick={() => { setSaved(undefined); setStatusChange({ product: row, token: accessToken }) }} />
          </Tooltip>}
        </>,
      }]} pagination={false}
        scroll={{ x: isAdmin ? 1304 : 1260 }} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={filtered ? 'Không tìm thấy sản phẩm phù hợp.' : 'Chưa có sản phẩm'} >
          {filtered && <><p>Thử thay đổi từ khóa hoặc bộ lọc.</p>
            {keyword && <Button onClick={() => changeKeyword('')}>Xóa từ khóa</Button>}</>}
        </Empty> }} />}
    </Card>
    {paginationData && !invalidQuery && !forbiddenQuery && <Pagination
      aria-label="Phân trang sản phẩm" current={page + 1} pageSize={size} total={paginationData.totalElements}
      locale={{ items_per_page: '/ trang', prev_page: 'Trang trước', next_page: 'Trang sau', page_size: 'Kích thước trang' }}
      showSizeChanger pageSizeOptions={pageSizes}
      onChange={(next, nextSize) => {
        commitQuery({ keyword: pendingKeyword, categoryId, status, sort, size: nextSize,
          page: nextSize !== size || pendingKeyword !== keyword ? 0 : next - 1 })
      }} />}
    {isAdmin && accessToken && modalToken === accessToken && <CreateProductModal token={accessToken}
      onRefresh={refresh}
      onClose={() => setModalToken(undefined)} onCreated={() => {
        setModalToken(undefined)
        setSaved({ token: accessToken, mode: 'create' })
        commitQuery({ keyword: pendingKeyword, categoryId, status, size, sort })
        refresh()
      }} />}
    {isAdmin && accessToken && editing?.token === accessToken && <EditProductModal key={editing.id} id={editing.id}
      token={accessToken} onClose={() => setEditing(undefined)} onRefresh={refresh}
      onSaved={() => {
        setEditing(undefined)
        setSaved({ token: accessToken, mode: 'edit' })
        refresh()
      }} />}
    {accessToken && detail?.token === accessToken &&
      <ProductDetailModal key={detail.id} id={detail.id} token={accessToken}
        onClose={() => setDetail(undefined)} onRefreshList={() => {
          setDetail(undefined)
          refresh()
        }} />}
    {isAdmin && accessToken && statusChange?.token === accessToken &&
      <ProductStatusModal key={statusChange.product.id} product={statusChange.product} token={accessToken}
        onClose={() => setStatusChange(undefined)} onRefresh={() => {
          setStatusChange(undefined)
          refresh()
        }} onSaved={status => {
          setStatusChange(undefined)
          setSaved({ token: accessToken, mode: status === 'INACTIVE' ? 'deactivate' : 'reactivate' })
          refresh()
        }} />}
  </DashboardLayout>
}
