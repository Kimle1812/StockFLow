import { useRef, useState } from 'react'
import { Alert, Button, Card, Form, Input, Space } from 'antd'
import { LockOutlined } from '@ant-design/icons'
import { isAxiosError } from 'axios'
import { useNavigate } from 'react-router-dom'
import type { ChangePasswordRequest } from '../api/authApi'
import { readToken } from '../api/sessionToken'
import { useAuth } from '../auth/AuthContext'
import { confirmationRules, newPasswordRules, requiredPasswordRules } from '../auth/passwordRules'
import DashboardLayout from '../layouts/DashboardLayout'
import type { DashboardVariant } from '../layouts/DashboardLayout'

const fields = ['currentPassword', 'newPassword', 'confirmPassword'] as const
type PasswordError = { message?: string; errors?: Partial<Record<typeof fields[number], string>> }

export default function ChangePasswordPage({ variant }: { variant: DashboardVariant }) {
  const [form] = Form.useForm<ChangePasswordRequest>()
  const { accessToken, changePassword } = useAuth()
  const navigate = useNavigate()
  const inFlight = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(request: ChangePasswordRequest) {
    if (inFlight.current || !accessToken || readToken() !== accessToken) return
    inFlight.current = true
    setSaving(true)
    setError('')
    try {
      await changePassword(request)
      form.resetFields()
    } catch (failure) {
      if (readToken() !== accessToken) return
      if (isAxiosError<PasswordError>(failure)) {
        const response = failure.response
        if (!response || response.status >= 500) {
          form.resetFields()
          setError('Chưa xác định được kết quả đổi mật khẩu. Hãy kiểm tra phiên hoặc đăng nhập lại trước khi thử tiếp.')
          return
        }
        const errors = response.data?.errors
        const invalid = fields.flatMap(name => {
          const message = errors?.[name]
          return message ? [{ name, errors: [message] }] : []
        })
        if (invalid.length) form.setFields(invalid)
        else setError(response.status === 403 ? 'Bạn không có quyền thực hiện thao tác này.'
          : response.data?.message ?? 'Không thể đổi mật khẩu. Vui lòng thử lại.')
      } else setError('Không thể đổi mật khẩu. Vui lòng thử lại.')
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return <DashboardLayout variant={variant}>
    <Card className="change-password-card">
      <p>Mật khẩu mới cần ít nhất 8 ký tự, tối đa 72 byte UTF-8, khác mật khẩu hiện tại và khớp với phần xác nhận.</p>
      {error && <Alert className="profile-feedback" type="error" title={error} showIcon />}
      <Form<ChangePasswordRequest> layout="vertical" form={form} disabled={saving} onFinish={submit}>
        <Form.Item label="Mật khẩu hiện tại" name="currentPassword" rules={requiredPasswordRules}>
          <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
        </Form.Item>
        <Form.Item label="Mật khẩu mới" name="newPassword" dependencies={['currentPassword']} rules={[
          ...newPasswordRules,
          ({ getFieldValue }) => ({ validator: (_, value?: string) => !value || value !== getFieldValue('currentPassword')
            ? Promise.resolve()
            : Promise.reject(new Error('Mật khẩu mới phải khác mật khẩu hiện tại.')) }),
        ]}>
          <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
        </Form.Item>
        <Form.Item label="Xác nhận mật khẩu mới" name="confirmPassword" dependencies={['newPassword']} rules={confirmationRules('newPassword')}>
          <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
        </Form.Item>
        <Space>
          <Button className="stockflow-cancel-button" onClick={() => { form.resetFields(); void navigate('/' + variant + '/profile') }}>Hủy</Button>
          <Button type="primary" htmlType="submit" loading={saving} disabled={saving}>Đổi mật khẩu</Button>
        </Space>
      </Form>
    </Card>
  </DashboardLayout>
}
