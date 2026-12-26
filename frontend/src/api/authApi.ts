import { axiosClient } from './axiosClient'

export interface RegisterRequest {
  fullName: string
  email: string
  password: string
  confirmPassword: string
  agreeTerms: boolean
  setupCode: string
}

export interface RegisterResponse {
  message: string
  data: { id: number; fullName: string; email: string; role: 'ADMIN' }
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
