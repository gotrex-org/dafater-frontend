'use client';

import { Fragment, useState } from 'react';
import { useTableState } from '@/lib/useTableState';
import { money, fmtDate, fmtDateTime } from '@/lib/format';
import { PageTitle, DataTable, SearchInput, type Column } from '@/components/common';
import { useAuth } from '@/lib/auth';
import { useUsers } from '../../users/hooks';
import { RecordOpener, canOpenRecord } from '../../records/RecordOpener';
import { useAudit, useUndoAudit, useReviewAudit } from '../hooks';
import { useUserColors } from '@/lib/userColor';
import type { AuditLog } from '../dtos';

const FIELD_LABELS: Record<string, string> = {
  date: 'التاريخ', paid: 'المدفوع', note: 'البيان / ملاحظة',
  name: 'الاسم', phone: 'التليفون',
  clientName: 'العميل', driverName: 'السائق',
  vehicleNo: 'رقم العربية', vehicleLabel: 'مسمّى العربية', trailerNo: 'رقم المقطورة',
  agreedFreight: 'الناولون المتفق', unit: 'الوحدة', status: 'الحالة',
  items: 'الأصناف', qty: 'الكمية', no: 'الرقم', price: 'السعر', buyPrice: 'سعر الشراء',
  transactions: 'الحركات المالية', payments: 'المدفوعات', requests: 'الطلبات',
  debit: 'عليه', credit: 'له', cashIn: 'وارد', cashOut: 'صادر',
  type: 'النوع', amount: 'المبلغ', paymentType: 'نوع الدفعة', received: 'المستلم',
  opening: 'الرصيد الافتتاحي', currency: 'العملة', role: 'النوع الأساسي',
  service: 'بند خدمة',
  product: 'الصنف', warehouse: 'المخزن', party: 'الطرف', client: 'العميل', supplier: 'المورد',
  treasury: 'الخزنة', treasury2: 'الخزنة الأخرى', category: 'البند', kind: 'النوع',
  borrowerName: 'اسم المستلم', returnedQty: 'الكمية المرتجعة', cashReturnedQty: 'المسوّى نقدًا',
  returnType: 'نوع الإرجاع', returnDate: 'تاريخ الإرجاع', direction: 'الاتجاه',
  commissionAmount: 'قيمة العمولة', commissionTo: 'العمولة لصالح', nawlon: 'الناولون',
  paidIn: 'محصّل', paidOut: 'مدفوع', expAmt: 'مبلغ إضافي',
};

export const ENTITY: Record<string, string> = {
  invoices: 'فاتورة', manifests: 'كشف عربية', parties: 'حساب/طرف', products: 'صنف', requests: 'طلب',
  deals: 'بيع خارجي', adjustments: 'تسوية مخزن', treasury: 'خزينة', transactions: 'حركة',
  warehouses: 'مخزن', 'expense-categories': 'بند مصروف', users: 'مستخدم', orders: 'طلبية عميل',
  config: 'إعدادات', 'driver-trips': 'رحلة سائق', drivers: 'سائق', loans: 'سلفة',
  'dollar-agents': 'وكيل دولار', returns: 'مرتجع', discounts: 'خصم',
  settlement: 'تصفية',
};
const ACTION: Record<string, string> = { CREATE: 'إضافة', UPDATE: 'تعديل', DELETE: 'حذف' };
const ACTION_CLASS: Record<string, string> = { CREATE: 'cre', UPDATE: '', DELETE: 'deb' };

// مراجعة المدير لتعديلات المستخدمين.
const REVIEW_LABEL: Record<string, { text: string; className: string }> = {
  PENDING:  { text: 'بانتظار المراجعة', className: '' },
  APPROVED: { text: 'تمت الموافقة', className: 'cre' },
  REJECTED: { text: 'مرفوض', className: 'deb' },
};
// نفس قائمة REVERTIBLE في الـ backend: الرفض فيها يُرجع القيم القديمة تلقائياً.
const REVERTIBLE_ENTITIES = new Set([
  'parties', 'manifests', 'products', 'driver-trips', 'treasury',
  'warehouses', 'expense-categories', 'drivers', 'orders',
]);
const rejectConfirm = (entity: string) =>
  REVERTIBLE_ENTITIES.has(entity)
    ? 'سيتم رفض التعديل وإرجاع القيم القديمة. متأكد؟'
    : 'سيتم تسجيل الرفض فقط، ولن تُرجَع القيم القديمة تلقائياً في هذا القسم. افتح السجل الأصلي وصحّحه يدوياً. متأكد؟';

function ReviewBadge({ status }: { status?: string | null }) {
  const r = status ? REVIEW_LABEL[status] : null;
  if (!r) return null;
  return (
    <span className={`pill ${r.className}`} style={{ background: 'var(--line-soft)', fontSize: 'var(--f11)', whiteSpace: 'nowrap' }}>
      {r.text}
    </span>
  );
}

const UNDO_LABEL: Record<string, { btn: string; confirm: string }> = {
  CREATE: { btn: 'إلغاء الإضافة', confirm: 'سيتم حذف هذا العنصر نهائياً. متأكد؟' },
  DELETE: { btn: 'استرجاع المحذوف', confirm: 'سيتم استرجاع هذا العنصر. متأكد؟' },
};

// Raw internal ids (numeric PK, and un-nameable FK scalars like `partyId`) are noise here —
// the actual related record (e.g. `party: {name}`) is already included in the snapshot
// wherever it matters, so hiding the bare *Id columns doesn't lose information. We also
// drop plumbing arrays (the auto-generated ledger movements attached to an invoice, a
// party's whole transaction history, …) and internal bookkeeping fields, so the detail
// shows the business facts and nothing else.
const SNAPSHOT_SKIP_KEYS = new Set([
  'id', 'uid', 'createdAt', 'updatedAt', 'createdById', 'updatedById',
  'transactions', 'transactionsAlt', 'payments', 'returns', 'txs', 'requests',
  'groupId', 'tokenVersion', 'pinHash', 'pin', 'commissionPartyId',
]);
const isSkippableKey = (key: string, value: unknown) =>
  SNAPSHOT_SKIP_KEYS.has(key) || (/Id$/.test(key) && (value === null || typeof value !== 'object'));

const DATE_RE = /^(\d{4}-\d{2}-\d{2})(T.*)?$/;

function formatScalar(v: unknown): string {
  if (v == null) return '(فارغ)';
  if (typeof v === 'boolean') return v ? 'نعم' : 'لا';
  // Snapshots keep the full ISO instant, while the audit interceptor normalises dates in
  // the diff down to a bare "YYYY-MM-DD" — accept both, or a changed date renders raw. A
  // bare day gets an explicit time so it reads as local midnight and can't slip a day.
  if (typeof v === 'string') {
    const day = DATE_RE.exec(v);
    if (day) return fmtDate(day[2] ? v : `${day[1]}T00:00:00`);
  }
  // Never let an object/array reach a React child as [object Object] or throw — render
  // it as compact JSON. Primitives fall through to String().
  if (typeof v === 'object') {
    try { return JSON.stringify(v); } catch { return '—'; }
  }
  return String(v);
}

// قيم الأعمدة المحفوظة بالإنجليزي (النوع، الدور، العملة…) تتقرا عربي في السجل.
const VALUE_LABELS: Record<string, string> = {
  SALE: 'بيع', PURCHASE: 'شراء',
  CLIENT: 'عميل', SUPPLIER: 'مورد', PERSON: 'صاحب عهدة', AGENT: 'صاحب commission', CLEARANCE: 'مخلّص جمركي',
  EGP: 'جنيه', USD: 'دولار',
  OPEN: 'مفتوحة', RETURNED: 'مرتجعة',
  GOODS: 'بضاعة', CASH: 'نقدًا', DEBT: 'على الحساب', MIXED: 'مختلط',
  WAREHOUSE: 'مصاريف مخزن', EXTERNAL: 'مصاريف خارجية',
  CLIENT_OFFICE: 'مكتب شحن', OWN: 'عربيتنا',
};
const fmtVal = (v: unknown): string =>
  (typeof v === 'string' && VALUE_LABELS[v]) || formatScalar(v);

/**
 * صفوف «إيه العنصر ده» بالعربي — بتتحط جوّه بيانات الحركة فوق على طول، فمفيش قسم
 * «بيانات العنصر» منفصل بيرمي كل حقل في الداتابيز على الشاشة.
 * الفواتير والبيع الخارجي ليهم ترتيب مكتوب بإيدينا (الرقم ← الطرف ← الخزنة)؛
 * باقي الأقسام بتتقرا من الـ snapshot بأسماء الحقول المعروفة.
 * كله جاي من الـ snapshot المتخزّن مع الحركة، فبيشتغل على السجلات القديمة كمان —
 * وأي حقل مش موجود فيها بيتشال بدل ما يبان فاضي.
 */
function detailRows(entity: string, snap: any): [string, string][] {
  if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return [];

  if (entity === 'invoices' || entity === 'deals') {
    const isDeal = entity === 'deals';
    const rows: [string, string][] = [
      [isDeal ? 'رقم العملية' : 'رقم الفاتورة', snap.no != null ? `#${snap.no}` : ''],
      ['النوع', isDeal ? 'بيع خارجي' : snap.kind ? `فاتورة ${fmtVal(snap.kind)}` : ''],
      ['التاريخ', snap.date ? fmtDate(snap.date) : ''],
      ['العميل', snap.client?.name ?? (snap.kind === 'SALE' ? snap.party?.name ?? '' : '')],
      ['المورد', snap.supplier?.name ?? (snap.kind === 'PURCHASE' ? snap.party?.name ?? '' : '')],
      ['المخزن', snap.warehouse?.name ?? ''],
      ['الخزنة', snap.treasury?.name ?? ''],
      ['العملة', snap.currency === 'USD' ? 'دولار' : ''],
      ['فاتورة وهمية', snap.fake ? 'نعم' : ''],
      ['البيان', snap.note ?? ''],
    ];
    return rows.filter(([, v]) => !!v);
  }

  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(snap)) {
    if (isSkippableKey(k, v)) continue;
    if (Array.isArray(v)) continue;                       // الأصناف ليها جدولها تحت
    if (v && typeof v === 'object') {                     // علاقة — الاسم بس يهم
      const nm = (v as any).name;
      if (nm) out.push([FIELD_LABELS[k] ?? k, String(nm)]);
      continue;
    }
    if (v === null || v === '' || v === false) continue;  // فاضي/مطفي مش معلومة
    out.push([FIELD_LABELS[k] ?? k, fmtVal(v)]);
  }
  return out;
}

// Clean line-item view for an invoice/deal snapshot — just the goods (الكمية/الصنف/
// السعر/الإجمالي) plus the money line. بيانات الفاتورة نفسها (الرقم، الطرف، الخزنة…)
// بتتعرض فوق مع بيانات الحركة، مش هنا.
function InvoiceItemsDetail({ snap }: { snap: any }) {
  const items: any[] = Array.isArray(snap?.items) ? snap.items : [];
  const cur: 'USD' | 'EGP' = snap?.currency === 'USD' ? 'USD' : 'EGP';
  const total = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
  const paid = Number(snap?.paid) || 0;
  const discount = Number(snap?.discount) || 0;
  return (
    <div style={{ marginTop: 16, borderTop: '1px solid var(--line-soft)', paddingTop: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 10 }}>الأصناف</div>
      <div className="tbl-wrap">
        <table>
          <thead><tr><th style={{ width: 80 }}>الكمية</th><th>الصنف</th><th style={{ width: 110 }}>السعر</th><th style={{ width: 120 }}>الإجمالي</th></tr></thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i}>
                <td className="num">{it.qty}</td>
                <td>{it.product?.name ?? '—'}</td>
                <td className="num">{money(Number(it.price) || 0, cur)}</td>
                <td className="num">{money((Number(it.qty) || 0) * (Number(it.price) || 0), cur)}</td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={4} className="empty">لا توجد أصناف</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="num" style={{ marginTop: 8, textAlign: 'left', fontWeight: 700 }}>
        الإجمالي: {money(total, cur)}
        {discount > 0 ? ` · خصم: ${money(discount, cur)} · الصافي: ${money(total - discount, cur)}` : ''}
        {paid > 0 ? ` · المدفوع: ${money(paid, cur)}${snap?.treasury?.name ? ` (خزنة ${snap.treasury.name})` : ''}` : ''}
      </div>
    </div>
  );
}


function AuditDetail({ log, onBack, onOpen }: { log: AuditLog; onBack: () => void; onOpen: (entity: string, uid: string) => void }) {
  const { user } = useAuth();
  const { colorFor } = useUserColors();
  const undoAudit = useUndoAudit();
  const reviewAudit = useReviewAudit();
  const [confirm, setConfirm] = useState(false);
  const [undoErr, setUndoErr] = useState('');

  const canReview = user?.admin && log.action === 'UPDATE' && log.reviewStatus === 'PENDING';
  const handleReview = (approve: boolean) => {
    if (!approve && !window.confirm(rejectConfirm(log.entity))) return;
    setUndoErr('');
    reviewAudit.mutate({ id: log.id, approve }, {
      onSuccess: onBack,
      onError: (e: any) => setUndoErr(e.message ?? 'حدث خطأ'),
    });
  };

  const canUndo = user?.admin && (
    (log.action === 'CREATE' && !!log.entityUid) ||
    (log.action === 'DELETE' && !!log.snapshot)
  );

  // A deleted record no longer exists, so it can't be opened — only CREATE/UPDATE
  // entries for entities that have a per-record view can deep-link to the original.
  const canGo = log.action !== 'DELETE' && canOpenRecord(log.entity, log.entityUid);

  const handleUndo = () => {
    setUndoErr('');
    undoAudit.mutate(log.id, {
      onSuccess: onBack,
      onError: (e: any) => { setConfirm(false); setUndoErr(e.message ?? 'حدث خطأ'); },
    });
  };

  const undoLabels = UNDO_LABEL[log.action];

  return (
    <>
      <div className="toolbar">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>→ رجوع للسجل</button>
        {canGo && (
          <button className="btn btn-primary btn-sm" onClick={() => onOpen(log.entity, log.entityUid!)}>
            فتح السجل الأصلي ←
          </button>
        )}
        {canUndo && (
          confirm ? (
            <>
              <span className="muted" style={{ fontSize: 13 }}>{undoLabels.confirm}</span>
              <button
                className="btn btn-sm"
                style={{ background: 'var(--debit)', color: '#fff' }}
                onClick={handleUndo}
                disabled={undoAudit.isPending}
              >
                {undoAudit.isPending ? '...' : 'نعم، تأكيد'}
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(false)}>إلغاء</button>
            </>
          ) : (
            <button className="btn btn-ghost btn-sm" style={{ color: 'var(--debit)' }} onClick={() => setConfirm(true)}>
              {undoLabels.btn}
            </button>
          )
        )}
        {canReview && (
          <>
            <button className="btn btn-sm" style={{ background: 'var(--credit)', color: '#fff' }}
              onClick={() => handleReview(true)} disabled={reviewAudit.isPending}>
              ✓ موافقة
            </button>
            <button className="btn btn-ghost btn-sm" style={{ color: 'var(--debit)' }}
              onClick={() => handleReview(false)} disabled={reviewAudit.isPending}>
              ✗ رفض
            </button>
          </>
        )}
      </div>
      {undoErr && <div className="err-text" style={{ margin: '8px 0' }}>{undoErr}</div>}
      <div className="card" style={{ padding: 20, maxWidth: 680 }}>
        <div className="page-title" style={{ marginBottom: 16 }}>
          <span className={ACTION_CLASS[log.action]}>{ACTION[log.action] ?? log.action}</span>
          {' '}
          {ENTITY[log.entity] ?? log.entity}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '12px 24px', alignItems: 'baseline' }}>
          <span className="muted" style={{ fontSize: 13 }}>التوقيت</span>
          <span>{fmtDateTime(log.createdAt)}</span>

          <span className="muted" style={{ fontSize: 13 }}>المستخدم</span>
          <b style={{ color: colorFor(log.userName) }}>{log.userName}</b>

          <span className="muted" style={{ fontSize: 13 }}>الإجراء</span>
          <span className={ACTION_CLASS[log.action]}>{ACTION[log.action] ?? log.action}</span>

          <span className="muted" style={{ fontSize: 13 }}>القسم</span>
          <span>{ENTITY[log.entity] ?? log.entity}</span>

          {log.reviewStatus && (
            <>
              <span className="muted" style={{ fontSize: 13 }}>المراجعة</span>
              <span>
                <ReviewBadge status={log.reviewStatus} />
                {log.reviewedBy && (
                  <span className="muted" style={{ fontSize: 12, marginInlineStart: 8 }}>
                    {log.reviewedBy}{log.reviewedAt ? ` — ${fmtDateTime(log.reviewedAt)}` : ''}
                  </span>
                )}
              </span>
            </>
          )}

          {log.summary && (
            <>
              <span className="muted" style={{ fontSize: 13 }}>التفاصيل</span>
              <span>{log.summary}</span>
            </>
          )}

          {/* بيانات العنصر نفسه — جوّه نفس الشبكة، مش قسم منفصل تحت */}
          {detailRows(log.entity, log.snapshot).map(([label, value]) => (
            <Fragment key={label}>
              <span className="muted" style={{ fontSize: 13 }}>{label}</span>
              <b style={{ fontSize: 13 }}>{value}</b>
            </Fragment>
          ))}
        </div>

        {log.snapshot && (log.entity === 'invoices' || log.entity === 'deals') && (
          <InvoiceItemsDetail snap={log.snapshot} />
        )}

        {log.action === 'UPDATE' && log.diff && Object.keys(log.diff).length > 0 && (
          <div style={{ marginTop: 16, borderTop: '1px solid var(--line-soft)', paddingTop: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 10 }}>
              التعديلات ({Object.keys(log.diff).length})
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {Object.entries(log.diff).map(([field, entry]) => (
                <div key={field} style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 16px', alignItems: 'center', fontSize: 13, background: 'var(--line-soft)', borderRadius: 8, padding: '8px 12px' }}>
                  <span className="muted" style={{ fontWeight: 700, gridColumn: '1 / -1', fontSize: 12 }}>
                    {FIELD_LABELS[field] ?? field}
                  </span>
                  <span style={{ color: 'var(--debit)', textDecoration: 'line-through', fontSize: 13 }}>
                    {fmtVal(entry.from)}
                  </span>
                  <span style={{ color: 'var(--credit)', fontWeight: 700, fontSize: 13 }}>
                    ← {fmtVal(entry.to)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export function AuditView() {
  const { page, setPage, pageSize, setPageSize } = useTableState();
  const [user, setUser] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  // «كل النشاط» = السجل الكامل كما هو؛ «التعديلات» = حركات UPDATE فقط.
  const [tab, setTab] = useState<'all' | 'updates'>('all');
  // فلتر المراجعة داخل تاب التعديلات ('' = الكل).
  const [review, setReview] = useState('');
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [target, setTarget] = useState<{ entity: string; uid: string } | null>(null);
  const [restoreErr, setRestoreErr] = useState('');
  const { user: authUser } = useAuth();
  const { colorFor, rowTint } = useUserColors();
  const { data: users } = useUsers();
  const { data, isLoading } = useAudit({
    page, pageSize,
    user: user || undefined,
    search: search || undefined,
    from: from || undefined,
    to: to || undefined,
    action: tab === 'updates' ? 'UPDATE' : undefined,
    review: tab === 'updates' && review ? review : undefined,
  });
  // عدد التعديلات المنتظرة يظهر على التاب.
  const { data: pendingData } = useAudit({ page: 1, pageSize: 1, action: 'UPDATE', review: 'PENDING' });
  const pendingCount = pendingData?.meta?.total ?? 0;
  const undoAudit = useUndoAudit();
  const reviewAudit = useReviewAudit();

  if (target) return <RecordOpener entity={target.entity} uid={target.uid} onClose={() => setTarget(null)} />;
  if (selected) return <AuditDetail log={selected} onBack={() => setSelected(null)} onOpen={(entity, uid) => setTarget({ entity, uid })} />;

  const handleRestore = (log: AuditLog, e: React.MouseEvent) => {
    e.stopPropagation();
    const label = `${ENTITY[log.entity] ?? log.entity}${log.summary ? ` — ${log.summary}` : ''}`;
    if (!window.confirm(`استرجاع "${label}"؟`)) return;
    setRestoreErr('');
    undoAudit.mutate(log.id, {
      onError: (err: any) => setRestoreErr(err.message ?? 'حدث خطأ'),
    });
  };

  const handleReview = (log: AuditLog, approve: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!approve && !window.confirm(rejectConfirm(log.entity))) return;
    setRestoreErr('');
    reviewAudit.mutate({ id: log.id, approve }, {
      onError: (err: any) => setRestoreErr(err.message ?? 'حدث خطأ'),
    });
  };

  const columns: Column<AuditLog>[] = [
    { header: 'متى', cell: (r) => fmtDateTime(r.createdAt), className: 'muted' },
    { header: 'مين', cell: (r) => <b style={{ color: colorFor(r.userName) }}>{r.userName}</b> },
    { header: 'الإجراء', cell: (r) => <span className={ACTION_CLASS[r.action]}>{ACTION[r.action] ?? r.action}</span> },
    { header: 'النوع', cell: (r) => ENTITY[r.entity] ?? r.entity },
    {
      header: 'التفاصيل',
      cell: (r) => (
        <span>
          {r.summary || '—'}
          {r.action === 'UPDATE' && r.diff && Object.keys(r.diff).length > 0 && (
            <span className="pill" style={{ marginInlineStart: 6, background: 'var(--line-soft)', color: 'var(--ink-soft)', fontSize: 'var(--f10)' }}>
              {Object.keys(r.diff).length} حقل
            </span>
          )}
        </span>
      ),
      className: 'muted',
    },
    ...(tab === 'updates' ? [{ header: 'المراجعة', cell: (r: AuditLog) => <ReviewBadge status={r.reviewStatus} /> }] : []),
    {
      header: '',
      cell: (r) => {
        if (authUser?.admin && r.action === 'UPDATE' && r.reviewStatus === 'PENDING') {
          return (
            <span style={{ display: 'inline-flex', gap: 4 }}>
              <button className="btn btn-ghost btn-sm" style={{ color: 'var(--credit)', fontWeight: 700, whiteSpace: 'nowrap' }}
                onClick={(e) => handleReview(r, true, e)} disabled={reviewAudit.isPending}>
                ✓ موافقة
              </button>
              <button className="btn btn-ghost btn-sm" style={{ color: 'var(--debit)', fontWeight: 700, whiteSpace: 'nowrap' }}
                onClick={(e) => handleReview(r, false, e)} disabled={reviewAudit.isPending}>
                ✗ رفض
              </button>
            </span>
          );
        }
        if (!authUser?.admin || r.action !== 'DELETE' || !r.snapshot) return null;
        return (
          <button
            className="btn btn-ghost btn-sm"
            style={{ color: 'var(--credit)', fontWeight: 700, whiteSpace: 'nowrap' }}
            onClick={(e) => handleRestore(r, e)}
            disabled={undoAudit.isPending}
          >
            ↩ استرجاع
          </button>
        );
      },
    },
  ];

  return (
    <>
      <PageTitle title="سجل النشاط" subtitle="كل التعديلات في النظام — من قام بها ومتى" />
      <nav className="tabs" style={{ marginBottom: 16 }}>
        <button className={tab === 'all' ? 'active' : ''} onClick={() => { setTab('all'); setPage(1); }}
          style={{ background: 'none', border: 'none', cursor: 'pointer' }}>كل النشاط</button>
        <button className={tab === 'updates' ? 'active' : ''} onClick={() => { setTab('updates'); setPage(1); }}
          style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
          التعديلات
          {pendingCount > 0 && (
            <span className="pill deb" style={{ marginInlineStart: 6, background: 'rgba(178,58,46,.1)', fontSize: 'var(--f11)' }}>
              {pendingCount}
            </span>
          )}
        </button>
      </nav>
      {restoreErr && (
        <div className="err-text" style={{ marginBottom: 12, padding: '10px 14px', background: 'rgba(178,58,46,.08)', borderRadius: 8 }}>
          {restoreErr}
        </div>
      )}
      <div className="toolbar" style={{ flexWrap: 'wrap' }}>
        <select value={user} onChange={(e) => { setUser(e.target.value); setPage(1); }} style={{ padding: '10px 12px', border: '1.5px solid var(--line)', borderRadius: 10 }}>
          <option value="">كل المستخدمين</option>
          {users?.data.map((u) => <option key={u.id} value={u.name}>{u.name}</option>)}
        </select>
        {tab === 'updates' && (
          <select value={review} onChange={(e) => { setReview(e.target.value); setPage(1); }} style={{ padding: '10px 12px', border: '1.5px solid var(--line)', borderRadius: 10 }}>
            <option value="">كل التعديلات</option>
            <option value="PENDING">بانتظار المراجعة</option>
            <option value="APPROVED">تمت الموافقة</option>
            <option value="REJECTED">مرفوض</option>
          </select>
        )}
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="بحث بالتفاصيل أو المستخدم…" />
        <span className="muted" style={{ fontSize: 12 }}>من</span>
        <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} style={{ padding: '7px 10px', border: '1.5px solid var(--line)', borderRadius: 8, fontSize: 13 }} />
        <span className="muted" style={{ fontSize: 12 }}>إلى</span>
        <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} style={{ padding: '7px 10px', border: '1.5px solid var(--line)', borderRadius: 8, fontSize: 13 }} />
        {(search || from || to) && <button className="btn btn-ghost btn-sm" onClick={() => { setSearch(''); setFrom(''); setTo(''); setPage(1); }}>× مسح</button>}
      </div>
      <DataTable
        columns={columns}
        rows={data?.data ?? []}
        rowKey={(r) => r.id}
        onRowClick={setSelected}
        // Colour the whole row per user (a soft, light wash of their colour) so each
        // user's activity is instantly distinguishable at a glance.
        rowStyle={(r) => ({ background: rowTint(r.userName) })}
        loading={isLoading}
        emptyText="لا يوجد نشاط بعد"
        meta={data?.meta}
        onPage={setPage}
        pageSize={pageSize}
        onPageSize={setPageSize}
      />
    </>
  );
}
