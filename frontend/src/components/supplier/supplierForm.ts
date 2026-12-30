import type { Rule } from 'antd/es/form'
import type { CreateSupplierRequest, UpdateSupplierRequest } from '../../api/supplierApi'

type Field = keyof CreateSupplierRequest
export const editableFields: (keyof UpdateSupplierRequest)[] = ['name', 'contactName', 'phone', 'email', 'address', 'taxCode', 'description']

const limits: Record<Field, number> = {
  code: 30, name: 150, contactName: 100, phone: 20, email: 254, address: 255, taxCode: 20, description: 500,
}

export function normalize(value?: string | null) {
  return value?.trim() || null
}

export function normalizeDetails(values: UpdateSupplierRequest): UpdateSupplierRequest {
  return {
    name: normalize(values.name) ?? '',
    contactName: normalize(values.contactName),
    phone: normalize(values.phone),
    email: normalize(values.email),
    address: normalize(values.address),
    taxCode: normalize(values.taxCode),
    description: normalize(values.description),
  }
}

export function lengthRule(field: Field): Rule {
  return {
    validator: async (_, value?: string) => {
      if ([...(normalize(value) ?? '')].length > limits[field]) {
        throw new Error(`Tối đa ${limits[field]} ký tự.`)
      }
    },
  }
}

export function formatRule(pattern: RegExp, message: string): Rule {
  return {
    validator: async (_, value?: string) => {
      const normalized = normalize(value)
      if (normalized && !pattern.test(normalized)) throw new Error(message)
    },
  }
}

export const phoneRule = formatRule(/^\+?[0-9(). -]+$/, 'Số điện thoại không hợp lệ.')
export const phoneDigits: Rule = {
  validator: async (_, value?: string) => {
    const normalized = normalize(value)
    if (!normalized) return
    const count = normalized.replace(/[^0-9]/g, '').length
    if (count < 7 || count > 15) throw new Error('Số điện thoại cần 7–15 chữ số.')
  },
}
