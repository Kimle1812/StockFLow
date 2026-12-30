import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Col, Form, Input, InputNumber, Modal, Row, Select, Tag } from 'antd'
import { isAxiosError } from 'axios'
import { Link } from 'react-router-dom'
import { getCategories } from '../api/categoryApi'
import type { Category } from '../api/categoryApi'
import { createProduct, getProductById, productCodeExists, updateProduct } from '../api/productApi'
import type { CreateProductRequest, Product, UpdateProductRequest } from '../api/productApi'
import { readToken } from '../api/sessionToken'

const fields = ['code', 'name', 'categoryId', 'unit', 'purchasePrice', 'sellingPrice', 'minimumStock', 'description'] as const
type ProductFormValues = Omit<CreateProductRequest, 'minimumStock'> & { minimumStock: string }
const maximumMinimumStock = 2147483647
const priceFormat = /^[0-9]{1,13}(?:\.[0-9]{1,2})?$/
const limit = (max: number) => ({
  validator: (_: unknown, value?: string) => [...(value?.trim() ?? '')].length <= max
    ? Promise.resolve() : Promise.reject(new Error(`Tối đa ${max} ký tự.`)),
})
const priceRule = {
  validator: (_: unknown, value?: string) => !value || priceFormat.test(value)
    ? Promise.resolve() : Promise.reject(new Error('Giá không âm, tối đa 13 chữ số nguyên và 2 chữ số thập phân.')),
}

function normalizePrice(value: string | number | undefined) {
  const [integer, fraction] = String(value ?? '').split('.')
  const decimals = fraction?.replace(/0+$/, '')
  return integer.replace(/^0+(?=\d)/, '') + (decimals ? '.' + decimals : '')
}

function editableSignature(value: Partial<Omit<UpdateProductRequest, 'minimumStock'> & { minimumStock: string | number }>) {
  return JSON.stringify([value.name?.trim(), value.categoryId, value.unit?.trim(),
    normalizePrice(value.purchasePrice), normalizePrice(value.sellingPrice), value.description?.trim() || '',
    value.minimumStock === '' ? null : Number(value.minimumStock)])
}

export default function ProductFormModal({ product, token, onClose, onCreated, onRefresh }: {
  product?: Product
  token: string
  onClose: () => void
  onCreated: () => void
  onRefresh: () => void
}) {
  const [form] = Form.useForm<ProductFormValues>()
  const [query, setQuery] = useState({ keyword: '', page: 0, attempt: 0 })
  const [loaded, setLoaded] = useState<{ query: typeof query; rows: Category[]; last: boolean; total: number }>()
  const [loadError, setLoadError] = useState<typeof query>()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [uncertainCode, setUncertainCode] = useState<string>()
  const [checking, setChecking] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [missing, setMissing] = useState(false)
  const [dirty, setDirty] = useState(false)
  const inFlight = useRef(false)
  const mounted = useRef(false)
  const checkRequest = useRef<AbortController | null>(null)
  const uncertainUpdate = useRef<UpdateProductRequest | null>(null)
  const categoryId = Form.useWatch('categoryId', form)
  const currentUnit = Form.useWatch('unit', form) ?? product?.unit ?? ''
  const initialValues = product ? {
    code: product.code, name: product.name, categoryId: product.categoryId, unit: product.unit,
    purchasePrice: String(product.purchasePrice), sellingPrice: String(product.sellingPrice),
    description: product.description ?? '',
    minimumStock: String(product.minimumStock),
  } : { minimumStock: '0' }
  const isCurrent = () => mounted.current && readToken() === token
  const loading = loaded?.query !== query && loadError !== query
  const options = loaded?.query.keyword === query.keyword && loaded.query.attempt === query.attempt
    ? loaded.rows : []
  const categoryOptions = options.map(row => ({ value: row.id, label: row.name }))
  if (product && !categoryOptions.some(option => option.value === product.categoryId)) {
    categoryOptions.unshift({ value: product.categoryId,
      label: product.categoryName + (product.categoryStatus === 'INACTIVE' ? ' (Ngừng sử dụng)' : '') })
  }

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; checkRequest.current?.abort() }
  }, [])

  useEffect(() => {
    const request = new AbortController()
    const current = () => !request.signal.aborted && readToken() === token
    const timer = window.setTimeout(() => {
      getCategories({ status: 'ACTIVE', keyword: query.keyword || undefined, page: query.page, size: 20 }, request.signal)
        .then(page => {
          if (current()) setLoaded(previous => ({
            query, last: page.last, total: page.totalElements,
            rows: query.page > 0 && previous?.query.keyword === query.keyword && previous.query.attempt === query.attempt
              ? [...new Map([...previous.rows, ...page.content].map(row => [row.id, row])).values()] : page.content,
          }))
        }).catch(() => { if (current()) setLoadError(query) })
    }, query.keyword && query.page === 0 ? 350 : 0)
    return () => { window.clearTimeout(timer); request.abort() }
  }, [query, token])

  function refreshCategories() {
    setQuery(previous => ({ ...previous, page: 0, attempt: previous.attempt + 1 }))
  }

  async function checkList() {
    if (checkRequest.current || !uncertainCode || !isCurrent()) return
    const request = new AbortController()
    checkRequest.current = request
    setChecking(true)
    try {
      if (product) {
        const latest = await getProductById(product.id, request.signal)
        if (!isCurrent()) return
        onRefresh()
        const desired = uncertainUpdate.current
        const latestValues = { ...latest, purchasePrice: String(latest.purchasePrice),
          sellingPrice: String(latest.sellingPrice), description: latest.description ?? '' }
        setError(desired && editableSignature(latestValues) === editableSignature(desired)
          ? 'Dữ liệu hiện tại khớp với thông tin đã gửi. Bạn có thể đóng biểu mẫu và xem lại sản phẩm.'
          : 'Dữ liệu hiện tại khác thông tin đã gửi. Hãy đóng và mở lại biểu mẫu để lấy dữ liệu mới nhất.')
        return
      }
      if (!uncertainCode) return
      const exists = await productCodeExists(uncertainCode, request.signal)
      if (!isCurrent()) return
      onRefresh()
      if (exists) {
        setError('Danh sách đã có mã sản phẩm này. Hãy đóng biểu mẫu và kiểm tra sản phẩm đã lưu.')
      } else {
        setUncertainCode(undefined)
        setError('Danh sách hiện chưa có mã này. Bạn có thể kiểm tra thông tin rồi gửi lại.')
      }
    } catch {
      if (isCurrent()) setError('Không thể tải danh sách để xác nhận kết quả. Vui lòng kiểm tra lại.')
    } finally {
      checkRequest.current = null
      if (isCurrent()) setChecking(false)
    }
  }

  async function submit(values: ProductFormValues) {
    if (inFlight.current || uncertainCode || !isCurrent()) return
    inFlight.current = true
    setSubmitting(true)
    setError('')
    const code = product?.code ?? values.code.trim().toUpperCase()
    const editable: UpdateProductRequest = {
      name: values.name, categoryId: values.categoryId, unit: values.unit,
      purchasePrice: String(values.purchasePrice), sellingPrice: String(values.sellingPrice),
      minimumStock: Number(values.minimumStock),
      description: values.description,
    }
    try {
      if (product) await updateProduct(product.id, editable)
      else await createProduct({ ...editable, code })
      if (isCurrent()) onCreated()
    } catch (failure) {
      if (!isCurrent()) return
      if (isAxiosError<{ code?: string; errors?: Record<string, string> }>(failure)) {
        const response = failure.response
        if (!response) {
          setUncertainCode(code)
          if (product) uncertainUpdate.current = editable
          setError(product
            ? 'Chưa xác nhận được kết quả cập nhật. Vui lòng kiểm tra lại thông tin sản phẩm trước khi thử lại.'
            : 'Chưa xác nhận được kết quả tạo sản phẩm. Vui lòng tải lại danh sách để kiểm tra trước khi thử lại.')
          return
        }
        if (response.status === 403) {
          setError(product ? 'Bạn không có quyền chỉnh sửa sản phẩm.' : 'Bạn không có quyền tạo sản phẩm.')
          return
        }
        if (response.data?.code === 'CATEGORY_NOT_FOUND' || response.data?.code === 'CATEGORY_INACTIVE') {
          form.setFieldValue('categoryId', undefined)
          refreshCategories()
        }
        if (response.data?.code === 'PRODUCT_NOT_FOUND') {
          setMissing(true)
          setError('Không tìm thấy sản phẩm.')
          return
        }
        const errors = response.data?.errors
        const invalid = fields.flatMap(name => errors?.[name] ? [{ name, errors: [errors[name]] }] : [])
        if (invalid.length) { form.setFields(invalid); return }
        if (response.status === 400) { setError('Thông tin sản phẩm không hợp lệ. Vui lòng kiểm tra lại.'); return }
      }
      setError(product ? 'Không thể cập nhật sản phẩm. Vui lòng thử lại.' : 'Không thể tạo sản phẩm. Vui lòng thử lại.')
    } finally {
      inFlight.current = false
      if (isCurrent()) setSubmitting(false)
    }
  }

  const noCategories = !product && loaded?.query === query && loaded.total === 0 && !query.keyword
  return <><Modal open centered title={product ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'} width={680}
    styles={{ body: { maxHeight: 'calc(100dvh - 150px)', overflowX: 'hidden', overflowY: 'auto' } }}
    okText={product ? 'Lưu thay đổi' : 'Thêm sản phẩm'} cancelText="Hủy"
    confirmLoading={submitting} okButtonProps={{ disabled: submitting || !categoryId || Boolean(uncertainCode) || missing || Boolean(product && !dirty) }}
    cancelButtonProps={{ className: 'stockflow-cancel-button', disabled: submitting }} closable={!submitting} keyboard={!submitting}
    mask={{ closable: !submitting }} onOk={() => form.submit()}
    onCancel={() => {
      if (inFlight.current) return
      if (product && editableSignature(form.getFieldsValue()) !== editableSignature(initialValues)) setDiscard(true)
      else onClose()
    }}>
    <p>{product ? 'Cập nhật thông tin sản phẩm trong hệ thống.' : 'Nhập thông tin sản phẩm mới vào hệ thống quản lý kho.'}</p>
    {product && <p>Trạng thái: <Tag color={product.status === 'ACTIVE' ? 'green' : undefined}>
      {product.status === 'ACTIVE' ? 'Đang kinh doanh' : 'Ngừng kinh doanh'}</Tag></p>}
    {error && <Alert type="error" showIcon title={error} action={missing
      ? <Button onClick={() => { onRefresh(); onClose() }}>Tải lại danh sách</Button>
      : uncertainCode && <Button loading={checking} onClick={checkList}>
        {product ? 'Kiểm tra sản phẩm' : 'Kiểm tra danh sách'}</Button>} />}
    {loadError === query && <Alert type="error" showIcon title="Không thể tải danh mục."
      action={<Button onClick={refreshCategories}>Thử lại</Button>} />}
    {noCategories && <Alert type="info" showIcon
      title="Chưa có danh mục đang sử dụng. Vui lòng tạo hoặc kích hoạt danh mục trước khi thêm sản phẩm."
      action={<Link to="/admin/categories">Đến Danh mục</Link>} />}
    <Form form={form} layout="vertical" disabled={submitting} initialValues={initialValues} onFinish={submit}
      onValuesChange={(_, values: ProductFormValues) => {
        if (product) setDirty(editableSignature(values) !== editableSignature(initialValues))
      }}>
      <Row gutter={16}>
        <Col xs={24} sm={12}><Form.Item name="code" label="Mã sản phẩm" rules={product ? undefined : [
          { required: true, transform: (value?: string) => value?.trim(), message: 'Vui lòng nhập mã sản phẩm.' },
          { pattern: /^[A-Za-z0-9_-]{1,30}$/, transform: (value?: string) => value?.trim(),
            message: 'Mã gồm tối đa 30 chữ cái ASCII, chữ số, dấu gạch ngang hoặc gạch dưới.' },
        ]}><Input readOnly={Boolean(product)} /></Form.Item></Col>
        <Col xs={24} sm={12}><Form.Item name="name" label="Tên sản phẩm" rules={[
          { required: true, transform: (value?: string) => value?.trim(), message: 'Vui lòng nhập tên sản phẩm.' }, limit(150),
        ]}><Input /></Form.Item></Col>
        <Col xs={24} sm={12}><Form.Item name="categoryId" label="Danh mục"
          rules={[{ required: true, message: 'Vui lòng chọn danh mục.' }]}>
          <Select showSearch={{ filterOption: false, onSearch: keyword =>
            setQuery(previous => ({ ...previous, keyword: [...keyword.trim()].slice(0, 100).join(''), page: 0 })) }}
            loading={loading} options={categoryOptions}
            notFoundContent={loading ? 'Đang tải danh mục…' : 'Không tìm thấy danh mục'}
            popupRender={menu => <>{menu}{loaded?.query === query && !loaded.last &&
              <Button type="link" onMouseDown={event => event.preventDefault()}
                onClick={() => setQuery(previous => ({ ...previous, page: previous.page + 1 }))}>Tải thêm</Button>}</>} />
        </Form.Item></Col>
        <Col xs={24} sm={12}><Form.Item name="unit" label="Đơn vị tính" rules={[
          { required: true, transform: (value?: string) => value?.trim(), message: 'Vui lòng nhập đơn vị tính.' }, limit(30),
        ]}><Input /></Form.Item></Col>
        <Col xs={24} sm={12}><Form.Item name="purchasePrice" label="Giá nhập tham chiếu"
          rules={[{ required: true, message: 'Vui lòng nhập giá nhập.' }, priceRule]}>
          <InputNumber<string> stringMode controls={false} style={{ width: '100%' }} />
        </Form.Item></Col>
        <Col xs={24} sm={12}><Form.Item name="sellingPrice" label="Giá bán"
          rules={[{ required: true, message: 'Vui lòng nhập giá bán.' }, priceRule]}>
          <InputNumber<string> stringMode controls={false} style={{ width: '100%' }} />
        </Form.Item></Col>
        <Col span={24}><Form.Item name="description" label="Mô tả" rules={[limit(500)]}><Input.TextArea rows={3} /></Form.Item></Col>
        <Col span={24}><Form.Item name="minimumStock" label="Ngưỡng tồn kho tối thiểu"
          extra="Thiết lập số lượng tối thiểu cần duy trì. Nhập 0 nếu chưa muốn bật cảnh báo theo ngưỡng."
          rules={[{ required: true, message: 'Vui lòng nhập ngưỡng tồn kho tối thiểu.' }, {
            validator: (_, value?: string) => value === undefined || value === ''
              || (/^\d+$/.test(value) && Number(value) <= maximumMinimumStock)
              ? Promise.resolve() : Promise.reject(new Error('Nhập số nguyên từ 0 đến 2147483647.')),
          }]}>
          <Input inputMode="numeric" suffix={<span>{currentUnit.trim()}</span>} />
        </Form.Item></Col>
        {product && currentUnit.trim() !== product.unit && <Col span={24}>
          <Alert type="info" showIcon title="Hãy kiểm tra lại ngưỡng tồn kho theo đơn vị tính mới." />
        </Col>}
      </Row>
    </Form>
  </Modal>
    {discard && <Modal open title="Bỏ thay đổi?" okText="Bỏ thay đổi" cancelText="Tiếp tục chỉnh sửa"
      onCancel={() => setDiscard(false)} onOk={onClose}>
      Các chỉnh sửa chưa lưu sẽ bị bỏ.
    </Modal>}
  </>
}
