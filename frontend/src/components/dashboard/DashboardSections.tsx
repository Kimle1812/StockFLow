import { Empty } from 'antd'
import { useState } from 'react'
import DesignIcon from '../common/DesignIcon'

const dayFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' })

export function DashboardStatCard({ title, icon }: { title: string; icon: string }) {
  return (
    <article className="dashboard-card dashboard-stat">
      <span className="dashboard-stat-icon"><DesignIcon name={icon} /></span>
      <div><span>{title}</span><strong>—</strong></div>
    </article>
  )
}

export function DashboardMovementChart({ icon }: { icon: string }) {
  const [days] = useState(() => {
    const today = new Date()
    return Array.from({ length: 7 }, (_, index) =>
      new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - index)),
    )
  })

  return (
    <section className="dashboard-card dashboard-movement" aria-labelledby="dashboard-movement-title">
      <div className="dashboard-movement-heading">
        <h2 id="dashboard-movement-title"><DesignIcon name={icon} monochrome />Nhập – xuất kho trong 7 ngày</h2>
        <div className="dashboard-legend"><span className="legend-in">Nhập kho</span><span className="legend-out">Xuất kho</span></div>
      </div>
      <span className="dashboard-axis-label">Số lượng</span>
      <div className="dashboard-chart-placeholder">
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu nhập – xuất kho" />
      </div>
      <ol className="dashboard-chart-days" aria-label="Bảy ngày gần nhất">
        {days.map(day => <li key={day.getTime()}>{dayFormat.format(day)}</li>)}
      </ol>
    </section>
  )
}
