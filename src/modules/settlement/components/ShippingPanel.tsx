'use client';

import { useState } from 'react';
import { EGP, fmtDate } from '@/lib/format';
import { EmptyState, MoneyInput, SearchInput, SegmentedControl, Spinner } from '@/components/common';
import { normalizeAr } from '@/lib/arabicSearch';
import {
  useAddShipping, usePostItems, useRemoveShipping, useSetShippingAmount, useSettlementAdmin, useShippingCandidates,
} from '../hooks';
import { rowToggle } from '../rowToggle';
import type { Partner, ShippingCandidate, ShippingVehicle } from '../dtos';

/** رقم العربية (رأس + مقطورة)، وإلا رقم الكشف. */
export const shippingTitle = (v: { vehicleNo: string | null; vehicleLabel: string | null; no: string }) =>
  v.vehicleNo || v.vehicleLabel || `كشف #${v.no}`;
const tone = (n: number | null) => (n != null && n < 0 ? 'var(--debit)' : undefined);

/**
 * عربيات الشحن — زي «الأصناف» في التصفية الثابتة بالظبط: العربيات اللي لسه ما اترحّلتش
 * (ومنها اللي صاحب الاسم اختارها بانتظار الموافقة)، والمالك يكتب المبلغ النقدي لكل عربية،
 * و«ترحيل لكشف الحساب» يسجّلها مع الأصناف وتروح الأرشيف بمبلغها المثبّت.
 * صاحب الاسم يرى العربية والمبلغ بس.
 */
export function ShippingPanel({ partner, vehicles }: { partner: Partner; vehicles: ShippingVehicle[] }) {
  const isAdmin = useSettlementAdmin();
  const post = usePostItems(partner.id);
  const [view, setView] = useState<'open' | 'archive'>('open');

  if (!vehicles.length) {
    return (
      <div className="card" style={{ padding: 16 }}>
        <b>لا توجد عربيات شحن في تصفية {partner.name} حتى الآن.</b>
        <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
          {isAdmin
            ? 'اختر العربيات من «اختيار عربيات الشحن»، ثم اكتب المبلغ لكل عربية.'
            : 'اختر العربيات من «اختيار عربيات الشحن»، وبعد موافقة المالك تظهر بمبلغ كل عربية.'}
        </div>
      </div>
    );
  }

  const open = vehicles.filter((v) => !v.posted);
  const archive = vehicles.filter((v) => v.posted);
  const rows = view === 'open' ? open : archive;
  const pending = vehicles.filter((v) => !v.approved).length;
  const ready = open.filter((v) => v.priced && (v.amount ?? 0) > 0);
  const readyTotal = ready.reduce((s, v) => s + (v.amount ?? 0), 0);

  // الترحيل واحد للأصناف والعربيات مع بعض
  const doPost = () => {
    const extra = partner.shareBasis === 'FIXED' ? ' والأصناف المسعّرة غير المرحّلة معها' : '';
    if (!window.confirm(`ترحيل ${ready.length} عربية بإجمالي ${EGP(readyTotal)}${extra} لكشف حساب ${partner.name}؟ العربيات المرحّلة لا تُرحّل مرة ثانية.`)) return;
    post.mutate({});
  };

  return (
    <>
      {pending > 0 && (
        <div className="card" style={{ padding: 10, marginBottom: 10, borderColor: 'var(--accent)' }}>
          <span style={{ fontSize: 12, fontWeight: 700 }}>
            {isAdmin
              ? `${pending} عربية اختارها ${partner.name} بانتظار الموافقة. اكتب المبلغ للموافقة عليها.`
              : `${pending} عربية بانتظار موافقة المالك. لا تدخل الحساب قبل الموافقة.`}
          </span>
        </div>
      )}

      <div className="toolbar">
        <SegmentedControl
          value={view}
          onChange={(v) => setView(v as 'open' | 'archive')}
          options={[
            { value: 'open', label: `العربيات (${open.length})` },
            { value: 'archive', label: `الأرشيف (${archive.length})` },
          ]}
        />
        {isAdmin && view === 'open' && (
          <button className="btn btn-primary btn-sm" disabled={!ready.length || post.isPending} onClick={doPost}>
            {post.isPending ? '...' : `ترحيل لكشف الحساب${ready.length ? ` (${ready.length} عربية — ${EGP(readyTotal)})` : ''}`}
          </button>
        )}
      </div>
      {post.error && <div className="err-text" style={{ marginBottom: 8 }}>{(post.error as any).message}</div>}

      {!rows.length ? (
        <EmptyState text={view === 'open' ? 'كل العربيات مرحّلة — موجودة في الأرشيف' : 'لا توجد عربيات مرحّلة بعد'} />
      ) : (
        <VehiclesTable partner={partner} rows={rows} isAdmin={isAdmin} archive={view === 'archive'} />
      )}

      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
        {isAdmin
          ? 'المبلغ نقدي لكل عربية، ويتخصم من صافي الأرباح والخسائر. «ترحيل لكشف الحساب» يسجّل العربيات المسعّرة مع الأصناف مرة واحدة، وتنتقل إلى الأرشيف، ويمكن تعديل مبلغها منه. ربح العربية للمعلومة فقط.'
          : 'المبلغ يظهر في كشف الحساب بعد الترحيل.'}
      </div>
    </>
  );
}

function VehiclesTable({ partner, rows, isAdmin, archive }: {
  partner: Partner; rows: ShippingVehicle[]; isAdmin: boolean; archive: boolean;
}) {
  const remove = useRemoveShipping(partner.id);
  const [editing, setEditing] = useState<string | null>(null);
  const total = rows.reduce((s, v) => s + (v.amount ?? 0), 0);
  const cols = isAdmin ? 7 : 5;

  return (
    <div className="card tbl-wrap">
      <table>
        <thead>
          <tr>
            <th>العربية</th>
            <th>التاريخ</th>
            <th>العميل</th>
            <th>السائق</th>
            {isAdmin && <th className="num">ربح العربية</th>}
            <th className="num">المبلغ</th>
            {isAdmin && <th></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v.id} style={!v.approved ? { background: 'var(--accent-soft)' } : undefined}>
              <td>
                <b>{shippingTitle(v)}</b>
                <div className="muted" style={{ fontSize: 'var(--f11)' }}>
                  كشف #{v.no}{v.invoiceNo ? ` — فاتورة #${v.invoiceNo}` : ''}
                </div>
                {v.posting && <span className="pill" style={{ fontSize: 'var(--f10)' }}>ترحيل #{v.posting.no}</span>}
              </td>
              <td>{fmtDate(v.date)}</td>
              <td>{v.clientName || '—'}</td>
              <td>{v.driverName || '—'}</td>
              {isAdmin && (
                <td className="num" style={{ color: tone(v.profit) }}>{v.profit == null ? '—' : EGP(v.profit)}</td>
              )}
              <td className="num" style={{ color: v.approved && !v.priced ? 'var(--debit)' : undefined }}>
                {/* المرحّلة تتعدّل بزر «تعديل» من الأرشيف، وكشف الحساب يتحدّث */}
                {isAdmin && (!v.posted || editing === v.id)
                  ? <AmountCell partner={partner} vehicle={v} onClose={v.posted ? () => setEditing(null) : undefined} />
                  : !v.approved ? <span className="pill">بانتظار الموافقة</span>
                  : <b>{v.amount == null ? 'بدون مبلغ' : EGP(v.amount)}</b>}
              </td>
              {isAdmin && (
                <td>
                  {v.posted ? editing !== v.id && (
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(v.id)}>تعديل</button>
                  ) : (
                    <button
                      className="btn btn-ghost btn-sm"
                      disabled={remove.isPending}
                      onClick={() => { if (window.confirm(`إزالة ${shippingTitle(v)} من التصفية؟`)) remove.mutate(v.id); }}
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
 * خانة المبلغ: تُكتب في الجدول وتُحفظ بالخروج منها. حفظها هو الموافقة على العربية.
 * من الأرشيف (`onClose`) الحفظ بزر، لأنه يغيّر كشف الحساب.
 */
function AmountCell({ partner, vehicle, onClose }: { partner: Partner; vehicle: ShippingVehicle; onClose?: () => void }) {
  const set = useSetShippingAmount(partner.id);
  const [value, setValue] = useState(vehicle.amount == null ? '' : String(vehicle.amount));
  const [error, setError] = useState('');

  const save = () => {
    const s = value.trim();
    if (!s && !onClose) { setError(''); return; }
    const n = Number(s);
    if (!(n > 0)) return setError('اكتب مبلغاً أكبر من صفر');
    if (n === vehicle.amount && vehicle.approved) return onClose?.();
    setError('');
    set.mutate({ id: vehicle.id, amount: n }, { onSuccess: onClose, onError: (e: any) => setError(e.message) });
  };

  return (
    <div style={{ minWidth: 120 }}>
      <MoneyInput value={value} onChange={(v) => { setValue(v); setError(''); }} onBlur={onClose ? undefined : save} placeholder="0.00" />
      {onClose && (
        <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
          <button className="btn btn-primary btn-sm" disabled={set.isPending} onClick={save}>{set.isPending ? '...' : 'حفظ'}</button>
          <button className="btn btn-ghost btn-sm" disabled={set.isPending} onClick={onClose}>إلغاء</button>
        </div>
      )}
      {!vehicle.approved && <div className="muted" style={{ fontSize: 'var(--f11)', marginTop: 2 }}>بانتظار الموافقة</div>}
      {error && <div className="err-text" style={{ fontSize: 'var(--f11)', marginTop: 2 }}>{error}</div>}
    </div>
  );
}

/**
 * «اختيار عربيات الشحن»: كل كشوف العربيات. المالك يضيف موافقاً عليها، وصاحب الاسم
 * يضيف فتنتظر موافقة المالك — وصاحب الاسم يضيف فقط، والإزالة للمالك.
 */
export function ShippingPicker({ partner }: { partner: Partner }) {
  const isAdmin = useSettlementAdmin();
  const { data, isLoading } = useShippingCandidates(partner.id);
  const add = useAddShipping(partner.id);
  const remove = useRemoveShipping(partner.id);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const rows = (data ?? []).filter((v: ShippingCandidate) => {
    if (from && v.date < from) return false;
    if (to && v.date > to) return false;
    if (!search) return true;
    const q = normalizeAr(search);
    return [v.no, v.vehicleNo, v.vehicleLabel, v.clientName, v.driverName, v.invoiceNo]
      .some((x) => normalizeAr(x ?? '').includes(q));
  });
  const toPick = rows.filter((v) => !v.selected && checked[v.id]).map((v) => v.id);
  const busy = add.isPending || remove.isPending;

  return (
    <>
      <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
        <SearchInput value={search} onChange={setSearch} placeholder="رقم عربية أو كشف أو عميل أو سائق" />
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
          من <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
          إلى <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button
          className="btn btn-primary btn-sm"
          disabled={busy || !toPick.length}
          onClick={() => add.mutate(toPick, { onSuccess: () => setChecked({}) })}
        >
          {isAdmin ? 'إضافة المحدد' : 'إرسال للموافقة'}{toPick.length ? ` (${toPick.length})` : ''}
        </button>
      </div>
      {add.error && <div className="err-text" style={{ marginBottom: 8 }}>{(add.error as any).message}</div>}

      {isLoading ? <Spinner /> : !rows.length ? (
        <EmptyState text="لا توجد كشوف عربيات" />
      ) : (
        <div className="card tbl-wrap">
          <table>
            <thead>
              <tr>
                <th></th>
                <th>العربية</th>
                <th>التاريخ</th>
                <th>العميل</th>
                <th>السائق</th>
                {isAdmin && <th className="num">ربح العربية</th>}
                {isAdmin && <th></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr
                  key={v.id}
                  {...(v.selected
                    ? { style: { background: 'var(--accent-soft)' } }
                    : rowToggle(() => setChecked((p) => ({ ...p, [v.id]: !p[v.id] }))))}
                >
                  <td>
                    {v.selected ? <span className="pill">{v.approved ? 'محددة' : 'بانتظار الموافقة'}</span> : (
                      <input
                        type="checkbox"
                        aria-label={`تحديد ${shippingTitle(v)}`}
                        checked={!!checked[v.id]}
                        onChange={(e) => setChecked((p) => ({ ...p, [v.id]: e.target.checked }))}
                      />
                    )}
                  </td>
                  <td>
                    <b>{shippingTitle(v)}</b>
                    <div className="muted" style={{ fontSize: 'var(--f11)' }}>
                      كشف #{v.no}{v.invoiceNo ? ` — فاتورة #${v.invoiceNo}` : ''}
                    </div>
                  </td>
                  <td>{fmtDate(v.date)}</td>
                  <td>{v.clientName || '—'}</td>
                  <td>{v.driverName || '—'}</td>
                  {isAdmin && (
                    <td className="num" style={{ color: tone(v.profit) }}>{v.profit == null ? '—' : EGP(v.profit)}</td>
                  )}
                  {isAdmin && (
                    <td>
                      {v.selected && (
                        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove.mutate(v.id)}>
                          إزالة
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
        {isAdmin
          ? 'بعد الإضافة يُكتب المبلغ لكل عربية من «عربيات الشحن».'
          : 'العربيات المرسلة تنتظر موافقة المالك.'}
      </div>
    </>
  );
}
