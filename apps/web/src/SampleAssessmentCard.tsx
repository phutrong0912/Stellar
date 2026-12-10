import type { SampleCase } from '@stellar-p2p/shared';
import { WorkspaceCover } from './WorkspaceCover.js';

const money = new Intl.NumberFormat('vi-VN');
const percentage = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 2 });

export function SampleAssessmentCard({ record }: { record: SampleCase | null }) {
  const result = record?.assessment;
  const repayment = result?.repaymentHistory;
  return (
    <section id="ket-qua" className="card sample-intake assessment-card" tabIndex={-1} aria-labelledby="assessment-title">
      <WorkspaceCover id="assessment-title" title="Kết quả tín nhiệm" image="credit">
        Xem điểm, hạng và các dữ liệu đã được đối chiếu.
      </WorkspaceCover>
      {result ? (
        <>
          <div className="assessment-score">
            <div role="status">
              <strong>{result.score}<small>/100</small></strong>
              <span>Điểm tín nhiệm</span>
            </div>
            <span className="assessment-grade">Hạng {result.grade}</span>
            <progress value={result.score} max={100} aria-label="Điểm tín nhiệm trên 100" />
          </div>
          <p>Điểm dựa trên chứng từ đã duyệt và lịch sử trả nợ đã đối soát. Hạn mức được tính theo dòng tiền còn lại, kỳ hạn và hạng tín nhiệm.</p>
          {repayment && (
            <p>Lịch sử trên nền tảng ghi nhận <strong>{repayment.onTime}/{repayment.due} kỳ đúng hạn</strong>.</p>
          )}
          {!!repayment?.overdueDays && (
            <p className="pill pill-err">Kỳ quá hạn lâu nhất đã trễ {repayment.overdueDays} ngày. Bạn cần trả các kỳ quá hạn trước khi vay tiếp.</p>
          )}
          <details>
            <summary>Tiền thực nhận và cách chấm điểm</summary>
            <p>{result.note}</p>
            <p>Tỷ lệ xác minh nguồn thu trong {result.months.length} tháng <strong>{percentage.format(result.incomeVerificationBps / 10_000)}</strong></p>
            <p>Số tháng hoạt động hoặc làm việc <strong>{result.operatingMonths}</strong> · Nợ mỗi tháng <strong>{money.format(result.existingMonthlyDebt)} tVND</strong></p>
            <div className="loan-quote-table" role="region" aria-label="Các tháng đã đối chiếu" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Tháng</th><th scope="col">Khai báo</th><th scope="col">Đã xác minh</th><th scope="col">Tỷ lệ</th><th scope="col">Chi phí đã đối chiếu</th></tr></thead>
                <tbody>{result.months.map((row) => (
                  <tr key={row.month}>
                    <th scope="row">{row.month}</th><td>{money.format(row.declared)} tVND</td><td>{money.format(row.received)} tVND</td>
                    <td>{row.ratioBps === null ? '—' : percentage.format(row.ratioBps / 10_000)}</td><td>{money.format(row.costs)} tVND</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <ul>{result.components.map((item) => <li key={item.label}>{item.label} <strong>{item.points}/{item.maximum}</strong></li>)}</ul>
          </details>
          {result.grade === 'A' && !repayment?.overdueDays && <a className="action-link" href="#yeu-cau-vay">Tính hạn mức và tạo yêu cầu vay</a>}
        </>
      ) : (
        <p>{record?.status === 'VERIFIED'
          ? 'Hồ sơ này đã được duyệt ở bản trước. Chưa có kết quả theo bộ dữ liệu của demo hiện tại.'
          : 'Kết quả xuất hiện sau khi người duyệt xác minh đủ chứng từ của hồ sơ.'}</p>
      )}
    </section>
  );
}
