import type { ReactNode } from 'react'
import { ConfigProvider } from 'antd'
import { Link } from 'react-router-dom'
import loginIllustration from '../assets/auth/login-illustration.jpg'
import registerIllustration from '../assets/auth/register-illustration.jpg'
import '../styles/auth.css'

const loginShowcase = {
  heading: 'Nắm rõ hàng hóa.',
  highlight: 'Vận hành dễ dàng.',
  description: 'Theo dõi nhập, xuất và tồn kho mỗi ngày. Quản lý mọi giao dịch ngay tại một nơi.',
  illustration: loginIllustration,
  alt: 'Thùng hàng, máy quét mã vạch và bảng kiểm kho',
}

const registerShowcase = {
  heading: 'Khởi đầu đơn giản.',
  highlight: 'Quản lý thông minh.',
  description: 'Bắt đầu hành trình quản lý kho hàng chuyên nghiệp. Sắp xếp hàng hóa, kiểm kê và theo dõi tồn kho thật dễ dàng.',
  illustration: registerIllustration,
  alt: 'Nhân viên kiểm kê hàng hóa bên kệ hàng',
}

const authTheme = {
  token: {
    colorPrimary: '#197638',
    colorError: '#DC2626',
    fontFamily: '"Segoe UI", Arial, sans-serif',
  },
}

export default function AuthLayout({ children, register = false }: { children: ReactNode; register?: boolean }) {
  const showcase = register ? registerShowcase : loginShowcase

  return (
    <ConfigProvider theme={authTheme}>
      <main className={register ? 'stockflow-auth stockflow-auth-register' : 'stockflow-auth'} lang="vi">
        <section className="showcase" aria-label="Giới thiệu StockFlow Mini">
          <Link to="/" className="brand" aria-label="Trang chủ StockFlow Mini">
            <span className="brand-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2L22 7L12 12L2 7Z M2 7V17L12 22L22 17V7 M12 12V22" />
              </svg>
            </span>
            <div>StockFlow <span>Mini</span></div>
          </Link>
          <div className="introduction">
            <h1>{showcase.heading}<br /><span>{showcase.highlight}</span></h1>
            <p>{showcase.description}</p>
            <img src={showcase.illustration} className="illustration" alt={showcase.alt} />
          </div>
        </section>
        <section className="form-section" aria-labelledby="auth-form-title">
          <div className="form-card">{children}</div>
        </section>
      </main>
    </ConfigProvider>
  )
}
