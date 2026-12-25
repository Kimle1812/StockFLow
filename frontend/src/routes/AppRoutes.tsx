import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import LandingPage from '../pages/LandingPage'
import { LoginPage, RegisterPage } from '../pages/AuthPages'
import { AdminDashboard, StaffDashboard } from '../pages/DashboardPages'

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
    <RouteScroll />
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="/staff/dashboard" element={<StaffDashboard />} />
      <Route path="*" element={<main className="not-found"><h1>Không tìm thấy trang</h1><Link to="/">Về trang chủ</Link></main>} />
    </Routes>
  </BrowserRouter>
}
