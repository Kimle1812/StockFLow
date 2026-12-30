import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Form, Input, Modal, Tag } from 'antd'
import { isAxiosError } from 'axios'
import { createStaffAccount, type CreateStaffAccountRequest } from '../../api/staffAccountApi'
import { readToken } from '../../api/sessionToken'
import { confirmationRules, newPasswordRules } from '../../auth/passwordRules'

type Props = {
  token: string
  onClose: () => void
  onCreated: () => void
  onRefresh: () => void
}

const fields = ['fullName', 'email', 'phone', 'address', 'password', 'confirmPassword'] as const

export default function CreateStaffAccountModal({ token, onClose, onCreated, onRefresh }: Props) {
  const [form] = Form.useForm<CreateStaffAccountRequest>()
  const [saving, setSaving] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [error, setError] = useState('')
  const write = useRef<AbortController | null>(null)
  useEffect(() => () => write.current?.abort(), [])

  function close() {
    form.resetFields()
    onClose()
  }

  function cancel() {
    if (write.current) return
    if (fields.some(name => form.getFieldValue(name))) setDiscard(true)
    else close()
  }

  async function submit(values: CreateStaffAccountRequest) {
    if (write.current || uncertain || readToken() !== token) return
    const request = new AbortController()
    write.current = request
    const isCurrent = () => write.current === request && !request.signal.aborted && readToken() === token
    setSaving(true)
    setError('')
    try {
      await createStaffAccount(values, request.signal)
      if (!isCurrent()) return
      form.resetFields()
      onCreated()
    } catch (failure) {
      if (!isCurrent()) return
      const response = isAxiosError<{ errors?: Record<string, string> }>(failure) ? failure.response : undefined
      switch (response?.status) {
        case 401:
          break
        case 400: {
          const errors = response.data?.errors
          form.setFields(fields.flatMap(name => errors?.[name] ? [{ name, errors: [errors[name]] }] : []))
          setError('Vui lòng kiểm tra lại thông tin nhân viên.')
          break
        }
        case 409:
          form.setFields([{ name: 'email', errors: ['Email đã được sử dụng.'] }])
          break
        case 403:
          setError('Bạn không có quyền tạo tài khoản nhân viên.')
          break
        default:
          setUncertain(true)
          form.resetFields(['password', 'confirmPassword'])
          setError('Chưa thể xác nhận kết quả tạo tài khoản. Vui lòng kiểm tra danh sách nhân viên trước khi thực hiện lại.')
      }
    } finally {
      if (isCurrent()) {
        write.current = null
        setSaving(false)
      }
    }
  }

  return <>
    <Modal open centered width={760} title="Thêm nhân viên" onCancel={cancel} onOk={() => form.submit()}
      okText="Tạo tài khoản" cancelText="Hủy" cancelButtonProps={{ disabled: saving, className: 'stockflow-cancel-button' }}
      confirmLoading={saving} okButtonProps={{ disabled: saving || uncertain }} closable={!saving} keyboard={!saving}
      mask={{ closable: false }} styles={{ body: { maxHeight: 'calc(100dvh - 180px)', overflowY: 'auto' } }}>
      <p>Tạo tài khoản cho nhân viên kho.</p>
      {error && <Alert type={uncertain ? 'warning' : 'error'} showIcon title={error}
        action={uncertain && <Button onClick={() => { close(); onRefresh() }}>Tải lại danh sách</Button>} />}
      <Form form={form} layout="vertical" className="employee-create-form" disabled={saving || uncertain} onFinish={submit}>
        <Form.Item name="fullName" label="Họ và tên" rules={[
          { required: true, whitespace: true, message: 'Vui lòng nhập họ và tên.' },
          { min: 2, max: 100, transform: value => value?.trim(), message: 'Họ và tên phải từ 2 đến 100 ký tự.' },
        ]}><Input autoComplete="off" /></Form.Item>
        <Form.Item name="email" label="Email" rules={[
          { required: true, message: 'Vui lòng nhập email.' },
          { type: 'email', max: 254, transform: value => value?.trim(), message: 'Vui lòng nhập email hợp lệ.' },
        ]}><Input autoComplete="off" /></Form.Item>
        <Form.Item name="phone" label="Số điện thoại" rules={[
          { pattern: /^(?:0|\+84)[1-9][0-9]{8}$/, transform: value => value?.replace(/\s/g, ''),
            message: 'Nhập số bắt đầu bằng 0 hoặc +84 và 9 chữ số theo sau.' },
        ]}><Input inputMode="tel" autoComplete="off" /></Form.Item>
        <Form.Item label="Vai trò"><Input readOnly value="Nhân viên kho (STAFF)" /></Form.Item>
        <Form.Item name="password" label="Mật khẩu tạm thời" rules={newPasswordRules}>
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item name="confirmPassword" label="Xác nhận mật khẩu" dependencies={['password']}
          rules={confirmationRules('password')}><Input.Password autoComplete="new-password" /></Form.Item>
        <Form.Item className="employee-create-wide" name="address" label="Địa chỉ" rules={[
          { max: 255, transform: value => value?.trim(), message: 'Địa chỉ tối đa 255 ký tự.' },
        ]}><Input.TextArea rows={2} /></Form.Item>
        <Form.Item className="employee-create-wide" label="Trạng thái"><Tag color="green">Đang hoạt động</Tag></Form.Item>
      </Form>
    </Modal>
    {discard && <Modal open centered title="Bỏ thay đổi?" okText="Bỏ thay đổi" cancelText="Tiếp tục nhập"
      onOk={close} onCancel={() => setDiscard(false)}>Thông tin đã nhập sẽ bị xóa.</Modal>}
  </>
}
