import { useEffect, useState } from 'react';
import { WorkspaceCover } from './WorkspaceCover.js';
import { SampleDocumentPreview } from './SampleDocumentPreview.js';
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

const statusTone: Record<SampleCase['status'], string> = {
  DRAFT: 'neutral', SUBMITTED: 'pending', NEEDS_INFO: 'warn', VERIFIED: 'ok', REJECTED: 'err',
};

const reviewOptions: { decision: SampleDecision; label: string; tone: string }[] = [
  { decision: 'VERIFY', label: 'Xác minh hồ sơ', tone: 'ok' },
  { decision: 'REQUEST_INFO', label: 'Yêu cầu bổ sung', tone: 'warn' },
  { decision: 'REJECT', label: 'Từ chối hồ sơ', tone: 'err' },
];

const borrowerHints = {
  DRAFT: 'Tải chứng từ lên hoặc dùng mẫu để thử, sau đó gửi hồ sơ để duyệt.',
  SUBMITTED: 'Sau khi người duyệt lưu kết quả, chọn Tải lại hồ sơ để xem kết quả.',
  NEEDS_INFO: 'Thêm chứng từ theo yêu cầu rồi gửi lại hồ sơ.',
  VERIFIED: 'Mở Kết quả tín nhiệm để xem điểm và bước tiếp theo.',
  REJECTED: 'Mở lịch sử xử lý để xem kết quả duyệt.',
};

function CaseDetails({ record, apiBase, review = false }: { record: SampleCase; apiBase: string; review?: boolean }) {
  const lastRequest = record.history.filter((event) => event.action === 'REQUEST_INFO').at(-1);
  return (
    <div className="sample-case">
      <div className="case-overview">
        <div>
          <h3>{record.name}</h3>
          <p>{record.segment}</p>
        </div>
        <span className={'pill pill-' + statusTone[record.status]}>{labels[record.status]}</span>
      </div>
      {record.status === 'NEEDS_INFO' && lastRequest && (
        <p className="note"><strong>Cần bổ sung:</strong> {lastRequest.note}</p>
      )}
      <p><strong>Chứng từ</strong></p>
      {record.documents.length === 0 ? <p>Chưa có chứng từ.</p> : (
        <ul className="sample-document-list">
          {record.documents.map((doc) => (
            <li key={doc.id}>
              <strong>{doc.title}</strong>
              <span>{doc.source} · {doc.period} · {labels[doc.status]}</span>
              {doc.attachment ? (
                <a className="document-download"
                  href={apiBase + '/v1/sample-onboarding' + (review ? '/review/cases/' + record.id : '/case') + '/document-files/' + doc.id}>
                  Tải tệp để xem · {doc.attachment.fileName}
                </a>
              ) : record.applicantId === 'new-enterprise' && doc.templateId !== 'other' && (
                <SampleDocumentPreview templateId={doc.templateId} />
              )}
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

function Borrower({ apiBase, catalog, onCase }: {
  apiBase: string;
  catalog: SampleCatalog;
  onCase: (record: SampleCase | null) => void;
}) {
  const [record, setRecord] = useState<SampleCase | null>(null);
  const [applicant, setApplicant] = useState<SampleApplicantId>('new-enterprise');
  const [consent, setConsent] = useState(false);
  const [template, setTemplate] = useState<SampleDocumentId>('bank-statement');
  const [uploadType, setUploadType] = useState<SampleDocumentId | 'other'>('other');
  const [uploadTitle, setUploadTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    request<SampleCase>(apiBase, '/case', undefined, controller.signal)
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
  }, [apiBase]);

  useEffect(() => {
    if (!loading) onCase(record);
  }, [record, loading, onCase]);

  async function create() {
    setBusy(true);
    setError('');
    try {
      setRecord(await request<SampleCase>(apiBase, '/case', { applicantId: applicant, consent: true }));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function update(path: string, body?: object) {
    setBusy(true);
    setError('');
    try {
      setRecord(await request<SampleCase>(apiBase, path, body));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function upload(form: HTMLFormElement, expectedVersion: number) {
    const file = new FormData(form).get('attachment');
    if (!(file instanceof File) || file.size === 0 || file.size > 5 * 1024 * 1024) {
      setError('Chọn tệp PDF, PNG hoặc JPEG dung lượng tối đa 5 MB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const fields = new URLSearchParams({ expectedVersion: String(expectedVersion), templateId: uploadType, fileName: file.name });
      if (uploadType === 'other') fields.set('title', uploadTitle.trim());
      const response = await fetch(apiBase + '/v1/sample-onboarding/case/document-files?' + fields, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': file.type }, body: file,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(payload?.message ?? 'Tải tệp thất bại. Hãy kiểm tra dung lượng và định dạng.');
      }
      setRecord(await response.json() as SampleCase);
      form.reset();
      setUploadType('other');
      setUploadTitle('');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  const editable = record?.status === 'DRAFT' || record?.status === 'NEEDS_INFO';
  const supplementRequiredSince = record?.supplementRequiredSince ?? null;
  const eligibleDocuments = record?.requiredDocuments.length
    ? record.requiredDocuments.flatMap((id) => catalog.documents.filter((item) => item.id === id))
    : catalog.documents;
  const presentDocuments = new Set(record?.documents.filter((item) => item.status !== 'SUPERSEDED').map((item) => item.templateId));
  const templates = eligibleDocuments.filter((item) => !record?.documents.some((doc) =>
    doc.templateId === item.id && (supplementRequiredSince === null || doc.addedVersion > supplementRequiredSince),
  ));
  const selectedTemplate = templates.some((item) => item.id === template) ? template : templates[0]?.id;

  if (loading) return <p>Đang tải hồ sơ trong trình duyệt này…</p>;
  return (
    <>
      {error && <p role="alert" className="pill pill-err">{error}</p>}
      {record ? (
        <>
          <CaseDetails record={record} apiBase={apiBase} />
          <p className="next-action" role="status">{borrowerHints[record.status]}</p>
          <div className="sample-case">
            {record.status === 'VERIFIED' && <a className="action-link" href="#ket-qua">Xem kết quả tín nhiệm</a>}
            {editable && !!record.requiredDocuments.length && (
              <div className="documents-checklist">
                <strong>Chứng từ theo nhóm hồ sơ</strong>
                <ul>
                  {eligibleDocuments.map((item) => (
                    <li key={item.id}>
                      <span>{item.title}</span>
                      <span className={'pill ' + (presentDocuments.has(item.id) ? 'pill-ok' : 'pill-neutral')}>
                        {presentDocuments.has(item.id) ? 'Đã thêm' : 'Chưa thêm'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {editable && (
              <form className="upload-panel" onSubmit={(event) => {
                event.preventDefault();
                void upload(event.currentTarget, record.version);
              }}>
                <h3>Tải chứng từ từ máy</h3>
                <label>Loại chứng từ
                  <select value={uploadType} onChange={(event) => setUploadType(event.target.value as typeof uploadType)}>
                    <option value="other">Chứng từ khác</option>
                    {eligibleDocuments.map((item) => <option key={item.id} value={item.id}>{item.title.replace(/ mẫu$/, '')}</option>)}
                  </select>
                </label>
                {uploadType === 'other' && <label>Tên chứng từ
                  <input value={uploadTitle} onChange={(event) => setUploadTitle(event.target.value)} maxLength={100} required />
                </label>}
                <label>Tệp đính kèm
                  <input name="attachment" type="file" accept=".pdf,.png,.jpg,.jpeg" required />
                </label>
                <small>PDF, PNG hoặc JPEG, tối đa 5 MB. Dùng tệp thử nghiệm.</small>
                <button type="submit" disabled={busy}>Tải chứng từ lên</button>
              </form>
            )}
            {editable && selectedTemplate && (
              <details className="sample-template-picker">
                <summary>Dùng chứng từ có sẵn để thử demo</summary>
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
              </details>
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
          <fieldset className="role-options">
            <legend>Chọn nhóm hồ sơ</legend>
            {catalog.applicants.map((item) => (
              <label className="role-option" key={item.id}>
                <input type="radio" name="applicant" value={item.id} checked={applicant === item.id}
                  onChange={() => setApplicant(item.id)} />
                <span><strong>{item.segment}</strong><small>{item.description}</small></span>
              </label>
            ))}
          </fieldset>
          <label className="sample-loan-confirm">
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            Tôi đồng ý cho ứng dụng xử lý hồ sơ và chứng từ mẫu để thử luồng tín nhiệm.
          </label>
          <button type="submit" disabled={busy || !consent}>Tạo hồ sơ mẫu</button>
        </form>
      )}
    </>
  );
}

function Reviewer({ apiBase }: { apiBase: string }) {
  const [queue, setQueue] = useState<SampleCaseSummary[]>([]);
  const [record, setRecord] = useState<SampleCase | null>(null);
  const [decision, setDecision] = useState<SampleDecision>('REQUEST_INFO');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [enterIncome, setEnterIncome] = useState(false);
  const emptyMonth = { month: '', declared: '', received: '', costs: '' };
  const [incomeMonths, setIncomeMonths] = useState([emptyMonth, emptyMonth, emptyMonth]);

  async function refresh() {
    setQueue(await request<SampleCaseSummary[]>(apiBase, '/review/cases'));
  }

  useEffect(() => {
    const controller = new AbortController();
    request<SampleCaseSummary[]>(apiBase, '/review/cases', undefined, controller.signal)
      .then(setQueue)
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [apiBase]);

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
    setRecord(await request<SampleCase>(apiBase, `/review/cases/${id}`));
    setNote('');
    setDecision('REQUEST_INFO');
    setEnterIncome(false);
    setIncomeMonths([emptyMonth, emptyMonth, emptyMonth]);
  }

  const requiresIncome = record?.documents.some((doc) =>
    doc.attachment && doc.status !== 'SUPERSEDED' && doc.templateId !== 'other' && record.requiredDocuments.includes(doc.templateId));
  const showIncomeForm = enterIncome || requiresIncome;
  return (
    <>
      {error && <p role="alert" className="pill pill-err">{error}</p>}
      <div className="review-layout">
      <aside className="review-queue" aria-label="Danh sách hồ sơ">
        <button className="secondary" type="button" disabled={busy} onClick={() => void act(async () => {
          await refresh();
          if (record) await openCase(record.id);
        })}>Tải lại danh sách</button>
        {queue.length === 0 && <p>Chưa có hồ sơ đã gửi.</p>}
        {queue.map((item) => (
          <button className="review-case-button" key={item.id} type="button" disabled={busy}
            aria-pressed={record?.id === item.id} onClick={() => void act(() => openCase(item.id))}>
            <strong>{item.name}</strong>
            <span className={'pill pill-' + statusTone[item.status]}>{labels[item.status]}</span>
            <small>{item.submittedBy ?? item.id.slice(0, 8)}</small>
          </button>
        ))}
      </aside>
      <div className="sample-case review-detail">
        {!record && <p>Chọn một hồ sơ để xem chứng từ và lưu kết quả duyệt.</p>}
        {record && <CaseDetails key={record.id} record={record} apiBase={apiBase} review />}
        {record?.status === 'SUBMITTED' && (
          <form onSubmit={(event) => {
            event.preventDefault();
            void act(async () => {
              const updated = await request<SampleCase>(
                apiBase, `/review/cases/${record.id}/decisions`,
                {
                  decision, note, expectedVersion: record.version,
                  ...(decision === 'VERIFY' && showIncomeForm ? {
                    incomeMonths: incomeMonths.map(({ month, declared, received, costs }) => ({
                      month, declared: Number(declared), received: Number(received), costs: Number(costs),
                    })),
                  } : {}),
                },
              );
              setRecord(updated);
              setNote('');
              await refresh();
            });
          }}>
            <fieldset className="review-decisions">
              <legend>Kết quả duyệt</legend>
              <div className="review-decision-grid">
                {reviewOptions.map((option) => (
                  <label className={'review-decision tone-' + option.tone} key={option.decision}>
                    <input type="radio" name="review-decision" value={option.decision}
                      checked={decision === option.decision} onChange={() => setDecision(option.decision)} />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {decision === 'VERIFY' && record.requiredDocuments.length > 0 && (
              <fieldset>
                <legend>Nguồn thu theo tháng</legend>
                <label className="sample-loan-confirm">
                  <input type="checkbox" checked={Boolean(showIncomeForm)} disabled={requiresIncome} onChange={(event) => setEnterIncome(event.target.checked)} />
                  Nhập số liệu đã đối chiếu từ chứng từ
                </label>
                {showIncomeForm ? (
                  <>
                    <p>Nhập từ 3 đến 6 tháng gần nhất đã kết thúc. Đơn vị tVND.</p>
                    {incomeMonths.map((row, index) => (
                      <fieldset key={index}>
                        <legend>Tháng {index + 1}</legend>
                        {([
                          ['month', 'Tháng'],
                          ['declared', 'Thu nhập khai báo'],
                          ['received', 'Thu nhập đã xác minh'],
                          ['costs', 'Chi phí đã đối chiếu'],
                        ] as const).map(([key, label]) => (
                          <label key={key}>{label}
                            <input type={key === 'month' ? 'month' : 'number'} min={key === 'month' ? undefined : 0} required
                              value={row[key]} onChange={(event) => setIncomeMonths((current) => current.map(
                                (entry, position) => index === position ? { ...entry, [key]: event.target.value } : entry
                              ))} />
                          </label>
                        ))}
                      </fieldset>
                    ))}
                    {incomeMonths.length < 6 && <button type="button" className="secondary" onClick={() => setIncomeMonths((rows) => [...rows, emptyMonth])}>Thêm tháng</button>}
                    {incomeMonths.length > 3 && <button type="button" className="secondary" onClick={() => setIncomeMonths((rows) => rows.slice(0, -1))}>Bỏ tháng cuối</button>}
                  </>
                ) : <p>Đang dùng số liệu của hồ sơ mẫu.</p>}
              </fieldset>
            )}
            <label>{decision === 'VERIFY' ? 'Ghi chú (nếu có)' : 'Lý do hoặc chứng từ cần bổ sung'}
              <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={3}
                required={decision !== 'VERIFY'} />
            </label>
            <button type="submit" className={'review-save tone-' + reviewOptions.find((option) => option.decision === decision)?.tone}
              disabled={busy || (decision !== 'VERIFY' && !note.trim())}>Lưu kết quả duyệt</button>
          </form>
        )}
      </div>
      </div>
    </>
  );
}

export function SampleOnboarding({ apiBase, role, onCase }: {
  apiBase: string;
  role: 'BORROWER' | 'REVIEWER';
  onCase: (record: SampleCase | null) => void;
}) {
  const [catalog, setCatalog] = useState<SampleCatalog | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (role !== 'BORROWER') return;
    const controller = new AbortController();
    request<SampleCatalog>(apiBase, '/catalog', undefined, controller.signal)
      .then(setCatalog)
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [apiBase, attempt, role]);

  return (
    <section className="card sample-intake" id="ho-so" tabIndex={-1} aria-labelledby="sample-title">
      {role === 'REVIEWER' ? (
        <>
          <WorkspaceCover id="sample-title" title="Hàng chờ duyệt hồ sơ" image="documents">
            Mở hồ sơ đã gửi để xem chứng từ và lưu kết quả duyệt.
          </WorkspaceCover>
          <Reviewer apiBase={apiBase} />
        </>
      ) : (
        <>
          <WorkspaceCover id="sample-title" title="Hồ sơ và chứng từ" image="documents">
            Tạo hồ sơ, đính kèm chứng từ và gửi để người duyệt đối chiếu.
          </WorkspaceCover>
          {error && (
            <p role="alert" className="pill pill-err">{error}{' '}
              <button type="button" onClick={() => { setError(''); setAttempt(attempt + 1); }}>Thử lại</button>
            </p>
          )}
          {!catalog && !error && <p>Đang tải mẫu hồ sơ…</p>}
          {catalog && <Borrower apiBase={apiBase} catalog={catalog} onCase={onCase} />}
        </>
      )}
    </section>
  );
}
