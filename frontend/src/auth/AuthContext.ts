import { createContext, useContext } from 'react'
import type { AuthenticatedUser, ChangePasswordRequest, LoginRequest, Role } from '../api/authApi'

export const AuthContext = createContext<{
  user: AuthenticatedUser | null
  accessToken: string | null
  isAuthenticated: boolean
  isLoading: boolean
  sessionExpired: boolean
  logoutResult: 'confirmed' | 'unconfirmed' | null
  login: (request: LoginRequest) => Promise<AuthenticatedUser>
  logout: () => Promise<void>
  passwordChanged: boolean
  changePassword: (request: ChangePasswordRequest) => Promise<void>
  updateCurrentName: (id: number, fullName: string, sessionToken: string) => void
} | null>(null)

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('AuthProvider is required')
  return context
}

export function dashboardPath(role: Role) {
  return role === 'ADMIN' ? '/admin/dashboard' : '/staff/dashboard'
}
