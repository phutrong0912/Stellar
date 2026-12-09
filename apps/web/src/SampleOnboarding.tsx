import { useEffect, useState } from 'react';
import { message, request, RequestError } from './sampleApi.js';
import type {
  SampleApplicantId,
  SampleCase,
  SampleCaseSummary,
  SampleCatalog,
  SampleDecision,
  SampleDocumentId,
} from '@stellar-p2p/shared';

const labels = {
  DRAFT: 'Bản nháp', SUBMITTED: 'Chờ duyệt', NEEDS_INFO: 'Cần bổ sung',
  VERIFIED: 'Đã xác minh', REJECTED: 'Không hợp lệ', PENDING: 'Chờ xác minh',
  SUPERSEDED: 'Đã thay bằng bản bổ sung',
  CREATED: 'Tạo hồ sơ', DOCUMENT_ADDED: 'Thêm chứng từ', REQUEST_INFO: 'Yêu cầu bổ sung',
  VERIFY: 'Xác minh hồ sơ', REJECT: 'Đánh dấu không hợp lệ',
};

const borrowerHints = {
  DRAFT: 'Thêm ít nhất một chứng từ mẫu rồi gửi hồ sơ để duyệt.',
  SUBMITTED: 'Sau khi người duyệt lưu kết quả, chọn Tải lại hồ sơ để xem kết quả.',
  NEEDS_INFO: 'Thêm chứng từ theo yêu cầu rồi gửi lại hồ sơ.',
  VERIFIED: 'Bạn có thể mở phần Yêu cầu vay và cấp vốn để tiếp tục.',
  REJECTED: 'Mở lịch sử xử lý để xem kết quả duyệt.',
};

type LoanSessionProps = { onVerifiedSession: (token: string | null) => void };

function browserToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function CaseDetails({ record }: { record: SampleCase }) {
  const lastRequest = record.history.filter((event) => event.action === 'REQUEST_INFO').at(-1);
  return (
    <div className="sample-case">
      <p>
        <strong>{record.name}</strong> · {record.segment} ·{' '}
        <span className={record.status === 'VERIFIED' ? 'pill pill-ok' : 'pill pill-warn'}>
          {labels[record.status]}
        </span>
      </p>
      {record.status === 'NEEDS_INFO' && lastRequest && (
        <p className="note"><strong>Cần bổ sung:</strong> {lastRequest.note}</p>
      )}
      <p><strong>Chứng từ</strong></p>
      {record.documents.length === 0 ? <p>Chưa có chứng từ mẫu.</p> : (
        <ul>
          {record.documents.map((doc) => (
            <li key={doc.id}>
              {doc.title} · {doc.source} · {doc.period} · {labels[doc.status]}
            </li>
          ))}
        </ul>
      )}
      <details open={record.status === 'NEEDS_INFO' || undefined}>
        <summary>Lịch sử xử lý</summary>
        <ul>
          {record.history.map((event) => (
            <li key={event.version}>
              <time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString('vi-VN')}</time>
              {' · '}{event.actor === 'BORROWER' ? 'Người nộp' : 'Người duyệt mẫu'}
              {' · '}{event.action === 'SUBMITTED' ? 'Gửi duyệt' : labels[event.action]}
              {event.note && <> · {event.note}</>}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Borrower({ apiBase, catalog, onVerifiedSession }: { apiBase: string; catalog: SampleCatalog } & LoanSessionProps) {
  const storageKey = `stellar.sample-intake.${apiBase}`;
  const [token, setToken] = useState(() => localStorage.getItem(storageKey) ?? '');
  const [record, setRecord] = useState<SampleCase | null>(null);
  const [applicant, setApplicant] = useState<SampleApplicantId>('salary-worker');
  const [template, setTemplate] = useState<SampleDocumentId>('bank-statement');
  const [loading, setLoading] = useState(Boolean(token));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    request<SampleCase>(apiBase, '/case', token, undefined, controller.signal)
      .then(setRecord)
      .catch((err: unknown) => {
        if (!controller.signal.aborted && !(err instanceof RequestError && err.status === 404)) {
          setError(message(err));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [apiBase, token]);

  const verifiedToken = record?.status === 'VERIFIED' ? token : null;
  useEffect(() => {
    onVerifiedSession(verifiedToken);
  }, [verifiedToken, onVerifiedSession]);

  async function create() {
    setBusy(true);
    setError('');
    try {
      const credential = token || browserToken();
      // Keep the credential before calling the API so a retry can recover a saved draft.
      localStorage.setItem(storageKey, credential);
      const saved = await request<SampleCase>(apiBase, '/case', credential, { applicantId: applicant });
      setToken(credential);
      setRecord(saved);
    } catch (err) {
      setToken(localStorage.getItem(storageKey) ?? '');
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function update(path: string, body?: object) {
    setBusy(true);
    setError('');
    try {
      setRecord(await request<SampleCase>(apiBase, path, token, body));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  const editable = record?.status === 'DRAFT' || record?.status === 'NEEDS_INFO';
  const supplementRequiredSince = record?.supplementRequiredSince ?? null;
  const templates = catalog.documents.filter((item) => !record?.documents.some((doc) =>
    doc.templateId === item.id && (supplementRequiredSince === null || doc.addedVersion > supplementRequiredSince),
  ));
  const selectedTemplate = templates.some((item) => item.id === template) ? template : templates[0]?.id;

  if (loading) return <p>Đang tải hồ sơ trong trình duyệt này…</p>;
  return (
    <>
      {error && <p role="alert" className="pill pill-err">{error}</p>}
      {record ? (
        <>
          <CaseDetails record={record} />
          <p className="next-action" role="status">{borrowerHints[record.status]}</p>
          <div className="sample-case">
            {record.status === 'VERIFIED' && <a className="action-link" href="#yeu-cau-vay">Mở yêu cầu vay và cấp vốn</a>}
            {editable && selectedTemplate && (
              <form onSubmit={(event) => {
                event.preventDefault();
                void update('/case/documents', { templateId: selectedTemplate, expectedVersion: record.version });
              }}>
                <label>Chứng từ có sẵn
                  <select value={selectedTemplate} onChange={(event) => setTemplate(event.target.value as SampleDocumentId)}>
                    {templates.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
                  </select>
                </label>
                <button type="submit" disabled={busy}>Thêm chứng từ mẫu</button>
              </form>
            )}
            {editable && (
              <button
                type="button"
                disabled={busy || !record.documents.some((doc) => supplementRequiredSince === null || doc.addedVersion > supplementRequiredSince)}
                onClick={() => void update('/case/submit', { expectedVersion: record.version })}
              >
                {record.status === 'NEEDS_INFO' ? 'Gửi lại hồ sơ' : 'Gửi hồ sơ để duyệt'}
              </button>
            )}
            <button className="secondary" type="button" disabled={busy} onClick={() => void update('/case')}>Tải lại hồ sơ</button>
          </div>
        </>
      ) : (
        <form onSubmit={(event) => { event.preventDefault(); void create(); }}>
          <label>Chọn người nộp giả lập
            <select value={applicant} onChange={(event) => setApplicant(event.target.value as SampleApplicantId)}>
              {catalog.applicants.map((item) => (
                <option key={item.id} value={item.id}>{item.name} · {item.segment}</option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy}>Tạo hồ sơ mẫu</button>
        </form>
      )}
    </>
  );
}

function Reviewer({ apiBase }: { apiBase: string }) {
  const [credential, setCredential] = useState('');
  const [token, setToken] = useState('');
  const [queue, setQueue] = useState<SampleCaseSummary[]>([]);
  const [record, setRecord] = useState<SampleCase | null>(null);
  const [decision, setDecision] = useState<SampleDecision>('REQUEST_INFO');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function refresh(key: string) {
    const records = await request<SampleCaseSummary[]>(apiBase, '/review/cases', key);
    setQueue(records);
    setToken(key);
    setCredential('');
  }

  async function act(action: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function openCase(id: string) {
    setRecord(await request<SampleCase>(apiBase, `/review/cases/${id}`, token));
    setNote('');
    setDecision('REQUEST_INFO');
  }

  return (
    <>
      {error && <p role="alert" className="pill pill-err">{error}</p>}
      {!token ? (
        <form onSubmit={(event) => {
          event.preventDefault();
          void act(() => refresh(credential.trim()));
        }}>
          <label>Mã người duyệt mẫu
            <input type="password" value={credential} onChange={(event) => setCredential(event.target.value)} required />
          </label>
          <button type="submit" disabled={busy}>Mở danh sách hồ sơ</button>
        </form>
      ) : (
        <div className="sample-case">
          <button type="button" disabled={busy} onClick={() => void act(async () => {
            await refresh(token);
            if (record) await openCase(record.id);
          })}>Tải lại danh sách</button>
          {queue.length === 0 && <p>Chưa có hồ sơ đã gửi.</p>}
          {queue.map((item) => (
            <button key={item.id} type="button" disabled={busy} onClick={() => void act(() => openCase(item.id))}>
              {item.name} · {labels[item.status]} · {item.id.slice(0, 8)}
            </button>
          ))}
          {record && <CaseDetails record={record} />}
          {record?.status === 'SUBMITTED' && (
            <form onSubmit={(event) => {
              event.preventDefault();
              void act(async () => {
                const updated = await request<SampleCase>(
                  apiBase, `/review/cases/${record.id}/decisions`, token,
                  { decision, note, expectedVersion: record.version },
                );
                setRecord(updated);
                setNote('');
                await refresh(token);
              });
            }}>
              <label>Kết quả duyệt
                <select value={decision} onChange={(event) => setDecision(event.target.value as SampleDecision)}>
                  <option value="REQUEST_INFO">Yêu cầu bổ sung</option>
                  <option value="VERIFY">Xác minh hồ sơ và chứng từ</option>
                  <option value="REJECT">Đánh dấu hồ sơ không hợp lệ</option>
                </select>
              </label>
              <label>{decision === 'VERIFY' ? 'Ghi chú (nếu có)' : 'Lý do hoặc chứng từ cần bổ sung'}
                <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={3}
                  required={decision !== 'VERIFY'} />
              </label>
              <button type="submit" disabled={busy || (decision !== 'VERIFY' && !note.trim())}>Lưu kết quả duyệt</button>
            </form>
          )}
        </div>
      )}
    </>
  );
}

export function SampleOnboarding({ apiBase, onVerifiedSession }: { apiBase: string } & LoanSessionProps) {
  const [catalog, setCatalog] = useState<SampleCatalog | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    request<SampleCatalog>(apiBase, '/catalog', undefined, undefined, controller.signal)
      .then(setCatalog)
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [apiBase, attempt]);

  return (
    <section className="card sample-intake" id="ho-so" tabIndex={-1} aria-labelledby="sample-title">
      <h2 id="sample-title">Hồ sơ và chứng từ</h2>
      <p>Tạo hồ sơ từ dữ liệu có sẵn, thêm chứng từ rồi gửi để xác minh.</p>
      {error && (
        <p role="alert" className="pill pill-err">{error}{' '}
          <button type="button" onClick={() => { setError(''); setAttempt(attempt + 1); }}>Thử lại</button>
        </p>
      )}
      {!catalog && !error && <p>Đang tải mẫu hồ sơ…</p>}
      {catalog && (
        <div className="grid">
          <section className="card">
            <h3>Người vay</h3>
            <Borrower apiBase={apiBase} catalog={catalog} onVerifiedSession={onVerifiedSession} />
          </section>
          <section className="card">
            <h3>Người duyệt hồ sơ</h3>
            {catalog.reviewEnabled
              ? <Reviewer apiBase={apiBase} />
              : <p>Chưa có mã người duyệt. Chạy npm run setup rồi khởi động lại API.</p>}
          </section>
        </div>
      )}
    </section>
  );
}
