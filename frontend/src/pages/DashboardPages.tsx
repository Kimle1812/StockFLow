import { DashboardMovementChart, DashboardStatCard } from '../components/dashboard/DashboardSections'
import DashboardLayout from '../layouts/DashboardLayout'
import type { DashboardVariant } from '../layouts/DashboardLayout'

const stats = {
  admin: ['Tổng sản phẩm', 'Tổng tồn kho', 'Nhập kho hôm nay', 'Xuất kho hôm nay'],
  staff: ['Mặt hàng cần bổ sung', 'Số lượng đang tồn', 'Nhập kho hôm nay', 'Xuất kho hôm nay'],
}
const sectionIcons = { admin: [18, 22], staff: [16, 20] }

function DashboardOverview({ variant }: { variant: DashboardVariant }) {
  const admin = variant === 'admin'
  const [firstStat, movement] = sectionIcons[variant]

  return (
    <DashboardLayout variant={variant}>
      <section className="dashboard-intro">
        <h1>{admin ? 'Xin chào, Chủ cửa hàng!' : 'Xin chào, Nhân viên kho!'}</h1>
        <p>{admin ? 'Dưới đây là tình hình kho hàng hôm nay của cửa hàng.' : 'Theo dõi nhập, xuất và các mặt hàng cần bổ sung hôm nay.'}</p>
      </section>
      <div className="dashboard-stats">
        {stats[variant].map((title, index) => (
          <DashboardStatCard key={title} title={title} icon={`${variant}-${firstStat + index}`} />
        ))}
      </div>
      <DashboardMovementChart icon={`${variant}-${movement}`} />
    </DashboardLayout>
  )
}

export function AdminDashboard() { return <DashboardOverview variant="admin" /> }
export function StaffDashboard() { return <DashboardOverview variant="staff" /> }
