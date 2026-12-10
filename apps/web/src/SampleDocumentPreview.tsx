import { newEnterpriseSample, type SampleDocumentId } from '@stellar-p2p/shared';

const amount = new Intl.NumberFormat('vi-VN');
const { months, debt, supplierOnTime, supplierDue } = newEnterpriseSample;
const orderMonth = months[1];
const monthLabel = (month: string) => month.split('-').reverse().join('/');

const documents: Partial<Record<SampleDocumentId, {
  description: string;
  columns: string[];
  rows: (string | number)[][];
}>> = {
  'business-registration': {
    description: 'Bản tóm tắt đăng ký và thông tin đại diện dùng để đối chiếu tên doanh nghiệp.',
    columns: ['Thông tin', 'Nội dung'],
    rows: [
      ['Tên doanh nghiệp', 'Xưởng in Mộc'],
      ['Mã hồ sơ mẫu', 'MOC-DK-001'],
      ['Thời điểm bắt đầu hoạt động', '08/2026'],
      ['Ngành nghề', 'In ấn và gia công ấn phẩm'],
      ['Đại diện trong hồ sơ mẫu', 'Đại diện Xưởng in Mộc'],
    ],
  },
  'business-bank-statement': {
    description: 'Tổng hợp tiền khách hàng thực chuyển vào tài khoản mẫu •• 0421. Đơn vị tVND.',
    columns: ['Tháng', 'Tham chiếu sao kê', 'Tiền thực nhận'],
    rows: months.map((month) => [monthLabel(month.month), 'MOC-SK-' + month.month.slice(-2), month.received]),
  },
  'paid-order': {
    description: 'Đơn in bao bì tháng 10 đã giao và nhận đủ tiền. Đối chiếu khoản này với sao kê tháng 10. Đơn vị tVND.',
    columns: ['Mã đơn', 'Tham chiếu sao kê', 'Giá trị đơn', 'Đã nhận', 'Trạng thái'],
    rows: [['MOC-DH-1026', 'MOC-SK-10', orderMonth.declared, orderMonth.received, 'Đã thanh toán đủ']],
  },
  'operating-expenses': {
    description: 'Bảng tổng hợp giá vốn, chi phí vận hành và thuế đã đối chiếu từ sổ mẫu. Đơn vị tVND.',
    columns: ['Tháng', 'Tổng chi phí', 'Tiền thực nhận trừ chi phí'],
    rows: months.map((month) => [monthLabel(month.month), month.costs, month.received - month.costs]),
  },
  'supplier-payments': {
    description: `Có ${supplierOnTime}/${supplierDue} lần thanh toán nhà cung cấp đúng hạn. Nghĩa vụ chi trả hiện tại mỗi tháng là ${amount.format(debt)} tVND.`,
    columns: ['Tháng', 'Tham chiếu thanh toán', 'Trạng thái'],
    rows: months.map(({ month }) => [
      monthLabel(month),
      `MOC-NCC-${month.slice(-2)}A, MOC-NCC-${month.slice(-2)}B`,
      '2/2 đúng hạn',
    ]),
  },
};

export function SampleDocumentPreview({ templateId }: { templateId: SampleDocumentId }) {
  const document = documents[templateId];
  if (!document) return null;

  return (
    <details className="document-preview">
      <summary>
        <span className="preview-open">Xem chứng từ mẫu</span>
        <span className="preview-close">Thu gọn chứng từ</span>
      </summary>
      <div className="document-body">
        <p className="pill pill-neutral">Dữ liệu giả lập</p>
        <p>{document.description}</p>
        <div className="document-table">
          <table>
            <thead><tr>{document.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody>
              {document.rows.map(([label, ...values]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {values.map((value, index) => (
                    <td key={document.columns[index + 1]}>{typeof value === 'number' ? amount.format(value) : value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}
