'use client';

import { useEffect, useRef } from 'react';
import type { DetailRow } from '@/components/common';

/** ملخص الحركة قبل تسجيلها: «تم» يسجل، و«تعديل» يرجع للخانات كما هي. */
export function CashReviewModal({ title, amount, rows, error, saving, onConfirm, onEdit }: {
  title: string; amount: string; rows: DetailRow[]; error?: string; saving: boolean; onConfirm: () => void; onEdit: () => void;
}) {
  // التركيز على النافذة وليس على «تم»، حتى لا تسجل ضغطة Enter مستمرة الحركة بدون مراجعة
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div className="modal-overlay">
      <div
        ref={box} className="modal cash-review" role="dialog" aria-modal="true" aria-label="مراجعة الحركة" tabIndex={-1}
        onKeyDown={(e) => { if (e.key === 'Escape' && !saving) onEdit(); }}
      >
        <div className="modal-head"><b>مراجعة الحركة قبل التسجيل</b></div>
        <div className="modal-body modal-scroll">
          <div className="cash-review-total"><span>{title}</span><b>{amount}</b></div>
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
