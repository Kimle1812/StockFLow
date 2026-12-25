import { useState } from 'react'
import { Alert, Button, Checkbox, Form, Input } from 'antd'
import { LockOutlined, MailOutlined, UserOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import AuthLayout from '../layouts/AuthLayout'

const emailRules = [{ required: true, message: 'Vui lòng nhập email.' }, { type: 'email' as const, message: 'Email không hợp lệ.' }]
const passwordRules = [{ required: true, message: 'Vui lòng nhập mật khẩu.' }]

export function LoginPage() {
  const [notice, setNotice] = useState('')
  return <AuthLayout>
    <h1>Đăng nhập</h1><p>Chào mừng trở lại! Đăng nhập để tiếp tục.</p>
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
  const [submitted, setSubmitted] = useState(false)
  return <AuthLayout register>
    <h1>Tạo tài khoản</h1><p>Đăng ký để bắt đầu quản lý kho hàng.</p>
    <Form layout="vertical" requiredMark={false} onFinish={() => setSubmitted(true)}>
      <Form.Item label={<>Họ và tên<span className="required-mark"> *</span></>} name="name" rules={[{required:true, whitespace:true, message:'Vui lòng nhập họ và tên.'}]}><Input prefix={<UserOutlined />} placeholder="Nhập họ và tên" autoComplete="name" /></Form.Item>
      <Form.Item label={<>Email<span className="required-mark"> *</span></>} name="email" rules={emailRules}><Input prefix={<MailOutlined />} placeholder="Nhập email" autoComplete="email" /></Form.Item>
      <Form.Item label={<>Mật khẩu<span className="required-mark"> *</span></>} name="password" rules={passwordRules}><Input.Password prefix={<LockOutlined />} placeholder="Nhập mật khẩu" autoComplete="new-password" /></Form.Item>
      <Form.Item label={<>Xác nhận mật khẩu<span className="required-mark"> *</span></>} name="confirm" dependencies={['password']} rules={[{ required:true, message:'Vui lòng xác nhận mật khẩu.' }, ({ getFieldValue }) => ({validator(_, value: string){return !value || value===getFieldValue('password') ? Promise.resolve() : Promise.reject(new Error('Mật khẩu xác nhận không khớp.'))}})]}><Input.Password prefix={<LockOutlined />} placeholder="Nhập lại mật khẩu" autoComplete="new-password" /></Form.Item>
      <Form.Item name="terms" valuePropName="checked" rules={[{validator(_, value: boolean){return value ? Promise.resolve() : Promise.reject(new Error('Vui lòng đồng ý với điều khoản sử dụng.'))}}]}><Checkbox>Tôi đồng ý với điều khoản sử dụng.</Checkbox></Form.Item>
      <Button type="primary" htmlType="submit" block>Đăng ký tài khoản</Button>
    </Form>
    {submitted && <Alert className="auth-notice" type="info" title="Chức năng đăng ký chưa được kết nối Backend." showIcon />}
    <p className="auth-switch">Đã có tài khoản? <Link to="/login">Đăng nhập</Link></p>
  </AuthLayout>
}
