'use client';

import { Fragment, useMemo, useRef, useState } from 'react';
import { EGP, USD, fmtDate, todayISO } from '@/lib/format';
import { downloadElementAsPdf } from '@/lib/pdf';
import { normalizeAr } from '@/lib/arabicSearch';
import { Spinner, SearchInput } from '@/components/common';
import { useAccountBalances } from '../../reports/hooks';
import type { BalanceAccount } from '../../reports/api';

const ROLE_LABEL: Record<string, string> = { CLIENT: 'عميل', SUPPLIER: 'مورد', AGENT: 'صاحب عمولة', PERSON: 'عهدة', CLEARANCE: 'تخليص', PARTNER: 'تصفية', CONTRACTOR: 'مقاول نقل', LOADING: 'العمالة', CARTONS: 'رصيد الكراتين' };
const roleText = (a: BalanceAccount) => a.roles.map((r) => ROLE_LABEL[r] ?? r).join(' / ');
const live = (n: number | null | undefined) => Math.abs(n ?? 0) >= 0.005;

// أرصدة الحسابات في تاريخ: الأطراف (عليه/له)، والنقدية في الخزن وعند وكلاء الدولار،
// وقيمة المخزون. كله بالجنيه — الدولار بقيمته من دورة الدولار أو بسعر الوكيل في التاريخ.
// الفرق بين العمودين = صافي المركز (ما لنا − ما علينا).
export function TrialBalance({ onOpenParty }: { onOpenParty: (uid: string) => void }) {
  const [asOf, setAsOf] = useState(todayISO());
  const { data, isLoading, isFetching } = useAccountBalances(asOf || undefined);
  const [search, setSearch] = useState('');
  const [showZeros, setShowZeros] = useState(false);
  const [custodyOpen, setCustodyOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  const q = normalizeAr(search.trim());
  const matches = (s: string) => !q || normalizeAr(s).includes(q);

  const accounts = useMemo(() => {
    const list = data?.accounts ?? [];
    return list
      .filter((a) => showZeros || live(a.balance) || (a.holders?.length ?? 0) > 0)
      // البحث بيلاقي صاحب العهدة جوّه سطر «العهدة» كمان.
      .filter((a) => matches(a.name) || (a.holders ?? []).some((h) => matches(h.name)))
      .sort((a, b) => Math.abs(b.egp ?? 0) - Math.abs(a.egp ?? 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, showZeros, q]);

  const treasuries = (data?.treasuries ?? []).filter((t) => matches(t.name));
  const agents = (data?.agents ?? []).filter((a) => matches(a.name));
  const warehouses = (data?.inventory.warehouses ?? []).filter((w) => matches(w.name));

  // الإجماليات بالجنيه. الحساب بالدولار من غير سعر صرف خارجها، وبيظهر تنبيه بيه.
  const totals = useMemo(() => {
    let debit = 0, credit = 0;
    const side = (egp: number | null) => { if (egp == null) return; if (egp > 0) debit += egp; else credit += -egp; };
    const acc = { debit: 0, credit: 0 };
    for (const a of accounts) side(a.egp);
    acc.debit = debit; acc.credit = credit;
    for (const t of treasuries) side(t.egp);
    for (const a of agents) side(a.balance);
    for (const w of warehouses) side(w.value);
    return { accDebit: acc.debit, accCredit: acc.credit, debit, credit };
  }, [accounts, treasuries, agents, warehouses]);

  const unconverted = [
    ...accounts.filter((a) => a.egp == null).map((a) => `${a.name} (${USD(Math.abs(a.balance))})`),
    ...accounts.filter((a) => a.unconvertedHolders).flatMap((a) => (a.holders ?? []).filter((h) => h.egp == null).map((h) => `${h.name} (${USD(Math.abs(h.balance))})`)),
    ...treasuries.filter((t) => t.egp == null).map((t) => `خزنة ${t.name} (${USD(Math.abs(t.balance))})`),
  ];
  const approx = accounts.some((a) => a.unpricedUsd > 1e-9);
  const filtered = !!q;
  const net = totals.debit - totals.credit;

  if (isLoading || !data) return <Spinner />;

  // مبلغ الحساب في عموده: الجنيه، وجنبه الدولار بين قوسين لحساب الدولار.
  const cell = (egp: number | null, usd: number | null, side: 'deb' | 'cre') => {
    const v = egp ?? usd ?? 0;
    if (side === 'deb' ? !(v > 0.005) : !(v < -0.005)) return '';
    if (egp == null) return <span style={{ color: 'var(--debit)' }}>{USD(Math.abs(usd ?? 0))} — بدون سعر صرف</span>;
    return <>{EGP(Math.abs(egp))}{usd != null && <span className="muted"> ({USD(Math.abs(usd))})</span>}</>;
  };
  const section = (title: string) => (
    <tr><td colSpan={4} style={{ fontWeight: 800, background: 'var(--surface)', paddingTop: 10 }}>{title}</td></tr>
  );

  return (
    <>
      <div className="toolbar no-print">
        <span style={{ fontSize: 13 }}>الأرصدة في</span>
        <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} style={{ padding: '8px 10px', border: '1.5px solid var(--line)', borderRadius: 10 }} />
        {asOf !== todayISO() && <button className="btn btn-ghost btn-sm" onClick={() => setAsOf(todayISO())}>اليوم</button>}
        <SearchInput value={search} onChange={setSearch} placeholder="بحث بالاسم…" />
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          <input type="checkbox" checked={showZeros} onChange={(e) => setShowZeros(e.target.checked)} />
          إظهار الأرصدة الصفرية
        </label>
        {isFetching && <span className="muted" style={{ fontSize: 12 }}>جارٍ التحديث…</span>}
        <div style={{ flex: 1 }} />
        <button className="btn btn-ghost btn-sm sp" onClick={() => sheetRef.current && downloadElementAsPdf(sheetRef.current, `أرصدة-الحسابات-${asOf}`)}>⬇ تحميل PDF</button>
        <button className="btn btn-primary btn-sm" onClick={() => window.print()}>🖨 طباعة</button>
      </div>

      <div ref={sheetRef} className="card print-sheet ledger-sheet">
        <div className="mf-logo">أبو شامة</div>
        <div className="mf-head">
          <h2>أرصدة الحسابات</h2>
          <div className="mf-meta">
            <span>الأرصدة في: <b>{fmtDate(asOf || todayISO())}</b></span>
            <span>عدد الحسابات: <b>{accounts.length}</b></span>
            {filtered && <span style={{ color: 'var(--debit)' }}>مفلتر: «{search.trim()}»</span>}
          </div>
        </div>

        <div className="tbl-wrap mf-grow">
          <table>
            <thead>
              <tr>
                <th>الحساب</th>
                <th style={{ width: 110 }}>النوع</th>
                <th style={{ width: 190 }}>مدين — لنا (بالجنيه)</th>
                <th style={{ width: 190 }}>دائن — علينا (بالجنيه)</th>
              </tr>
            </thead>
            <tbody>
              {section('العملاء والموردين وباقي الحسابات')}
              {accounts.map((a) => {
                const isCustody = a.id === '__custody__';
                const usd = a.currency === 'USD' ? a.balance : null;
                const holders = (a.holders ?? []).filter((h) => !q || matches(h.name) || matches(a.name));
                const open = isCustody && (custodyOpen || (!!q && !matches(a.name)));
                return (
                  <Fragment key={a.id}>
                    <tr
                      onClick={() => (isCustody ? setCustodyOpen((o) => !o) : onOpenParty(a.id))}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <b>{isCustody ? `${open ? '▾' : '▸'} ${a.name}` : a.name}</b>
                        {isCustody && <span className="pill" style={{ marginInlineStart: 6, opacity: 0.75, fontSize: 'var(--f10)' }}>{holders.length} صاحب عهدة</span>}
                        {a.currency === 'USD' && <span className="pill" style={{ marginInlineStart: 6 }}>دولار{a.rate > 0 ? ` @ ${EGP(a.rate)}` : ''}</span>}
                        {a.archived && <span className="pill" style={{ marginInlineStart: 6, fontSize: 'var(--f10)', color: 'var(--debit)' }}>مؤرشف</span>}
                        {a.unpricedUsd > 1e-9 && <span className="pill" style={{ marginInlineStart: 6, fontSize: 'var(--f10)' }} title="جزء لم تقابله دفعة دولار من الوكيل، مقيّم بآخر سعر">≈ فيه غير مسعّر</span>}
                      </td>
                      <td className="muted">{roleText(a)}</td>
                      <td className="num deb">{cell(a.egp, usd, 'deb')}</td>
                      <td className="num cre">{cell(a.egp, usd, 'cre')}</td>
                    </tr>
                    {open && holders.map((h) => (
                      <tr key={h.id} onClick={() => onOpenParty(h.id)} style={{ cursor: 'pointer', background: '#f7f1e3' }}>
                        <td style={{ paddingInlineStart: 28 }}>{h.name}</td>
                        <td className="muted">عهدة</td>
                        <td className="num deb">{cell(h.egp, h.egp == null ? h.balance : null, 'deb')}</td>
                        <td className="num cre">{cell(h.egp, h.egp == null ? h.balance : null, 'cre')}</td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
              {accounts.length === 0 && <tr><td colSpan={4} className="empty">لا توجد أرصدة</td></tr>}
              <tr className="mf-total">
                <td colSpan={2}><b>إجمالي الحسابات{filtered ? ' (الظاهر فقط)' : ''}</b></td>
                <td className="num deb"><b>{EGP(totals.accDebit)}</b></td>
                <td className="num cre"><b>{EGP(totals.accCredit)}</b></td>
              </tr>

              {(treasuries.length > 0 || agents.length > 0) && section('النقدية')}
              {treasuries.map((t) => (
                <tr key={t.id}>
                  <td>
                    <b>{t.name}</b>
                    {t.currency === 'USD' && <span className="pill" style={{ marginInlineStart: 6 }}>دولار{t.rate > 0 ? ` @ ${EGP(t.rate)}` : ''}</span>}
                  </td>
                  <td className="muted">خزنة</td>
                  <td className="num deb">{cell(t.egp, t.currency === 'USD' ? t.balance : null, 'deb')}</td>
                  <td className="num cre">{cell(t.egp, t.currency === 'USD' ? t.balance : null, 'cre')}</td>
                </tr>
              ))}
              {agents.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.name}</b></td>
                  <td className="muted">وكيل دولار</td>
                  <td className="num deb">{cell(a.balance, null, 'deb')}</td>
                  <td className="num cre">{cell(a.balance, null, 'cre')}</td>
                </tr>
              ))}

              {warehouses.length > 0 && section('المخزون (بمتوسط سعر الشراء)')}
              {warehouses.map((w) => (
                <tr key={w.id}>
                  <td>
                    <b>{w.name}</b>
                    {w.negativeItems > 0 && (
                      <span className="pill" style={{ marginInlineStart: 6, fontSize: 'var(--f10)', color: 'var(--debit)' }} title="بيع قبل الشراء — يُحسب عند تسجيل الشراء">
                        {w.negativeItems} صنف رصيده سالب خارج القيمة
                      </span>
                    )}
                  </td>
                  <td className="muted">مخزن</td>
                  <td className="num deb">{cell(w.value, null, 'deb')}</td>
                  <td className="num cre">{cell(w.value, null, 'cre')}</td>
                </tr>
              ))}

              <tr className="mf-total">
                <td colSpan={2}><b>الإجمالي بالجنيه{filtered ? ' (الظاهر فقط)' : ''}</b></td>
                <td className="num deb"><b>{EGP(totals.debit)}</b></td>
                <td className="num cre"><b>{EGP(totals.credit)}</b></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="num" style={{ marginTop: 8, textAlign: 'left', fontSize: 15, fontWeight: 700 }}>
          صافي المركز: {EGP(Math.abs(net))} ج.م {net >= 0 ? 'لنا' : 'علينا'}
        </div>
        <div className="muted" style={{ marginTop: 4, fontSize: 12.5 }}>
          صافي المركز = الحسابات المدينة + النقدية + المخزون − الحسابات الدائنة.
        </div>
        {unconverted.length > 0 && (
          <div style={{ marginTop: 6, fontSize: 12.5, color: 'var(--debit)' }}>
            خارج الإجمالي لعدم وجود سعر صرف حتى هذا التاريخ: {unconverted.join(' · ')}
          </div>
        )}
        {approx && (
          <div style={{ marginTop: 4, fontSize: 12.5, color: 'var(--debit)' }}>
            ≈ بعض حسابات الدولار فيها جزء غير مسعّر، وقيمته تقريبية بآخر سعر صرف.
          </div>
        )}
      </div>
    </>
  );
}
