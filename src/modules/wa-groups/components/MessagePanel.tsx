'use client';

import { useEffect, useRef, useState } from 'react';
import { SegmentedControl } from '@/components/common';
import { matchesAr, normalizeAr } from '@/lib/arabicSearch';
import { QTY } from '@/lib/format';
import { toast } from '@/lib/toast';
import { ProductCombobox } from '../../products/components/ProductCombobox';
import { useAllProducts } from '../../products/hooks';
import { waGroupsApi } from '../api';
import { DIRECTION, RECORD, RECORD_FOR, paperTotal, type Direction, type GroupMessage, type MovementInput, type ReadingInput, type RecordType, type WaGroup, type WaMovement } from '../dtos';
import { useGroupMessage, useSuggest, useWaAction } from '../hooks';
import { MessageBody } from './MessageBody';

interface Row { key: number; was?: number; direction: Direction; item: string; qty: string; unit: string; price: string; vehicleNo: string; partyName: string }
let nextKey = 0;
const toRow = (m: WaMovement, was: number): Row => ({ key: nextKey++, was, direction: m.direction, item: m.item, qty: String(m.qty), unit: m.unit ?? '', price: m.price === null ? '' : String(m.price), vehicleNo: m.vehicleNo ?? '', partyName: m.partyName ?? '' });
const blank = (direction: Direction): Row => ({ key: nextKey++, direction, item: '', qty: '', unit: '', price: '', vehicleNo: '', partyName: '' });
const money = (s: string) => (s.trim() === '' ? null : Number(s));

export interface Prepare { message: GroupMessage; direction: Direction; type: RecordType; always: boolean }

/** وحدة مكتوبة غير وحدة الصنف في دفاتر: الكمية تحتاج مراجعة قبل الحفظ. */
export const otherUnits = (rows: WaMovement[], products: { id: string; unit?: string | null }[] = []) => rows.flatMap((x) => {
  const u = products.find((p) => p.id === x.product?.id)?.unit;
  return u && x.unit && normalizeAr(u) !== normalizeAr(x.unit) ? [`${x.item}: مكتوب «${x.unit}» ووحدته في دفاتر «${u}»`] : [];
});

function RecordBox({ m, group, direction, onPrepare }: { m: GroupMessage; group: WaGroup; direction: Direction; onPrepare: (p: Prepare) => void }) {
  const rows = m.movements.filter((x) => x.direction === direction);
  const usual = direction === 'IN' ? group.recordIn : group.recordOut;
  const [type, setType] = useState<RecordType>(usual);
  const [always, setAlways] = useState(false);
  const { data: products } = useAllProducts();
  const skip = useWaAction(() => waGroupsApi.record(m.id, { direction, type: 'NONE', always }));
  const undo = useWaAction(() => waGroupsApi.unrecord(m.id));
  if (!rows.length) return null;
  const done = rows[0].recordType;
  if (done) {
    return (
      <div className="wg-record">
        <span>ما {DIRECTION[direction]}: {rows[0].recordUid ? `سُجل في ${RECORD[done]}` : 'لا يُسجل'}</span>
        <button className="btn btn-ghost btn-sm" disabled={undo.isPending} onClick={() => { if (window.confirm('إلغاء الربط؟ المستند المسجل في دفاتر لا يتغيّر ولا يُحذف.')) undo.mutate(); }}>إلغاء الربط</button>
      </div>
    );
  }
  const units = otherUnits(rows, products?.data);
  return (
    <div className="wg-record">
      <label htmlFor={`rec-${direction}`}>سجّل ما {DIRECTION[direction]} في</label>
      <select id={`rec-${direction}`} value={type} onChange={(e) => setType(e.target.value as RecordType)}>{RECORD_FOR[direction].map((r) => <option key={r} value={r}>{RECORD[r]}</option>)}</select>
      {type === 'NONE'
        ? <button className="btn btn-primary btn-sm" disabled={skip.isPending} onClick={() => skip.mutate()}>تأكيد</button>
        : <button className="btn btn-primary btn-sm" onClick={() => onPrepare({ message: m, direction, type, always })}>تجهيز</button>}
      {type !== usual && <label className="check-inline"><input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} /> دائماً في هذا الجروب</label>}
      {type !== 'NONE' && units.map((u) => <p key={u} className="wg-warn">{u}. راجع الكمية قبل الحفظ.</p>)}
      {(skip.error ?? undo.error) && <p className="err-text">{(skip.error ?? undo.error)!.message}</p>}
    </div>
  );
}

function Editor({ m, group, onPrepare, onDirty }: { m: GroupMessage; group: WaGroup; onPrepare: (p: Prepare) => void; onDirty: (d: boolean) => void }) {
  const { data: products } = useAllProducts();
  const goods = (products?.data ?? []).filter((p) => !p.service);
  const [rows, setRows] = useState<Row[]>(() => m.movements.map(toRow));
  const [typed, setTyped] = useState(m.typed ?? '');
  const [doc, setDoc] = useState({ no: m.docNo ?? '', date: m.docDate ?? '', total: m.docTotal === null ? '' : String(m.docTotal) });
  const [once, setOnce] = useState<string[]>([]); // «هذه الرسالة فقط»
  const [checked, setChecked] = useState(false);
  const strip = (list: Row[]) => JSON.stringify(list.map(({ key: _k, ...r }) => r));
  const [start] = useState(() => strip(rows) + typed + JSON.stringify(doc));
  const dirty = strip(rows) + typed + JSON.stringify(doc) !== start;
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);

  const set = (key: number, patch: Partial<Row>) => setRows((l) => l.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const productOf = (name: string) => goods.find((p) => normalizeAr(p.name) === normalizeAr(name.trim()));
  const bad = (r: Row) => (!r.item.trim() ? 'اكتب الصنف' : !(Number(r.qty) > 0) ? 'اكتب الكمية' : Number(r.price) < 0 ? 'السعر غير صحيح' : '');
  const valid = rows.every((r) => !bad(r));
  const total = paperTotal(rows.map((r) => ({ qty: Number(r.qty), price: money(r.price) })), money(doc.total));
  const dto: ReadingInput = {
    docNo: doc.no.trim() || null, docDate: doc.date || null, docTotal: money(doc.total),
    ...(m.text && !m.hasFile ? {} : { typed }),
    movements: rows.map((r): MovementInput => ({
      was: r.was, direction: r.direction, productId: productOf(r.item)?.id ?? null, item: r.item.trim(), qty: Number(r.qty), unit: r.unit.trim() || null, price: money(r.price), vehicleNo: r.vehicleNo.trim() || null, partyName: r.partyName.trim() || null,
    })),
  };
  // ينتظر حتى يتوقف المستخدم عن الكتابة
  const body = dirty && valid && products ? JSON.stringify(dto) : '';
  const [asked, setAsked] = useState('');
  useEffect(() => { const t = setTimeout(() => setAsked(body), 400); return () => clearTimeout(t); }, [body]);
  const { data: suggested, isFetching } = useSuggest(m.id, asked ? JSON.parse(asked) : null);
  const learn = asked && dirty ? suggested ?? [] : [];
  const settling = body !== asked || isFetching;

  const save = useWaAction(() => waGroupsApi.save(m.id, { ...dto, learn: learn.filter((l) => !once.includes(l.key)).map((l) => l.key) }));
  const submit = () => {
    setChecked(true);
    if (!valid) return;
    save.mutate(undefined, {
      onSuccess: (r) => toast.success(r.learned.length ? `تم الحفظ، وتعلّمها الـ agent${r.updated ? ` وصحح ${r.updated} حركة سابقة` : ''}` : 'تم الحفظ'),
    });
  };
  if (m.movements.some((x) => x.recordUid)) {
    return <><p className="muted">هذه الرسالة مسجلة في دفاتر. لتعديل قراءتها ألغِ الربط أولاً.</p>{(['IN', 'OUT'] as const).map((d) => <RecordBox key={d} m={m} group={group} direction={d} onPrepare={onPrepare} />)}</>;
  }
  const last = rows[rows.length - 1];
  return (
    <>
      {m.question && m.readStatus === 'UNCLEAR' && <p className="wg-ask">{m.question}</p>}
      {(!m.text || m.hasFile) && (
        <div className="field"><label htmlFor="wg-typed">المكتوب أو المسموع في الرسالة</label>
          <textarea id="wg-typed" className="wg-input" rows={2} maxLength={2000} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="اكتبه ليتعلم منه الـ agent" /></div>
      )}
      {rows.map((r, i) => (
        <fieldset key={r.key} className="wg-edit">
          <div className="wg-link-head">
            <SegmentedControl value={r.direction} onChange={(v) => set(r.key, { direction: v as Direction })} options={[{ value: 'IN', label: 'نزل المخزن' }, { value: 'OUT', label: 'اترفع منه' }]} />
            <button className="btn btn-ghost btn-sm" onClick={() => setRows((l) => l.filter((x) => x.key !== r.key))} aria-label={`حذف الحركة ${i + 1}`}>حذف</button>
          </div>
          <div className="wg-fields">
            <div className="field wide"><label>الصنف</label><ProductCombobox products={goods} value={r.item} freeText onChange={(v) => set(r.key, { item: v })} />
              {!!r.item.trim() && products && !productOf(r.item) && <small className="muted">غير مسجل في سجل الأصناف{goods.some((p) => matchesAr(p.name, r.item.trim().toLowerCase())) ? '. اختره من القائمة' : ''}</small>}</div>
            <div className="field"><label htmlFor={`q${r.key}`}>الكمية</label><input id={`q${r.key}`} type="number" inputMode="decimal" min="0" step="any" value={r.qty} onChange={(e) => set(r.key, { qty: e.target.value })} /></div>
            <div className="field"><label htmlFor={`u${r.key}`}>الوحدة</label><input id={`u${r.key}`} maxLength={40} value={r.unit} onChange={(e) => set(r.key, { unit: e.target.value })} /></div>
            <div className="field"><label htmlFor={`c${r.key}`}>سعر الوحدة (اختياري)</label><input id={`c${r.key}`} type="number" inputMode="decimal" min="0" step="any" value={r.price} onChange={(e) => set(r.key, { price: e.target.value })} /></div>
            <div className="field"><label htmlFor={`v${r.key}`}>العربية</label><input id={`v${r.key}`} maxLength={60} value={r.vehicleNo} onChange={(e) => set(r.key, { vehicleNo: e.target.value })} /></div>
            <div className="field"><label htmlFor={`p${r.key}`}>{r.direction === 'IN' ? 'المورد' : 'العميل'}</label><input id={`p${r.key}`} maxLength={120} value={r.partyName} onChange={(e) => set(r.key, { partyName: e.target.value })} /></div>
          </div>
          {checked && bad(r) && <p className="field-error">{bad(r)}</p>}
        </fieldset>
      ))}
      {!rows.length && <p className="wg-none">ليست بضاعة</p>}
      <div className="wg-row">
        <button className="btn btn-ghost btn-sm" onClick={() => setRows((l) => [...l, blank(last?.direction ?? 'IN')])}>+ {rows.length ? 'صنف آخر' : 'إضافة حركة'}</button>
        {!!rows.length && <button className="btn btn-ghost btn-sm" onClick={() => setRows([])}>ليست بضاعة</button>}
      </div>
      {!!rows.length && (m.hasFile || doc.no || doc.total) && (
        <fieldset className="wg-edit">
          <div className="wg-fields">
            <div className="field"><label htmlFor="wg-no">رقم الإذن</label><input id="wg-no" maxLength={40} value={doc.no} onChange={(e) => setDoc({ ...doc, no: e.target.value })} /></div>
            <div className="field"><label htmlFor="wg-date">تاريخ الإذن</label><input id="wg-date" type="date" value={doc.date} onChange={(e) => setDoc({ ...doc, date: e.target.value })} /></div>
            <div className="field"><label htmlFor="wg-total">إجمالي الورقة</label><input id="wg-total" type="number" inputMode="decimal" min="0" step="any" value={doc.total} onChange={(e) => setDoc({ ...doc, total: e.target.value })} /></div>
          </div>
          {total && <p className={total.same === false ? 'wg-warn' : 'wg-total'}>مجموع الأصناف {QTY(total.sum)}{total.same ? '، مطابق للورقة' : total.same === false ? '، مختلف عن إجمالي الورقة' : ''}</p>}
        </fieldset>
      )}
      {!!learn.length && (
        <section className="wg-learn">
          <h4>سيتعلم الـ agent</h4>
          {learn.map((l) => (
            <div key={l.key}><span>{l.text}</span>
              <SegmentedControl value={once.includes(l.key) ? 'once' : 'always'} onChange={(v) => setOnce((o) => (v === 'once' ? [...o, l.key] : o.filter((k) => k !== l.key)))} options={[{ value: 'always', label: 'دائماً' }, { value: 'once', label: 'هذه الرسالة فقط' }]} />
            </div>
          ))}
        </section>
      )}
      {save.error && <p className="err-text">{save.error.message}</p>}
      {(dirty || !m.corrected) && <button className="btn btn-primary wg-save" disabled={save.isPending || (valid && settling)} onClick={submit}>{save.isPending ? 'جاري الحفظ…' : dirty ? 'حفظ التعديل' : 'القراءة صحيحة'}</button>}
      {!dirty && m.readStatus === 'READ' && (['IN', 'OUT'] as const).map((d) => <RecordBox key={d} m={m} group={group} direction={d} onPrepare={onPrepare} />)}
    </>
  );
}

/** الرسالة الأصلية بجانب قراءتها (على الموبايل فوقها). */
export function MessagePanel({ id, group, onClose, onPrepare }: { id: string; group: WaGroup; onClose: () => void; onPrepare: (p: Prepare) => void }) {
  const { data: m, error } = useGroupMessage(id);
  const dirty = useRef(false);
  const [onDirty] = useState(() => (d: boolean) => { dirty.current = d; });
  const close = () => { if (!dirty.current || window.confirm('إغلاق بدون حفظ التعديل؟')) onClose(); };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.wa-viewer')) closeRef.current(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);
  return (
    <div className="modal-overlay" onClick={close}>
      <div className="modal wg-panel" role="dialog" aria-label="مراجعة الرسالة" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><b>مراجعة الرسالة</b><button className="btn btn-ghost btn-sm" onClick={close}>إغلاق</button></div>
        <div className="wg-panel-body">
          {error ? <p className="err-text">{error.message}</p> : !m ? <p className="muted">جاري التحميل…</p> : (
            <>
              <div className="wg-original"><article className="wa-msg" data-status="REVIEWED"><MessageBody m={m} /></article></div>
              {/* بعد كل حفظ تصل الحركات بمعرّفات جديدة، فيُبنى المحرر من المحفوظ */}
              <div className="wg-editor"><Editor key={`${m.corrected}|${m.typed}|${m.docNo}|${m.docDate}|${m.docTotal}|${m.readStatus}|${m.movements.map((x) => x.id)}`} m={m} group={group} onPrepare={onPrepare} onDirty={onDirty} /></div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
