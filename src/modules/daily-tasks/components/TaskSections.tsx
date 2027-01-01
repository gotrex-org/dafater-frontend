'use client';

import { useState, type ReactNode } from 'react';
import { fmtDate, money } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { goTo } from '@/lib/push';
import { useWindows } from '@/lib/windows';
import { ENTITY } from '../../audit/components/AuditView';
import { DeleteRequestsView } from '../../delete-requests/components/DeleteRequestsView';
import { InvoiceDetailById } from '../../invoices/components/InvoiceDetail';
import { InvoiceEditRequests } from '../../invoices/components/InvoiceEditRequests';
import { ManifestPrint } from '../../manifests/components/ManifestPrint';
import { LedgerDetailById } from '../../parties/components/LedgerView';
import { showSettlement } from '../../settlement/components/SettlementView';
import type { DailyTasks } from '../api';
import { openDailyTasks } from '../open';
import { FreightFix, InvoiceFix, ManifestFix } from './TaskFix';

const SHOWN = 5;

interface Row { id: string; title: string; detail: ReactNode; side?: ReactNode; open: () => void; fixes?: { label: string; run: () => void }[] }

function Section({ title, rows }: { title: string; rows: Row[] }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <section className="task-section">
      <h3>{title} <span className="task-count">{rows.length}</span></h3>
      {(all ? rows : rows.slice(0, SHOWN)).map((r) => (
        <div key={r.id} className="task-line">
          <button type="button" className="task-row" onClick={r.open}>
            <span><b>{r.title}</b><small>{r.detail}</small></span>
            {r.side && <span className="task-side">{r.side}</span>}
          </button>
          {!!r.fixes?.length && (
            <div className="task-fixes">
              {r.fixes.map((f) => <button key={f.label} type="button" className="btn btn-ghost btn-sm" aria-label={`${f.label}: ${r.title}`} onClick={f.run}>{f.label}</button>)}
            </div>
          )}
        </div>
      ))}
      {rows.length > SHOWN && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAll((v) => !v)}>
          {all ? 'عرض أقل' : `عرض الكل (${rows.length})`}
        </button>
      )}
    </section>
  );
}

/** أقسام المهام المعلقة. الضغط على السطر يغلق اللوحة ويفتح المستند، وأزراره تفتح الإصلاح مباشرة ثم ترجع للقائمة. */
export function TaskSections({ tasks, onOpened }: { tasks: DailyTasks; onOpened: () => void }) {
  const { open } = useWindows();
  const { can } = useAuth();
  const show = (id: string, title: string, render: (close: () => void) => ReactNode) => () => {
    onOpened();
    open({ id, title, closeOnOutside: true, render });
  };

  const fix = (id: string, title: string, render: (close: () => void, done: () => void) => ReactNode) => () => {
    onOpened();
    open({ id, title, render: (close) => render(close, () => { close(); openDailyTasks(); }) });
  };

  const openApproval = (a: NonNullable<DailyTasks['approvals']>[number]) => {
    if (a.type === 'invoice-edit') return show(`edit-request:${a.id}`, 'تعديل بانتظار الموافقة', () => <InvoiceEditRequests initialId={a.id} />);
    if (a.type === 'delete') return show('delete-requests', 'طلبات الحذف بانتظار الموافقة', () => <DeleteRequestsView />);
    return () => {
      onOpened();
      showSettlement({ partnerId: a.partnerId!, sub: a.type === 'settlement-vehicle' ? 'shipping' : 'invoices' });
      goTo('/settlement');
    };
  };

  return (
    <>
      <Section
        title="عربيات من عندنا بدون ناولون"
        rows={(tasks.manifests ?? []).map((m) => ({
          id: m.id, title: `كشف رقم ${m.no}: ${m.clientName}`, detail: <>{fmtDate(m.date)}{m.vehicle && ` · ${m.vehicle}`}</>,
          open: show(`manifest:${m.id}`, `كشف عربية رقم ${m.no}`, (close) => <ManifestPrint id={m.id} onClose={close} />),
          fixes: can('manifests.edit') ? [
            { label: 'تسجيل الناولون', run: fix(`task-freight:${m.id}`, `ناولون كشف رقم ${m.no}`, (_close, done) => <FreightFix id={m.id} onDone={done} />) },
            { label: 'تعديل الكشف', run: fix(`manifest-edit:${m.id}`, `تعديل كشف رقم ${m.no}`, (close, done) => <ManifestFix id={m.id} onClose={close} onDone={done} />) },
          ] : [],
        }))}
      />
      <Section
        title="فواتير بيع معلقة"
        rows={(tasks.pendingInvoices ?? []).map((i) => ({
          id: i.id, title: `فاتورة رقم ${i.no}: ${i.partyName}`, detail: fmtDate(i.date),
          open: show(`invoice-view:${i.id}`, `فاتورة بيع رقم ${i.no}`, (close) => <InvoiceDetailById uid={i.id} onBack={close} />),
          fixes: can('invoices.edit') ? [
            { label: 'تعديل الفاتورة', run: fix(`invoice:${i.id}`, `تعديل فاتورة بيع رقم ${i.no}`, (close, done) => <InvoiceFix id={i.id} onClose={close} onDone={done} />) },
          ] : [],
        }))}
      />
      <Section
        title="بانتظار موافقتك"
        rows={(tasks.approvals ?? []).map((a) => ({
          id: `${a.type}:${a.id}`, title: a.entity ? `${a.title}: ${ENTITY[a.entity] ?? a.entity}` : a.title,
          detail: [a.detail, a.by, fmtDate(a.createdAt)].filter(Boolean).join(' · '),
          open: openApproval(a),
        }))}
      />
      <Section
        title={`عملاء لم يسددوا منذ ${tasks.lateAfterDays} يوماً`}
        rows={(tasks.lateClients ?? []).map((c) => ({
          id: c.id, title: c.name,
          detail: c.lastCollection ? `آخر تحصيل ${fmtDate(c.lastCollection)}، منذ ${c.days} يوماً` : 'لم يسدد من قبل',
          side: money(c.balance, c.currency),
          open: show(`ledger-${c.id}`, 'كشف حساب', (close) => <LedgerDetailById uid={c.id} onBack={close} />),
        }))}
      />
    </>
  );
}
