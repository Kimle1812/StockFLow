import { useEffect, useState } from 'react'
import { Alert, Button, Modal, Skeleton } from 'antd'
import { isAxiosError } from 'axios'
import { getProductById } from '../api/productApi'
import type { Product } from '../api/productApi'
import { readToken } from '../api/sessionToken'
import ProductFormModal from './CreateProductModal'

export default function EditProductModal({ id, token, onClose, onSaved, onRefresh }: {
  id: number
  token: string
  onClose: () => void
  onSaved: () => void
  onRefresh: () => void
}) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ attempt: number } & ({ product: Product } | { status?: number })>()
  const current = result?.attempt === attempt ? result : undefined

  useEffect(() => {
    const request = new AbortController()
    const isCurrent = () => !request.signal.aborted && readToken() === token
    getProductById(id, request.signal, true).then(product => {
      if (isCurrent()) setResult({ attempt, product })
    }).catch(error => {
      if (isCurrent()) setResult({ attempt, status: isAxiosError(error) ? error.response?.status : undefined })
    })
    return () => request.abort()
  }, [id, token, attempt])

  if (current && 'product' in current) return <ProductFormModal product={current.product} token={token}
    onClose={onClose} onCreated={onSaved} onRefresh={onRefresh} />

  return <Modal open title="Chỉnh sửa sản phẩm" width={680} onCancel={onClose} footer={<Button onClick={onClose}>Đóng</Button>}>
    {!current ? <div aria-busy="true" aria-label="Đang tải sản phẩm để chỉnh sửa"><Skeleton active /></div>
      : <Alert type="error" showIcon title={current.status === 404 ? 'Không tìm thấy sản phẩm.'
        : current.status === 403 ? 'Bạn không có quyền xem sản phẩm.' : 'Không thể tải thông tin sản phẩm.'}
      action={current.status === 404
        ? <Button onClick={() => { onRefresh(); onClose() }}>Tải lại danh sách</Button>
        : <Button onClick={() => setAttempt(value => value + 1)}>Thử lại</Button>} />}
  </Modal>
}
