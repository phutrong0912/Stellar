import { getNetworkDetails, signTransaction } from '@stellar/freighter-api';
import { watchVisibleRefresh } from './visibleRefresh.js';
import { useEffect, useRef, useState } from 'react';
import {
  sampleLoanPurposes, STELLAR_TESTNET_PASSPHRASE, type TestnetEscrowAction, type PublicAccountRole, type SampleApplicantId, type SampleLoanOverview,
  type SampleAssessment, type SampleLoanPreview, type SampleLoanPurpose, type SampleLoanRequest,
} from '@stellar-p2p/shared';
import { message, request, RequestError } from './sampleApi.js';
import { SamplePrepayment } from './SamplePrepayment.js';

const route = '/loan-requests';
const money = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
const historyDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const purposeLabels: Record<SampleLoanPurpose, string> = {
  LIVING_EXPENSES: 'Chi phí sinh hoạt', WORK_EXPENSES: 'Chi phí công việc', BUSINESS_EXPENSES: 'Chi phí kinh doanh',
};
const statusLabels = {
  DRAFT: 'Bản nháp', OPEN_FOR_FUNDING: 'Chờ cấp vốn', RESERVED: 'Đang giữ chỗ',
  FUNDED: 'Đã khóa vốn mẫu', DISBURSED: 'Đã giải ngân', REFUND_PENDING: 'Chờ hoàn vốn', REFUNDED: 'Đã hoàn vốn mẫu',
  SETTLED: 'Đã tất toán',
  CANCELLED: 'Đã hủy', EXPIRED: 'Đã hết hạn',
};

const actionLabels: Record<TestnetEscrowAction, string> = {
  FUND: 'Khóa vốn vào Escrow', DISBURSE: 'Nhận giải ngân', CANCEL: 'Hủy và hoàn vốn',
  REFUND: 'Nhận lại vốn', REPAY: 'Trả góp',
};

type PreparedTransfer = {
  xdr: string; hash: string; address: string; destination: string; feeStroops: string; expiresAt: string;
};

const chainLabels: Partial<Record<SampleLoanRequest['status'], string>> = {
  FUNDED: 'Đã khóa vốn trên Testnet',
  DISBURSED: 'Stellar đã xác nhận giải ngân',
  SETTLED: 'Stellar đã xác nhận tất toán',
  REFUNDED: 'Stellar đã xác nhận hoàn vốn',
};

function ReceiptLink({ hash, label }: { hash: string; label: string }) {
  return <a target="_blank" rel="noreferrer" href={'https://stellar.expert/explorer/testnet/tx/' + hash}>{label}</a>;
}

const lifecycleSteps = [
  { key: 'OPEN_FOR_FUNDING', label: 'Đăng vay' },
  { key: 'RESERVED', label: 'Giữ chỗ' },
  { key: 'FUNDED', label: 'Khóa vốn' },
  { key: 'DISBURSED', label: 'Giải ngân' },
  { key: 'SETTLED', label: 'Tất toán' },
] as const;

function loanStepIndex(status: SampleLoanRequest['status']): number {
  switch (status) {
    case 'DRAFT': return -1;
    case 'OPEN_FOR_FUNDING': return 0;
    case 'RESERVED': return 1;
    case 'FUNDED':
    case 'REFUND_PENDING':
    case 'REFUNDED': return 2;
    case 'DISBURSED': return 3;
    case 'SETTLED': return 4;
    default: return 0;
  }
}

function LoanTimeline({ status }: { status: SampleLoanRequest['status'] }) {
  if (status === 'DRAFT' || status === 'CANCELLED' || status === 'EXPIRED') return null;
  const current = loanStepIndex(status);
  const halted = status === 'REFUND_PENDING' || status === 'REFUNDED';
  return (
    <ol className="loan-timeline" aria-label="Tiến trình khoản vay">
      {lifecycleSteps.map((step, index) => {
        const done = !halted && (index < current || (status === 'SETTLED' && index === current));
        const active = index === current && status !== 'SETTLED';
        const state = halted && active ? 'warn' : done ? 'done' : active ? 'active' : 'upcoming';
        return (
          <li key={step.key} className={`timeline-step is-${state}`}>
            <span className="timeline-dot" aria-hidden="true">{done ? '✓' : index + 1}</span>
            <span className="timeline-label">{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Details({ item }: { item: SampleLoanRequest }) {
  const chain = item.escrow;
  const isTestnet = item.settlementMode === 'TESTNET';
  return (
    <>
      <div className="loan-item-heading">
        <div>
          <p className="loan-amount">{money.format(item.principal)} <span>{isTestnet ? 'TVND' : 'tVND'}</span></p>
          <p>{isTestnet ? 'Stellar Testnet' : 'Mô phỏng'} · {purposeLabels[item.purpose]} · {item.termMonths} tháng · {item.annualRateBps / 100}%/năm</p>
        </div>
        <span className={item.status === 'FUNDED' || item.status === 'REFUNDED' || item.status === 'DISBURSED' || item.status === 'SETTLED' ? 'pill pill-ok' : 'pill pill-neutral'}>{(isTestnet && chainLabels[item.status]) || statusLabels[item.status]}</span>
      </div>
      <LoanTimeline status={item.status} />
      {item.riskStatus === 'DEFAULT_REVIEW' && <p><span className="pill pill-err">Đang xem xét nợ xấu</span></p>}
      {item.riskStatus === 'DEFAULTED' && <p><span className="pill pill-err">Đã xác nhận vỡ nợ</span></p>}
      {item.status === 'REFUND_PENDING' && item.refundLimit !== null && (
        <p>Đã dừng giải ngân vì hạn mức mới <strong>{money.format(item.refundLimit)} tVND</strong> thấp hơn số vốn đã khóa.</p>
      )}
      {item.assessment && <p>Tín nhiệm mẫu <strong>{item.assessment.score}/100 · Hạng {item.assessment.grade}</strong></p>}
      {item.fundingDeadline && (item.status === 'OPEN_FOR_FUNDING' || item.status === 'RESERVED') &&
        <p>Hạn cấp vốn <time dateTime={item.fundingDeadline}>{date.format(new Date(item.fundingDeadline))}</time></p>}
      {item.funding && (
        <p>
          {item.funding.refundedAt ? 'Đã hoàn ' : item.status === 'REFUND_PENDING' ? 'Chờ hoàn ' : 'Đang khóa '}
          <strong>{money.format(item.funding.principal)} tVND</strong>
          {item.status !== 'REFUND_PENDING' && <>
            {item.funding.refundedAt ? ' · Hoàn lúc ' : ' · Hạn xác nhận nhận tiền '}
            <time dateTime={item.funding.refundedAt ?? item.funding.confirmationDeadline}>
              {date.format(new Date(item.funding.refundedAt ?? item.funding.confirmationDeadline))}
            </time>
          </>}
        </p>
      )}
      {chain && (
        <div className="chain-receipts">
          {item.status === 'FUNDED' && chain.acceptUntil && <p>Hạn ký nhận vốn <time dateTime={chain.acceptUntil}>{date.format(new Date(chain.acceptUntil))}</time></p>}
          {item.status === 'REFUND_PENDING' && item.refundLimit !== null && chain.acceptUntil && Date.parse(chain.acceptUntil) > Date.now() && (
            <p>Người vay có thể xác nhận hoàn ngay. Người cho vay có thể yêu cầu hoàn sau <time dateTime={chain.acceptUntil}>{date.format(new Date(chain.acceptUntil))}</time>.</p>
          )}
          {chain.needsReconciliation && <p>Giao dịch đã chuẩn bị hoặc chờ Stellar xác nhận. Dùng Tải lại yêu cầu vay để đối soát.</p>}
          {chain.fundHash && <ReceiptLink hash={chain.fundHash} label="Giao dịch khóa vốn" />}
          {chain.disburseHash && <ReceiptLink hash={chain.disburseHash} label="Giao dịch giải ngân" />}
          {chain.refundHash && <ReceiptLink hash={chain.refundHash} label="Giao dịch hoàn vốn" />}
          <a target="_blank" rel="noreferrer" href={'https://stellar.expert/explorer/testnet/contract/' + chain.contractId}>Xem hợp đồng Escrow</a>
        </div>
      )}
      {item.reservationDeadline && <p>
        {item.isReservedByMe ? 'Bạn giữ chỗ đến' : 'Hạn giữ chỗ'}{' '}
        <time dateTime={item.reservationDeadline}>{date.format(new Date(item.reservationDeadline))}</time>
      </p>}
    </>
  );
}

function RepaymentSchedule({ item, busy, onPay }: {
  item: SampleLoanRequest;
  busy: boolean;
  onPay?: (installment: number) => void;
}) {
  const escrow = item.escrow;
  if (!escrow || (item.status !== 'DISBURSED' && item.status !== 'SETTLED')) return null;
  if (!escrow.installments.length) return <p>Khoản này dùng hợp đồng Testnet phiên bản trước. Lịch trả theo kỳ có trên khoản vay được cấp vốn bằng bản hiện tại.</p>;
  const paid = escrow.installments.filter((row) => row.paidAt);
  const next = escrow.installments.find((row) => !row.paidAt);
  const remaining = escrow.installments.reduce((sum, row) => row.paidAt ? sum : sum + row.interest + row.principal, 0);
  return (
    <section className="repayment-schedule" aria-labelledby={'repayment-' + item.id}>
      <h4 id={'repayment-' + item.id}>Lịch trả gốc và lãi</h4>
      <p>Đã trả <strong>{paid.length}/{escrow.installments.length} kỳ</strong> · Tổng còn phải trả <strong>{money.format(remaining)} TVND</strong></p>
      <div className="loan-quote-table" role="region" aria-label="Các kỳ trả nợ" tabIndex={0}>
        <table>
          <thead>
            <tr><th scope="col">Kỳ</th><th scope="col">Đến hạn</th><th scope="col">Gốc (TVND)</th><th scope="col">Lãi (TVND)</th><th scope="col">Tổng (TVND)</th><th scope="col">Trạng thái</th></tr>
          </thead>
          <tbody>
            {escrow.installments.map((row) => (
              <tr key={row.number}>
                <th scope="row">Kỳ {row.number}</th>
                <td>{row.dueDate ? row.dueDate.split('-').reverse().join('/') : '—'}</td>
                <td>{money.format(row.principal)}</td><td>{money.format(row.interest)}</td>
                <td>{money.format(row.principal + row.interest)}</td>
                <td>
                  {row.paidAt
                    ? <>Đã trả <time dateTime={row.paidAt}>{date.format(new Date(row.paidAt))}</time></>
                    : 'Chưa trả'}
                  {row.transactionHash && <> · <ReceiptLink hash={row.transactionHash} label="Xem giao dịch" /></>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {next && onPay && (
        <button type="button" disabled={busy} onClick={() => onPay(next.number)}>
          Ký ví trả kỳ {next.number} · {money.format(next.principal + next.interest)} TVND
        </button>
      )}
      {escrow.settledAt && <p>Tất toán lúc <time dateTime={escrow.settledAt}>{date.format(new Date(escrow.settledAt))}</time></p>}
    </section>
  );
}

function RepaymentHistory({ loans, confirmedLoanId, confirmation }: {
  loans: { item: SampleLoanRequest; settledAt: string }[];
  confirmedLoanId?: string;
  confirmation?: string;
}) {
  return (
    <section className="repayment-history" aria-labelledby="repayment-history-heading">
      <h3 id="repayment-history-heading">Lịch sử hoàn trả</h3>
      {loans.length
        ? <p>Hồ sơ lưu các khoản đã tất toán để làm dữ liệu cho lần đánh giá tín nhiệm tiếp theo.</p>
        : <p>Chưa có khoản vay tất toán. Lịch sử hoàn trả sẽ xuất hiện sau khi Stellar xác nhận bạn đã trả đủ.</p>}
      {loans.map(({ item, settledAt }) => (
        <details key={item.id} className="note" open={confirmedLoanId === item.id || undefined}>
          <summary>
            {money.format(item.principal)} TVND · {purposeLabels[item.purpose]} · Tất toán ngày{' '}
            <time dateTime={settledAt}>{historyDate.format(new Date(settledAt))}</time>
          </summary>
          {confirmedLoanId === item.id && confirmation && <p role="status">{confirmation}</p>}
          <LoanTimeline status="SETTLED" />
          {item.riskStatus === 'DEFAULTED' && <p>Khoản này đã từng được xác nhận vỡ nợ.</p>}
          <RepaymentSchedule item={item} busy={false} />
        </details>
      ))}
    </section>
  );
}

export function SampleLoanRequests({ apiBase, role, applicantId, onAssessment }: {
  apiBase: string;
  role: PublicAccountRole;
  applicantId?: SampleApplicantId;
  onAssessment?: (assessment: SampleAssessment | null) => void;
}) {
  const [overview, setOverview] = useState<SampleLoanOverview>();
  const [amount, setAmount] = useState('3000000');
  const [term, setTerm] = useState('3');
  const [purpose, setPurpose] = useState<SampleLoanPurpose>(
    applicantId === 'new-enterprise' || applicantId === 'small-business' ? 'BUSINESS_EXPENSES' : 'LIVING_EXPENSES',
  );
  const [preview, setPreview] = useState<{ key: string; data: SampleLoanPreview } | null>(null);
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const [busy, setBusy] = useState(false);
  const [chainFeedback, setChainFeedback] = useState<{ loanId: string; text: string; error?: boolean }>();
  const [pendingChain, setPendingChain] = useState<{
    loanId: string; action: TestnetEscrowAction; installment?: number; expiresAt: string;
  }>();
  const [transfer, setTransfer] = useState<{
    item: SampleLoanRequest; action: TestnetEscrowAction; installment?: number; prepared: PreparedTransfer;
  }>();
  const transferDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = transferDialog.current;
    if (transfer && dialog && !dialog.open) dialog.showModal();
    if (!transfer && dialog?.open) dialog.close();
  }, [transfer]);
  const payment = transfer?.item.escrow?.installments.find((row) => row.number === transfer.installment);
  const transferFee = transfer && /^\d+$/.test(transfer.prepared.feeStroops)
    ? (BigInt(transfer.prepared.feeStroops) / 10_000_000n).toString() + ',' +
      (BigInt(transfer.prepared.feeStroops) % 10_000_000n).toString().padStart(7, '0')
    : null;

  function renderChainFeedback(item: SampleLoanRequest) {
    return chainFeedback?.loanId === item.id && (
      <p role={chainFeedback.error ? 'alert' : 'status'}>{chainFeedback.text}</p>
    );
  }
  const pendingDraft = useRef<{ terms: string; id: string } | null>(null);
  const termsKey = amount.trim() + '/' + term;
  const currentPreview = preview?.key === termsKey ? preview.data : null;
  const repaymentHistory = (overview?.mine ?? []).flatMap((item) => {
    const settledAt = item.escrow?.settledAt;
    return item.settlementMode === 'TESTNET' && item.status === 'SETTLED' && settledAt ? [{ item, settledAt }] : [];
  }).sort((first, second) => second.settledAt.localeCompare(first.settledAt));
  const completedIds = new Set(repaymentHistory.map(({ item }) => item.id));
  const ongoing = overview?.mine.some((item) => (
    item.status === 'OPEN_FOR_FUNDING' || item.status === 'RESERVED' || item.status === 'FUNDED' ||
    item.status === 'DISBURSED' || item.status === 'REFUND_PENDING'
  ));
  const canCreateDraft = overview?.canPublish && !ongoing;

  useEffect(() => {
    if (overview) onAssessment?.(overview.assessment);
  }, [overview, onAssessment]);

  useEffect(() => {
    if (busy || transfer) return;
    return watchVisibleRefresh(async (signal) => {
      try {
        const next = await request<SampleLoanOverview>(apiBase, route, undefined, signal);
        if (signal.aborted) return;
        setOverview(next);
        setRefreshError('');
        if (!pendingChain) return;
        const updated = [...next.mine, ...next.lending, ...next.marketplace].find(({ id }) => id === pendingChain.loanId);
        const escrow = updated?.escrow;
        const confirmedAt = pendingChain.action === 'FUND' ? escrow?.fundedAt
          : pendingChain.action === 'DISBURSE' ? escrow?.disbursedAt
          : pendingChain.action === 'REPAY' ? escrow?.installments.find((row) => row.number === pendingChain.installment)?.paidAt
          : escrow?.refundedAt;
        if (confirmedAt) {
          setChainFeedback({ loanId: pendingChain.loanId, text: updated?.status === 'SETTLED'
            ? 'Đã xác nhận · Khoản vay đã tất toán.' : 'Đã xác nhận · Stellar Testnet đã ghi nhận giao dịch.' });
          setPendingChain(undefined);
        } else if (Date.now() > Date.parse(pendingChain.expiresAt) + 15_000 && !escrow?.needsReconciliation) {
          setChainFeedback({ loanId: pendingChain.loanId, text: 'Chưa thấy xác nhận trên Stellar sau khi giao dịch hết hiệu lực. Kiểm tra biên nhận và trạng thái khoản vay trước khi thử lại.' });
          setPendingChain(undefined);
        }
      } catch (err) {
        if (!signal.aborted) setRefreshError(message(err));
      }
    }, pendingChain ? 5_000 : undefined);
  }, [apiBase, busy, pendingChain, transfer]);

  async function act(action?: { path: string; body: object }) {
    setBusy(true);
    setError('');
    try {
      if (action) await request<SampleLoanRequest>(apiBase, action.path, action.body);
      setOverview(await request<SampleLoanOverview>(apiBase, route));
      setPreview(null);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function actChain(item: SampleLoanRequest, action: TestnetEscrowAction, installment?: number) {
    if (pendingChain) return;
    setBusy(true);
    setError('');
    setPreview(null);
    setChainFeedback({ loanId: item.id, text: 'Đang chuẩn bị giao dịch…' });
    try {
      const network = await getNetworkDetails();
      if (network.error || network.networkPassphrase !== STELLAR_TESTNET_PASSPHRASE) {
        throw new Error('Mở tiện ích ví và chuyển sang Stellar Testnet trước khi ký.');
      }
      const path = route + '/' + item.id + '/chain';
      const prepared = await request<PreparedTransfer>(apiBase, path + '/prepare', {
        action, expectedVersion: item.version,
        ...(action === 'FUND' || action === 'DISBURSE' || action === 'REPAY' ? { confirmTerms: true } : {}),
        ...(installment === undefined ? {} : { installment }),
      });
      setChainFeedback(undefined);
      setTransfer({ item, action, installment, prepared });
    } catch (err) {
      setChainFeedback({ loanId: item.id, text: err instanceof Error ? err.message : message(err), error: true });
      if (action === 'DISBURSE') await request<SampleLoanOverview>(apiBase, route).then(setOverview).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function signTransfer() {
    if (!transfer) return;
    const { item, action, installment, prepared } = transfer;
    const report = (text: string, error = false) => setChainFeedback({ loanId: item.id, text, error });
    const path = route + '/' + item.id + '/chain';
    setTransfer(undefined);
    setBusy(true);
    let submitting = false;
    try {
      if (Date.parse(prepared.expiresAt) <= Date.now()) {
        throw new Error('Bản xem đã hết hiệu lực. Hãy chuẩn bị lại giao dịch.');
      }
      report('Chờ ký · Xác nhận trong Freighter.');
      const signed = await signTransaction(prepared.xdr, {
        address: prepared.address, networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
      });
      if (signed.error || !signed.signedTxXdr || signed.signerAddress !== prepared.address) {
        throw new Error('Chưa ký giao dịch. Hãy mở đúng ví đã liên kết và xác nhận trong Freighter.');
      }
      submitting = true;
      await request(apiBase, path + '/submit', { action, signedXdr: signed.signedTxXdr });
      report('Đã gửi · Chờ đối soát trên Stellar Testnet.');
      setPendingChain({ loanId: item.id, action, installment, expiresAt: prepared.expiresAt });
    } catch (err) {
      report(submitting
        ? (err instanceof Error ? err.message + ' ' : '') + 'Tải lại yêu cầu vay để kiểm tra trạng thái trước khi ký lại.'
        : err instanceof Error ? err.message : message(err), true);
      if (submitting && (!(err instanceof RequestError) || err.status >= 500)) {
        setPendingChain({ loanId: item.id, action, installment, expiresAt: prepared.expiresAt });
      }
    } finally {
      setBusy(false);
    }
  }

  async function calculate() {
    const principal = Number(amount);
    if (!/^\d+$/.test(amount.trim()) || !Number.isSafeInteger(principal) || principal < 500_000 || principal > 10_000_000 || principal % 1_000 !== 0) {
      setError('Nhập từ 500.000 đến 10.000.000 tVND theo bước 1.000 tVND.');
      return;
    }
    setBusy(true);
    setError('');
    setPreview(null);
    try {
      const data = await request<SampleLoanPreview>(apiBase, route + '/quote', { principal, termMonths: Number(term) });
      setPreview({ key: termsKey, data });
      setOverview((current) => current ? {
        ...current,
        savedLimits: [...current.savedLimits.filter((row) => row.termMonths !== data.savedLimit.termMonths), data.savedLimit]
          .sort((a, b) => a.termMonths - b.termMonths),
      } : current);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function createDraft() {
    if (!currentPreview || currentPreview.reason || busy) return;
    const principal = Number(amount);
    const fields = { principal, termMonths: Number(term), purpose };
    const key = JSON.stringify(fields);
    if (pendingDraft.current?.terms !== key) pendingDraft.current = { terms: key, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      await request<SampleLoanRequest>(apiBase, route, { ...fields, clientRequestId: pendingDraft.current.id });
      setOverview(await request<SampleLoanOverview>(apiBase, route));
      pendingDraft.current = null;
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sample-loans" aria-label="Yêu cầu vay mẫu">
      <p>{role === 'BORROWER'
        ? ongoing ? 'Theo dõi tiến độ của khoản vay đang mở. Sau khi giải ngân, bạn có thể ký trả từng kỳ tại đây.'
          : 'Chọn số tiền và kỳ hạn để xem hạn mức, lãi và số tiền phải trả trước khi đăng.'
        : 'Xem kết quả tín nhiệm mẫu và điều khoản trước khi giữ chỗ. Các thời hạn hiển thị theo giờ Việt Nam.'}</p>
      {(error || refreshError) && <p role="alert" className="pill pill-err">{error || refreshError}</p>}
      <dialog ref={transferDialog} className="card transfer-dialog" aria-labelledby="transfer-title"
        onCancel={() => setTransfer(undefined)}>
        {transfer && (
          <>
            <h3 id="transfer-title">Kiểm tra trước khi ký</h3>
            <p>Stellar Testnet · {actionLabels[transfer.action]}{payment ? ' kỳ ' + payment.number : ''}</p>
            <dl>
              <dt>Số tiền</dt><dd>{money.format(payment ? payment.principal + payment.interest : transfer.item.principal)} TVND</dd>
              {payment && <><dt>Gốc và lãi</dt><dd>{money.format(payment.principal)} + {money.format(payment.interest)} TVND</dd></>}
              <dt>Địa chỉ nhận</dt><dd className="wallet-address mono">{transfer.prepared.destination}</dd>
              <dt>Phí giao dịch tối đa</dt><dd>{transferFee ? transferFee + ' XLM' : 'Xem phí trong Freighter'}</dd>
              <dt>Hiệu lực đến</dt><dd>{date.format(new Date(transfer.prepared.expiresAt))}</dd>
            </dl>
            {transfer.action === 'FUND' && <p>Nếu quay lại, bạn có thể hủy giữ chỗ sau khi giao dịch này hết hiệu lực.</p>}
            <div className="wallet-actions">
              <button type="button" className="secondary" onClick={() => setTransfer(undefined)}>Quay lại</button>
              <button type="button" onClick={() => void signTransfer()}>Mở Freighter để ký</button>
            </div>
          </>
        )}
      </dialog>
      {!!overview?.assessment?.repaymentHistory?.overdueDays && (
        <p className="note">Bạn có kỳ trả nợ quá hạn. Mở lịch trả gốc và lãi bên dưới để thanh toán kỳ còn thiếu.</p>
      )}
      {overview?.testnet && (
        <div className="note">
          <p>Cấp vốn dùng TVND thử nghiệm trên Stellar Testnet. Cả hai ví cần trustline TVND và XLM thử nghiệm để ký.</p>
          <details><summary>Xem tài sản Testnet</summary><span className="wallet-address">Nhà phát hành {overview.testnet.assetIssuer}</span></details>
        </div>
      )}
      <div className="loan-toolbar">
        {role === 'LENDER' && overview && !overview.testnet && <p role="status">Số dư vốn mẫu có thể dùng <strong>{money.format(overview.availableSampleFunds)} tVND</strong></p>}
        <button className="secondary" type="button" disabled={busy} onClick={() => void act()}>Tải lại yêu cầu vay</button>
      </div>
      {!overview && !error && !refreshError && <p role="status">Đang tải yêu cầu vay mẫu…</p>}
      {role === 'BORROWER' && !!overview?.savedLimits.length && (
        <details className="note">
          <summary>Hạn mức đã tính theo kỳ hạn</summary>
          <ul>{overview.savedLimits.map((item) => (
            <li key={item.termMonths}>
              {item.termMonths} tháng · <strong>{item.estimatedLimit === null ? 'Chưa có hạn mức' : money.format(item.estimatedLimit) + ' tVND'}</strong>
              {' · '}Hạng {item.grade} lúc tính · <time dateTime={item.calculatedAt}>{date.format(new Date(item.calculatedAt))}</time>
            </li>
          ))}</ul>
          <p>Chọn kỳ hạn và tính lại để lấy hạn mức theo hồ sơ hiện tại.</p>
        </details>
      )}
      {role === 'BORROWER' && overview && <h3>{canCreateDraft ? 'Tạo yêu cầu vay' : 'Yêu cầu của bạn'}</h3>}
      {canCreateDraft ? (
        <form className="loan-draft-form" onSubmit={(event) => { event.preventDefault(); void calculate(); }}>
          <label>Số tiền vay mẫu (tVND)<input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label>Kỳ hạn vay mẫu
            <select value={term} onChange={(e) => setTerm(e.target.value)}>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} tháng</option>)}
            </select>
          </label>
          <label>Mục đích vay mẫu
            <select value={purpose} onChange={(e) => setPurpose(e.target.value as SampleLoanPurpose)}>
              {sampleLoanPurposes.map((key) => <option key={key} value={key}>{purposeLabels[key]}</option>)}
            </select>
          </label>
          <button type="submit" disabled={busy}>Xem hạn mức và lịch trả</button>
        </form>
      ) : role === 'BORROWER' && overview && !ongoing && <p>Hồ sơ này chưa có chứng nhận mẫu còn hạn để đăng vay.</p>}
      {currentPreview && canCreateDraft && (
        <div className="quote-preview" aria-live="polite">
          <p>Hạn mức dựa trên dòng tiền, kỳ hạn và hạng {currentPreview.assessment.grade} ({currentPreview.assessment.score}/100).</p>
          <dl>
            <div><dt>Hạn mức theo kỳ hạn</dt><dd>{currentPreview.estimatedLimit === null ? 'Chưa có' : money.format(currentPreview.estimatedLimit) + ' tVND'}</dd></div>
            <div><dt>Dòng tiền còn lại mỗi tháng</dt><dd>{money.format(currentPreview.remainingCash)} tVND</dd></div>
            <div><dt>Mức trả tối đa mỗi tháng</dt><dd>{money.format(currentPreview.maxMonthlyPayment)} tVND</dd></div>
            {currentPreview.totalRepayable !== null && <div><dt>Tổng phải trả mẫu</dt><dd>{money.format(currentPreview.totalRepayable)} tVND</dd></div>}
          </dl>
          {currentPreview.reason ? (
            <p role="status">{currentPreview.estimatedLimit === null ? 'Dòng tiền hiện tại chưa đủ để đề xuất khoản vay mẫu.'
              : 'Số tiền yêu cầu vượt mức theo kỳ hạn. Hãy giảm số tiền hoặc chọn kỳ hạn khác.'}</p>
          ) : (
            <>
              <p>Lãi mẫu {currentPreview.annualRateBps! / 100}%/năm trên dư nợ giảm dần · Tổng lãi {money.format(currentPreview.totalInterest!)} tVND · Phí mẫu 0 tVND</p>
              <details>
                <summary>Lịch trả dự kiến</summary>
                <p>Ngày trả nợ minh họa theo ngày giải ngân mẫu.</p>
                <div className="loan-quote-table" tabIndex={0} role="region" aria-label="Lịch trả minh họa">
                  <table>
                    <thead><tr><th scope="col">Ngày</th><th scope="col">Gốc (tVND)</th><th scope="col">Lãi (tVND)</th><th scope="col">Tổng (tVND)</th></tr></thead>
                    <tbody>{currentPreview.installments.map((row) => (
                      <tr key={row.date}><th scope="row">{row.date}</th><td>{money.format(row.principal)}</td><td>{money.format(row.interest)}</td><td>{money.format(row.total)}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              </details>
              <button type="button" disabled={busy} onClick={() => void createDraft()}>Lưu bản nháp</button>
            </>
          )}
        </div>
      )}
      {overview?.mine.filter((item) => !completedIds.has(item.id)).map((item) => (
        <article key={item.id} className="note loan-item">
          <Details item={item} />
          {renderChainFeedback(item)}
          <RepaymentSchedule item={item} busy={busy || !!pendingChain} onPay={(installment) => void actChain(item, 'REPAY', installment)} />
          {item.status === 'DISBURSED' && item.settlementMode === 'TESTNET' && item.escrow?.installments.length === item.termMonths && (
            <>
              <SamplePrepayment apiBase={apiBase} loanId={item.id} />
              <p><a href="#co-cau-no">Đề xuất cơ cấu nợ</a></p>
            </>
          )}
          {item.status === 'DRAFT' && overview.canPublish && (
            <>
              <label className="sample-loan-confirm">
                <input type="checkbox" checked={confirmed.includes(item.id)} onChange={(event) =>
                  setConfirmed((ids) => event.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))
                }/>
                Tôi đồng ý điều khoản trên
              </label>
              <button type="button" disabled={busy || !confirmed.includes(item.id)} onClick={() => void act({
                path: `${route}/${item.id}/publish`, body: { expectedVersion: item.version, confirmTerms: true },
              })}>Đăng yêu cầu</button>
            </>
          )}
          {item.settlementMode === 'TESTNET' && item.status === 'FUNDED' && (
            <>
              <button type="button" disabled={busy || !!pendingChain} onClick={() => void actChain(item, 'DISBURSE')}>Ký ví nhận tiền giải ngân</button>
              <button className="secondary" type="button" disabled={busy || !!pendingChain} onClick={() => void actChain(item, 'CANCEL')}>Ký hủy và hoàn vốn</button>
            </>
          )}
          {item.escrow && item.status === 'REFUND_PENDING' && item.refundLimit !== null && (
            <button className="secondary" type="button" disabled={busy || !!pendingChain} onClick={() => void actChain(item, 'CANCEL')}>Ký xác nhận hoàn vốn cho người cho vay</button>
          )}
          {!item.escrow && (item.status === 'DRAFT' || item.status === 'OPEN_FOR_FUNDING' || item.status === 'RESERVED' || item.status === 'FUNDED') && (
            <button className="secondary" type="button" disabled={busy} onClick={() => void act({
              path: `${route}/${item.id}/cancel`, body: { expectedVersion: item.version },
            })}>{item.status === 'FUNDED' ? 'Hủy và yêu cầu hoàn vốn' : 'Hủy yêu cầu'}</button>
          )}
        </article>
      ))}
      {role === 'LENDER' && overview && <h3>Yêu cầu đã đăng</h3>}
      {role === 'LENDER' && overview?.marketplace.length === 0 && <p>Chưa có yêu cầu nào.</p>}
      {overview?.marketplace.map((item) => (
        <article key={item.id} className="note loan-item">
          <p>{item.borrower}</p>
          <Details item={item} />
          {renderChainFeedback(item)}
          {item.belongsToMyIdentity && <p>Đây là yêu cầu của bạn.</p>}
          {item.status === 'RESERVED' && item.isReservedByMe && (
            <>
              <label className="sample-loan-confirm">
                <input type="checkbox" checked={confirmed.includes(item.id)} onChange={(event) =>
                  setConfirmed((ids) => event.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))
                }/>
                {item.settlementMode === 'TESTNET' ? 'Tôi xác nhận điều khoản và đồng ý khóa đủ TVND vào Escrow' : 'Tôi xác nhận điều khoản và đồng ý khóa đủ vốn mẫu'}
              </label>
              {item.settlementMode === 'TESTNET' ? (
                <button type="button" disabled={busy || !!pendingChain || !confirmed.includes(item.id)}
                  onClick={() => void actChain(item, 'FUND')}>Ký ví cấp vốn vào Escrow</button>
              ) : (
                <>
                  <button type="button" disabled={busy || !confirmed.includes(item.id) || overview.availableSampleFunds < item.principal}
                    onClick={() => void act({
                      path: `${route}/${item.id}/fund`, body: { expectedVersion: item.version, principal: item.principal, confirmTerms: true },
                    })}>Khóa đủ vốn mẫu</button>
                  {overview.availableSampleFunds < item.principal && <p>Số dư mẫu không đủ.</p>}
                </>
              )}
              <button className="secondary" type="button" disabled={busy || item.escrow?.needsReconciliation}
                onClick={() => void act({ path: `${route}/${item.id}/reserve/release`, body: { expectedVersion: item.version } })}>
                Hủy giữ chỗ
              </button>
              {item.escrow?.needsReconciliation && <p>Chờ giao dịch khóa vốn được đối soát hoặc hết hiệu lực trước khi hủy giữ chỗ.</p>}
            </>
          )}
          {item.status === 'OPEN_FOR_FUNDING' && !item.belongsToMyIdentity && (
            item.reservationUsed ? <p>Bạn đã dùng lượt giữ chỗ cho yêu cầu này.</p> :
            <button type="button" disabled={busy} onClick={() => void act({
              path: `${route}/${item.id}/reserve`, body: { expectedVersion: item.version },
            })}>Giữ chỗ</button>
          )}
        </article>
      ))}
      {!!overview?.lending.length && <h3>Khoản bạn đã cấp vốn</h3>}
      {overview?.lending.map((item) => (
        <article key={item.id} className="note loan-item">
          <p>{item.borrower}</p>
          <Details item={item} />
          {renderChainFeedback(item)}
          <RepaymentSchedule item={item} busy={busy} />
          {item.status === 'DISBURSED' && item.settlementMode === 'TESTNET' && <p><a href="#co-cau-no">Xem đề xuất cơ cấu nợ</a></p>}
          {item.status === 'REFUND_PENDING' && item.settlementMode === 'TESTNET' && (
            <button type="button" disabled={busy || !!pendingChain || (!!item.escrow?.acceptUntil && Date.parse(item.escrow.acceptUntil) > Date.now())}
              onClick={() => void actChain(item, 'REFUND')}>Ký ví nhận lại vốn</button>
          )}
          {item.status === 'REFUND_PENDING' && item.settlementMode === 'MOCK' && (
            <button type="button" disabled={busy} onClick={() => void act({
              path: `${route}/${item.id}/refund`, body: { expectedVersion: item.version },
            })}>Nhận hoàn vốn mẫu</button>
          )}
        </article>
      ))}
      {role === 'BORROWER' && overview && <RepaymentHistory loans={repaymentHistory} confirmedLoanId={chainFeedback?.loanId} confirmation={chainFeedback?.text} />}
    </section>
  );
}
