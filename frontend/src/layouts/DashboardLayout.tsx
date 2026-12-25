import { useState } from 'react'
import type { ReactNode } from 'react'
import { Alert, Avatar, Button, Menu, Tooltip } from 'antd'
import { Link } from 'react-router-dom'
import DesignIcon from '../components/common/DesignIcon'
import Logo from '../components/common/Logo/Logo'

export type DashboardVariant = 'admin' | 'staff'

const menus = {
  admin: ['Tổng quan', 'Sản phẩm', 'Danh mục', 'Nhà cung cấp', 'Nhập kho', 'Xuất kho', 'Quản lý phiếu', 'Tồn kho', 'Lịch sử biến động', 'Cảnh báo tồn kho', 'Phân tích bán 7 ngày', 'Tài khoản & quyền'],
  staff: ['Tổng quan', 'Sản phẩm', 'Nhà cung cấp', 'Nhập kho', 'Xuất kho', 'Quản lý phiếu', 'Tồn kho', 'Lịch sử biến động', 'Cảnh báo tồn kho', 'Tài khoản'],
}
const roles = {
  admin: { title: 'Admin', label: 'Chủ cửa hàng', subtitle: 'Quản lý kho', notification: 15, avatar: 16, chevron: 17 },
  staff: { title: 'Staff', label: 'Nhân viên kho', subtitle: 'Vận hành kho', notification: 13, avatar: 14, chevron: 15 },
}

export default function DashboardLayout({ variant, children }: { variant: DashboardVariant; children: ReactNode }) {
  const [notice, setNotice] = useState('')
  const role = roles[variant]
  const items = menus[variant].map((label, index) => ({ key: label, label, icon: <span><DesignIcon name={`${variant}-${index+2}`} /></span> }))

  return <div className="dashboard-shell">
    <aside className="dashboard-sidebar" aria-label="Thanh điều hướng">
      <div className="dashboard-brand"><Logo variant="dashboard" subtitle={role.subtitle} /></div>
      <Menu theme="dark" mode="inline" inlineIndent={10} items={items} selectedKeys={['Tổng quan']} onClick={({key}) => setNotice(key === 'Tổng quan' ? '' : `${key} sẽ được triển khai ở giai đoạn tiếp theo.`)} />
      <Link className="dashboard-logout" to="/"><DesignIcon name={`${variant}-${items.length+2}`} />Đăng xuất</Link>
    </aside>
    <div className="dashboard-main">
      <header className="dashboard-header">
        <h1>Tổng quan</h1>
        <div className="dashboard-profile">
          <Tooltip title="Thông báo"><Button type="text" aria-label="Thông báo" icon={<DesignIcon name={`${variant}-${role.notification}`} />} onClick={() => setNotice('Chưa có dữ liệu thông báo.')} /></Tooltip>
          <Avatar size={38} src={<DesignIcon name={`${variant}-${role.avatar}`} />} />
          <div><strong>{role.title}</strong><span>{role.label}</span></div>
          <DesignIcon name={`${variant}-${role.chevron}`} />
        </div>
      </header>
      <main className="dashboard-content">
        {notice && <Alert title={notice} type="info" closable onClose={() => setNotice('')} />}
        {children}
      </main>
    </div>
  </div>
}
