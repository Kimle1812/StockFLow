import type { Rule } from 'antd/es/form'

export const requiredPasswordRules: Rule[] = [{ required: true, message: 'Vui lòng nhập mật khẩu.' }]

export const newPasswordRules: Rule[] = [
  ...requiredPasswordRules,
  { min: 8, whitespace: true, message: 'Mật khẩu phải có ít nhất 8 ký tự và không chỉ chứa khoảng trắng.' },
  {
    validator: (_, value?: string) => !value || new TextEncoder().encode(value).length <= 72
      ? Promise.resolve()
      : Promise.reject(new Error('Mật khẩu không được vượt quá 72 byte UTF-8.')),
  },
]

export function confirmationRules(field: string): Rule[] {
  return [
    { required: true, message: 'Vui lòng xác nhận mật khẩu.' },
    ({ getFieldValue }) => ({
      validator: (_, value?: string) => !value || value === getFieldValue(field)
        ? Promise.resolve()
        : Promise.reject(new Error('Mật khẩu xác nhận không khớp.')),
    }),
  ]
}
