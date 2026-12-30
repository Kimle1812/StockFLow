import { useEffect, useRef, useState } from 'react'
import { ShopOutlined } from '@ant-design/icons'
import { Alert, Button, Descriptions, Modal, Skeleton, Tag, Typography } from 'antd'
import { isAxiosError } from 'axios'
import { readToken } from '../../api/sessionToken'
import { getSupplierById } from '../../api/supplierApi'
import type { Supplier } from '../../api/supplierApi'

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' })
const optional = (value?: string | null) => value?.trim() ? value : 'Chưa cập nhật'

function formatDate(value: string) {
  if (!value) return 'Chưa cập nhật'
  const date = new Date(value.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(value) ? value : value + 'Z')
  return Number.isNaN(date.getTime()) ? 'Chưa cập nhật' : dateTime.format(date)
}

const errors: Partial<Record<number, string>> = {
  400: 'Thông tin nhà cung cấp không hợp lệ.',
  403: 'Bạn không có quyền xem thông tin nhà cung cấp.',
  404: 'Không tìm thấy nhà cung cấp.',
}

type Result = { attempt: number; supplier: Supplier } | { attempt: number; error: string; status?: number }

export default function SupplierDetailModal({ id, token, onClose, onRefreshList }: {
  id: number
  token: string
  onClose: () => void
  onRefreshList: () => void
}) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result>()
  const requestId = useRef(0)

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id <= 0) return
    const controller = new AbortController()
    const currentId = ++requestId.current
    const isCurrent = () => !controller.signal.aborted && currentId === requestId.current && readToken() === token

    getSupplierById(id, controller.signal).then(supplier => {
      if (isCurrent()) setResult({ attempt, supplier })
    }).catch(error => {
      if (!isCurrent()) return
      const status = isAxiosError(error) ? error.response?.status : undefined
      if (status === 401) return
      setResult({ attempt, status, error: errors[status ?? 0] ?? 'Không thể tải chi tiết nhà cung cấp. Vui lòng thử lại.' })
    })
    return () => controller.abort()
  }, [id, token, attempt])

  const invalidId = !Number.isSafeInteger(id) || id <= 0
  const current = result?.attempt === attempt ? result : undefined
  const supplier = current && 'supplier' in current ? current.supplier : undefined

  return (
    <Modal open centered width={760} className="supplier-detail-modal" title="Chi tiết nhà cung cấp"
      onCancel={onClose} footer={<Button onClick={onClose}>Đóng</Button>}
      styles={{ body: { maxHeight: 'calc(100dvh - 180px)', overflowY: 'auto' } }}>
      {invalidId && <Alert type="error" showIcon title={errors[400]} />}
      {!invalidId && !current && <div aria-busy="true" aria-label="Đang tải chi tiết nhà cung cấp"><Skeleton active /></div>}
      {current && 'error' in current && <Alert type="error" showIcon title={current.error}
        action={current.status === 404
          ? <Button onClick={onRefreshList}>Tải lại danh sách</Button>
          : current.status === undefined || current.status >= 500
            ? <Button onClick={() => setAttempt(value => value + 1)}>Thử lại</Button> : undefined} />}
      {supplier && <>
        <div className="supplier-detail-overview">
          <ShopOutlined aria-hidden />
          <div>
            <Typography.Title level={4}>{supplier.name}</Typography.Title>
            <strong>{supplier.code}</strong>{' '}
            <Tag className={`supplier-status supplier-status-${supplier.status}`}>
              {supplier.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng sử dụng'}
            </Tag>
          </div>
        </div>
        <Descriptions column={{ xs: 1, sm: 2 }} layout="vertical" items={[
          { key: 'contact', label: 'Người liên hệ', children: optional(supplier.contactName) },
          { key: 'phone', label: 'Số điện thoại', children: optional(supplier.phone) },
          { key: 'email', label: 'Email', children: optional(supplier.email) },
          { key: 'taxCode', label: 'Mã số thuế', children: optional(supplier.taxCode) },
          { key: 'address', label: 'Địa chỉ', span: 'filled', children: optional(supplier.address) },
          { key: 'description', label: 'Ghi chú', span: 'filled',
            children: <span className="supplier-detail-note">{optional(supplier.description)}</span> },
          { key: 'created', label: 'Ngày tạo (UTC)', children: formatDate(supplier.createdAt) },
          { key: 'updated', label: 'Cập nhật lần cuối (UTC)', children: formatDate(supplier.updatedAt) },
        ]} />
      </>}
    </Modal>
  )
}
