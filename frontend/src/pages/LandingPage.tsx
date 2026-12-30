import type { MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import heroImage from '../assets/landing/hero.jpg'
import groceryImage from '../assets/landing/grocery.jpg'
import fashionImage from '../assets/landing/fashion.jpg'
import beautyImage from '../assets/landing/beauty.jpg'
import ctaImage from '../assets/landing/cta.jpg'
import '../styles/landing.css'

const iconPaths = {
  box: 'M12 2L22 7V17L12 22L2 17V7Z M2 7L12 12L22 7 M12 12V22',
  transfer: 'M7 3V20 M2 15L7 20L12 15 M17 21V4 M12 9L17 4L22 9',
  layers: 'M12 2L22 7L12 12L2 7Z M2 12L12 17L22 12 M2 17L12 22L22 17',
  bell: 'M18 8A6 6 0 0 0 6 8 C6 16 3 16 3 18H21 C21 16 18 16 18 8Z M10 22H14',
  file: 'M5 2H15L19 6V22H5Z M14 2V7H19 M8 11H16 M8 15H16',
  chart: 'M3 21H21 M6 17V11 M12 17V3 M18 17V7',
  shop: 'M3 9L6 3H18L21 9V12H3Z M5 12V21H19V12 M9 21V15H15V21',
  shirt: 'M8 3L2 7L5 12L8 10V21H16V10 L19 12L22 7L16 3 C14 7 10 7 8 3Z',
  bottle: 'M9 2H15V6H9Z M10 6V9L6 13V22H18V13L14 9V6',
}

function LandingIcon({ name, rounded = false }: { name: keyof typeof iconPaths; rounded?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinejoin={rounded ? 'round' : undefined}
      aria-hidden="true"
      focusable="false"
    >
      <path d={iconPaths[name]} />
    </svg>
  )
}

function scrollToSection(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

  const hash = event.currentTarget.hash
  const target = document.getElementById(hash.slice(1))
  if (!target) return

  event.preventDefault()
  if (window.location.hash !== hash) window.history.pushState(window.history.state, '', hash)
  target.focus({ preventScroll: true })
  target.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
}

export default function LandingPage() {
  return (
    <div className="stockflow-landing" lang="vi">
      <header>
        <div className="container navbar">
          <Link to="/" className="brand">
            <LandingIcon name="box" rounded />
            <span>
              StockFlow Mini
              <small>Quản lý kho hàng</small>
            </span>
          </Link>
          <nav aria-label="Giới thiệu StockFlow Mini">
            <a href="#tinh-nang" onClick={scrollToSection}>Tính năng</a>
            <a href="#cach-hoat-dong" onClick={scrollToSection}>Cách hoạt động</a>
            <a href="#tinh-huong" onClick={scrollToSection}>Tình huống thực tế</a>
          </nav>
          <div className="actions">
            <Link to="/login" className="button">Đăng nhập</Link>
            <Link to="/staff/dashboard" className="button button-primary">
              ▶ Xem demo
            </Link>
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="container hero-content">
            <div>
              <span className="tag">
                Quản lý kho cho cửa hàng nhỏ
              </span>
              <h1>
                Nắm rõ tồn kho.<br />
                <span>Nhập hàng đúng lúc.</span>
              </h1>
              <p>
                Lập phiếu nhập, xuất ngay trên trình duyệt.
                Số tồn tự cập nhật khi xác nhận phiếu,
                để bạn biết mặt hàng nào cần nhập thêm.
              </p>
              <div className="actions">
                <Link to="/staff/dashboard"
                 className="button button-primary">
                  ▶ Xem demo ngay
                </Link>
                <Link to="/login" className="button">
                  Đăng nhập
                </Link>
              </div>
              <p className="development-note">Nhập/xuất kho, cập nhật tồn tự động và cảnh báo đang được phát triển.</p>
            </div>
            <img src={heroImage} width={508} height={508} fetchPriority="high"
              className="hero-image"
              alt="Minh họa hệ thống quản lý kho hàng" />
          </div>
        </section>
        <section className="section" id="tinh-nang" tabIndex={-1}>
          <div className="container">
            <h2 className="section-title">
              Tính năng nổi bật
            </h2>
            <p className="subtitle">
              Đầy đủ những gì bạn cần để quản lý kho hiệu quả,
              đơn giản và tiện lợi.
            </p>
            <div className="features">
              <article className="feature-card">
                <div className="circle-icon">
                  <LandingIcon name="box" />
                </div>
                <h3>Quản lý sản phẩm</h3>
                <p>Theo dõi danh sách hàng hóa, mã SKU,
                  đơn vị tính.</p>
              </article>
              <article className="feature-card">
                <div className="circle-icon">
                  <LandingIcon name="transfer" />
                </div>
                <h3>Nhập – xuất kho</h3>
                <p>Tạo và xác nhận phiếu nhập,
                  xuất nhanh chóng.</p>
              </article>
              <article className="feature-card">
                <div className="circle-icon">
                  <LandingIcon name="layers" />
                </div>
                <h3>Theo dõi tồn kho</h3>
                <p>Cập nhật số lượng tự động,
                  biết ngay hàng sắp hết.</p>
              </article>
              <article className="feature-card">
                <div className="circle-icon">
                  <LandingIcon name="bell" />
                </div>
                <h3>Cảnh báo thông minh</h3>
                <p>Nhắc nhở khi hàng gần hết
                  để nhập kịp thời.</p>
              </article>
            </div>
          </div>
        </section>
        <section className="section" id="cach-hoat-dong" tabIndex={-1}>
          <div className="container">
            <h2 className="section-title">Cách hoạt động</h2>
            <p className="subtitle">
              Quy trình đơn giản, dễ sử dụng, chỉ với 3 bước.
            </p>
            <div className="steps">
              <article className="step">
                <div className="circle-icon">
                  <LandingIcon name="box" />
                </div>
                <h3>1. Thêm sản phẩm</h3>
                <p>Khai báo danh sách hàng hóa cần quản lý.</p>
              </article>
              <article className="step">
                <div className="circle-icon">
                  <LandingIcon name="file" />
                </div>
                <h3>2. Lập phiếu nhập/xuất</h3>
                <p>Ghi nhận hàng nhập về hoặc xuất bán.</p>
              </article>
              <article className="step">
                <div className="circle-icon">
                  <LandingIcon name="chart" />
                </div>
                <h3>3. Theo dõi tồn kho</h3>
                <p>Xem số tồn và cảnh báo khi sắp hết hàng.</p>
              </article>
            </div>
          </div>
        </section>
        <section className="section" id="tinh-huong" tabIndex={-1}>
          <div className="container">
            <h2 className="section-title">
              Tình huống thực tế
            </h2>
            <p className="subtitle">
              Phù hợp với nhiều mô hình cửa hàng nhỏ.
            </p>
            <div className="cases">
              <article className="case-card">
                <LandingIcon name="shop" />
                <h3>Cửa hàng tạp hóa</h3>
                <p>Quản lý đa dạng mặt hàng,
                  hạn chế thiếu hàng.</p>
                <img src={groceryImage} width={508} height={508} loading="lazy"
                  alt="Cửa hàng tạp hóa" />
              </article>
              <article className="case-card">
                <LandingIcon name="shirt" />
                <h3>Shop thời trang</h3>
                <p>Quản lý danh sách mẫu mã và mã SKU.</p>
                <img src={fashionImage} width={508} height={508} loading="lazy"
                  alt="Cửa hàng thời trang" />
              </article>
              <article className="case-card">
                <LandingIcon name="bottle" />
                <h3>Cửa hàng mỹ phẩm</h3>
                <p>Kiểm soát tồn kho theo nhóm
                  sản phẩm, dễ nhập bổ sung.</p>
                <img src={beautyImage} width={508} height={508} loading="lazy"
                  alt="Cửa hàng mỹ phẩm" />
              </article>
            </div>
          </div>
        </section>
      </main>
      <div className="landing-end">
        <div className="container">
          <section className="cta">
            <img src={ctaImage} width={508} height={508} loading="lazy"
              alt="Bảng kiểm kho và thùng hàng" />
            <div>
              <h2>Sẵn sàng quản lý kho hiệu quả hơn?</h2>
              <p>
                Trải nghiệm ngay StockFlow Mini – đơn giản,
                nhanh chóng và phù hợp cho cửa hàng của bạn.
              </p>
              <div className="actions">
                <Link to="/staff/dashboard"
                 className="button button-primary">
                  ▶ Xem demo ngay
                </Link>
                <Link to="/login" className="button">
                  Đăng nhập
                </Link>
              </div>
            </div>
          </section>
        </div>
        <footer>
          <div className="container footer-content">
            <span>
              StockFlow Mini · Quản lý kho cho cửa hàng nhỏ
            </span>
            <Link to="/register" className="registration-link">
              Đăng ký tài khoản
            </Link>
          </div>
        </footer>
      </div>
    </div>
  )
}
