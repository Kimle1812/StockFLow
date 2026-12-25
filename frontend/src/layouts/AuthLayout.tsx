import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/common/Logo/Logo'

export default function AuthLayout({ children, register = false }: { children: ReactNode; register?: boolean }) {
  return <main className={`auth-layout${register ? ' auth-register' : ''}`}>
    <div className="auth-shell">
      <section className="auth-brand" aria-label="Giới thiệu StockFlow Mini">
        <Link to="/" aria-label="Trang chủ StockFlow Mini"><Logo variant="auth" /></Link>
        <div className="auth-intro"><h2>Mọi hàng hóa.<br />Mọi giao dịch.<br /><span>Một nền tảng.</span></h2><p>Theo dõi số liệu kho và xử lý giao dịch từ một giao diện thống nhất.</p></div>
        <div className="auth-illustration"><header><strong>Tổng quan kho hàng</strong><span>Minh họa</span></header><div className="auth-illustration-stats">{['Sản phẩm','Phiếu nhập','Phiếu xuất'].map(label => <div key={label}>{label}<strong>—</strong></div>)}</div><div className="auth-illustration-line">Nhập xuất kho</div><div className="auth-illustration-line">Kiểm tra tồn kho</div></div>
      </section>
      <div className="auth-form-column"><section className="auth-panel">{children}</section><footer>© 2026 StockFlow Mini</footer></div>
    </div>
  </main>
}
