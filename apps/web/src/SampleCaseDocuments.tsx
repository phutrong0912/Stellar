import { useId, useState } from 'react';
import type { SampleCase } from '@stellar-p2p/shared';
import { getSampleDocument, SampleDocumentPreview } from './SampleDocumentPreview.js';

type CaseDocument = SampleCase['documents'][number];

const documentStatuses = {
  VERIFIED: { label: 'Đã xác minh', tone: 'ok' },
  PENDING: { label: 'Chờ xác minh', tone: 'pending' },
  REJECTED: { label: 'Không hợp lệ', tone: 'err' },
  SUPERSEDED: { label: 'Đã thay thế', tone: 'neutral' },
};
const fileTypes: Record<string, string> = { 'application/pdf': 'PDF', 'image/png': 'PNG', 'image/jpeg': 'JPEG' };

export function SampleCaseDocuments({ record, apiBase, review }: {
  record: SampleCase;
  apiBase: string;
  review: boolean;
}) {
  const sectionId = useId();
  const [openId, setOpenId] = useState<string | null>(null);
  const current = record.documents.filter((document) => document.status !== 'SUPERSEDED');
  const archived = record.documents.filter((document) => document.status === 'SUPERSEDED');
  const requiredTypes = new Set<CaseDocument['templateId']>(record.requiredDocuments);
  const required = current.filter((document) => requiredTypes.has(document.templateId));
  const supplementary = current.filter((document) => !requiredTypes.has(document.templateId));
  const verifiedCount = current.filter((document) => document.status === 'VERIFIED').length;
  const submittedRequiredCount = new Set(required.map((document) => document.templateId)).size;
  const fileBase = apiBase + '/v1/sample-onboarding' + (review ? '/review/cases/' + record.id : '/case') + '/document-files/';

  function renderList(documents: CaseDocument[]) {
    return (
      <ul className="sample-document-list">
        {documents.map((document) => {
          const status = documentStatuses[document.status];
          const sample = !document.attachment && record.applicantId === 'new-enterprise'
            ? getSampleDocument(document.templateId)
            : null;
          const open = Boolean(sample && openId === document.id);
          const previewId = sectionId + '-' + document.id;
          const title = document.attachment ? document.title : document.title.replace(/ mẫu$/, '');
          return (
            <li className="document-entry" key={document.id} data-open={open || undefined}>
              <div className="document-row">
                <div className="document-file-meta">
                  <span className={'file-type' + (document.attachment ? ' file-type-upload' : '')}>
                    {document.attachment ? fileTypes[document.attachment.contentType] ?? 'Tệp' : 'Mẫu'}
                  </span>
                  <div>
                    <strong>{title}</strong>
                    <small>{document.attachment?.fileName ?? `${document.source} · ${document.period}`}</small>
                  </div>
                </div>
                <span className={'pill document-status pill-' + status.tone}>{status.label}</span>
                {document.attachment ? (
                  <a className="document-action" href={fileBase + document.id} aria-label={'Tải tệp ' + title}>
                    Tải tệp <span aria-hidden="true">↓</span>
                  </a>
                ) : sample && (
                  <button type="button" className="document-action" aria-expanded={open} aria-controls={previewId}
                    aria-label={(open ? 'Thu gọn ' : 'Xem ') + title}
                    onClick={() => setOpenId(open ? null : document.id)}>
                    {open ? 'Thu gọn' : 'Xem mẫu'} <span aria-hidden="true">{open ? '−' : '→'}</span>
                  </button>
                )}
              </div>
              {sample && (
                <div className="document-content" id={previewId} hidden={!open}>
                  {open && <SampleDocumentPreview document={sample} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section className="case-documents" aria-labelledby={sectionId}>
      <div className="document-section-heading">
        <h4 id={sectionId}>Chứng từ</h4>
        {current.length > 0 && <span className={verifiedCount ? 'pill pill-ok' : 'pill pill-neutral'}>{verifiedCount}/{current.length} đã xác minh</span>}
      </div>
      {current.length === 0 && <p>Chưa có chứng từ.</p>}
      {requiredTypes.size > 0 && current.length > 0 && (
        <div className="document-group">
          <h5>Bắt buộc <small>{submittedRequiredCount}/{requiredTypes.size} đã nộp</small></h5>
          {required.length > 0 ? renderList(required) : <p>Chưa nộp chứng từ bắt buộc.</p>}
        </div>
      )}
      {supplementary.length > 0 && (
        <div className="document-group">
          {requiredTypes.size > 0 && <h5>Bổ sung <small>{supplementary.length} mục</small></h5>}
          {renderList(supplementary)}
        </div>
      )}
      {archived.length > 0 && (
        <details className="document-archive">
          <summary>Bản đã thay thế ({archived.length})</summary>
          {renderList(archived)}
        </details>
      )}
    </section>
  );
}
