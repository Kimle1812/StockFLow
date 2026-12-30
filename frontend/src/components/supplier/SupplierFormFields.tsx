import { Form, Input } from 'antd'
import { formatRule, lengthRule, normalize, phoneDigits, phoneRule } from './supplierForm'

export default function SupplierFormFields() {
  return <>
    <Form.Item label="Tên nhà cung cấp" name="name" required rules={[
      { required: true, whitespace: true, message: 'Vui lòng nhập tên nhà cung cấp.' }, lengthRule('name'),
    ]}><Input /></Form.Item>
    <Form.Item label="Người liên hệ" name="contactName" rules={[lengthRule('contactName')]}><Input /></Form.Item>
    <Form.Item label="Số điện thoại" name="phone" rules={[lengthRule('phone'), phoneRule, phoneDigits]}><Input inputMode="tel" /></Form.Item>
    <Form.Item label="Email" name="email" rules={[
      lengthRule('email'), { type: 'email', transform: normalize, message: 'Email không đúng định dạng.' },
    ]}><Input inputMode="email" /></Form.Item>
    <Form.Item label="Mã số thuế" name="taxCode" rules={[
      formatRule(/^[0-9]{10}(?:-?[0-9]{3})?$/, 'Mã số thuế không đúng định dạng.'),
    ]}><Input /></Form.Item>
    <Form.Item label="Địa chỉ" name="address" className="supplier-field-full" rules={[lengthRule('address')]}><Input /></Form.Item>
    <Form.Item label="Ghi chú" name="description" className="supplier-field-full" rules={[lengthRule('description')]}>
      <Input.TextArea rows={2} showCount={{ formatter: ({ value }) => `${[...(normalize(value) ?? '')].length}/500` }} />
    </Form.Item>
  </>
}
