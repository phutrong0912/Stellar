import type { SampleCase } from '@stellar-p2p/shared';

const money = new Intl.NumberFormat('vi-VN');

export function SampleAssessmentCard({ record }: { record: SampleCase | null }) {
  const result = record?.assessment;
  return (
    <section id="ket-qua" className="card sample-intake assessment-card" tabIndex={-1} aria-labelledby="assessment-title">
      <h2 id="assessment-title">Kết quả tín nhiệm</h2>
      {result ? (
        <>
          <div className="assessment-score" role="status"><strong>{result.score}/100</strong><span>Hạng {result.grade} · Hồ sơ mẫu đã xác minh</span></div>
          <p>Điểm phản ánh chứng từ đã duyệt. Hạn mức sẽ được tính theo dòng tiền còn lại và kỳ hạn bạn chọn ở bước yêu cầu vay.</p>
          <details>
            <summary>Tiền thực nhận và cách chấm điểm</summary>
            <p>{result.note}</p>
            <p>Số tháng hoạt động hoặc làm việc <strong>{result.operatingMonths}</strong> · Nợ mỗi tháng <strong>{money.format(result.existingMonthlyDebt)} tVND</strong></p>
            <div className="loan-quote-table" role="region" aria-label="Các tháng đã đối chiếu" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Tháng</th><th scope="col">Tiền thực nhận</th><th scope="col">Chi phí đã đối chiếu</th></tr></thead>
                <tbody>{result.months.map((row) => (
                  <tr key={row.month}><th scope="row">{row.month}</th><td>{money.format(row.received)} tVND</td><td>{money.format(row.costs)} tVND</td></tr>
                ))}</tbody>
              </table>
            </div>
            <ul>{result.components.map((item) => <li key={item.label}>{item.label} <strong>{item.points}/{item.maximum}</strong></li>)}</ul>
          </details>
          {result.grade === 'A' && <a className="action-link" href="#yeu-cau-vay">Tính hạn mức và tạo yêu cầu vay</a>}
        </>
      ) : (
        <p>{record?.status === 'VERIFIED'
          ? 'Hồ sơ này đã được duyệt ở bản trước. Chưa có kết quả theo bộ dữ liệu của demo hiện tại.'
          : 'Kết quả xuất hiện sau khi người duyệt xác minh đủ chứng từ của hồ sơ.'}</p>
      )}
    </section>
  );
}
