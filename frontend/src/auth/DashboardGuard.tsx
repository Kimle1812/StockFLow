import type { ReactNode } from 'react'
import { Spin } from 'antd'
import { Navigate } from 'react-router-dom'
import type { Role } from '../api/authApi'
import { dashboardPath, useAuth } from './AuthContext'

export default function DashboardGuard({ role, children }: {
  role: Role
  children: ReactNode
}) {
  const { user, isAuthenticated, isLoading } = useAuth()
  if (isLoading) return <main className="not-found"><Spin aria-label="Đang xác minh phiên" /></main>
  if (!user || !isAuthenticated) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={dashboardPath(user.role)} replace />
  return children
}
