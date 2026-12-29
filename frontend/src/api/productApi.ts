import { axiosClient } from './axiosClient'

export type ProductStatus = 'ACTIVE' | 'INACTIVE'

export interface Product {
  id: number
  code: string
  name: string
  categoryId: number
  categoryName: string
  categoryStatus?: 'ACTIVE' | 'INACTIVE'
  unit: string
  purchasePrice: number
  sellingPrice: number
  minimumStock: number
  description: string | null
  status: ProductStatus
  createdAt: string
  updatedAt: string
}

export interface ProductQuery {
  keyword?: string
  categoryId?: string
  status?: ProductStatus
  page?: number
  size?: number
  sort?: string
}

export interface ProductPageResponse {
  content: Product[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  first: boolean
  last: boolean
}

export async function getProducts(signal: AbortSignal, params: ProductQuery): Promise<ProductPageResponse> {
  return (await axiosClient.get<ProductPageResponse>('/products', { signal, params })).data
}

export async function productCodeExists(code: string, signal: AbortSignal): Promise<boolean> {
  return (await axiosClient.get<boolean>('/products/code-exists', { signal, params: { code } })).data
}

export interface ProductCategoryOption {
  id: number
  name: string
  status?: ProductStatus
}

export async function getProductCategoryOptions(signal: AbortSignal): Promise<ProductCategoryOption[]> {
  return (await axiosClient.get<ProductCategoryOption[]>('/products/filter-options/categories', { signal })).data
}

export interface ProductStatistics {
  total: number
  active: number
  inactive?: number
}

export async function getProductStatistics(signal: AbortSignal): Promise<ProductStatistics> {
  return (await axiosClient.get<ProductStatistics>('/products/statistics', { signal })).data
}

export async function getProductById(id: number, signal: AbortSignal, forEditing = false): Promise<Product> {
  return (await axiosClient.get<Product>(`/products/${id}`, {
    signal, params: forEditing ? { includeCategoryStatus: true } : undefined,
  })).data
}

export interface CreateProductRequest {
  code: string
  name: string
  categoryId: number
  unit: string
  purchasePrice: string
  sellingPrice: string
  minimumStock?: number
  description?: string
}

export async function createProduct(request: CreateProductRequest): Promise<Product> {
  return (await axiosClient.post<Product>('/products', request)).data
}

export type UpdateProductRequest = Omit<CreateProductRequest, 'code'>

export async function updateProduct(id: number, request: UpdateProductRequest): Promise<Product> {
  return (await axiosClient.put<Product>(`/products/${id}`, request)).data
}

export interface UpdateProductStatusRequest {
  status: ProductStatus
}

export async function updateProductStatus(id: number, request: UpdateProductStatusRequest): Promise<Product> {
  return (await axiosClient.patch<Product>(`/products/${id}/status`, request)).data
}
