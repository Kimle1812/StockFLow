import { useEffect, useRef, useState } from 'react'
import { Alert, Avatar, Button, Card, Form, Input, Skeleton, Space, Tag } from 'antd'
import { isAxiosError } from 'axios'
import { getMyProfile, updateMyProfile } from '../api/profileApi'
import type { UpdateProfileRequest, UserProfile } from '../api/profileApi'
import { readToken } from '../api/sessionToken'
import { useAuth } from '../auth/AuthContext'
import { nameInitials } from '../components/common/nameInitials'
import DashboardLayout from '../layouts/DashboardLayout'
import type { DashboardVariant } from '../layouts/DashboardLayout'

type Fields = { fullName: string; phone: string; address: string }
type FormError = { message?: string; errors?: Partial<Record<keyof Fields, string>> }

function normalized(values: Fields): UpdateProfileRequest {
  return {
    fullName: values.fullName?.trim() ?? '',
    phone: values.phone?.replace(/\s+/gu, '') || null,
    address: values.address?.trim() || null,
  }
}

function fields(profile: UserProfile): Fields {
  return { fullName: profile.fullName, phone: profile.phone ?? '', address: profile.address ?? '' }
}

function differs(values: Fields, saved: UserProfile) {
  const current = normalized(values)
  return current.fullName !== saved.fullName || current.phone !== saved.phone || current.address !== saved.address
}

function errorMessage(error: unknown) {
  if (!isAxiosError<FormError>(error)) return 'Không thể xử lý yêu cầu. Vui lòng thử lại.'
  if (!error.response) return 'Không thể kết nối máy chủ. Vui lòng thử lại.'
  if (error.response.status === 403) return 'Bạn không có quyền thực hiện thao tác này.'
  return error.response.data?.message ?? 'Không thể xử lý yêu cầu. Vui lòng thử lại.'
}

export default function ProfilePage({ variant }: { variant: DashboardVariant }) {
  const [form] = Form.useForm<Fields>()
  const { accessToken, updateCurrentName } = useAuth()
  const [saved, setSaved] = useState<UserProfile>()
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    const request = new AbortController()
    const isCurrent = () => !request.signal.aborted && readToken() === accessToken
    getMyProfile(request.signal).then(data => {
      if (!isCurrent()) return
      setSaved(data)
      form.setFieldsValue(fields(data))
    }).catch((failure: unknown) => {
      if (isCurrent()) setError(errorMessage(failure))
    }).finally(() => {
      if (isCurrent()) setLoading(false)
    })
    return () => request.abort()
  }, [accessToken, attempt, form])

  async function save(values: Fields) {
    if (!saved || !accessToken || !differs(values, saved) || inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setError('')
    setNotice(false)
    try {
      const data = await updateMyProfile(normalized(values))
      if (readToken() !== accessToken) return
      updateCurrentName(data.id, data.fullName, accessToken)
      setSaved(data)
      form.setFieldsValue(fields(data))
      setDirty(false)
      setNotice(true)
    } catch (failure) {
      if (readToken() !== accessToken) return
      if (isAxiosError<FormError>(failure)) {
        const errors = failure.response?.data?.errors
        form.setFields((['fullName', 'phone', 'address'] as const).flatMap(name => {
          const message = errors?.[name]
          return message ? [{ name, errors: [message] }] : []
        }))
      }
      setError(errorMessage(failure))
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return <DashboardLayout variant={variant}>
    {error && <Alert className="profile-feedback" type="error" showIcon title={error}
      action={!saved && <Button onClick={() => { setError(''); setLoading(true); setAttempt(value => value + 1) }}>Thử lại</Button>} />}
    {notice && <Alert className="profile-feedback" type="success" showIcon title="Cập nhật thông tin cá nhân thành công." />}
    {loading && <Card aria-busy="true" aria-label="Đang tải hồ sơ"><Skeleton active /></Card>}
    {saved && !loading && <div className="profile-grid">
      <Card className="profile-summary">
        <Avatar size={72} className="profile-avatar">{nameInitials(saved.fullName)}</Avatar>
        <h2>{saved.fullName}</h2>
        <p>{saved.role === 'ADMIN' ? 'Chủ cửa hàng' : 'Nhân viên kho'}</p>
        <Tag color="green">Đang hoạt động</Tag>
        <p>Ngày tham gia {new Date(saved.createdAt + 'Z').toLocaleDateString('vi-VN')}</p>
      </Card>
      <Card title="Thông tin cá nhân">
        <Form<Fields> layout="vertical" form={form} disabled={saving} onFinish={save}
          onValuesChange={(_, values) => { setDirty(differs(values, saved)); setNotice(false) }}>
          <Form.Item label="Họ và tên" name="fullName" rules={[
            { required: true, min: 2, max: 100, transform: (value: string) => value?.trim(), message: 'Họ và tên phải từ 2 đến 100 ký tự.' },
          ]}><Input autoComplete="name" /></Form.Item>
          <Form.Item label="Email đăng nhập" htmlFor="profileEmail">
            <Input id="profileEmail" value={saved.email} readOnly />
          </Form.Item>
          <Form.Item label="Số điện thoại" name="phone" rules={[
            { pattern: /^(?:0|\+84)[1-9][0-9]{8}$/, transform: (value: string) => value?.replace(/\s+/gu, ''), message: 'Nhập số điện thoại dạng 0 hoặc +84 và 9 chữ số theo sau.' },
          ]}><Input type="tel" autoComplete="tel" /></Form.Item>
          <Form.Item label="Địa chỉ" name="address" rules={[
            { max: 255, transform: (value: string) => value?.trim(), message: 'Địa chỉ tối đa 255 ký tự.' },
          ]}><Input.TextArea rows={3} autoComplete="street-address" /></Form.Item>
          <Space>
            <Button className="stockflow-cancel-button" onClick={() => {
              form.resetFields()
              form.setFieldsValue(fields(saved))
              setDirty(false)
              setError('')
              setNotice(false)
            }}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={saving} disabled={!dirty || saving}>Lưu thay đổi</Button>
          </Space>
        </Form>
      </Card>
    </div>}
  </DashboardLayout>
}
