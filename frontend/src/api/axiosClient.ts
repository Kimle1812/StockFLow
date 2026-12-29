import axios from 'axios'
import { readToken, writeToken } from './sessionToken'

export const SESSION_EXPIRED = 'stockflow:session-expired'

export const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1',
  timeout: 10_000,
})

axiosClient.interceptors.request.use(config => {
  const backend = new URL(axiosClient.defaults.baseURL || '/', location.href)
  const target = new URL(axiosClient.getUri(config), location.href)
  const base = backend.pathname.replace(/\/$/, '')
  const sameApi = target.origin === backend.origin && target.pathname.startsWith(base + '/')
  if (!sameApi) {
    config.headers.delete('Authorization')
    return config
  }

  const endpoint = target.pathname.slice(base.length).replace(/\/$/, '')
  const publicEndpoint = ['/health', '/auth/login', '/auth/register'].includes(endpoint)
  const token = readToken()
  if (!publicEndpoint && token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})

axiosClient.interceptors.response.use(undefined, error => {
  if (axios.isAxiosError(error) && error.response?.status === 401) {
    const token = readToken()
    const authorization = error.config?.headers?.get('Authorization')
    if (token && authorization === `Bearer ${token}`) {
      writeToken(null)
      window.dispatchEvent(new Event(SESSION_EXPIRED))
    }
  }
  return Promise.reject(error)
})
