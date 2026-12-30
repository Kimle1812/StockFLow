import { useRef, useState } from 'react'
import type { ComponentProps } from 'react'
import { isAxiosError } from 'axios'
import { Alert, Button, Checkbox, Form, Input } from 'antd'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { register } from '../api/authApi'
import type { RegisterRequest, RegistrationErrorResponse } from '../api/authApi'
import AuthLayout from '../layouts/AuthLayout'
import { dashboardPath, useAuth } from '../auth/AuthContext'
import type { LoginRequest } from '../api/authApi'
import { confirmationRules, newPasswordRules, requiredPasswordRules } from '../auth/passwordRules'

const emailRules = [{ required: true, message: 'Vui lòng nhập email.' }, { type: 'email' as const, message: 'Email không hợp lệ.' }]

function AuthPassword({ label, disabled, ...props }: ComponentProps<typeof Input> & { label: string }) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="password-wrapper">
      <Input {...props} disabled={disabled} type={visible ? 'text' : 'password'} placeholder="••••••••" />
      <button
        type="button"
        className="toggle-password"
        disabled={disabled}
        aria-label={`Hiện ${label}`}
        aria-pressed={visible}
        onClick={() => setVisible(current => !current)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
          <path d="M2 12S5.5 6 12 6 S22 12 22 12 S18.5 18 12 18 S2 12 2 12Z" />
          <circle cx={12} cy={12} r={2.5} />
          {visible && <path d="M4 4L20 20" />}
        </svg>
      </button>
    </div>
  )
}

export function LoginPage() {
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const [form] = Form.useForm<LoginRequest>()
  const { login, sessionExpired, isLoading, logoutResult, passwordChanged } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()

  async function submit(values: LoginRequest) {
    if (inFlight.current) return
    inFlight.current = true
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const user = await login({ email: values.email.trim().toLowerCase(), password: values.password })
      form.resetFields()
      navigate(dashboardPath(user.role), { replace: true, state: { signedIn: true } })
    } catch (failure) {
      if (isAxiosError(failure)) {
        switch (failure.response?.status) {
          case 400: setError('Email hoặc mật khẩu không hợp lệ.'); break
          case 401: setError('Email hoặc mật khẩu không chính xác.'); break
          case 403: {
            const messages: Record<string, string> = {
              ACCOUNT_PENDING: 'Tài khoản đang chờ quản trị viên phê duyệt.',
              ACCOUNT_REJECTED: 'Yêu cầu đăng ký đã bị từ chối. Vui lòng liên hệ quản trị viên.',
              ACCOUNT_LOCKED: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
            }
            setError(messages[failure.response.data?.code] ?? 'Tài khoản không hoạt động.')
            break
          }
          case 429: setError('Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.'); break
          default: setError(failure.response ? 'Hệ thống gặp lỗi. Vui lòng thử lại sau.' : 'Không thể kết nối máy chủ.')
        }
      } else setError('Không thể đăng nhập. Vui lòng thử lại.')
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }
  return <AuthLayout>
    <h2 id="auth-form-title">Đăng nhập</h2>
    <p className="description">Chào mừng bạn trở lại! Đăng nhập để tiếp tục.</p>
    {state?.registered === true && !error && <Alert className="registration-success" type="success" title="Đăng ký thành công. Tài khoản đang chờ quản trị viên phê duyệt." showIcon />}
    {sessionExpired && !error && <Alert className="auth-notice" type="warning" title="Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại." showIcon />}
    {logoutResult === 'confirmed' && <Alert className="auth-notice" type="success" title="Đăng xuất thành công." showIcon />}
    {logoutResult === 'unconfirmed' && <Alert className="auth-notice" type="warning" title="Đã xóa phiên trên thiết bị này. Chưa xác nhận việc thu hồi phiên trên máy chủ." showIcon />}
    {passwordChanged && <Alert className="auth-notice" type="success" title="Đổi mật khẩu thành công. Vui lòng đăng nhập lại." showIcon />}
    <Form<LoginRequest> form={form} layout="vertical" noValidate requiredMark={false} onFinish={submit} disabled={submitting || isLoading}>
      <Form.Item className="field" label="Email" name="email" rules={emailRules.map(rule => ({ ...rule, transform: (value: string) => value?.trim() }))}><Input type="email" placeholder="Nhập địa chỉ email" autoComplete="username" /></Form.Item>
      <Form.Item className="field" label="Mật khẩu" name="password" rules={requiredPasswordRules}><AuthPassword label="mật khẩu" disabled={submitting || isLoading} autoComplete="current-password" /></Form.Item>
      <div className="options">
        <label className="remember" title="Chưa hỗ trợ ghi nhớ đăng nhập"><input type="checkbox" disabled /> Ghi nhớ đăng nhập</label>
        <button type="button" className="forgot-password" onClick={() => setNotice('Vui lòng liên hệ quản trị viên để được hỗ trợ về tài khoản.')}>Quên mật khẩu?</button>
      </div>
      <Button className="submit-button" type="primary" htmlType="submit" block loading={submitting}>Đăng nhập</Button>
    </Form>
    {notice && <Alert className="auth-notice" type="info" title={notice} showIcon />}
    {error && <Alert className="auth-notice" type="error" title={error} showIcon />}
    <p className="switch-page">Chưa có tài khoản? <Link to="/register">Đăng ký ngay</Link></p>
  </AuthLayout>
}

export function RegisterPage() {
  const [form] = Form.useForm<RegisterRequest>()
  const navigate = useNavigate()
  const inFlight = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function submit(values: RegisterRequest) {
    if (inFlight.current) return
    inFlight.current = true
    setSubmitting(true)
    setError('')
    try {
      await register({ ...values, fullName: values.fullName.trim(), email: values.email.trim().toLowerCase() })
      form.resetFields()
      navigate('/login', { replace: true, state: { registered: true } })
    } catch (failure) {
      if (isAxiosError<RegistrationErrorResponse>(failure)) {
        const payload = failure.response?.data
        const fields = ['fullName', 'email', 'password', 'confirmPassword', 'agreeTerms'] as const
        form.setFields(fields.flatMap(name => {
          const message = payload?.errors?.[name]
          return typeof message === 'string' ? [{ name, errors: [message] }] : []
        }))
        if (failure.code === 'ECONNABORTED') setError('Máy chủ phản hồi quá chậm. Vui lòng thử lại.')
        else if (!failure.response) setError('Không thể kết nối máy chủ.')
        else if (failure.response.status >= 500 && failure.response.status !== 503) setError('Hệ thống gặp lỗi. Vui lòng thử lại sau.')
        else setError(payload?.message || 'Không thể đăng ký tài khoản.')
      } else {
        setError('Không thể đăng ký tài khoản.')
      }
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }
  return <AuthLayout register>
    <h2 id="auth-form-title">Tạo tài khoản</h2>
    <p className="description">Bắt đầu quản lý kho hàng của bạn cùng StockFlow Mini.</p>
    <Form<RegisterRequest> form={form} layout="vertical" noValidate requiredMark={false} onFinish={submit} disabled={submitting}>
      <Form.Item className="field" label="Họ và tên" name="fullName" rules={[{required:true, whitespace:true, message:'Vui lòng nhập họ và tên.'}, {min:2, max:100, transform: (value: string) => value?.trim(), message:'Họ và tên phải từ 2 đến 100 ký tự.'}]}><Input placeholder="Nhập họ và tên" autoComplete="name" /></Form.Item>
      <Form.Item className="field" label="Email" name="email" rules={[{ required: true, type: 'email', max: 254, transform: (value: string) => value?.trim(), message: 'Vui lòng nhập email hợp lệ.' }]}><Input type="email" placeholder="Nhập địa chỉ email" autoComplete="email" /></Form.Item>
      <Form.Item className="field" label="Mật khẩu" name="password" rules={newPasswordRules} extra={<span className="hint">Tối thiểu 8 ký tự.</span>}><AuthPassword label="mật khẩu" disabled={submitting} autoComplete="new-password" /></Form.Item>
      <Form.Item className="field" label="Xác nhận mật khẩu" name="confirmPassword" dependencies={['password']} rules={confirmationRules('password')}><AuthPassword label="mật khẩu xác nhận" disabled={submitting} autoComplete="new-password" /></Form.Item>
      <Form.Item className="terms" name="agreeTerms" valuePropName="checked" rules={[{validator(_, value: boolean){return value ? Promise.resolve() : Promise.reject(new Error('Vui lòng đồng ý với điều khoản sử dụng.'))}}]}><Checkbox>Tôi đồng ý với điều khoản sử dụng.</Checkbox></Form.Item>
      <Button className="submit-button" type="primary" htmlType="submit" block loading={submitting} disabled={submitting}>Đăng ký tài khoản</Button>
    </Form>
    {error && <Alert className="auth-notice" type="error" title={error} showIcon />}
    <p className="switch-page">Đã có tài khoản? <Link to="/login">Đăng nhập</Link></p>
  </AuthLayout>
}
