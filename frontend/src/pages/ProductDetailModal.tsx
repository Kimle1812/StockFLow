import { useEffect, useState } from 'react'
import { Alert, Button, Descriptions, Modal, Skeleton, Tag, Typography } from 'antd'
import { isAxiosError } from 'axios'
import { getProductById } from '../api/productApi'
import type { Product } from '../api/productApi'
import { readToken } from '../api/sessionToken'
import { productCurrency } from './productFormatting'

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC',
})

function formatDate(value: string) {
  // The API sends UTC wall-clock timestamps without an offset.
  return dateTime.format(new Date(value + 'Z'))
}

function errorMessage(error: unknown) {
  if (isAxiosError(error)) {
    if (error.response?.status === 400) return 'Yêu cầu xem sản phẩm không hợp lệ.'
    if (error.response?.status === 403) return 'Bạn không có quyền xem chi tiết sản phẩm.'
    if (error.response?.status === 404) return 'Không tìm thấy sản phẩm.'
  }
  return 'Không thể tải chi tiết sản phẩm. Vui lòng thử lại.'
}

export default function ProductDetailModal({ id, token, onClose, onRefreshList }: {
  id: number
  token: string
  onClose: () => void
  onRefreshList: () => void
}) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ attempt: number } &
    ({ product: Product } | { message: string; status?: number })>()
  const current = result?.attempt === attempt ? result : undefined
  const product = current && 'product' in current ? current.product : undefined

  useEffect(() => {
    const controller = new AbortController()
    const isCurrent = () => !controller.signal.aborted && readToken() === token
    getProductById(id, controller.signal).then(product => {
      if (isCurrent()) setResult({ attempt, product })
    }).catch(error => {
      if (isCurrent()) setResult({ attempt, message: errorMessage(error),
        status: isAxiosError(error) ? error.response?.status : undefined })
    })
    return () => controller.abort()
  }, [id, token, attempt])

  return <Modal open title="Chi tiết sản phẩm" width={700} onCancel={onClose}
    footer={<Button onClick={onClose}>Đóng</Button>}>
    <p>Thông tin chi tiết sản phẩm trong hệ thống</p>
    {!current && <div aria-busy="true" aria-label="Đang tải chi tiết sản phẩm"><Skeleton active /></div>}
    {current && 'message' in current && <Alert type="error" showIcon title={current.message}
      action={current.status === 404 ? <Button onClick={onRefreshList}>Tải lại danh sách</Button>
        : current.status === undefined || current.status >= 500
          ? <Button onClick={() => setAttempt(value => value + 1)}>Thử lại</Button> : undefined} />}
    {product && <div style={{ maxHeight: '55vh', overflowY: 'auto', overflowWrap: 'anywhere' }}>
      <Typography.Title level={4}>{product.name}</Typography.Title>
      <p><strong>{product.code}</strong>{' '}
        {product.status === 'ACTIVE' ? <Tag color="green">Đang kinh doanh</Tag> : <Tag>Ngừng kinh doanh</Tag>}
      </p>
      <Descriptions column={{ xs: 1, sm: 2 }} layout="vertical" items={[
        { key: 'category', label: 'Danh mục', children: product.categoryName },
        { key: 'unit', label: 'Đơn vị tính', children: product.unit },
        { key: 'minimumStock', label: 'Ngưỡng tồn kho tối thiểu',
          children: product.minimumStock === 0 ? 'Chưa thiết lập ngưỡng' : `${product.minimumStock} ${product.unit}` },
        { key: 'purchase', label: 'Giá nhập tham chiếu', children: productCurrency.format(product.purchasePrice) },
        { key: 'selling', label: 'Giá bán', children: productCurrency.format(product.sellingPrice) },
        { key: 'created', label: 'Ngày tạo (UTC)', children: formatDate(product.createdAt) },
        { key: 'updated', label: 'Cập nhật lần cuối (UTC)', children: formatDate(product.updatedAt) },
        { key: 'description', label: 'Mô tả', span: 'filled',
          children: <span style={{ whiteSpace: 'pre-wrap' }}>{product.description ?? 'Chưa có mô tả.'}</span> },
      ]} />
    </div>}
  </Modal>
}
