import { useEffect, useRef, useState } from 'react'
import { AppstoreOutlined } from '@ant-design/icons'
import type { ReactNode } from 'react'
import { Alert, Avatar, Button, ConfigProvider, Dropdown, Menu, Modal, Tooltip, message } from 'antd'
import type { ThemeConfig } from 'antd'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import DesignIcon from '../components/common/DesignIcon'
import Logo from '../components/common/Logo/Logo'
import { nameInitials } from '../components/common/nameInitials'

export type DashboardVariant = 'admin' | 'staff'

const menus = {
  admin: ['Tổng quan', 'Sản phẩm', 'Danh mục', 'Nhà cung cấp', 'Nhập kho', 'Xuất kho', 'Quản lý phiếu', 'Tồn kho', 'Lịch sử biến động', 'Cảnh báo tồn kho', 'Phân tích bán 7 ngày', 'Tài khoản & quyền'],
  staff: ['Tổng quan', 'Sản phẩm', 'Nhà cung cấp', 'Nhập kho', 'Xuất kho', 'Quản lý phiếu', 'Tồn kho', 'Lịch sử biến động', 'Cảnh báo tồn kho', 'Tài khoản'],
}
const roles = {
  admin: { title: 'Admin', label: 'Chủ cửa hàng', subtitle: 'Quản lý kho', notification: 15, chevron: 17 },
  staff: { title: 'Staff', label: 'Nhân viên kho', subtitle: 'Vận hành kho', notification: 13, chevron: 15 },
}

const dashboardButtonTheme: ThemeConfig = {
  components: {
    Button: {
      colorPrimary: '#DDF2E3',
      colorPrimaryHover: '#C5E7CF',
      colorPrimaryActive: '#A8DDB5',
      primaryColor: '#145C2C',
      primaryShadow: 'none',
      defaultBg: '#DDF2E3',
      defaultColor: '#197638',
      defaultBorderColor: '#A8DDB5',
      defaultHoverBg: '#C5E7CF',
      defaultHoverColor: '#145C2C',
      defaultHoverBorderColor: '#197638',
      defaultActiveBg: '#A8DDB5',
      defaultActiveColor: '#145C2C',
      defaultActiveBorderColor: '#197638',
      textHoverBg: '#DDF2E3',
      colorLink: '#197638',
      colorLinkHover: '#145C2C',
    },
  },
}

export default function DashboardLayout({ variant, children }: { variant: DashboardVariant; children: ReactNode }) {
  const [notice, setNotice] = useState('')
  const { user, logout } = useAuth()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const confirmingLogout = useRef(false)
  const { state, pathname } = useLocation()
  const navigate = useNavigate()
  const [messages, messageHolder] = message.useMessage()
  useEffect(() => {
    if (state?.signedIn === true) {
      void messages.success({ content: 'Đăng nhập thành công.', key: 'stockflow-login-success' })
      void navigate(pathname, { replace: true, state: null })
    }
  }, [messages, navigate, pathname, state])
  const role = roles[variant]
  const items = menus[variant].map((label, index) => ({ key: label, label, icon: <span><DesignIcon monochrome name={`${variant}-${index+2}`} /></span> }))
  if (variant === 'staff') items.splice(2, 0, { key: 'Danh mục', label: 'Danh mục', icon: <span><AppstoreOutlined /></span> })
  const onAccountsPage = pathname === '/admin/accounts'
  const onProfilePage = pathname === `/${variant}/profile`
  const onPasswordPage = pathname === `/${variant}/change-password`
  const onCategoriesPage = pathname === `/${variant}/categories`
  const onProductsPage = pathname === `/${variant}/products`
  const onSuppliersPage = pathname === `/${variant}/suppliers`
  const selectedMenu = onSuppliersPage ? 'Nhà cung cấp' : onProductsPage ? 'Sản phẩm' : onCategoriesPage ? 'Danh mục' : onAccountsPage ? 'Tài khoản & quyền' : 'Tổng quan'
  const isOverview = pathname === `/${variant}/dashboard`
  const pageTitle = onCategoriesPage ? 'Quản lý danh mục'
    : onProductsPage ? 'Quản lý sản phẩm'
    : onPasswordPage ? 'Đổi mật khẩu'
    : onProfilePage ? 'Thông tin cá nhân'
    : selectedMenu

  function selectMenu(key: string) {
    setNotice('')
    if (key === 'Tổng quan') void navigate(`/${variant}/dashboard`)
    else if (key === 'Danh mục') void navigate(`/${variant}/categories`)
    else if (key === 'Sản phẩm') void navigate(`/${variant}/products`)
    else if (key === 'Nhà cung cấp') void navigate(`/${variant}/suppliers`)
    else if (key === 'Tài khoản & quyền' && variant === 'admin') void navigate('/admin/accounts')
    else setNotice(`${key} sẽ được triển khai ở giai đoạn tiếp theo.`)
  }

  async function confirmLogout() {
    if (confirmingLogout.current) return
    confirmingLogout.current = true
    setLoggingOut(true)
    try {
      await logout()
    } finally {
      confirmingLogout.current = false
      setLoggingOut(false)
      setLogoutOpen(false)
    }
  }

  return <ConfigProvider theme={dashboardButtonTheme}><div className={`dashboard-shell${isOverview ? ' dashboard-overview' : ''}`}>
    {messageHolder}
    <aside className="dashboard-sidebar" aria-label="Thanh điều hướng">
      <div className="dashboard-brand"><Logo variant="dashboard" subtitle={role.subtitle} /></div>
      <Menu mode="inline" inlineIndent={10} items={items} selectedKeys={[selectedMenu]} onClick={({ key }) => selectMenu(key)} />
      <button className="dashboard-logout" type="button" onClick={() => setLogoutOpen(true)}><DesignIcon monochrome name={`${variant}-${menus[variant].length+2}`} />Đăng xuất</button>
    </aside>
    <Modal open={logoutOpen} title="Đăng xuất" okText="Đăng xuất" cancelText="Hủy"
      confirmLoading={loggingOut} okButtonProps={{ disabled: loggingOut }}
      cancelButtonProps={{ className: 'stockflow-cancel-button', disabled: loggingOut }} onOk={() => void confirmLogout()}
      onCancel={() => { if (!confirmingLogout.current) setLogoutOpen(false) }}>
      <p>Bạn có chắc chắn muốn đăng xuất khỏi StockFlow Mini?</p>
      <p>Thao tác này sẽ kết thúc các phiên đăng nhập hiện tại của tài khoản.</p>
    </Modal>
    <div className="dashboard-main">
      <header className="dashboard-header">
        {!isOverview && <h1>{pageTitle}</h1>}
        <div className="dashboard-profile">
          <Tooltip title="Thông báo"><Button type="text" aria-label="Thông báo" icon={<DesignIcon monochrome name={`${variant}-${role.notification}`} />} onClick={() => setNotice('Chưa có dữ liệu thông báo.')} /></Tooltip>
          <Dropdown trigger={['click']} menu={{ items: [
            { key: 'profile', label: 'Thông tin cá nhân' },
            { key: 'change-password', label: 'Đổi mật khẩu' },
          ], onClick: ({ key }) => void navigate(`/${variant}/${key}`) }}>
            <button type="button" className="dashboard-profile-trigger" aria-label="Menu tài khoản">
              <Avatar size={38} className="profile-avatar">{nameInitials(user?.fullName ?? role.title)}</Avatar>
              <div><strong className="dashboard-account-name" title={user?.fullName}>{user?.fullName ?? role.title}</strong><span>{role.label}</span></div>
              <DesignIcon monochrome name={`${variant}-${role.chevron}`} />
            </button>
          </Dropdown>
        </div>
      </header>
      <main className="dashboard-content">
        {notice && <Alert title={notice} type="info" closable onClose={() => setNotice('')} />}
        {children}
      </main>
    </div>
  </div></ConfigProvider>
}
