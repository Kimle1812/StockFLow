import { useState } from 'react'
import { Alert, Button } from 'antd'
import { DashboardEmpty, DashboardSection, DashboardStatCard, RecentReceipts } from '../components/dashboard/DashboardSections'
import DashboardLayout from '../layouts/DashboardLayout'
import type { DashboardVariant } from '../layouts/DashboardLayout'

const stats = {
  admin: ['Tổng sản phẩm', 'Tổng tồn kho', 'Nhập kho hôm nay', 'Xuất kho hôm nay'],
  staff: ['Mặt hàng cần bổ sung', 'Số lượng đang tồn', 'Nhập kho hôm nay', 'Xuất kho hôm nay'],
}
const sectionIcons = { admin: [18,22,25,28,31], staff: [16,20,23,26,29] }

function DashboardOverview({ variant }: { variant: DashboardVariant }) {
  const [showAlertNotice, setShowAlertNotice] = useState(false)
  const admin = variant === 'admin'
  const [firstStat, movement, inventory, alert, recent] = sectionIcons[variant]
  return <DashboardLayout variant={variant}>
    <section className="dashboard-intro">
      <h2>{admin ? 'Xin chào, Chủ cửa hàng!' : 'Xin chào, Nhân viên kho!'}</h2>
      <p>{admin ? 'Dưới đây là tình hình kho hàng hôm nay của cửa hàng.' : 'Theo dõi nhập, xuất và các mặt hàng cần bổ sung hôm nay.'}</p>
    </section>
    <div className="dashboard-stats">{stats[variant].map((title,index) => <DashboardStatCard key={title} title={title} icon={`${variant}-${firstStat+index}`} />)}</div>
    <div className="dashboard-charts">
      <DashboardSection title="Biến động nhập – xuất kho trong 7 ngày" icon={`${variant}-${movement}`}>
        <span className="dashboard-muted">Số lượng</span><div className="dashboard-chart-placeholder"><DashboardEmpty /></div>
        <div className="dashboard-legend"><span className="legend-in">Nhập kho</span><span className="legend-out">Xuất kho</span></div>
      </DashboardSection>
      <DashboardSection title="Tình trạng tồn kho" icon={`${variant}-${inventory}`}>
        <div className="dashboard-chart-placeholder"><DashboardEmpty /></div>
        <div className="dashboard-legend stock-legend"><span className="legend-in">Còn hàng</span><span className="legend-low">Sắp hết</span><span className="legend-none">Hết hàng</span></div>
      </DashboardSection>
      <DashboardSection title="Cảnh báo tồn kho" icon={`${variant}-${alert}`} className="dashboard-alerts">
        <DashboardEmpty description="Chưa có dữ liệu cảnh báo" />
        <Button type="link" onClick={() => setShowAlertNotice(true)}>{admin ? 'Xem cảnh báo và ngưỡng' : 'Xem tất cả cảnh báo'}</Button>
        {showAlertNotice && <Alert title="Cảnh báo tồn kho sẽ được triển khai ở giai đoạn tiếp theo." type="info" closable onClose={() => setShowAlertNotice(false)} />}
      </DashboardSection>
    </div>
    {admin ? <RecentReceipts showTime icon={`${variant}-${recent}`} /> : <div className="dashboard-staff-bottom">
      <RecentReceipts icon={`${variant}-${recent}`} />
      <DashboardSection title="Sản phẩm xuất kho nhiều nhất" icon="staff-35"><span className="dashboard-muted">7 ngày gần nhất</span><DashboardEmpty /></DashboardSection>
    </div>}
  </DashboardLayout>
}

export function AdminDashboard() { return <DashboardOverview variant="admin" /> }
export function StaffDashboard() { return <DashboardOverview variant="staff" /> }

