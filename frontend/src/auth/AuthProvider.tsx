import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AuthContext } from './AuthContext'
import { changePassword as requestPasswordChange, getCurrentUser, login as requestLogin, logout as requestLogout } from '../api/authApi'
import type { AuthenticatedUser, ChangePasswordRequest, LoginRequest } from '../api/authApi'
import { SESSION_EXPIRED } from '../api/axiosClient'
import { readToken, writeToken } from '../api/sessionToken'

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null)
  const [accessToken, setAccessToken] = useState(readToken)
  const [isLoading, setIsLoading] = useState(() => !!readToken())
  const [sessionExpired, setSessionExpired] = useState(false)
  const [logoutResult, setLogoutResult] = useState<'confirmed' | 'unconfirmed' | null>(null)
  const [passwordChanged, setPasswordChanged] = useState(false)
  const revision = useRef(0)
  const logoutInFlight = useRef(false)

  const clearSession = useCallback(() => {
    revision.current += 1
    writeToken(null)
    setAccessToken(null)
    setUser(null)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    const token = readToken()
    const restoring = revision.current
    const isCurrent = () => active && revision.current === restoring && token === readToken()
    function expired() {
      if (logoutInFlight.current) return
      setLogoutResult(null)
      setSessionExpired(true)
      clearSession()
    }
    window.addEventListener(SESSION_EXPIRED, expired)
    if (token) {
      getCurrentUser().then((currentUser) => {
        if (isCurrent()) setUser(currentUser)
      }).catch(() => {
        if (isCurrent()) expired()
      }).finally(() => {
        if (isCurrent()) setIsLoading(false)
      })
    }
    return () => {
      active = false
      window.removeEventListener(SESSION_EXPIRED, expired)
    }
  }, [clearSession])

  async function login(request: LoginRequest) {
    const attempt = ++revision.current
    setLogoutResult(null)
    setPasswordChanged(false)
    const response = await requestLogin(request)
    if (revision.current !== attempt) throw new Error('Login attempt was superseded')
    writeToken(response.accessToken)
    try {
      const currentUser = await getCurrentUser()
      if (revision.current !== attempt || readToken() !== response.accessToken) {
        throw new Error('Login session was superseded')
      }
      setAccessToken(response.accessToken)
      setUser(currentUser)
      setSessionExpired(false)
      return currentUser
    } catch (error) {
      if (revision.current === attempt) clearSession()
      throw error
    }
  }

  async function changePassword(request: ChangePasswordRequest) {
    const changing = revision.current
    const token = readToken()
    if (!token) return
    await requestPasswordChange(request)
    if (revision.current === changing && readToken() === token) {
      setLogoutResult(null)
      setSessionExpired(false)
      setPasswordChanged(true)
      clearSession()
    }
  }

  async function logout() {
    if (logoutInFlight.current) return
    logoutInFlight.current = true
    const ending = revision.current
    let confirmed = false
    try {
      await requestLogout()
      confirmed = true
    } catch {
      // A failed response cannot confirm revocation on the server.
    } finally {
      logoutInFlight.current = false
      if (revision.current === ending) {
        setSessionExpired(false)
        setLogoutResult(confirmed ? 'confirmed' : 'unconfirmed')
        clearSession()
      }
    }
  }

  function updateCurrentName(id: number, fullName: string, sessionToken: string) {
    if (logoutInFlight.current || readToken() !== sessionToken) return
    const updating = revision.current
    setUser(current => revision.current === updating && readToken() === sessionToken && current?.id === id
      ? { ...current, fullName }
      : current)
  }

  return <AuthContext.Provider value={{
    user, accessToken, isAuthenticated: !!user && !!accessToken, isLoading,
    sessionExpired, logoutResult, login, logout, updateCurrentName, passwordChanged, changePassword,
  }}>{children}</AuthContext.Provider>
}
