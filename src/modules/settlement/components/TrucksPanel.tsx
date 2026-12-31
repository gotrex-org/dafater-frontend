'use client';

import { useState } from 'react';
import { EGP, QTY, fmtDate } from '@/lib/format';
import { EmptyState, SearchInput, Spinner } from '@/components/common';
import { normalizeAr } from '@/lib/arabicSearch';
import {
  useAddTrucks, useRemoveTruck, useSettlementAdmin, useTruck, useTruckCandidates,
} from '../hooks';
import type { Partner, Truck } from '../dtos';

const truckTitle = (t: { vehicleNo: string | null; vehicleLabel: string | null; invoiceNo: string }) =>
  t.vehicleNo || t.vehicleLabel || `فاتورة شراء #${t.invoiceNo}`;

const signed = (n: number | null) => (n === null ? '—' : EGP(n));
const tone = (n: number | null) => (n === null ? undefined : n < 0 ? 'var(--debit)' : 'var(--credit)');

/**
 * العربيات في التصفية برأس المال: فاتورة شراء بتطلع على كذا فاتورة بيع.
 * كل بيع يُصرف من أقدم بضاعة أولاً، فما خرج من العربية يُحسب ربحه عند بيعه،
 * والنسبة = رأس ماله وقت الشراء ÷ ثمن بضاعة العربية.
 */
export function TrucksTable(
  { trucks, partner, onOpen }: { trucks: Truck[]; partner: Partner; onOpen: (id: string) => void },
) {
  if (!trucks.length) {
    return (
      <div className="card" style={{ padding: 16 }}>
        <b>لا توجد فواتير في تصفية {partner.name} حتى الآن.</b>
        <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
          يحدد المالك فاتورة الشراء من «اختيار الفواتير»، ثم يُحسب نصيبه من كل بيع يخرج منها لعميل أو أكثر.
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
              <th>الفاتورة</th>
              <th>تاريخ الشراء</th>
              <th className="num">ثمن البضاعة</th>
              <th className="num">النسبة</th>
              <th className="num">المباع من الكمية</th>
              <th className="num">صافي الربح</th>
              <th className="num">نصيب {partner.name}</th>
            </tr>
          </thead>
          <tbody>
            {trucks.map((t) => (
              <tr key={t.id} onClick={() => onOpen(t.id)} style={{ cursor: 'pointer' }}>
                <td>
                  <b>{truckTitle(t)}</b>
                  <div className="muted" style={{ fontSize: 'var(--f11)' }}>
                    فاتورة شراء #{t.invoiceNo} — {t.supplierName}
                  </div>
                  {!!t.priceDiffs.length && (
                    <div style={{ fontSize: 'var(--f11)', color: 'var(--gold)', fontWeight: 700 }}>
                      فرق سعر شراء عن الفاتورة السابقة
                    </div>
                  )}
                  {!t.computable && (
                    <div style={{ fontSize: 'var(--f11)', color: 'var(--debit)', fontWeight: 700 }}>غير محسوبة</div>
                  )}
                </td>
                <td>{fmtDate(t.date)}</td>
                <td className="num">{EGP(t.capital)}</td>
                <td className="num">{t.computable ? `${t.percent}%` : '—'}</td>
                <td className="num">
                  {QTY(t.soldQty)} من {QTY(t.qty)}
                  {t.leftQty > 0 && <div className="muted" style={{ fontSize: 'var(--f11)' }}>المتبقي {QTY(t.leftQty)}</div>}
                </td>
                <td className="num" style={{ color: tone(t.profit) }}>{signed(t.profit)}</td>
                <td className="num" style={{ color: tone(t.share), fontWeight: 700 }}>{signed(t.share)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
        كل بيع يُصرف من أقدم بضاعة في المخزن أولاً. ربح ما خرج من الفاتورة = البيع − سعر الشراء فيها
        − مستحق التصفية الثابتة المرحّل على نفس الصنف
        {partner.cartonExpense ? ` − مصروف التشغيل ${EGP(partner.cartonExpense)} للكرتونة` : ''}،
        والكمية المتبقية لا تُحسب حتى تُباع.
      </div>
    </>
  );
}

/** اختيار فواتير الشراء كعربيات — للمالك فقط. */
export function TruckPicker({ partner }: { partner: Partner }) {
  const { data, isLoading } = useTruckCandidates(partner.id);
  const add = useAddTrucks(partner.id);
  const remove = useRemoveTruck(partner.id);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  const rows = (data ?? []).filter((v) => {
    if (!search) return true;
    const q = normalizeAr(search);
    return normalizeAr(v.invoiceNo).includes(q) || normalizeAr(v.vehicleNo ?? '').includes(q)
      || normalizeAr(v.supplierName).includes(q);
  });
  const toPick = rows.filter((v) => !v.selected && checked[v.id]).map((v) => v.id);
  const busy = add.isPending || remove.isPending;

  if (!partner.suppliers.length) {
    return <EmptyState text={`لا يوجد مورد محدد لـ ${partner.name}. حدده من إعدادات التصفية.`} />;
  }

  return (
    <>
      <div className="toolbar">
        <button
          className="btn btn-primary btn-sm"
          disabled={busy || !toPick.length}
          onClick={() => add.mutate(toPick, { onSuccess: () => setChecked({}) })}
        >
          إضافة المحدد{toPick.length ? ` (${toPick.length})` : ''}
        </button>
        <SearchInput value={search} onChange={setSearch} placeholder="رقم فاتورة أو رقم عربية" />
      </div>

      {isLoading ? <Spinner /> : !rows.length ? (
        <EmptyState text={`لا توجد فواتير شراء من ${partner.suppliers[0].name}`} />
      ) : (
        <div className="card tbl-wrap">
          <table>
            <thead>
              <tr>
                <th></th>
                <th>العربية</th>
                <th>فاتورة شراء</th>
                <th>التاريخ</th>
                <th className="num">الكمية</th>
                <th className="num">ثمن البضاعة</th>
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
                        aria-label={`تحديد فاتورة شراء ${v.invoiceNo}`}
                        checked={!!checked[v.id]}
                        onChange={(e) => setChecked((p) => ({ ...p, [v.id]: e.target.checked }))}
                      />
                    )}
                  </td>
                  <td>{v.vehicleNo || v.vehicleLabel || '—'}</td>
                  <td>#{v.invoiceNo}</td>
                  <td>{fmtDate(v.date)}</td>
                  <td className="num">{QTY(v.qty)}</td>
                  <td className="num">
                    {v.currency === 'USD' ? `$${v.value.toLocaleString('en-US')}` : EGP(v.value)}
                  </td>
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
      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
        النسبة على ثمن البضاعة في فاتورة الشراء فقط، بدون النولون والمصاريف. فاتورة الدولار تُحسب
        بالجنيه من دفعات الوكيل.
      </div>
    </>
  );
}

/** تفاصيل العربية: أصنافها، وما بيع منها وأين، وفرق سعر الشراء. */
export function TruckDetailModal(
  { partner, id, onClose }: { partner: Partner; id: string; onClose: () => void },
) {
  const isAdmin = useSettlementAdmin();
  const { data: t, isLoading } = useTruck(partner.id, id);
  // مستحق تصفية ثابتة مرحّل على صنف من هذه الفاتورة يُخصم من الربح قبل النصيب
  const hasFixed = !!t?.sales.some((s) => s.fixedDue > 0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        style={{ maxWidth: 1080, width: '96%', maxHeight: '88vh', overflow: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <b>{t ? truckTitle(t) : 'الفاتورة'}</b>
          <button className="btn btn-ghost btn-sm" aria-label="إغلاق" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          {isLoading || !t ? <Spinner /> : (
            <>
              <div className="mf-info">
                <span className="mf-info-l">فاتورة الشراء</span>
                <span className="mf-info-v">#{t.invoiceNo} — {fmtDate(t.date)} — {t.supplierName}</span>
              </div>
              {t.manifestNo && (
                <div className="mf-info">
                  <span className="mf-info-l">كشف العربية</span>
                  <span className="mf-info-v">#{t.manifestNo}</span>
                </div>
              )}

              {!!t.warnings.length && (
                <div className="card" style={{ padding: 10, margin: '8px 0', borderColor: 'var(--debit)' }}>
                  {t.warnings.map((w, i) => <div key={i} style={{ fontSize: 12, color: 'var(--debit)' }}>{w}</div>)}
                </div>
              )}

              {!!t.priceDiffs.length && (
                <div className="card" style={{ padding: 10, margin: '8px 0', borderColor: 'var(--accent)' }}>
                  <b style={{ fontSize: 13 }}>فرق سعر الشراء</b>
                  {t.priceDiffs.map((d, i) => (
                    <div key={i} style={{ fontSize: 12, marginTop: 4 }}>
                      {d.productName}: السابق {EGP(d.prevPrice)}{d.prevInvoiceNo ? ` (فاتورة #${d.prevInvoiceNo})` : ''} ←
                      هذه الفاتورة {EGP(d.unitPrice)} — الفرق{' '}
                      <b style={{ color: d.unitPrice > d.prevPrice ? 'var(--debit)' : 'var(--credit)' }}>
                        {d.unitPrice > d.prevPrice ? '+' : '−'}{EGP(Math.abs(d.unitPrice - d.prevPrice))}
                      </b>{' '}
                      للوحدة
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, margin: '10px 0' }}>
                <Fact label="ثمن البضاعة" value={EGP(t.capital)} />
                <Fact label={`رأس مال ${partner.name} وقت الشراء`} value={EGP(t.ownCapital)} />
                <Fact label="النسبة" value={t.computable ? `${t.percent}%` : '—'} />
                <Fact label="المباع / الكمية" value={`${QTY(t.soldQty)} / ${QTY(t.qty)}`} />
                <Fact label="صافي الربح" value={signed(t.profit)} color={tone(t.profit)} />
                <Fact label={`نصيب ${partner.name}`} value={signed(t.share)} color={tone(t.share)} strong />
              </div>

              <h4 style={{ margin: '14px 0 6px' }}>الأصناف</h4>
              <div className="tbl-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>الصنف</th>
                      <th className="num">الكمية</th>
                      <th className="num">سعر الشراء</th>
                      {isAdmin && <th className="num">القيمة</th>}
                      <th className="num">المباع</th>
                      <th className="num">المتبقي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.products.map((p) => (
                      <tr key={p.productId}>
                        <td>{p.productName}</td>
                        <td className="num">{QTY(p.qty)}</td>
                        <td className="num">{p.unitPrice === null ? '—' : EGP(p.unitPrice)}</td>
                        {isAdmin && <td className="num">{p.capital === null ? '—' : EGP(p.capital)}</td>}
                        <td className="num">{QTY(p.sold)}</td>
                        <td className="num">{QTY(p.left)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h4 style={{ margin: '14px 0 6px' }}>المباع من الفاتورة</h4>
              {!t.sales.length ? (
                <div className="muted" style={{ fontSize: 13 }}>لم يُبع شيء من هذه الفاتورة حتى الآن.</div>
              ) : (
                <div className="tbl-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>فاتورة بيع</th>
                        <th>التاريخ</th>
                        <th>العميل</th>
                        <th>الصنف</th>
                        <th className="num">الكمية</th>
                        <th className="num">سعر البيع</th>
                        <th className="num">سعر الشراء</th>
                        {hasFixed && <th className="num">التصفية الثابتة</th>}
                        {partner.cartonExpense > 0 && <th className="num">مصروف التشغيل</th>}
                        <th className="num">الربح</th>
                      </tr>
                    </thead>
                    <tbody>
                      {t.sales.map((s, i) => (
                        <tr key={i} style={s.countedElsewhere ? { opacity: 0.55 } : undefined}>
                          <td>
                            #{s.invoiceNo}
                            {s.countedElsewhere && <div className="muted" style={{ fontSize: 'var(--f11)' }}>محسوبة في «فواتير بيع (الطريقة السابقة)»</div>}
                          </td>
                          <td>{fmtDate(s.date)}</td>
                          <td>{s.clientName || '—'}</td>
                          <td>
                            {s.productName}
                            {s.splitNote && <div className="muted" style={{ fontSize: 'var(--f11)' }}>{s.splitNote}</div>}
                          </td>
                          <td className="num">{QTY(s.qty)}</td>
                          <td className="num">{s.salePrice === null ? '—' : EGP(s.salePrice)}</td>
                          <td className="num">{s.unitPrice === null ? '—' : EGP(s.unitPrice)}</td>
                          {hasFixed && <td className="num">{s.fixedDue ? EGP(s.fixedDue) : '—'}</td>}
                          {partner.cartonExpense > 0 && <td className="num">{EGP(s.opExpense)}</td>}
                          <td className="num" style={{ color: tone(s.profit) }}>{signed(s.profit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {!!t.saleShares.length && (
                <>
                  <h4 style={{ margin: '14px 0 6px' }}>النصيب في كشف الحساب</h4>
                  <div className="tbl-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>فاتورة بيع</th>
                          <th>التاريخ</th>
                          <th className="num">صافي الربح</th>
                          <th className="num">× {t.percent}%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {t.saleShares.map((g) => (
                          <tr key={g.invoiceId}>
                            <td>#{g.invoiceNo}</td>
                            <td>{fmtDate(g.date)}</td>
                            <td className="num" style={{ color: tone(g.profit) }}>{EGP(g.profit)}</td>
                            <td className="num" style={{ color: tone(g.share), fontWeight: 700 }}>{EGP(g.share)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value, color, strong }: { label: string; value: string; color?: string; strong?: boolean }) {
  return (
    <div className="card" style={{ padding: '8px 12px' }}>
      <div className="muted" style={{ fontSize: 12 }}>{label}</div>
      <div style={{ fontWeight: strong ? 800 : 700, color }}>{value}</div>
    </div>
  );
}
