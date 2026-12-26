import { useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { Alert, Button, Checkbox, Form, Input } from 'antd'
import { LockOutlined, MailOutlined, UserOutlined } from '@ant-design/icons'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { register } from '../api/authApi'
import type { RegisterRequest, RegistrationErrorResponse } from '../api/authApi'
import AuthLayout from '../layouts/AuthLayout'

const emailRules = [{ required: true, message: 'Vui lòng nhập email.' }, { type: 'email' as const, message: 'Email không hợp lệ.' }]
const passwordRules = [{ required: true, message: 'Vui lòng nhập mật khẩu.' }]

export function LoginPage() {
  const [notice, setNotice] = useState('')
  const { state } = useLocation()
  return <AuthLayout>
    <h1>Đăng nhập</h1><p>Chào mừng trở lại! Đăng nhập để tiếp tục.</p>
    {state?.registered === true && <Alert className="registration-success" type="success" title="Đăng ký tài khoản thành công." showIcon />}
    <Form layout="vertical" requiredMark={false} onFinish={() => setNotice('Chức năng xác thực chưa được kết nối.')}>
      <Form.Item label={<>Email<span className="required-mark"> *</span></>} name="email" rules={emailRules}><Input prefix={<MailOutlined />} placeholder="Nhập email" autoComplete="username" /></Form.Item>
      <Form.Item label={<>Mật khẩu<span className="required-mark"> *</span></>} name="password" rules={passwordRules}><Input.Password prefix={<LockOutlined />} placeholder="Nhập mật khẩu" autoComplete="current-password" /></Form.Item>
      <div className="auth-options"><Form.Item name="remember" valuePropName="checked" noStyle><Checkbox>Ghi nhớ đăng nhập</Checkbox></Form.Item><Button type="link" onClick={() => setNotice('Chức năng đặt lại mật khẩu chưa được kết nối.')}>Quên mật khẩu?</Button></div>
      <Button type="primary" htmlType="submit" block>Đăng nhập</Button>
    </Form>
    {notice && <Alert className="auth-notice" type="info" title={notice} showIcon />}
    <p className="auth-switch">Chưa có tài khoản? <Link to="/register">Đăng ký ngay</Link></p>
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
        const fields = ['fullName', 'email', 'password', 'confirmPassword', 'agreeTerms', 'setupCode'] as const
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
    <h1>Tạo tài khoản</h1><p>Đăng ký để bắt đầu quản lý kho hàng.</p>
    <Form<RegisterRequest> form={form} layout="vertical" requiredMark={false} onFinish={submit} disabled={submitting}>
      <Form.Item label={<>Họ và tên<span className="required-mark"> *</span></>} name="fullName" rules={[{required:true, whitespace:true, message:'Vui lòng nhập họ và tên.'}, {min:2, max:100, transform: (value: string) => value?.trim(), message:'Họ và tên phải từ 2 đến 100 ký tự.'}]}><Input prefix={<UserOutlined />} placeholder="Nhập họ và tên" autoComplete="name" /></Form.Item>
      <Form.Item label={<>Email<span className="required-mark"> *</span></>} name="email" rules={[{ required: true, type: 'email', max: 254, transform: (value: string) => value?.trim(), message: 'Vui lòng nhập email hợp lệ.' }]}><Input prefix={<MailOutlined />} placeholder="Nhập email" autoComplete="email" /></Form.Item>
      <Form.Item label={<>Mật khẩu<span className="required-mark"> *</span></>} name="password" rules={[...passwordRules, {min:8, message:'Mật khẩu phải có ít nhất 8 ký tự.'}, {validator: (_, value: string) => !value || new TextEncoder().encode(value).length <= 72 ? Promise.resolve() : Promise.reject(new Error('Mật khẩu không được vượt quá 72 byte UTF-8.'))}]}><Input.Password prefix={<LockOutlined />} placeholder="Nhập mật khẩu" autoComplete="new-password" /></Form.Item>
      <Form.Item label={<>Xác nhận mật khẩu<span className="required-mark"> *</span></>} name="confirmPassword" dependencies={['password']} rules={[{ required:true, message:'Vui lòng xác nhận mật khẩu.' }, ({ getFieldValue }) => ({validator(_, value: string){return !value || value===getFieldValue('password') ? Promise.resolve() : Promise.reject(new Error('Mật khẩu xác nhận không khớp.'))}})]}><Input.Password prefix={<LockOutlined />} placeholder="Nhập lại mật khẩu" autoComplete="new-password" /></Form.Item>
      <Form.Item label={<>Mã thiết lập quản trị<span className="required-mark"> *</span></>} name="setupCode" extra="Dùng mã thiết lập do người vận hành cung cấp." rules={[{required:true, whitespace:true, max:256, message:'Vui lòng nhập mã thiết lập hợp lệ.'}]}><Input.Password prefix={<LockOutlined />} placeholder="Nhập mã thiết lập" autoComplete="off" /></Form.Item>
      <Form.Item name="agreeTerms" valuePropName="checked" rules={[{validator(_, value: boolean){return value ? Promise.resolve() : Promise.reject(new Error('Vui lòng đồng ý với điều khoản sử dụng.'))}}]}><Checkbox>Tôi đồng ý với điều khoản sử dụng.</Checkbox></Form.Item>
      <Button type="primary" htmlType="submit" block loading={submitting} disabled={submitting}>Đăng ký tài khoản</Button>
    </Form>
    {error && <Alert className="auth-notice" type="error" title={error} showIcon />}
    <p className="auth-switch">Đã có tài khoản? <Link to="/login">Đăng nhập</Link></p>
  </AuthLayout>
}
