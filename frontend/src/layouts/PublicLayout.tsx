import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/common/Logo/Logo'

const sections = [['tinh-nang', 'Tính năng'], ['cach-hoat-dong', 'Cách hoạt động'], ['tinh-huong', 'Tình huống thực tế']]

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <div className="public-layout">
    <header className="public-header">
      <div className="public-wrap public-header-inner">
        <Link to="/" aria-label="Trang chủ StockFlow Mini"><Logo /></Link>
        <nav aria-label="Trang giới thiệu">{sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>
        <div className="public-actions"><Link className="public-sign-in" to="/login">Đăng nhập</Link><Link className="public-button lime" to="/staff/dashboard">Xem demo</Link></div>
      </div>
    </header>
    <main>{children}</main>
    <footer className="public-footer"><div className="public-wrap"><strong>StockFlow <span>Mini</span></strong><span>Quản lý kho cho cửa hàng nhỏ</span></div></footer>
  </div>
}
