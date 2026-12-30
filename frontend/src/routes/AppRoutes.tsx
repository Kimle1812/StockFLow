import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import LandingPage from '../pages/LandingPage'
import { LoginPage, RegisterPage } from '../pages/AuthPages'
import { AdminDashboard, StaffDashboard } from '../pages/DashboardPages'
import AuthProvider from '../auth/AuthProvider'
import DashboardGuard from '../auth/DashboardGuard'
import StaffAccountsPage from '../pages/StaffAccountsPage'
import ProfilePage from '../pages/ProfilePage'
import ChangePasswordPage from '../pages/ChangePasswordPage'
import CategoryPage from '../pages/CategoryPage'
import ProductPage from '../pages/ProductPage'
import SupplierPage from '../pages/SupplierPage'

function RouteScroll() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

export default function AppRoutes() {
  return <BrowserRouter>
    <AuthProvider>
    <RouteScroll />
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/admin/dashboard" element={<DashboardGuard role="ADMIN"><AdminDashboard /></DashboardGuard>} />
      <Route path="/admin/accounts" element={<DashboardGuard role="ADMIN"><StaffAccountsPage /></DashboardGuard>} />
      <Route path="/staff/dashboard" element={<DashboardGuard role="STAFF"><StaffDashboard /></DashboardGuard>} />
      <Route path="/admin/profile" element={<DashboardGuard role="ADMIN"><ProfilePage variant="admin" /></DashboardGuard>} />
      <Route path="/staff/profile" element={<DashboardGuard role="STAFF"><ProfilePage variant="staff" /></DashboardGuard>} />
      <Route path="/admin/change-password" element={<DashboardGuard role="ADMIN"><ChangePasswordPage variant="admin" /></DashboardGuard>} />
      <Route path="/staff/change-password" element={<DashboardGuard role="STAFF"><ChangePasswordPage variant="staff" /></DashboardGuard>} />
      <Route path="/admin/categories" element={<DashboardGuard role="ADMIN"><CategoryPage variant="admin" /></DashboardGuard>} />
      <Route path="/staff/categories" element={<DashboardGuard role="STAFF"><CategoryPage variant="staff" /></DashboardGuard>} />
      <Route path="/admin/products" element={<DashboardGuard role="ADMIN"><ProductPage variant="admin" /></DashboardGuard>} />
      <Route path="/staff/products" element={<DashboardGuard role="STAFF"><ProductPage variant="staff" /></DashboardGuard>} />
      <Route path="/admin/suppliers" element={<DashboardGuard role="ADMIN"><SupplierPage variant="admin" /></DashboardGuard>} />
      <Route path="/staff/suppliers" element={<DashboardGuard role="STAFF"><SupplierPage variant="staff" /></DashboardGuard>} />
      <Route path="*" element={<main className="not-found"><h1>Không tìm thấy trang</h1><Link to="/">Về trang chủ</Link></main>} />
    </Routes>
    </AuthProvider>
  </BrowserRouter>
}
