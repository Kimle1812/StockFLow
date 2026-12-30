import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Modal } from 'antd'
import { isAxiosError } from 'axios'
import { updateProductStatus } from '../api/productApi'
import type { Product, ProductStatus } from '../api/productApi'
import { readToken } from '../api/sessionToken'

export default function ProductStatusModal({ product, token, onClose, onSaved, onRefresh }: {
  product: Product
  token: string
  onClose: () => void
  onSaved: (status: ProductStatus) => void
  onRefresh: () => void
}) {
  const deactivate = product.status === 'ACTIVE'
  const action = deactivate ? 'Ngừng kinh doanh' : 'Kinh doanh trở lại'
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
    const isCurrent = () => mounted.current && readToken() === token
    if (inFlight.current || needsRefresh || !isCurrent()) return
    inFlight.current = true
    setSubmitting(true)
    setError('')
    try {
      const saved = await updateProductStatus(product.id, { status: deactivate ? 'INACTIVE' : 'ACTIVE' })
      if (isCurrent()) onSaved(saved.status)
    } catch (failure) {
      if (!isCurrent()) return
      if (isAxiosError(failure)) {
        const response = failure.response
        if (!response || response.status === 404) {
          setNeedsRefresh(true)
          setError(response ? 'Không tìm thấy sản phẩm.'
            : 'Chưa xác nhận được kết quả thay đổi trạng thái. Vui lòng tải lại danh sách để kiểm tra.')
          return
        }
        if (response.status === 403) {
          setError('Bạn không có quyền thay đổi trạng thái sản phẩm.')
          return
        }
        if (response.status === 400) {
          setError('Yêu cầu thay đổi trạng thái sản phẩm không hợp lệ.')
          return
        }
      }
      setError('Không thể thay đổi trạng thái sản phẩm. Vui lòng thử lại.')
    } finally {
      inFlight.current = false
      if (isCurrent()) setSubmitting(false)
    }
  }

  return <Modal open title={`Xác nhận ${action.toLowerCase()}`} okText={action} cancelText="Hủy"
    confirmLoading={submitting} okButtonProps={{ danger: deactivate, disabled: submitting || needsRefresh }}
    cancelButtonProps={{ className: 'stockflow-cancel-button', disabled: submitting }} closable={!submitting}
    mask={{ closable: !submitting }} keyboard={!submitting}
    onOk={submit} onCancel={() => { if (!inFlight.current) onClose() }}>
    <p>Bạn có chắc chắn muốn {action.toLowerCase()} sản phẩm <strong>{product.code} – {product.name}</strong>?</p>
    <p>{deactivate
      ? 'Thông tin sản phẩm vẫn được lưu giữ. Nhân viên kho sẽ không còn nhìn thấy sản phẩm này.'
      : 'Sản phẩm sẽ xuất hiện trở lại trong danh sách của nhân viên kho.'}</p>
    {error && <Alert type="error" showIcon title={error} action={needsRefresh &&
      <Button onClick={onRefresh}>Tải lại danh sách</Button>} />}
  </Modal>
}
