import { axiosClient } from './axiosClient'

export type CategoryStatus = 'ACTIVE' | 'INACTIVE'

export interface Category {
  id: number
  code: string
  name: string
  description: string | null
  status: CategoryStatus
  createdAt: string
  updatedAt: string
}

export interface CreateCategoryRequest {
  code: string
  name: string
  description?: string | null
}

export interface CategoryQuery {
  keyword?: string
  status?: CategoryStatus
  page: number
  size: number
}

export interface PageResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  first: boolean
  last: boolean
}

export interface CategoryStatistics {
  total: number
  active: number
  inactive?: number
}

export async function getCategories(params: CategoryQuery, signal: AbortSignal): Promise<PageResponse<Category>> {
  return (await axiosClient.get<PageResponse<Category>>('/categories', { params, signal })).data
}

export async function getCategoryStatistics(signal: AbortSignal): Promise<CategoryStatistics> {
  return (await axiosClient.get<CategoryStatistics>('/categories/statistics', { signal })).data
}

export async function createCategory(request: CreateCategoryRequest): Promise<Category> {
  return (await axiosClient.post<Category>('/categories', request)).data
}

export type UpdateCategoryRequest = Pick<CreateCategoryRequest, 'name' | 'description'>

export async function updateCategory(id: number, request: UpdateCategoryRequest): Promise<Category> {
  return (await axiosClient.put<Category>('/categories/' + id, request)).data
}

export async function updateCategoryStatus(id: number, status: CategoryStatus): Promise<Category> {
  return (await axiosClient.patch<Category>(`/categories/${id}/status`, { status })).data
}
