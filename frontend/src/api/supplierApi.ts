import { axiosClient } from './axiosClient'
import type { PageResponse } from './categoryApi'

export type SupplierStatus = 'ACTIVE' | 'INACTIVE'

export interface Supplier {
  id: number
  code: string
  name: string
  contactName: string | null
  phone: string | null
  email: string | null
  address: string | null
  taxCode: string | null
  description: string | null
  status: SupplierStatus
  createdAt: string
  updatedAt: string
}

export interface SupplierQuery {
  keyword?: string
  status?: SupplierStatus
  page: number
  size: number
}

export interface SupplierStatistics {
  total: number
  active: number
  inactive?: number
}

export async function getSuppliers(params: SupplierQuery, signal: AbortSignal): Promise<PageResponse<Supplier>> {
  const response = await axiosClient.get<PageResponse<Supplier>>('/suppliers', { params, signal })
  return response.data
}

export async function getSupplierStatistics(signal: AbortSignal): Promise<SupplierStatistics> {
  return (await axiosClient.get<SupplierStatistics>('/suppliers/statistics', { signal })).data
}

export async function getSupplierById(id: number, signal: AbortSignal): Promise<Supplier> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new RangeError('Invalid supplier ID')
  const response = await axiosClient.get<Supplier>(`/suppliers/${id}`, { signal })
  return response.data
}

export interface CreateSupplierRequest {
  code: string
  name: string
  contactName?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  taxCode?: string | null
  description?: string | null
}

export async function createSupplier(data: CreateSupplierRequest, signal: AbortSignal): Promise<Supplier> {
  const response = await axiosClient.post<Supplier>('/suppliers', data, { signal })
  return response.data
}

export type UpdateSupplierRequest = Omit<CreateSupplierRequest, 'code'>

export async function updateSupplier(id: number, data: UpdateSupplierRequest, signal: AbortSignal): Promise<Supplier> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new RangeError('Invalid supplier ID')
  const response = await axiosClient.put<Supplier>(`/suppliers/${id}`, data, { signal })
  return response.data
}

export async function updateSupplierStatus(id: number, status: SupplierStatus, signal: AbortSignal): Promise<Supplier> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new RangeError('Invalid supplier ID')
  const response = await axiosClient.patch<Supplier>(`/suppliers/${id}/status`, { status }, { signal })
  return response.data
}
