import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Modal } from 'antd'
import { isAxiosError } from 'axios'
import { readToken } from '../../api/sessionToken'
import { updateSupplierStatus } from '../../api/supplierApi'
import type { Supplier, SupplierStatus } from '../../api/supplierApi'

export default function SupplierStatusModal({ supplier, target, token, onClose, onSaved, onRefresh }: {
  supplier: Pick<Supplier, 'id' | 'code' | 'name'>
  target: SupplierStatus
  token: string
  onClose: () => void
  onSaved: (status: SupplierStatus) => void
  onRefresh: () => void
}) {
  const deactivate = target === 'INACTIVE'
  const action = deactivate ? 'Ngừng sử dụng' : 'Kích hoạt lại'
  const validId = Number.isSafeInteger(supplier.id) && supplier.id > 0
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => () => pending.current?.abort(), [])

  async function submit() {
    if (!validId || pending.current || needsRefresh || readToken() !== token) return
    const controller = new AbortController()
    pending.current = controller
    const isCurrent = () => !controller.signal.aborted && pending.current === controller && readToken() === token
    setSubmitting(true)
    setError('')
    try {
      const saved = await updateSupplierStatus(supplier.id, target, controller.signal)
      if (isCurrent()) onSaved(saved.status)
    } catch (failure) {
      if (!isCurrent()) return
      const status = isAxiosError(failure) ? failure.response?.status : undefined
      if (status === 401) return
      if (status === 400) setError('Yêu cầu thay đổi trạng thái nhà cung cấp không hợp lệ.')
      else if (status === 403) setError('Bạn không có quyền thay đổi trạng thái nhà cung cấp.')
      else {
        setNeedsRefresh(true)
        setError(status === 404 ? 'Không tìm thấy nhà cung cấp.'
          : 'Chưa xác nhận được kết quả thay đổi trạng thái. Vui lòng tải lại danh sách để kiểm tra.')
      }
    } finally {
      if (isCurrent()) {
        pending.current = null
        setSubmitting(false)
      }
    }
  }

  return (
    <Modal open centered title={action + ' nhà cung cấp'} okText={action} cancelText="Hủy"
      confirmLoading={submitting} okButtonProps={{ danger: deactivate, disabled: !validId || submitting || needsRefresh }}
      cancelButtonProps={{ className: 'stockflow-cancel-button', disabled: submitting }}
      closable={!submitting} keyboard={!submitting} mask={{ closable: !submitting }}
      onOk={submit} onCancel={() => { if (!pending.current) onClose() }}>
      <p className="supplier-status-confirmation">
        Bạn có chắc chắn muốn {action.toLowerCase()} nhà cung cấp <strong>{supplier.name} ({supplier.code})</strong>?
      </p>
      <p>{deactivate
        ? 'Thông tin nhà cung cấp vẫn được lưu trữ. Nhân viên kho sẽ không còn nhìn thấy nhà cung cấp này. Bạn có thể kích hoạt lại khi cần.'
        : 'Nhà cung cấp sẽ xuất hiện trở lại trong danh sách đang sử dụng và nhân viên kho có thể xem thông tin.'}</p>
      {!validId && <Alert type="error" title="Thông tin nhà cung cấp không hợp lệ." showIcon />}
      {error && <Alert type="error" title={error} showIcon
        action={needsRefresh && <Button onClick={onRefresh}>Tải lại danh sách</Button>} />}
    </Modal>
  )
}
