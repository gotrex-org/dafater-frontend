'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { removeDraft, type StoredDraft } from '@/lib/drafts';
import { fmtDateTime } from '@/lib/format';
import { useWindows } from '@/lib/windows';
import { invoicesApi } from '../../invoices/api';
import { InvoiceDetailById } from '../../invoices/components/InvoiceDetail';
import { InvoiceEditor } from '../../invoices/components/InvoiceEditor';
import { invoiceBase, type InvoiceDraft } from '../../invoices/draftTypes';
import type { Invoice } from '../../invoices/dtos';
import { manifestsApi } from '../../manifests/api';
import { ManifestEditor } from '../../manifests/components/ManifestEditor';
import { ManifestPrint } from '../../manifests/components/ManifestPrint';
import { manifestBase, type ManifestDraftState } from '../../manifests/draftTypes';
import type { Manifest } from '../../manifests/dtos';

export function draftsQuestion(drafts: StoredDraft[]) {
  if (drafts.length > 1) return `لديك ${drafts.length} مستندات لم تكتمل. اختر ما تريد إكماله`;
  return drafts[0]?.type === 'manifest'
    ? 'لديك كشف عربية لم يكتمل. هل تريد إكماله؟'
    : 'لديك فاتورة لم تكتمل. هل تريد إكمالها؟';
}

/** قائمة المسودات: إكمال أو حذف، مع التنبيه لو تغيّر المستند على السيرفر بعد حفظ مسودة تعديله. */
export function DraftList({ drafts, onOpened }: { drafts: StoredDraft[]; onOpened: () => void }) {
  return <>{drafts.map((d) => <DraftRow key={d.id} draft={d} onOpened={onOpened} />)}</>;
}

type Ask = { kind: 'changed'; doc: Invoice | Manifest } | { kind: 'gone' } | { kind: 'delete' };

function DraftRow({ draft, onOpened }: { draft: StoredDraft; onOpened: () => void }) {
  const { user } = useAuth();
  const { open } = useWindows();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [error, setError] = useState('');
  const isInvoice = draft.type === 'invoice';
  const it = isInvoice ? 'الفاتورة' : 'الكشف';

  const openEditor = (doc?: Invoice | Manifest) => {
    onOpened();
    const id = `draft:${draft.id}`;
    if (isInvoice) {
      const d = draft as StoredDraft<InvoiceDraft>;
      open({
        id, title: draft.title,
        render: (close) => <InvoiceEditor kind={d.data.kind} invoice={doc as Invoice | undefined} initialDraft={d} onClose={close} onUpdated={doc && close} />,
      });
      return;
    }
    const showSaved = (m: Manifest) => open({
      id: `manifest:${m.id}`, title: `كشف عربية رقم ${m.no}`, closeOnOutside: true, render: (close) => <ManifestPrint id={m.id} onClose={close} />,
    });
    open({
      id, title: draft.title,
      render: (close) => (
        <ManifestEditor
          manifest={doc as Manifest | undefined} initialDraft={draft as StoredDraft<ManifestDraftState>}
          onClose={close} onCreated={(m) => { close(); showSaved(m); }}
        />
      ),
    });
  };

  const resume = async () => {
    setError('');
    if (!draft.refId) return openEditor();
    setBusy(true);
    try {
      const doc = isInvoice ? await invoicesApi.get(draft.refId) : await manifestsApi.get(draft.refId);
      if (!doc) return setAsk({ kind: 'gone' });
      const now = isInvoice ? invoiceBase(doc as Invoice) : manifestBase(doc as Manifest);
      if (now !== draft.base) setAsk({ kind: 'changed', doc });
      else openEditor(doc);
    } catch (e: any) {
      if (e?.status === 404) setAsk({ kind: 'gone' });
      else setError(e?.message || 'تعذر فتح المستند. حاول مرة أخرى');
    } finally { setBusy(false); }
  };

  const openCurrent = () => {
    const id = draft.refId!;
    onOpened();
    if (isInvoice) open({ id: `invoice-view:${id}`, title: 'فاتورة', closeOnOutside: true, render: (close) => <InvoiceDetailById uid={id} onBack={close} /> });
    else open({ id: `manifest:${id}`, title: 'كشف عربية', closeOnOutside: true, render: (close) => <ManifestPrint id={id} onClose={close} /> });
  };
  const remove = () => user && removeDraft(user.id, draft.id);
  const cancel = <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk(null)}>إلغاء</button>;

  return (
    <div className="draft-row">
      <div>
        <b>{draft.title}</b>
        <small>{[draft.party || 'بدون اسم', `حُفظت ${fmtDateTime(new Date(draft.updatedAt).toISOString())}`].join(' · ')}</small>
      </div>
      {!ask && (
        <div className="draft-row-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={resume} disabled={busy}>{busy ? 'جاري الفتح…' : 'إكمال'}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk({ kind: 'delete' })} disabled={busy}>حذف</button>
        </div>
      )}
      {ask && (
        <div className="draft-row-ask" role="alert">
          <span>
            {ask.kind === 'changed' && `تم تعديل ${it} بعد حفظ هذه المسودة. إكمال المسودة وحفظها يستبدل التعديل الأحدث.`}
            {ask.kind === 'gone' && (isInvoice ? 'تم حذف الفاتورة، ولا يمكن إكمال تعديلها.' : 'تم حذف الكشف، ولا يمكن إكمال تعديله.')}
            {ask.kind === 'delete' && 'حذف هذه المسودة؟ لا يمكن استرجاعها.'}
          </span>
          <div className="draft-row-actions">
            {ask.kind === 'changed' && <button type="button" className="btn btn-primary btn-sm" onClick={openCurrent}>فتح النسخة الحالية</button>}
            {ask.kind === 'changed' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEditor(ask.doc)}>إكمال المسودة</button>}
            {ask.kind !== 'changed' && <button type="button" className="btn btn-danger btn-sm" onClick={remove}>حذف المسودة</button>}
            {cancel}
          </div>
        </div>
      )}
      {error && <div className="err-text">{error}</div>}
    </div>
  );
}
