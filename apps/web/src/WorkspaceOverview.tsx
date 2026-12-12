import { watchVisibleRefresh } from './visibleRefresh.js';
import { useEffect, useState } from 'react';
import type {
  Account, SampleCase, SampleCaseSummary, SampleDefaultReview, SampleLoanOverview,
  SampleLoanRequest, SampleReserveOverview, SampleRestructureLoan,
} from '@stellar-p2p/shared';
import { message, request } from './sampleApi.js';

const money = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});
const day = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const caseLabels = {
  DRAFT: 'Bản nháp', SUBMITTED: 'Đang chờ duyệt', NEEDS_INFO: 'Cần bổ sung',
  VERIFIED: 'Đã xác minh', REJECTED: 'Chưa đạt yêu cầu',
};
const openStatuses = ['OPEN_FOR_FUNDING', 'RESERVED', 'FUNDED', 'DISBURSED', 'REFUND_PENDING'];
const loanLabels: Record<string, string> = {
  OPEN_FOR_FUNDING: 'Chờ cấp vốn', RESERVED: 'Đang giữ chỗ', FUNDED: 'Chờ giải ngân',
  DISBURSED: 'Đang trả nợ', REFUND_PENDING: 'Chờ hoàn vốn',
};

type Card = { title: string; value: string; detail?: string; page?: string; tone?: 'ok' | 'info' | 'warn' };

function nextPayment(loans: SampleLoanRequest[]) {
  return loans.filter((loan) => loan.status === 'DISBURSED').flatMap((loan) =>
    loan.escrow?.installments.filter((row) => !row.paidAt && row.dueDate) ?? [],
  ).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];
}

async function loadStaffCards(apiBase: string, role: Account['role'], signal: AbortSignal): Promise<Card[]> {
  const defaults = request<SampleDefaultReview[]>(apiBase, '/review/defaults', undefined, signal);
  if (role === 'REVIEWER') {
    const [cases, reviews] = await Promise.all([
      request<SampleCaseSummary[]>(apiBase, '/review/cases', undefined, signal), defaults,
    ]);
    const waiting = cases.filter((record) => record.status === 'SUBMITTED');
    const oldest = [...waiting].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))[0];
    return [
      { title: 'Hồ sơ chờ duyệt', value: String(waiting.length), page: 'ho-so',
        detail: oldest ? 'Cập nhật lâu nhất ' + date.format(new Date(oldest.updatedAt)) : undefined },
      { title: 'Đang chờ bổ sung', value: String(cases.filter((record) => record.status === 'NEEDS_INFO').length), page: 'ho-so' },
      { title: 'Khoản cần thẩm định nợ xấu', value: String(reviews.filter((item) => item.status === 'DEFAULT_REVIEW' && !item.review?.current).length), page: 'no-xau' },
    ];
  }
  const [reviews, fund, loans] = await Promise.all([
    defaults,
    request<SampleReserveOverview>(apiBase, '/review/reserve', undefined, signal),
    request<SampleRestructureLoan[]>(apiBase, '/restructures', undefined, signal),
  ]);
  return [
    { title: 'Nợ xấu chờ xác nhận', value: String(reviews.filter((item) => item.status === 'DEFAULT_REVIEW' && item.review?.current).length), page: 'no-xau' },
    { title: 'Cơ cấu nợ chờ xác nhận', value: String(loans.flatMap((loan) => loan.proposals).filter((item) => item.status === 'PENDING' && !item.managerConfirmedAt).length), page: 'co-cau-no' },
    { title: 'Số dư quỹ mô phỏng', value: money.format(fund.balance) + ' tVND', page: 'quy-du-phong' },
  ];
}

export function WorkspaceOverview({ apiBase, account, borrowerCase, borrowerCaseLoaded }: {
  apiBase: string;
  account: Account;
  borrowerCase: SampleCase | null;
  borrowerCaseLoaded: boolean;
}) {
  const [cards, setCards] = useState<Card[]>();
  const [overview, setOverview] = useState<SampleLoanOverview>();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const { role, walletAddress } = account;
  const borrower = role === 'BORROWER';
  const customer = borrower || role === 'LENDER';
  const canLoadLoans = role === 'LENDER' || (borrower && !!walletAddress && borrowerCase?.status === 'VERIFIED');

  useEffect(() => watchVisibleRefresh(async (signal) => {
    try {
      if (canLoadLoans) {
        const next = await request<SampleLoanOverview>(apiBase, '/loan-requests', undefined, signal);
        if (!signal.aborted) setOverview(next);
      } else if (!customer) {
        const next = await loadStaffCards(apiBase, role, signal);
        if (!signal.aborted) setCards(next);
      }
      if (!signal.aborted) setError('');
    } catch (err) {
      if (!signal.aborted) setError(message(err));
    }
  }), [apiBase, canLoadLoans, customer, refresh, role]);

  const loans = borrower ? overview?.mine ?? [] : overview?.lending ?? [];
  const active = loans.filter((loan) => openStatuses.includes(loan.status));
  const settled = loans.filter((loan) => loan.status === 'SETTLED');
  const settledPrincipal = settled.reduce((sum, loan) => sum + loan.principal, 0);
  const reservations = (overview?.marketplace ?? []).filter((loan) => loan.isReservedByMe);
  const held = [...reservations].sort((a, b) => (a.reservationDeadline ?? '').localeCompare(b.reservationDeadline ?? ''))[0];
  const payment = nextPayment(active);
  const assessment = overview?.assessment ?? borrowerCase?.assessment;
  const limit = overview?.savedLimits.find((row) => row.termMonths === 3)?.estimatedLimit;
  const primary = !walletAddress ? { page: 'vi', label: 'Liên kết ví Testnet' }
    : borrower && borrowerCase?.status !== 'VERIFIED' ? {
      page: 'ho-so',
      label: !borrowerCaseLoaded ? 'Mở hồ sơ' : borrowerCase?.status === 'NEEDS_INFO' ? 'Bổ sung chứng từ'
        : borrowerCase?.status === 'SUBMITTED' ? 'Xem trạng thái hồ sơ' : borrowerCase ? 'Mở hồ sơ' : 'Tạo hồ sơ',
    } : { page: 'yeu-cau-vay', label: borrower
      ? active[0]?.status === 'FUNDED' ? 'Xem khoản chờ giải ngân' : active.length ? 'Mở khoản vay' : 'Xem hạn mức và đăng vay'
      : held ? 'Mở lượt giữ chỗ' : 'Xem yêu cầu cấp vốn' };

  const customerCards: Card[] = [
    { title: 'Ví Testnet', value: walletAddress ? 'Đã liên kết' : 'Chưa liên kết', page: 'vi', tone: walletAddress ? 'ok' : 'warn' },
    ...(borrower ? [
      { title: 'Hồ sơ', value: borrowerCase ? caseLabels[borrowerCase.status] : walletAddress && !borrowerCaseLoaded ? 'Đang tải' : 'Chưa có hồ sơ', page: 'ho-so',
        tone: borrowerCase?.status === 'VERIFIED' ? 'ok' as const : borrowerCase?.status === 'NEEDS_INFO' ? 'warn' as const : 'info' as const },
      { title: 'Tín nhiệm', value: assessment ? assessment.score + '/100 · Hạng ' + assessment.grade : 'Chưa có kết quả', page: 'ket-qua',
        tone: assessment ? 'ok' as const : 'info' as const,
        detail: limit == null ? undefined : 'Hạn mức tham chiếu 3 tháng ' + money.format(limit) + ' tVND' },
      { title: 'Khoản đang mở', value: overview ? active[0] ? loanLabels[active[0].status] ?? active[0].status : 'Chưa có' : '—',
        tone: active[0] ? 'info' as const : undefined,
        detail: active[0] ? money.format(active[0].principal) + ' ' + (active[0].settlementMode === 'TESTNET' ? 'TVND' : 'tVND') : undefined,
        page: 'yeu-cau-vay' },
      { title: 'Đã tất toán', value: overview ? String(settled.length) + ' khoản' : '—',
        tone: settled.length > 0 ? 'ok' as const : undefined,
        detail: settledPrincipal > 0 ? 'Tổng gốc ' + money.format(settledPrincipal) + ' TVND' : undefined,
        page: 'yeu-cau-vay' },
    ] : [
      { title: 'Lượt giữ chỗ', value: overview ? String(reservations.length) : '—',
        tone: reservations.length > 0 ? 'warn' as const : undefined,
        detail: held?.reservationDeadline ? 'Hạn gần nhất ' + date.format(new Date(held.reservationDeadline)) : undefined, page: 'yeu-cau-vay' },
      { title: 'Chờ giải ngân', value: overview ? String(active.filter((loan) => loan.status === 'FUNDED').length) : '—', page: 'yeu-cau-vay', tone: 'info' as const },
      { title: 'Đã tất toán', value: overview ? String(settled.length) + ' khoản' : '—',
        tone: settled.length > 0 ? 'ok' as const : undefined,
        detail: settledPrincipal > 0 ? 'Tổng vốn ' + money.format(settledPrincipal) + ' TVND' : undefined,
        page: 'yeu-cau-vay' },
      { title: 'Chờ hoàn vốn', value: overview ? String(active.filter((loan) => loan.status === 'REFUND_PENDING').length) : '—', page: 'yeu-cau-vay',
        tone: active.some((loan) => loan.status === 'REFUND_PENDING') ? 'warn' as const : undefined },
    ]),
    { title: borrower ? 'Kỳ trả tiếp theo' : 'Kỳ nhận tiền tiếp theo', page: 'yeu-cau-vay',
      value: payment?.dueDate ? day.format(new Date(payment.dueDate)) : overview ? 'Chưa có kỳ' : '—',
      detail: payment ? money.format(payment.principal + payment.interest) + ' TVND' : undefined },
  ];

  const borrowerSteps = [
    { label: 'Liên kết ví', page: 'vi', done: Boolean(walletAddress) },
    { label: 'Xác minh hồ sơ', page: 'ho-so', done: borrowerCase?.status === 'VERIFIED' },
    { label: 'Chứng thực SBT', page: 'ket-qua', done: Boolean(assessment) },
    { label: 'Vay & trả nợ', page: 'yeu-cau-vay', done: settled.length > 0 || active.some((l) => l.status === 'DISBURSED') },
  ];
  const lenderSteps = [
    { label: 'Liên kết ví', page: 'vi', done: Boolean(walletAddress) },
    { label: 'Chọn & giữ chỗ', page: 'yeu-cau-vay', done: reservations.length > 0 || loans.length > 0 },
    { label: 'Khóa vốn Escrow', page: 'yeu-cau-vay', done: loans.some((l) => ['FUNDED', 'DISBURSED', 'SETTLED'].includes(l.status)) },
    { label: 'Nhận gốc & lãi', page: 'yeu-cau-vay', done: settled.length > 0 },
  ];
  const journeySteps = borrower ? borrowerSteps : lenderSteps;
  const activeStepIdx = journeySteps.findIndex((step) => !step.done);

  return (
    <section className="card workspace-overview" aria-labelledby="overview-title">
      <div className="section-heading">
        <div>
          <h2 id="overview-title">Tổng quan</h2>
          <p className="overview-subtitle">Theo dõi nhanh trạng thái ví, hồ sơ và dòng tiền khoản vay.</p>
        </div>
        <div className="overview-actions">
          {customer && <a className="action-link" href={'#' + primary.page}>{primary.label}</a>}
          {(!customer || canLoadLoans) && <button className="secondary" type="button" onClick={() => {
            setError('');
            setRefresh((current) => current + 1);
          }}>Cập nhật</button>}
        </div>
      </div>
      {customer && (
        <ol className="journey-stepper" aria-label="Tiến trình sử dụng nền tảng">
          {journeySteps.map((step, index) => {
            const state = step.done ? 'done' : index === activeStepIdx ? 'active' : 'upcoming';
            return (
              <li key={step.label} className={`journey-step is-${state}`}>
                <a href={'#' + step.page}>
                  <span className="timeline-dot" aria-hidden="true">{step.done ? '✓' : index + 1}</span>
                  <span>{step.label}</span>
                </a>
              </li>
            );
          })}
        </ol>
      )}
      {error && <p role="alert" className="pill pill-err">{error}</p>}
      {!error && (canLoadLoans && !overview || !customer && !cards) && <p role="status">Đang tải tổng quan…</p>}
      <div className="overview-grid">
        {(customer ? customerCards : cards ?? []).map(({ title, value, detail, page, tone }) => (
          <article className="overview-tile" data-tone={tone} key={title}>
            <h3>{title}</h3>
            <strong>{value}</strong>
            {detail && <p>{detail}</p>}
            {page && <a href={'#' + page} aria-label={'Xem ' + title.toLowerCase()}>Xem chi tiết</a>}
          </article>
        ))}
      </div>
    </section>
  );
}
