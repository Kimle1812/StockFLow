import { axiosClient } from './axiosClient'

export interface RegisterRequest {
  fullName: string
  email: string
  password: string
  confirmPassword: string
  agreeTerms: boolean
}

export interface RegisterResponse {
  message: string
  data: { id: number; fullName: string; email: string; role: 'STAFF'; status: 'PENDING' }
}

export interface RegistrationErrorResponse {
  code?: string
  message?: string
  errors?: Partial<Record<keyof RegisterRequest, string>>
}

export async function register(request: RegisterRequest): Promise<RegisterResponse> {
  const response = await axiosClient.post<RegisterResponse>('/auth/register', request)
  return response.data
}

export type Role = 'ADMIN' | 'STAFF'

export interface AuthenticatedUser {
  id: number
  fullName: string
  email: string
  role: Role
}

export interface LoginRequest {
  email: string
  password: string
}

interface LoginResponse {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  user: AuthenticatedUser
}

export async function login(request: LoginRequest): Promise<LoginResponse> {
  return (await axiosClient.post<LoginResponse>('/auth/login', request)).data
}

export async function getCurrentUser(): Promise<AuthenticatedUser> {
  return (await axiosClient.get<AuthenticatedUser>('/auth/me')).data
}

export async function logout(): Promise<void> {
  await axiosClient.post('/auth/logout')
}

export type ChangePasswordRequest = {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export async function changePassword(request: ChangePasswordRequest): Promise<void> {
  await axiosClient.post('/auth/change-password', request)
}
