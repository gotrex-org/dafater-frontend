'use client';

import { useState } from 'react';
import { EGP, QTY, fmtDate } from '@/lib/format';
import { EmptyState, MoneyInput, SearchInput, SegmentedControl, Spinner } from '@/components/common';
import { useAddItems, useFixedItems, useItemSearch, usePostItems, useRemoveItem, useSetItemQty, useSetItemRate, useSettlementAdmin } from '../hooks';
import type { FixedItem, ItemRef, Partner } from '../dtos';

const refKey = (r: ItemRef) => `${r.kind ?? 'invoice'}:${r.invoiceId}:${r.productId}`;
const docLabel = (kind: 'invoice' | 'deal', no: string) => `${kind === 'deal' ? 'بيع خارجي' : 'فاتورة شراء'} #${no}`;

/**
 * التصفية الثابتة: أصناف مختارة من فواتير الشراء والبيع الخارجي، ولكل صنف مبلغ
 * للوحدة أو نسبة.
 *   بالمبلغ: المستحق = كمية الصنف × المبلغ للوحدة
 *   بالنسبة: المستحق = قيمة شراء الصنف × النسبة
 * «الأصناف»: اللي لسه بدون مبلغ أو نسبة (ومنها اللي صاحب الاسم أضافها بانتظار
 * الموافقة). أول ما يُكتب المبلغ أو النسبة الصنف بيروح «الأرشيف».
 * صاحب الاسم يرى الكمية والمستحق فقط — القيمة والمبلغ للوحدة والنسبة للمالك.
 */
export function FixedPanel({ partner }: { partner: Partner }) {
  const isAdmin = useSettlementAdmin();
  const { data, isLoading } = useFixedItems(partner.id);
  const post = usePostItems(partner.id);
  const [view, setView] = useState<'open' | 'archive'>('open');

  if (isLoading || !data) return <Spinner />;

  if (!data.length) {
    return (
      <div className="card" style={{ padding: 16 }}>
        <b>لا توجد أصناف في تصفية {partner.name} حتى الآن.</b>
        <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
          {isAdmin
            ? 'اختر الأصناف من «اختيار الأصناف»، ثم اكتب المبلغ للوحدة أو النسبة لكل صنف.'
            : 'اختر الأصناف من «اختيار الأصناف»، وبعد موافقة المالك تظهر بمستحق كل صنف.'}
        </div>
      </div>
    );
  }

  // الأرشيف = اللي اترحّل لكشف الحساب. اللي لسه ماترحّلش في «الأصناف» حتى لو مسعّر
  const open = data.filter((v) => !v.posted);
  const archive = data.filter((v) => v.posted);
  const rows = view === 'open' ? open : archive;
  const pending = data.filter((v) => !v.approved).length;
  const ready = open.filter((v) => v.amount != null && v.amount > 0);
  const readyTotal = ready.reduce((s, v) => s + (v.amount ?? 0), 0);

  const doPost = () => {
    const ship = partner.shippingEnabled ? ' وعربيات الشحن المسعّرة غير المرحّلة معها' : '';
    if (!window.confirm(`ترحيل ${ready.length} صنف بإجمالي ${EGP(readyTotal)}${ship} لكشف حساب ${partner.name}؟ الأصناف المرحّلة لا تُرحّل مرة ثانية.`)) return;
    post.mutate({});
  };

  return (
    <>
      {pending > 0 && (
        <div className="card" style={{ padding: 10, marginBottom: 10, borderColor: 'var(--accent)' }}>
          <span style={{ fontSize: 12, fontWeight: 700 }}>
            {isAdmin
              ? `${pending} صنف اختاره ${partner.name} بانتظار الموافقة. اكتب المبلغ للوحدة أو النسبة للموافقة عليه.`
              : `${pending} صنف بانتظار موافقة المالك. لا يدخل الحساب قبل الموافقة.`}
          </span>
        </div>
      )}

      <div className="toolbar">
        <SegmentedControl
          value={view}
          onChange={(v) => setView(v as 'open' | 'archive')}
          options={[
            { value: 'open', label: `الأصناف (${open.length})` },
            { value: 'archive', label: `الأرشيف (${archive.length})` },
          ]}
        />
        {isAdmin && view === 'open' && (
          <button className="btn btn-primary btn-sm" disabled={!ready.length || post.isPending} onClick={doPost}>
            {post.isPending ? '...' : `ترحيل لكشف الحساب${ready.length ? ` (${ready.length} صنف — ${EGP(readyTotal)})` : ''}`}
          </button>
        )}
      </div>
      {post.error && <div className="err-text" style={{ marginBottom: 8 }}>{(post.error as any).message}</div>}

      {!rows.length ? (
        <EmptyState text={view === 'open' ? 'كل الأصناف مرحّلة — موجودة في الأرشيف' : 'لا توجد أصناف مرحّلة بعد'} />
      ) : (
        <ItemsTable partner={partner} rows={rows} isAdmin={isAdmin} archive={view === 'archive'} />
      )}

      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
        {isAdmin
          ? 'المستحق = كمية الصنف × المبلغ للوحدة، أو قيمة الشراء × النسبة. «ترحيل لكشف الحساب» يسجّل كل الأصناف المسعّرة مرة واحدة كأنها قيمة فاتورة، وتنتقل إلى الأرشيف بقيمها المثبّتة. الصنف المرحّل لا يُرحّل مرة ثانية.'
          : 'المستحق يظهر في كشف الحساب بعد الترحيل.'}
      </div>
    </>
  );
}

function ItemsTable({ partner, rows, isAdmin, archive }: {
  partner: Partner; rows: FixedItem[]; isAdmin: boolean; archive: boolean;
}) {
  const remove = useRemoveItem(partner.id);
  const total = rows.reduce((s, v) => s + (v.amount ?? 0), 0);
  // صاحب الاسم: الصنف والمستند والكمية والمستحق فقط
  const cols = isAdmin ? 9 : 6;

  return (
    <div className="card tbl-wrap">
      <table>
        <thead>
          <tr>
            <th>الصنف</th>
            <th>المستند</th>
            <th>التاريخ</th>
            <th>سجّلها</th>
            <th className="num">الكمية</th>
            {isAdmin && <th className="num">القيمة</th>}
            {isAdmin && <th className="num">المبلغ للوحدة / النسبة</th>}
            <th className="num">المستحق</th>
            {isAdmin && <th></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v.id} style={!v.approved ? { background: 'var(--accent-soft)' } : undefined}>
              <td><b>{v.productName}</b></td>
              <td>
                {docLabel(v.kind, v.invoiceNo)}
                <div className="muted" style={{ fontSize: 'var(--f11)' }}>{v.supplierName || '—'}</div>
                {v.posting && <span className="pill" style={{ fontSize: 'var(--f10)' }}>ترحيل #{v.posting.no}</span>}
              </td>
              <td>{fmtDate(v.date)}</td>
              <td className="muted" style={{ fontSize: 12 }}>{v.buyer || '—'}</td>
              <td className="num">
                {/* المالك يعدّل الكمية قبل الترحيل: جزء من الصنف في المستند أو كله */}
                {isAdmin && !v.posted
                  ? <QtyCell partner={partner} item={v} />
                  : (
                    <>
                      {QTY(v.qty)}
                      {v.partial && <div className="muted" style={{ fontSize: 'var(--f11)' }}>من {QTY(v.docQty)}</div>}
                    </>
                  )}
              </td>
              {isAdmin && <td className="num">{v.value == null ? '—' : EGP(v.value)}</td>}
              {isAdmin && (
                <td className="num">
                  {/* المرحّل مبلغه مثبّت — يتعدّل بعد حذف الترحيل بس */}
                  {v.posted
                    ? (v.rate != null ? `${EGP(v.rate)} للوحدة` : v.percent != null ? `${v.percent}%` : '—')
                    : <RateCell partner={partner} item={v} />}
                </td>
              )}
              <td className="num" style={{ color: v.approved && v.amount == null ? 'var(--debit)' : undefined }}>
                {!v.approved
                  ? <span className="pill">بانتظار الموافقة</span>
                  : <b>{v.amount == null ? 'بدون مبلغ' : EGP(v.amount)}</b>}
              </td>
              {isAdmin && (
                <td>
                  {!v.posted && (
                    <button
                      className="btn btn-ghost btn-sm"
                      disabled={remove.isPending}
                      onClick={() => { if (window.confirm(`إزالة ${v.productName} من التصفية؟`)) remove.mutate(v); }}
                    >
                      إزالة
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
        {archive && (
          <tfoot>
            <tr>
              <th colSpan={cols - (isAdmin ? 2 : 1)}>الإجمالي</th>
              <th className="num">{EGP(total)}</th>
              {isAdmin && <th></th>}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/**
 * خانة الكمية: جزء من كمية الصنف في المستند أو كلها. تُحفظ بالخروج منها، والخانة
 * الفارغة = كل الكمية.
 */
function QtyCell({ partner, item }: { partner: Partner; item: FixedItem }) {
  const set = useSetItemQty(partner.id);
  const [value, setValue] = useState(item.partial ? String(item.qty) : '');
  const [error, setError] = useState('');

  const save = () => {
    const s = value.trim();
    const n = s ? Number(s) : null;
    if (n !== null && !(n > 0)) return setError('اكتب كمية أكبر من صفر');
    if (n !== null && n > item.docQty) return setError(`الكمية في المستند ${QTY(item.docQty)}`);
    const next = n === null || n === item.docQty ? null : n;
    if (next === (item.partial ? item.qty : null)) { setError(''); return; }
    setError('');
    set.mutate({ ref: item, qty: next }, { onError: (e: any) => setError(e.message) });
  };

  return (
    <div style={{ minWidth: 110 }}>
      <MoneyInput
        value={value}
        onChange={(v) => { setValue(v); setError(''); }}
        onBlur={save}
        placeholder={`الكل (${QTY(item.docQty)})`}
      />
      <div className="muted" style={{ fontSize: 'var(--f11)', marginTop: 2 }}>من {QTY(item.docQty)}</div>
      {error && <div className="err-text" style={{ fontSize: 'var(--f11)', marginTop: 2 }}>{error}</div>}
    </div>
  );
}

/**
 * خانة المبلغ للوحدة أو النسبة: تُكتب في الجدول نفسه وتُحفظ بالخروج منها.
 * حفظها هو الموافقة على الصنف، وبعدها ينتقل إلى الأرشيف.
 */
function RateCell({ partner, item }: { partner: Partner; item: FixedItem }) {
  const set = useSetItemRate(partner.id);
  const [mode, setMode] = useState<'rate' | 'percent'>(item.percent != null ? 'percent' : 'rate');
  const current = mode === 'percent' ? item.percent : item.rate;
  const [value, setValue] = useState(current == null ? '' : String(current));
  const [error, setError] = useState('');

  const save = () => {
    const s = value.trim();
    // الخروج من خانة فارغة ليس خطأ — الخطأ يظهر عند كتابة رقم غير صالح
    if (!s) { setError(''); return; }
    const n = Number(s);
    if (!(n > 0)) return setError(mode === 'percent' ? 'اكتب نسبة أكبر من صفر' : 'اكتب مبلغاً أكبر من صفر');
    if (mode === 'percent' && n > 100) return setError('النسبة حتى 100%');
    const same = mode === 'percent' ? item.percent === n : item.rate === n;
    if (same && item.approved) return;
    setError('');
    set.mutate(
      { ref: item, body: mode === 'percent' ? { percent: n } : { rate: n } },
      { onError: (e: any) => setError(e.message) },
    );
  };

  const switchMode = (m: 'rate' | 'percent') => {
    setMode(m);
    const v = m === 'percent' ? item.percent : item.rate;
    setValue(v == null ? '' : String(v));
    setError('');
  };

  return (
    <div style={{ minWidth: 150 }}>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <select
          value={mode}
          onChange={(e) => switchMode(e.target.value as 'rate' | 'percent')}
          style={{ padding: '6px 4px', border: '1.5px solid var(--line)', borderRadius: 8, fontSize: 12 }}
        >
          <option value="rate">ج.م للوحدة</option>
          <option value="percent">نسبة %</option>
        </select>
        <MoneyInput
          value={value}
          onChange={(v) => { setValue(v); setError(''); }}
          onBlur={save}
          placeholder={mode === 'percent' ? '0%' : '0.00'}
        />
      </div>
      {mode === 'percent' && item.value == null && (
        <div className="muted" style={{ fontSize: 'var(--f11)', marginTop: 2 }}>مستند بالدولار غير مسعّر. لن تُحسب النسبة حتى يُسعَّر.</div>
      )}
      {error && <div className="err-text" style={{ fontSize: 'var(--f11)', marginTop: 2 }}>{error}</div>}
    </div>
  );
}

/**
 * «اختيار الأصناف»: يُكتب اسم الصنف (مثلاً فريدا) فتظهر تحته كل فواتير الشراء
 * وعمليات البيع الخارجي التي فيها هذا الصنف في الفترة المحددة، ومن سجّل كل واحدة،
 * ويُحدَّد الصنف من كل مستند. المالك يضيفه موافقاً عليه، وصاحب الاسم يضيفه فينتظر
 * موافقة المالك — وصاحب الاسم يضيف فقط، والإزالة للمالك.
 */
export function FixedPicker({ partner }: { partner: Partner }) {
  const isAdmin = useSettlementAdmin();
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const q = search.trim();
  const { data, isLoading, isFetching } = useItemSearch(partner.id, q, from || undefined, to || undefined);
  const add = useAddItems(partner.id);
  const remove = useRemoveItem(partner.id);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  // كمية معينة من الصنف (مش شرط كله) — الخانة الفارغة = كل الكمية
  const [qtys, setQtys] = useState<Record<string, string>>({});

  const rows = data ?? [];
  const free: (ItemRef & { docQty: number })[] = rows.flatMap((doc) => doc.items.filter((it) => !it.selected)
    .map((it) => ({ invoiceId: doc.invoiceId, productId: it.productId, kind: doc.kind, docQty: it.qty })));
  const qtyOf = (k: string) => (qtys[k]?.trim() ? Number(qtys[k]) : undefined);
  const toPick: ItemRef[] = free.filter((r) => checked[refKey(r)])
    .map(({ docQty, ...r }) => ({ ...r, qty: qtyOf(refKey(r)) }));
  const badQty = free.some((r) => {
    const q = qtyOf(refKey(r));
    return checked[refKey(r)] && q !== undefined && (!(q > 0) || q > r.docQty);
  });
  const allChecked = free.length > 0 && toPick.length === free.length;
  const busy = add.isPending || remove.isPending;
  const totalQty = rows.reduce((s, doc) => s + doc.items.reduce((a, it) => a + it.qty, 0), 0);

  const toggleAll = () => setChecked(allChecked ? {} : Object.fromEntries(free.map((r) => [refKey(r), true])));

  return (
    <>
      <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <SearchInput value={search} onChange={setSearch} placeholder="اسم الصنف" />
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
          من <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
          إلى <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button
          className="btn btn-primary btn-sm"
          disabled={busy || !toPick.length || badQty}
          onClick={() => add.mutate(toPick, { onSuccess: () => { setChecked({}); setQtys({}); } })}
        >
          {isAdmin ? 'إضافة المحدد' : 'إرسال للموافقة'}{toPick.length ? ` (${toPick.length})` : ''}
        </button>
      </div>
      {add.error && <div className="err-text" style={{ marginBottom: 8 }}>{(add.error as any).message}</div>}
      {badQty && (
        <div className="err-text" style={{ marginBottom: 8 }}>
          الكمية يجب أن تكون أكبر من صفر ولا تزيد عن كمية الصنف في المستند.
        </div>
      )}

      {!q ? (
        <EmptyState text="اكتب اسم الصنف لعرض فواتير الشراء والبيع الخارجي التي فيها هذا الصنف" />
      ) : isLoading || (isFetching && !rows.length) ? <Spinner /> : !rows.length ? (
        <EmptyState text="لا توجد مشتريات بهذا الصنف في الفترة المحددة" />
      ) : (
        <div className="card tbl-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  {free.length > 0 && <input type="checkbox" checked={allChecked} onChange={toggleAll} title="تحديد الكل" />}
                </th>
                <th>الصنف</th>
                <th>المستند</th>
                <th>التاريخ</th>
                <th>المورد</th>
                <th>سجّلها</th>
                <th className="num">الكمية</th>
                {isAdmin && <th></th>}
              </tr>
            </thead>
            <tbody>
              {rows.flatMap((doc) => doc.items.map((it) => {
                const ref: ItemRef = { invoiceId: doc.invoiceId, productId: it.productId, kind: doc.kind };
                const k = refKey(ref);
                return (
                  <tr key={k} style={it.selected ? { background: 'var(--accent-soft)' } : undefined}>
                    <td>
                      {it.selected ? (
                        <span className="pill">{it.approved ? 'محدد' : 'بانتظار الموافقة'}</span>
                      ) : (
                        <input
                          type="checkbox"
                          checked={!!checked[k]}
                          onChange={(e) => setChecked((p) => ({ ...p, [k]: e.target.checked }))}
                        />
                      )}
                    </td>
                    <td><b>{it.productName}</b></td>
                    <td>{docLabel(doc.kind, doc.invoiceNo)}</td>
                    <td>{fmtDate(doc.date)}</td>
                    <td>{doc.supplierName || '—'}</td>
                    <td className="muted" style={{ fontSize: 12 }}>{doc.buyer || '—'}</td>
                    <td className="num">
                      {it.selected ? (
                        <>
                          {QTY(it.chosenQty ?? it.qty)}
                          {it.chosenQty != null && <div className="muted" style={{ fontSize: 'var(--f11)' }}>من {QTY(it.qty)}</div>}
                        </>
                      ) : checked[k] ? (
                        <div style={{ minWidth: 110 }}>
                          <MoneyInput
                            value={qtys[k] ?? ''}
                            onChange={(v) => setQtys((p) => ({ ...p, [k]: v }))}
                            placeholder={`الكل (${QTY(it.qty)})`}
                          />
                          <div className="muted" style={{ fontSize: 'var(--f11)', marginTop: 2 }}>من {QTY(it.qty)}</div>
                        </div>
                      ) : QTY(it.qty)}
                    </td>
                    {isAdmin && (
                      <td>
                        {it.selected && (
                          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove.mutate(ref)}>
                            إزالة
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              }))}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={6}>{rows.length} مستند</th>
                <th className="num">{QTY(totalQty)}</th>
                {isAdmin && <th></th>}
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
        {isAdmin
          ? 'عند تحديد صنف يمكن كتابة كمية معينة منه، والخانة الفارغة تعني كل الكمية. بعد الإضافة يُكتب المبلغ للوحدة أو النسبة لكل صنف من «الأصناف»، ثم ينتقل إلى الأرشيف.'
          : 'عند تحديد صنف يمكن كتابة كمية معينة منه، والخانة الفارغة تعني كل الكمية. الأصناف المرسلة تنتظر موافقة المالك.'}
      </div>
    </>
  );
}
