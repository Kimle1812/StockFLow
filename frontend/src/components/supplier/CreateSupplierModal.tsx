import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Form, Input, Modal } from 'antd'
import { isAxiosError } from 'axios'
import { createSupplier } from '../../api/supplierApi'
import type { CreateSupplierRequest } from '../../api/supplierApi'
import { readToken } from '../../api/sessionToken'

import SupplierFormFields from './SupplierFormFields'
import { editableFields, formatRule, lengthRule, normalize, normalizeDetails } from './supplierForm'

const fields = ['code', ...editableFields] as const

function normalizeCode(value?: string | null) {
  const trimmed = normalize(value)
  return trimmed && /^[A-Za-z0-9_-]+$/.test(trimmed) ? trimmed.toUpperCase() : trimmed
}

export default function CreateSupplierModal({ token, onClose, onCreated, onRefresh }: {
  token: string
  onClose: () => void
  onCreated: () => void
  onRefresh: () => void
}) {
  const [form] = Form.useForm<CreateSupplierRequest>()
  const request = useRef<AbortController | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [error, setError] = useState('')
  const [uncertain, setUncertain] = useState(false)

  useEffect(() => () => request.current?.abort(), [])

  function cancel() {
    if (request.current) return
    if (fields.some(field => normalize(form.getFieldValue(field)))) setDiscard(true)
    else onClose()
  }

  async function submit(values: CreateSupplierRequest) {
    if (request.current || readToken() !== token) return
    const controller = new AbortController()
    request.current = controller
    const isCurrent = () => !controller.signal.aborted && readToken() === token && request.current === controller
    setSubmitting(true)
    setError('')
    setUncertain(false)
    const payload: CreateSupplierRequest = {
      code: normalizeCode(values.code) ?? '',
      ...normalizeDetails(values),
    }

    try {
      await createSupplier(payload, controller.signal)
      if (isCurrent()) onCreated()
    } catch (failure) {
      if (!isCurrent()) return
      const response = isAxiosError<{ code?: string; errors?: Record<string, string> }>(failure) ? failure.response : undefined
      if (response?.status === 401) return
      if (response?.status === 409 && response.data?.code === 'SUPPLIER_CODE_ALREADY_EXISTS') {
        form.setFields([{ name: 'code', errors: ['Mã nhà cung cấp đã tồn tại.'] }])
      } else if (response?.status === 400) {
        const errors = response.data?.errors
        form.setFields(fields.flatMap(name => errors?.[name] ? [{ name, errors: [errors[name]] }] : []))
        setError('Vui lòng kiểm tra lại thông tin nhà cung cấp.')
      } else if (response?.status === 403) {
        setError('Bạn không có quyền thêm nhà cung cấp.')
      } else {
        setUncertain(true)
        setError('Chưa thể xác nhận kết quả tạo nhà cung cấp. Vui lòng kiểm tra lại danh sách trước khi thực hiện lại.')
      }
    } finally {
      if (isCurrent()) {
        request.current = null
        setSubmitting(false)
      }
    }
  }

  return (
    <>
      <Modal open centered width={780} title="Thêm nhà cung cấp" onCancel={cancel} onOk={() => form.submit()}
        okText="Thêm nhà cung cấp" cancelText="Hủy" confirmLoading={submitting}
        closable={!submitting} keyboard={!submitting} mask={{ closable: !submitting }}
        cancelButtonProps={{ disabled: submitting, className: 'stockflow-cancel-button' }}
        styles={{ body: { maxHeight: 'calc(100dvh - 200px)', overflowY: 'auto', paddingInline: 4 } }}>
        <p className="supplier-create-description">Nhập thông tin nhà cung cấp mới vào hệ thống.</p>
        {error && <Alert type="error" showIcon title={error}
          action={uncertain && <Button onClick={onRefresh}>Tải lại danh sách</Button>} />}
        <Form form={form} layout="vertical" className="supplier-create-form" disabled={submitting} onFinish={submit}>
          <Form.Item label="Mã nhà cung cấp" name="code" required rules={[
            { required: true, whitespace: true, message: 'Vui lòng nhập mã nhà cung cấp.' },
            lengthRule('code'), formatRule(/^[A-Za-z0-9_-]+$/, 'Mã chỉ được chứa chữ cái ASCII, số, gạch ngang và gạch dưới.'),
          ]}><Input onBlur={event => form.setFieldValue('code', normalizeCode(event.target.value) ?? '')} /></Form.Item>
          <SupplierFormFields />
        </Form>
      </Modal>
      {discard && <Modal open centered title="Bỏ thay đổi?" okText="Bỏ thay đổi" cancelText="Tiếp tục nhập"
        onOk={onClose} onCancel={() => setDiscard(false)}>
        Thông tin đã nhập sẽ bị bỏ.
      </Modal>}
    </>
  )
}
