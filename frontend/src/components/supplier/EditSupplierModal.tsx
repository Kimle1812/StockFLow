import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Form, Input, Modal, Skeleton, Tag } from 'antd'
import { isAxiosError } from 'axios'
import { getSupplierById, updateSupplier } from '../../api/supplierApi'
import type { Supplier, UpdateSupplierRequest } from '../../api/supplierApi'
import { readToken } from '../../api/sessionToken'
import SupplierFormFields from './SupplierFormFields'
import { editableFields, normalizeDetails } from './supplierForm'

type Load = { attempt: number; supplier: Supplier } | { attempt: number; message: string; retryable: boolean }

function loadError(status?: number) {
  if (status === 400) return 'Thông tin nhà cung cấp không hợp lệ.'
  if (status === 403) return 'Bạn không có quyền chỉnh sửa nhà cung cấp.'
  if (status === 404) return 'Không tìm thấy nhà cung cấp.'
  return 'Không thể tải thông tin nhà cung cấp. Vui lòng thử lại.'
}

export default function EditSupplierModal({ id, token, onClose, onUpdated, onRefresh }: {
  id: number
  token: string
  onClose: () => void
  onUpdated: () => void
  onRefresh: () => void
}) {
  const [form] = Form.useForm<UpdateSupplierRequest>()
  const [attempt, setAttempt] = useState(0)
  const [load, setLoad] = useState<Load>()
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [error, setError] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const [missing, setMissing] = useState(false)
  const loadRequestId = useRef(0)
  const write = useRef<AbortController | null>(null)
  const baseline = useRef('')
  const validId = Number.isSafeInteger(id) && id > 0
  const current = load?.attempt === attempt ? load : undefined
  const supplier = current && 'supplier' in current ? current.supplier : undefined

  useEffect(() => {
    if (!validId) return
    const controller = new AbortController()
    const requestId = ++loadRequestId.current
    const isCurrent = () => !controller.signal.aborted && requestId === loadRequestId.current && readToken() === token
    getSupplierById(id, controller.signal).then(data => {
      if (!isCurrent()) return
      const normalized = normalizeDetails(data)
      baseline.current = JSON.stringify(normalized)
      form.setFieldsValue(Object.fromEntries(Object.entries(normalized).map(([key, value]) => [key, value ?? ''])))
      setDirty(false)
      setLoad({ attempt, supplier: data })
    }).catch(failure => {
      if (!isCurrent()) return
      const status = isAxiosError(failure) ? failure.response?.status : undefined
      if (status !== 401) setLoad({ attempt, message: loadError(status), retryable: status === undefined || status >= 500 })
    })
    return () => controller.abort()
  }, [id, token, attempt, form, validId])

  useEffect(() => () => write.current?.abort(), [])

  function cancel() {
    if (write.current) return
    if (dirty) setDiscard(true)
    else onClose()
  }

  async function submit(values: UpdateSupplierRequest) {
    if (!supplier || write.current || missing || readToken() !== token) return
    const payload = normalizeDetails(values)
    if (JSON.stringify(payload) === baseline.current) return
    const controller = new AbortController()
    write.current = controller
    const isCurrent = () => !controller.signal.aborted && write.current === controller && readToken() === token
    setSaving(true)
    setError('')
    setUncertain(false)
    try {
      await updateSupplier(id, payload, controller.signal)
      if (isCurrent()) onUpdated()
    } catch (failure) {
      if (!isCurrent()) return
      const response = isAxiosError<{ errors?: Record<string, string> }>(failure) ? failure.response : undefined
      switch (response?.status) {
        case 401: return
        case 400: {
          const fields = response.data?.errors
          form.setFields(editableFields.flatMap(name => fields?.[name] ? [{ name, errors: [fields[name]] }] : []))
          setError('Vui lòng kiểm tra lại thông tin nhà cung cấp.')
          break
        }
        case 403: setError(loadError(403)); break
        case 404: setMissing(true); setError(loadError(404)); break
        default:
          setUncertain(true)
          setError('Chưa thể xác nhận kết quả cập nhật. Vui lòng kiểm tra lại danh sách trước khi lưu lại.')
      }
    } finally {
      if (isCurrent()) {
        write.current = null
        setSaving(false)
      }
    }
  }

  return <>
    <Modal open centered width={780} title="Chỉnh sửa nhà cung cấp" onCancel={cancel} onOk={() => form.submit()}
      cancelText="Hủy" okText="Lưu thay đổi" confirmLoading={saving} closable={!saving} keyboard={!saving}
      mask={{ closable: !saving }} okButtonProps={{ disabled: !supplier || !dirty || missing || saving }}
      cancelButtonProps={{ disabled: saving, className: 'stockflow-cancel-button' }}
      styles={{ body: { maxHeight: 'calc(100dvh - 200px)', overflowY: 'auto', paddingInline: 4 } }}>
      <p className="supplier-create-description">Mã nhà cung cấp và trạng thái không thay đổi khi chỉnh sửa.</p>
      {!validId && <Alert type="error" showIcon title={loadError(400)} />}
      {validId && !current && <div aria-busy="true" aria-label="Đang tải biểu mẫu nhà cung cấp"><Skeleton active /></div>}
      {current && 'message' in current && <Alert type="error" showIcon title={current.message}
        action={current.retryable && <Button onClick={() => setAttempt(value => value + 1)}>Thử lại</Button>} />}
      {error && <Alert type="error" showIcon title={error}
        action={(uncertain || missing) && <Button onClick={onRefresh}>Tải lại danh sách</Button>} />}
      <Form form={form} layout="vertical" className="supplier-create-form" disabled={saving || missing}
        onValuesChange={(_, values) => setDirty(JSON.stringify(normalizeDetails(values)) !== baseline.current)}
        onFinish={submit}>
        {supplier && <>
          <Form.Item label="Mã nhà cung cấp">
            <Input value={supplier.code} readOnly aria-label="Mã nhà cung cấp" />
          </Form.Item>
          <SupplierFormFields />
          <Tag className={`supplier-status supplier-status-${supplier.status}`}>
            {supplier.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng sử dụng'}
          </Tag>
        </>}
      </Form>
    </Modal>
    {discard && <Modal open centered title="Bỏ thay đổi?" okText="Bỏ thay đổi" cancelText="Tiếp tục chỉnh sửa"
      onOk={onClose} onCancel={() => setDiscard(false)}>
      Thông tin đã chỉnh sửa sẽ bị bỏ.
    </Modal>}
  </>
}
