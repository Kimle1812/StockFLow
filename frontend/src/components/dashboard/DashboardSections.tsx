import type { ReactNode } from 'react'
import { Empty, Table } from 'antd'
import DesignIcon from '../common/DesignIcon'

export function DashboardStatCard({ title, icon }: { title: string; icon: string }) {
  return <article className="dashboard-card dashboard-stat">
    <DesignIcon name={icon} /><div><span>{title}</span><strong>—</strong></div>
  </article>
}

export function DashboardSection({ title, icon, children, className = '' }: { title: string; icon?: string; children: ReactNode; className?: string }) {
  return <section className={`dashboard-card dashboard-section ${className}`}><h3>{icon && <DesignIcon name={icon} />}{title}</h3>{children}</section>
}

export function DashboardEmpty({ description = 'Chưa có dữ liệu' }: { description?: string }) {
  return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={description} />
}

export function RecentReceipts({ showTime, icon }: { showTime?: boolean; icon: string }) {
  const headers = ['Mã phiếu', 'Loại phiếu', 'Số lượng', 'Người lập', ...(showTime ? ['Thời gian'] : []), 'Trạng thái']
  return <DashboardSection title="Phiếu nhập, xuất gần đây" icon={icon}>
    <Table size="small" columns={headers.map(title => ({ title, key: title }))} dataSource={[]} pagination={false} scroll={{ x: 'max-content' }} locale={{emptyText: <DashboardEmpty />}} />
  </DashboardSection>
}
