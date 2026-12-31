'use client';

import { useEffect, useRef } from 'react';
import { money } from '@/lib/format';
import type { DetailRow } from '@/components/common';

/** خزنة في ملخص التحويل: الرصيد قبل وبعد. before فارغ = الرصيد غير ظاهر لهذا المستخدم. */
export interface TransferLeg { name: string; out: boolean; before?: number; amount: number; currency?: 'EGP' | 'USD' }

function LegCard({ leg }: { leg: TransferLeg }) {
  const after = leg.before === undefined ? undefined : leg.before + (leg.out ? -leg.amount : leg.amount);
  const show = (n: number | undefined) => (n === undefined ? 'غير متاح لك' : money(n, leg.currency));
  return (
    <div className="transfer-leg">
      <div className="transfer-leg-h">{leg.out ? 'من' : 'إلى'} <b>{leg.name}</b></div>
      <div><span>الرصيد قبل</span><b className="num">{show(leg.before)}</b></div>
      <div className={leg.out ? 'deb' : 'cre'}><span>{leg.out ? 'المخصوم' : 'المضاف'}</span><b className="num">{leg.out ? '−' : '+'} {money(leg.amount, leg.currency)}</b></div>
      <div className="transfer-leg-end"><span>الرصيد بعد</span><b className={`num${after !== undefined && after < 0 ? ' deb' : ''}`}>{show(after)}</b></div>
    </div>
  );
}

/** ملخص الحركة قبل تسجيلها: «تم» يسجل، و«تعديل» و× والضغط خارجه يرجع للخانات كما هي بدون تسجيل. */
export function CashReviewModal({ title, amount, rows, legs, error, saving, onConfirm, onEdit }: {
  title: string; amount: string; rows: DetailRow[]; legs?: TransferLeg[]; error?: string; saving: boolean; onConfirm: () => void; onEdit: () => void;
}) {
  // التركيز على النافذة وليس على «تم»، حتى لا تسجل ضغطة Enter مستمرة الحركة بدون مراجعة
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  // تحديد نص ينتهي خارج الملخص لا يقفله، ولا الضغطة الثانية من ضغط مزدوج على «تسجيل»
  const pressedOutside = useRef(false);
  return (
    <div
      className="modal-overlay"
      onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (!saving && e.detail < 2 && pressedOutside.current && e.target === e.currentTarget) onEdit(); }}
    >
      <div
        ref={box} className="modal cash-review" role="dialog" aria-modal="true" aria-label="مراجعة الحركة" tabIndex={-1}
        onKeyDown={(e) => { if (e.key === 'Escape' && !saving) onEdit(); }}
      >
        <div className="modal-head"><b>مراجعة الحركة قبل التسجيل</b><button type="button" className="btn btn-ghost btn-sm" aria-label="إغلاق" title="إغلاق بدون تسجيل" disabled={saving} onClick={onEdit}>×</button></div>
        <div className="modal-body modal-scroll">
          <div className="cash-review-total"><span>{title}</span><b>{amount}</b></div>
          {legs && <div className="transfer-legs">{legs.map((l) => <LegCard key={l.out ? 'out' : 'in'} leg={l} />)}</div>}
          {rows.map((r) => (
            <div key={r.label} className="mf-info">
              <span className="mf-info-l">{r.label}</span>
              <span className="mf-info-v">{r.value}</span>
            </div>
          ))}
        </div>
        {error && <div className="err-text" style={{ padding: '0 16px' }}>{error}</div>}
        <div className="cash-review-actions">
          <button type="button" className="btn btn-primary" disabled={saving} onClick={onConfirm}>{saving ? 'جاري التسجيل…' : 'تم'}</button>
          <button type="button" className="btn btn-ghost" disabled={saving} onClick={onEdit}>تعديل</button>
        </div>
      </div>
    </div>
  );
}
