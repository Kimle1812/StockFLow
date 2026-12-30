import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Form, Input, Modal, Skeleton, Tag } from 'antd'
import { isAxiosError } from 'axios'
import { getStaffDetail, updateStaffAccount, type StaffProfileUpdate, type StaffStatus } from '../../api/staffAccountApi'
import { readToken } from '../../api/sessionToken'

type Detail = Awaited<ReturnType<typeof getStaffDetail>>
type Load = { attempt: number } & ({ account: Detail } | { status?: number })
const fields = ['fullName', 'phone', 'address'] as const

function normalize(values: StaffProfileUpdate): StaffProfileUpdate {
  return { fullName: values.fullName?.trim() ?? '', phone: values.phone?.replace(/\s/g, '') || null,
    address: values.address?.trim() || null }
}

function loadError(status?: number) {
  if (status === 404) return 'Không tìm thấy tài khoản nhân viên.'
  if (status === 403) return 'Bạn không có quyền chỉnh sửa nhân viên.'
  if (status === 400) return 'Thông tin nhân viên không hợp lệ.'
  return 'Không thể tải thông tin nhân viên.'
}

export default function EditStaffAccountModal({ id, token, statusLabel, onClose, onUpdated, onRefreshList }: {
  id: number
  token: string
  statusLabel: (status: StaffStatus) => string
  onClose: () => void
  onUpdated: () => void
  onRefreshList: () => void
}) {
  const [form] = Form.useForm<StaffProfileUpdate>()
  const [attempt, setAttempt] = useState(0)
  const [load, setLoad] = useState<Load>()
  const [dirty, setDirty] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [missing, setMissing] = useState(false)
  const [error, setError] = useState('')
  const baseline = useRef('')
  const requestId = useRef(0)
  const write = useRef<AbortController | null>(null)
  const current = load?.attempt === attempt ? load : undefined
  const account = current && 'account' in current ? current.account : undefined
  const failure = current && 'status' in current ? current : undefined

  useEffect(() => {
    const controller = new AbortController()
    const request = ++requestId.current
    const isCurrent = () => !controller.signal.aborted && request === requestId.current && readToken() === token
    getStaffDetail(id, controller.signal).then(data => {
      if (!isCurrent()) return
      const values = normalize(data)
      baseline.current = JSON.stringify(values)
      form.setFieldsValue({ ...values, phone: values.phone ?? '', address: values.address ?? '' })
      setDirty(false)
      setLoad({ attempt, account: data })
    }).catch(reason => {
      const status = isAxiosError(reason) ? reason.response?.status : undefined
      if (isCurrent() && status !== 401) setLoad({ attempt, status })
    })
    return () => controller.abort()
  }, [attempt, form, id, token])

  useEffect(() => () => write.current?.abort(), [])

  function reload() {
    setUncertain(false)
    setError('')
    setAttempt(value => value + 1)
  }

  function close() {
    if (write.current) return
    if (dirty) setDiscard(true)
    else onClose()
  }

  async function submit(values: StaffProfileUpdate) {
    const payload = normalize(values)
    if (!account || missing || uncertain || write.current || readToken() !== token
      || JSON.stringify(payload) === baseline.current) return
    if (!navigator.onLine) {
      setError('Bạn đang ngoại tuyến. Hãy kiểm tra kết nối rồi lưu lại.')
      return
    }
    const controller = new AbortController()
    write.current = controller
    const isCurrent = () => !controller.signal.aborted && write.current === controller && readToken() === token
    setSaving(true)
    setError('')
    try {
      await updateStaffAccount(id, payload, controller.signal)
      if (isCurrent()) onUpdated()
    } catch (reason) {
      if (!isCurrent()) return
      const response = isAxiosError<{ errors?: Record<string, string> }>(reason) ? reason.response : undefined
      switch (response?.status) {
        case 401: break
        case 400: {
          const errors = response.data?.errors
          form.setFields(fields.flatMap(name => errors?.[name] ? [{ name, errors: [errors[name]] }] : []))
          setError('Vui lòng kiểm tra lại thông tin nhân viên.')
          break
        }
        case 403: setError(loadError(403)); break
        case 404: setMissing(true); setError(loadError(404)); break
        default:
          setUncertain(true)
          setError('Chưa thể xác nhận kết quả cập nhật. Vui lòng tải lại thông tin nhân viên để kiểm tra.')
      }
    } finally {
      if (isCurrent()) {
        write.current = null
        setSaving(false)
      }
    }
  }

  return <>
    <Modal open centered width={760} title="Chỉnh sửa nhân viên" onCancel={close} onOk={() => form.submit()}
      okText="Lưu thay đổi" cancelText="Hủy" cancelButtonProps={{ disabled: saving, className: 'stockflow-cancel-button' }}
      confirmLoading={saving} okButtonProps={{ disabled: !account || !dirty || saving || missing || uncertain }}
      closable={!saving} keyboard={!saving} mask={{ closable: false }}
      styles={{ body: { maxHeight: 'calc(100dvh - 180px)', overflowY: 'auto' } }}>
      <p>Cập nhật thông tin cá nhân của nhân viên kho.</p>
      {!current && <Skeleton active />}
      {failure && <Alert type="error" showIcon title={loadError(failure.status)}
        action={failure.status === 404 ? <Button onClick={onRefreshList}>Tải lại danh sách</Button>
          : !failure.status || failure.status >= 500 ? <Button onClick={reload}>Thử lại</Button> : undefined} />}
      {error && <Alert type={uncertain ? 'warning' : 'error'} showIcon title={error}
        action={uncertain ? <Button onClick={reload}>Tải lại thông tin</Button>
          : missing ? <Button onClick={onRefreshList}>Tải lại danh sách</Button> : undefined} />}
      <Form form={form} layout="vertical" className="employee-create-form employee-edit-form"
        onValuesChange={(_, values) => setDirty(JSON.stringify(normalize(values)) !== baseline.current)}
        disabled={saving || missing || uncertain} onFinish={submit}>
        {account && <>
          <Form.Item name="fullName" label="Họ và tên" rules={[
            { required: true, whitespace: true, message: 'Vui lòng nhập họ và tên.' },
            { min: 2, max: 100, transform: value => value?.trim(), message: 'Họ và tên phải từ 2 đến 100 ký tự.' },
          ]}><Input /></Form.Item>
          <Form.Item label="Email"><Input aria-label="Email" value={account.email} readOnly /></Form.Item>
          <Form.Item name="phone" label="Số điện thoại" rules={[
            { pattern: /^(?:0|\+84)[1-9][0-9]{8}$/, transform: value => value?.replace(/\s/g, ''),
              message: 'Nhập số bắt đầu bằng 0 hoặc +84 và 9 chữ số theo sau.' },
          ]}><Input inputMode="tel" /></Form.Item>
          <Form.Item label="Vai trò"><Input aria-label="Vai trò" readOnly value="Nhân viên kho (STAFF)" /></Form.Item>
          <Form.Item className="employee-create-wide" name="address" label="Địa chỉ" rules={[
            { max: 255, transform: value => value?.trim(), message: 'Địa chỉ tối đa 255 ký tự.' },
          ]}><Input.TextArea rows={2} /></Form.Item>
          <Form.Item className="employee-create-wide" label="Trạng thái"><Tag>{statusLabel(account.status)}</Tag></Form.Item>
        </>}
      </Form>
    </Modal>
    {discard && <Modal open centered title="Bỏ thay đổi?" okText="Bỏ thay đổi" cancelText="Tiếp tục chỉnh sửa"
      onOk={onClose} onCancel={() => setDiscard(false)}>Thông tin đã chỉnh sửa sẽ bị bỏ.</Modal>}
  </>
}
