import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Form, Input, Modal } from 'antd'
import { isAxiosError } from 'axios'
import { createCategory, updateCategory } from '../api/categoryApi'
import type { Category, CreateCategoryRequest } from '../api/categoryApi'
import { readToken } from '../api/sessionToken'

type ApiError = { code?: string; message?: string; errors?: Partial<Record<keyof CreateCategoryRequest, string>> }
const inputFields = ['code', 'name', 'description'] as const

function lengthOf(value?: string | null) {
  return [...(value?.trim() ?? '')].length
}

export default function CategoryFormModal({ category, sessionToken, onClose, onSaved, onRefresh }: {
  category?: Category
  sessionToken: string
  onClose: () => void
  onSaved: (saved: Category) => void
  onRefresh: () => void
}) {
  const [form] = Form.useForm<CreateCategoryRequest>()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [canRefresh, setCanRefresh] = useState(false)
  const inFlight = useRef(false)
  const mounted = useRef(false)
  const action = category ? 'cập nhật' : 'thêm'
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  async function submit(values: CreateCategoryRequest) {
    const isCurrent = () => mounted.current && readToken() === sessionToken
    if (inFlight.current || !isCurrent()) return
    inFlight.current = true
    setSubmitting(true)
    setError('')
    setCanRefresh(false)

    try {
      const details = {
        name: values.name.trim(),
        description: values.description?.trim() || null,
      }
      const saved = category ? await updateCategory(category.id, details)
        : await createCategory({ ...details, code: values.code.trim().toUpperCase() })
      if (isCurrent()) onSaved(saved)
    } catch (failure) {
      if (!isCurrent()) return
      if (isAxiosError<ApiError>(failure)) {
        const response = failure.response
        if (!response) {
          setCanRefresh(true)
          setError(category
            ? 'Chưa xác nhận được kết quả cập nhật danh mục. Hãy tải lại danh sách trước khi gửi lại.'
            : 'Chưa xác nhận được kết quả tạo danh mục. Hãy tải lại danh sách trước khi gửi lại.')
          return
        }
        if (response.status === 403) {
          setError('Bạn không có quyền ' + action + ' danh mục.')
          return
        }
        if (category && response.status === 404) {
          setCanRefresh(true)
          setError('Danh mục không còn tồn tại.')
          return
        }
        const fields = response.data?.errors
        const invalid = inputFields.flatMap(name => {
          const message = fields?.[name]
          return message ? [{ name, errors: [message] }] : []
        })
        if (invalid.length) {
          form.setFields(invalid)
          return
        }
        if (response.status === 400 && response.data?.message) {
          setError(response.data.message)
          return
        }
      }
      setError('Không thể ' + action + ' danh mục. Vui lòng thử lại.')
    } finally {
      inFlight.current = false
      if (isCurrent()) setSubmitting(false)
    }
  }

  return <Modal open title={category ? 'Chỉnh sửa danh mục' : 'Thêm danh mục mới'}
    okText={category ? 'Lưu thay đổi' : 'Thêm danh mục'} cancelText="Hủy"
    confirmLoading={submitting} okButtonProps={{ disabled: submitting }}
    closable={!submitting} mask={{ closable: !submitting }} keyboard={!submitting}
    cancelButtonProps={{ className: 'stockflow-cancel-button', disabled: submitting }}
    onOk={() => form.submit()} onCancel={() => { if (!inFlight.current) onClose() }}>
    {error && <Alert className="profile-feedback" type="error" showIcon title={error}
      action={canRefresh && <Button onClick={onRefresh}>Tải lại danh sách</Button>} />}
    <Form<CreateCategoryRequest> form={form} layout="vertical" disabled={submitting} onFinish={submit}
      initialValues={category && { name: category.name, description: category.description ?? '' }}>
      {category ? <>
        <Form.Item label="Mã danh mục" htmlFor="edit-category-code">
          <Input id="edit-category-code" readOnly value={category.code} />
        </Form.Item>
        <Form.Item label="Trạng thái" htmlFor="edit-category-status">
          <Input id="edit-category-status" readOnly value={category.status === 'ACTIVE' ? 'Đang sử dụng' : 'Ngừng sử dụng'} />
        </Form.Item>
      </> : <Form.Item label="Mã danh mục" name="code" rules={[
        { required: true, transform: (value?: string) => value?.trim(), message: 'Vui lòng nhập mã danh mục.' },
        {
          validator: (_, value?: string) => !value?.trim() || /^[A-Za-z0-9_-]{1,30}$/.test(value.trim())
            ? Promise.resolve()
            : Promise.reject(new Error('Mã gồm 1–30 ký tự ASCII: chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.')),
        },
      ]}><Input placeholder="Ví dụ: DM001" /></Form.Item>}
      <Form.Item label="Tên danh mục" name="name" rules={[
        { required: true, transform: (value?: string) => value?.trim(), message: 'Vui lòng nhập tên danh mục.' },
        { validator: (_, value?: string) => lengthOf(value) <= 100 ? Promise.resolve()
          : Promise.reject(new Error('Tên danh mục tối đa 100 ký tự.')) },
      ]}><Input /></Form.Item>
      <Form.Item label="Mô tả" name="description" rules={[
        { validator: (_, value?: string | null) => lengthOf(value) <= 500 ? Promise.resolve()
          : Promise.reject(new Error('Mô tả tối đa 500 ký tự.')) },
      ]}><Input.TextArea rows={3} /></Form.Item>
    </Form>
  </Modal>
}
