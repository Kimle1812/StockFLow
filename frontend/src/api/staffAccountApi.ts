import { axiosClient } from './axiosClient'

export const staffAccountsEndpoint = '/admin/staff-accounts'

export type StaffStatus = 'PENDING' | 'ACTIVE' | 'LOCKED' | 'REJECTED'

export type StaffProfileUpdate = { fullName: string; phone: string | null; address: string | null }

type StaffDetail = StaffProfileUpdate & { id: number; email: string; status: StaffStatus; role: 'STAFF' }

export async function getStaffDetail(id: number, signal: AbortSignal) {
  return (await axiosClient.get<StaffDetail>(staffAccountsEndpoint + '/' + id, { signal })).data
}

export async function updateStaffAccount(id: number, data: StaffProfileUpdate, signal: AbortSignal) {
  await axiosClient.put(staffAccountsEndpoint + '/' + id, data, { signal })
}

export async function changeStaffAccess(id: number, action: 'lock' | 'unlock', signal: AbortSignal) {
  if (!Number.isSafeInteger(id) || id < 1) throw new RangeError('Invalid staff account ID')
  await axiosClient.patch(staffAccountsEndpoint + '/' + id + '/' + action, undefined, { signal })
}

export type CreateStaffAccountRequest = {
  fullName: string
  email: string
  phone?: string
  address?: string
  password: string
  confirmPassword: string
}

export async function createStaffAccount(data: CreateStaffAccountRequest, signal: AbortSignal) {
  await axiosClient.post(staffAccountsEndpoint, data, { signal })
}
