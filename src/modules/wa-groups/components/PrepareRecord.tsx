'use client';

import { useState } from 'react';
import { PageTitle } from '@/components/common';
import { normalizeAr } from '@/lib/arabicSearch';
import { newDraftId } from '@/lib/drafts';
import { QTY } from '@/lib/format';
import { useAllProducts } from '../../products/hooks';
import { cairoDay, cairoTime, shortDay } from '../../whatsapp/format';
import { useCreateAdjustment } from '../../adjustments/hooks';
import { InvoiceEditor } from '../../invoices/components/InvoiceEditor';
import { ManifestEditor } from '../../manifests/components/ManifestEditor';
import { useAllParties } from '../../parties/hooks';
import { useAllWarehouses } from '../../warehouses/hooks';
import { waGroupsApi } from '../api';
import { DIRECTION, type WaGroup } from '../dtos';
import { useWaAction } from '../hooks';
import { otherUnits, type Prepare } from './MessagePanel';

function Adjustment({ p, group, onSaved, onClose }: { p: Prepare; group: WaGroup; onSaved: (uids: string[]) => void; onClose: () => void }) {
  const rows = p.message.movements.filter((m) => m.direction === p.direction);
  const { data: warehouses } = useAllWarehouses();
  const create = useCreateAdjustment();
  const [warehouseId, setWarehouseId] = useState(group.warehouse?.id ?? '');
  const [date, setDate] = useState(cairoDay(p.message.sentAt));
  const [made, setMade] = useState<string[]>([]); // ما سُجل فعلاً: إعادة المحاولة تكمل بعده ولا تكرره
  const [error, setError] = useState('');
  const missing = rows.filter((r) => !r.product);
  const save = async () => {
    setError('');
    if (!warehouseId) return setError('اختر المخزن');
    const done = [...made];
    try {
      for (const r of rows.slice(done.length)) {
        const a = await create.mutateAsync({ date, warehouseId, productId: r.product!.id, qty: p.direction === 'IN' ? r.qty : -r.qty, note: `جروب ${group.name}` });
        done.push(a.id);
        setMade([...done]);
      }
      onSaved(done);
    } catch (e: any) { setError(done.length ? `تم تسجيل ${done.length} من ${rows.length}. ${e.message}` : e.message); }
  };
  return (
    <>
      <PageTitle title="تسوية مخزن" subtitle={`من جروب ${group.name}`} />
      <div className="card wg-adjust">
        <div className="wg-fields">
          <div className="field"><label htmlFor="adj-wh">المخزن</label><select id="adj-wh" value={warehouseId} disabled={!!made.length} onChange={(e) => setWarehouseId(e.target.value)}><option value="">اختر المخزن</option>{(warehouses?.data ?? []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>
          <div className="field"><label htmlFor="adj-date">التاريخ</label><input id="adj-date" type="date" value={date} disabled={!!made.length} onChange={(e) => setDate(e.target.value)} /></div>
        </div>
        <ul>{rows.map((r, i) => <li key={r.id}><span>{r.item}</span><b className={p.direction}>{p.direction === 'IN' ? 'إضافة' : 'خصم'} {QTY(r.qty)} {r.unit}{i < made.length && ' (تم)'}</b></li>)}</ul>
        {!!missing.length && <p className="wg-warn">اختر الصنف من سجل الأصناف أولاً: {missing.map((r) => r.item).join('، ')}</p>}
        {error && <p className="err-text">{error}</p>}
        <div className="wg-row"><button className="btn btn-primary" disabled={!!missing.length || create.isPending} onClick={save}>حفظ التسوية</button><button className="btn btn-ghost" onClick={onClose}>رجوع</button></div>
      </div>
    </>
  );
}

/** يفتح شاشة دفاتر المعتادة مليئة من الرسالة. الحفظ منها هو التأكيد، وبعده تُربط الحركة بالمستند. */
export function PrepareRecord({ p, group, onClose }: { p: Prepare; group: WaGroup; onClose: () => void }) {
  const [day] = useState(() => p.message.docDate ?? cairoDay(p.message.sentAt));
  const { data: products } = useAllProducts();
  const link = useWaAction((uids: string[]) => waGroupsApi.record(p.message.id, { direction: p.direction, type: p.type, uids, always: p.always }));
  const { data: parties } = useAllParties(p.type === 'PURCHASE' ? 'SUPPLIER' : 'CLIENT');
  const rows = p.message.movements.filter((m) => m.direction === p.direction);
  const said = rows.find((r) => r.partyName)?.partyName;
  const party = said ? parties?.data.find((x) => normalizeAr(x.name) === normalizeAr(said)) : undefined;
  const { docNo, docTotal, sameDoc } = p.message;
  const note = `من جروب ${group.name}${docNo ? `، إذن رقم ${docNo}` : ''}`;
  // المستند محفوظ فعلاً، فالفشل هنا في الربط وحده
  const connect = (uids: string[], done?: () => void) => link.mutateAsync(uids)
    .catch((e) => window.alert(`تم حفظ المستند، ولم يتم ربطه بالرسالة: ${e.message}`)).then(done);
  if (p.type === 'ADJUSTMENT') return <Adjustment p={p} group={group} onClose={onClose} onSaved={(uids) => connect(uids, onClose)} />;
  if (!parties) return <p className="muted">جاري التحميل…</p>;
  const hint = <p className="card wg-hint">{DIRECTION[p.direction]}: {rows.map((r) => `${QTY(r.qty)} ${r.unit ?? ''} ${r.item}`).join('، ')}{said && !party && `. مكتوب في الرسالة: ${said}`}{docTotal ? `. إجمالي الورقة ${QTY(docTotal)}` : ''}
    {sameDoc && <b className="wg-warn">إذن رقم {docNo} سُجل من رسالة {shortDay(sameDoc)} {cairoTime(sameDoc)}. راجعها قبل الحفظ حتى لا يتكرر.</b>}
    {otherUnits(rows, products?.data).map((u) => <b key={u} className="wg-warn">{u}. راجع الكمية قبل الحفظ.</b>)}
    {rows.some((r) => !r.product) && <b className="wg-warn">اختر الصنف في الفاتورة لما هو غير مسجل في سجل الأصناف: {rows.filter((r) => !r.product).map((r) => r.item).join('، ')}</b>}
  </p>;
  if (p.type === 'MANIFEST') {
    return <>{hint}<ManifestEditor
      onClose={onClose} onCreated={onClose} onSaved={(m) => connect([m.id])}
      initial={{ clientName: party?.name, date: day, vehicleNo: rows.find((r) => r.vehicleNo)?.vehicleNo ?? undefined, note, items: rows.map((r) => ({ name: r.item, qty: r.qty })) }}
    /></>;
  }
  return <>{hint}<InvoiceEditor
    kind="PURCHASE" onClose={onClose} onCreated={(inv) => connect([inv.id])}
    initialDraft={{
      id: newDraftId(), type: 'invoice', title: 'فاتورة شراء', party: party?.name ?? '', updatedAt: Date.now(),
      data: { kind: 'PURCHASE', state: {
        no: '', date: day, partyId: party?.id ?? '', directSale: false, warehouseId: group.warehouse?.id ?? '', treasuryId: '', paid: '', discount: '', fake: false, note, charges: [],
        lines: rows.map((r) => ({ productId: r.product?.id ?? '', qty: String(r.qty), price: r.price === null ? '' : String(r.price) })),
      } },
    }}
  /></>;
}
