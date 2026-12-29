import { axiosClient } from './axiosClient'
import type { AuthenticatedUser } from './authApi'

export type UserProfile = AuthenticatedUser & {
  phone: string | null
  address: string | null
  status: 'ACTIVE'
  createdAt: string
  updatedAt: string
}

export type UpdateProfileRequest = {
  fullName: string
  phone: string | null
  address: string | null
}

export async function getMyProfile(signal: AbortSignal): Promise<UserProfile> {
  return (await axiosClient.get<UserProfile>('/users/me', { signal })).data
}

export async function updateMyProfile(request: UpdateProfileRequest): Promise<UserProfile> {
  return (await axiosClient.put<UserProfile>('/users/me', request)).data
}
