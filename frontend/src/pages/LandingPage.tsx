import { Link } from 'react-router-dom'
import DesignIcon from '../components/common/DesignIcon'
import PublicLayout from '../layouts/PublicLayout'

const features = [
  ['Nhập kho', 'Nhân viên / Chủ kho', 'Chọn nhà cung cấp, nhập số lượng theo mặt hàng rồi xác nhận phiếu để hệ thống tự động cộng tồn.'],
  ['Xuất kho', 'Nhân viên bán hàng', 'Kiểm tra ngay số lượng còn trong kho trước khi xuất để tránh bán quá số hàng hiện có.'],
  ['Theo dõi tồn', 'Chủ cửa hàng', 'Tra cứu tồn kho tức thì, xem lịch sử biến động và nhận cảnh báo khi hàng xuống dưới ngưỡng tối thiểu.'],
]
const steps = [
  ['Lập phiếu xuất', 'Nhân viên kiểm tra tồn đầu rồi nhập số lượng cần xuất.'],
  ['Xác nhận phiếu', 'Sau khi xác nhận, hệ thống tự động trừ số đã xuất và cập nhật tồn.'],
  ['Xem cảnh báo', 'Chủ cửa hàng thấy cảnh báo khi tồn kho xuống dưới ngưỡng tối thiểu để lên kế hoạch nhập thêm.'],
]
const situations = [
  ['Kiểm soát sai sót', 'Khi số đếm thực tế lệch với hệ thống, mở lịch sử phiếu nhập và xuất để đối soát từng giao dịch.'],
  ['Phân quyền rõ ràng', 'Nhân viên lập phiếu trong ca. Chủ cửa hàng quản lý quyền và theo dõi tổng quan kho.'],
  ['Không cần cài đặt phức tạp', 'Mở trình duyệt trên máy tính hoặc điện thoại để làm việc, không cần cài và duy trì phần mềm trên từng thiết bị.'],
]

function CallsToAction({ icon = 'landing-2' }: { icon?: string }) {
  return <div className="public-actions">
    <Link className="public-button lime" to="/staff/dashboard"><DesignIcon name={icon} />Xem demo ngay</Link>
    <Link className="public-button outline" to="/login">Đăng nhập</Link>
  </div>
}

export default function LandingPage() {
  return <PublicLayout>
    <section className="landing-hero">
      <div className="public-wrap hero-grid">
        <div>
          <p className="hero-eyebrow"><DesignIcon name="landing-1" />Quản lý kho cho cửa hàng nhỏ</p>
          <h1>Nắm rõ tồn kho.<br /><span>Nhập hàng đúng lúc.</span></h1>
          <p className="hero-description">Lập phiếu nhập, xuất ngay trên trình duyệt. Số tồn tự cập nhật khi xác nhận phiếu, để bạn biết mặt hàng nào cần nhập thêm.</p>
          <CallsToAction />
        </div>
        <div className="hero-illustration">
          <div className="illustration-card">
            <header><strong><DesignIcon name="landing-3" />StockFlow Mini</strong><span className="public-tag">Minh họa</span></header>
            <div className="illustration-body">
              <h2>Sau một lượt xuất kho</h2><p>Phiếu xuất đã xác nhận</p>
              <div className="illustration-steps"><div>Tồn đầu<strong>—</strong></div><DesignIcon name="landing-4" /><div>Xuất kho<strong>—</strong></div><DesignIcon name="landing-5" /><div>Còn lại<strong>—</strong></div></div>
              <div className="illustration-track" aria-hidden="true" /><p>Chưa có dữ liệu tồn kho</p>
              <div className="illustration-alert"><DesignIcon name="landing-6" /><div><strong>Sắp hết hàng</strong><p>Cảnh báo khi tồn kho xuống dưới ngưỡng tối thiểu.</p></div></div>
            </div>
          </div>
        </div>
      </div>
    </section>
    <section className="public-section public-wrap" id="tinh-nang">
      <header className="section-intro"><h2>Ba việc bạn làm mỗi ngày</h2><p>Từ lúc hàng về đến khi bán ra, mỗi người biết mình cần làm gì.</p></header>
      <div className="public-card-grid">{features.map(([title, role, description], index) => <article className="public-card" key={title}><div className="feature-card-top"><DesignIcon name={`landing-${index+7}`} /><span className="public-tag">{role}</span></div><h3>{title}</h3><p>{description}</p></article>)}</div>
    </section>
    <section className="workflow" id="cach-hoat-dong">
      <div className="public-section public-wrap">
        <header className="section-intro"><h2>Từ phiếu xuất đến cảnh báo tồn kho</h2><p>Theo dõi quá trình từ khi lập phiếu đến khi kiểm tra tồn kho.</p></header>
        <div className="public-card-grid workflow-grid">{steps.map(([title, description], index) => <article className="public-card" key={title}><span className="workflow-number">{index+1}</span><h3>{title}</h3><p>{description}</p>{index<2 && <span className="workflow-arrow"><DesignIcon name={`landing-${index+10}`} /></span>}</article>)}</div>
      </div>
    </section>
    <section className="public-section public-wrap" id="tinh-huong">
      <header className="section-intro"><h2>Xử lý gọn các tình huống thực tế</h2></header>
      <div className="public-card-grid">{situations.map(([title, description], index) => <article className="public-card situation-card" key={title}><DesignIcon name={`landing-${index+12}`} /><div><h3>{title}</h3><p>{description}</p></div></article>)}</div>
    </section>
    <section className="landing-cta"><div className="public-wrap landing-cta-inner"><div><h2>Thử một lượt xuất kho</h2><p>Nhập số lượng, xác nhận phiếu và xem tồn kho thay đổi ngay trong demo.</p></div><CallsToAction icon="landing-15" /></div></section>
  </PublicLayout>
}
