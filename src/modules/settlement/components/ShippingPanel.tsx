'use client';

import { useState } from 'react';
import { EGP, fmtDate } from '@/lib/format';
import { EmptyState, SearchInput, Spinner } from '@/components/common';
import { normalizeAr } from '@/lib/arabicSearch';
import { useAddShipping, useRemoveShipping, useSettlementAdmin, useShippingCandidates } from '../hooks';
import type { Partner, ShippingTotals, ShippingVehicle } from '../dtos';

/** رقم العربية (رأس + مقطورة)، وإلا رقم الكشف. */
const vehicleTitle = (v: ShippingVehicle) => v.vehicleNo || v.vehicleLabel || `كشف #${v.no}`;
const signed = (n: number | null) => (n === null ? '—' : EGP(n));
const tone = (n: number | null) => (n === null ? undefined : n < 0 ? 'var(--debit)' : undefined);

/** تنبيه العربية غير المحسوبة — لا تُحسب بصفر. */
function NotComputed({ v }: { v: ShippingVehicle }) {
  if (v.computable) return null;
  return (
    <div style={{ fontSize: 11, color: 'var(--debit)', fontWeight: 700 }}>
      {v.unassigned} بند شحن على الفاتورة غير مربوط بعربية — العربية غير محسوبة
    </div>
  );
}

/**
 * عربيات تصفية الشحن: نصيب الاسم من كل عربية = صافي ربحها × نسبته. الربح نفس
 * «تكاليف الشحن» في كشف العربية.
 */
export function ShippingTable(
  { vehicles, totals, partner }: { vehicles: ShippingVehicle[]; totals: ShippingTotals | null | undefined; partner: Partner },
) {
  const isAdmin = useSettlementAdmin();
  const remove = useRemoveShipping(partner.id);

  if (!vehicles.length) {
    return (
      <div className="card" style={{ padding: 16 }}>
        <b>لا توجد عربيات شحن في تصفية {partner.name} حتى الآن.</b>
        <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
          يحدد المالك العربيات من «اختيار عربيات الشحن»، ثم يُحسب نصيبه من ربح كل عربية.
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="card tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>العربية</th>
              <th>التاريخ</th>
              <th>العميل</th>
              <th className="num">بنود الشحن</th>
              <th className="num">التكاليف</th>
              <th className="num">صافي الربح</th>
              <th className="num">النسبة</th>
              <th className="num">نصيب {partner.name}</th>
              {isAdmin && <th></th>}
            </tr>
          </thead>
          <tbody>
            {vehicles.map((v) => (
              <tr
                key={v.id}
                style={!v.computable ? { background: 'var(--debit-soft, transparent)', outline: '1px solid var(--debit)' } : undefined}
              >
                <td>
                  <b>{vehicleTitle(v)}</b>
                  <div className="muted" style={{ fontSize: 11 }}>
                    كشف #{v.no}{v.driverName ? ` — ${v.driverName}` : ''}
                  </div>
                  <NotComputed v={v} />
                </td>
                <td>{fmtDate(v.date)}</td>
                <td>{v.clientName || '—'}</td>
                <td className="num">{EGP(v.revenue)}</td>
                <td className="num">{EGP(v.costs)}</td>
                <td className="num" style={{ color: tone(v.profit) }}>{signed(v.profit)}</td>
                <td className="num">{v.computable ? `${v.percent}%` : '—'}</td>
                <td className="num" style={{ color: tone(v.share) }}><b>{signed(v.share)}</b></td>
                {isAdmin && (
                  <td>
                    <button
                      className="btn btn-ghost btn-sm"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm(`إزالة ${vehicleTitle(v)} من تصفية ${partner.name}؟`)) remove.mutate(v.id);
                      }}
                    >
                      إزالة
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={5}>الإجمالي المحسوب</th>
              <th className="num" style={{ color: tone(totals?.profit ?? 0) }}>{EGP(totals?.profit ?? 0)}</th>
              <th></th>
              <th className="num" style={{ color: tone(totals?.share ?? 0) }}>{EGP(totals?.share ?? 0)}</th>
              {isAdmin && <th></th>}
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
        صافي الربح = بنود الشحن على العملاء − (الإيجار + الجمرك والتخليص + التحميل والشفتنة + الناولون)، نفس كشف
        العربية. الخسارة على {partner.name} بنفس النسبة.
      </div>
    </>
  );
}

/** اختيار العربيات (للمالك): كل كشوف العربيات بربحها ونصيب الاسم المتوقع. */
export function ShippingPicker({ partner }: { partner: Partner }) {
  const { data, isLoading } = useShippingCandidates(partner.id);
  const add = useAddShipping(partner.id);
  const remove = useRemoveShipping(partner.id);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  const rows = (data ?? []).filter((v) => {
    if (!search) return true;
    const q = normalizeAr(search);
    return [v.no, v.vehicleNo, v.vehicleLabel, v.clientName, v.driverName, v.invoiceNo]
      .some((x) => normalizeAr(x ?? '').includes(q));
  });
  const toPick = rows.filter((v) => !v.selected && checked[v.id]).map((v) => v.id);
  const busy = add.isPending || remove.isPending;

  return (
    <>
      {!(partner.shippingPercent > 0) && (
        <div className="card" style={{ padding: 10, marginBottom: 10, borderColor: 'var(--debit)' }}>
          <span style={{ fontSize: 12, color: 'var(--debit)', fontWeight: 700 }}>
            لم يتم تحديد نسبة {partner.name}. حددها من إعدادات التصفية.
          </span>
        </div>
      )}
      <div className="toolbar">
        <button
          className="btn btn-primary btn-sm"
          disabled={busy || !toPick.length}
          onClick={() => add.mutate(toPick, { onSuccess: () => setChecked({}) })}
        >
          إضافة المحدد{toPick.length ? ` (${toPick.length})` : ''}
        </button>
        <SearchInput value={search} onChange={setSearch} placeholder="رقم عربية أو كشف أو عميل أو سائق" />
      </div>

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
                <th className="num">صافي الربح</th>
                <th className="num">نصيب {partner.name} ({partner.shippingPercent}%)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id} style={v.selected ? { background: 'var(--accent-soft)' } : undefined}>
                  <td>
                    {v.selected ? <span className="pill">محددة</span> : (
                      <input
                        type="checkbox"
                        aria-label={`تحديد ${vehicleTitle(v)}`}
                        checked={!!checked[v.id]}
                        onChange={(e) => setChecked((p) => ({ ...p, [v.id]: e.target.checked }))}
                      />
                    )}
                  </td>
                  <td>
                    <b>{vehicleTitle(v)}</b>
                    <div className="muted" style={{ fontSize: 11 }}>
                      كشف #{v.no}{v.driverName ? ` — ${v.driverName}` : ''}
                    </div>
                    <NotComputed v={v} />
                  </td>
                  <td>{fmtDate(v.date)}</td>
                  <td>{v.clientName || '—'}</td>
                  <td className="num" style={{ color: tone(v.profit) }}>{signed(v.profit)}</td>
                  <td className="num" style={{ color: tone(v.share) }}>{signed(v.share)}</td>
                  <td>
                    {v.selected && (
                      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove.mutate(v.id)}>
                        إزالة
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
