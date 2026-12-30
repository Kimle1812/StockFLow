import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Modal } from 'antd'
import { isAxiosError } from 'axios'
import { updateCategoryStatus } from '../api/categoryApi'
import type { Category, CategoryStatus } from '../api/categoryApi'
import { readToken } from '../api/sessionToken'

export default function CategoryStatusModal({ category, sessionToken, onClose, onSaved, onRefresh }: {
  category: Category
  sessionToken: string
  onClose: () => void
  onSaved: (status: CategoryStatus) => void
  onRefresh: () => void
}) {
  const targetStatus = category.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
  const deactivate = targetStatus === 'INACTIVE'
  const action = deactivate ? 'Ngừng sử dụng' : 'Kích hoạt lại'
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const inFlight = useRef(false)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  async function submit() {
    const isCurrent = () => mounted.current && readToken() === sessionToken
    if (inFlight.current || needsRefresh || !isCurrent()) return
    inFlight.current = true
    setSubmitting(true)
    setError('')
    try {
      const saved = await updateCategoryStatus(category.id, targetStatus)
      if (isCurrent()) onSaved(saved.status)
    } catch (failure) {
      if (!isCurrent()) return
      if (isAxiosError(failure)) {
        const response = failure.response
        if (!response || response.status === 404) {
          setNeedsRefresh(true)
          setError(response ? 'Danh mục không còn tồn tại.' : 'Chưa xác nhận được kết quả. Hãy tải lại danh sách.')
          return
        }
        if (response.status === 403) {
          setError('Bạn không có quyền đổi trạng thái danh mục.')
          return
        }
        if (response.status === 400) {
          setError('Yêu cầu đổi trạng thái danh mục không hợp lệ.')
          return
        }
      }
      setError('Không thể đổi trạng thái danh mục. Vui lòng thử lại.')
    } finally {
      inFlight.current = false
      if (isCurrent()) setSubmitting(false)
    }
  }

  return <Modal open title={action + ' danh mục'} okText={action} cancelText="Hủy"
    confirmLoading={submitting} okButtonProps={{ danger: deactivate, disabled: submitting || needsRefresh }}
    cancelButtonProps={{ className: 'stockflow-cancel-button', disabled: submitting }} closable={!submitting}
    mask={{ closable: !submitting }} keyboard={!submitting}
    onOk={submit} onCancel={() => { if (!inFlight.current) onClose() }}>
    <p>Bạn có chắc chắn muốn {action.toLowerCase()} danh mục <strong>{category.name} ({category.code})</strong> không?</p>
    <p>{deactivate
      ? 'Danh mục sẽ không còn hiển thị đối với nhân viên kho. Dữ liệu vẫn được lưu giữ và có thể kích hoạt lại.'
      : 'Danh mục sẽ trở lại trạng thái Đang sử dụng và hiển thị đối với nhân viên kho.'}</p>
    {error && <Alert type="error" showIcon title={error} action={needsRefresh &&
      <Button onClick={() => { onClose(); onRefresh() }}>Tải lại danh sách</Button>} />}
  </Modal>
}
