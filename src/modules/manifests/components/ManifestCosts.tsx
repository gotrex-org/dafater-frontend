'use client';

import { useState } from 'react';
import { EGP, QTY } from '@/lib/format';
import { Field, MoneyInput } from '@/components/common';
import { useShiftPreview } from '../hooks';
import type { Manifest, ManifestCosts, ShiftMode } from '../dtos';

const DEFAULT_LOADING = '5000';

/**
 * تحميل وشفتنة العربية في كشفها. الشفتنة «تلقائي» تتبع بند الفاتورة (الحساب من الـ API، ويتحدّث لو
 * الفاتورة اتعدّلت)، وأي تعديل على العدد يخليها يدوي. كشف قديم لم يُختر له شيء لا يتغيّر.
 */
export function useManifestCosts({ manifest, invoiceId, dealId, load }: { manifest?: Manifest; invoiceId: string; dealId: string; load: number }) {
  const [loading, setLoading] = useState<boolean | null>(manifest?.loadingAmount == null ? null : manifest.loadingAmount > 0);
  const [loadingAmount, setLoadingAmount] = useState(manifest?.loadingAmount ? String(manifest.loadingAmount) : DEFAULT_LOADING);
  const [mode, setMode] = useState<ShiftMode | null>(manifest ? manifest.shiftMode ?? null : 'AUTO');
  const [cartons, setCartons] = useState(manifest?.shiftCartons ? String(manifest.shiftCartons) : '');
  // null = لم يُكتب، فيظهر آخر سعر
  const [price, setPrice] = useState<string | null>(manifest?.shiftPrice != null ? String(manifest.shiftPrice) : null);
  const [labor, setLabor] = useState<string | null>(manifest?.shiftLabor != null ? String(manifest.shiftLabor) : null);
  const { data: preview, isFetching, error } = useShiftPreview({ invoiceId, dealId, manifestId: manifest?.id, load });

  const count = mode === 'MANUAL' ? Number(cartons) || 0 : mode === 'AUTO' ? preview?.cartons ?? 0 : 0;
  const priceText = price ?? (preview ? String(preview.price) : '');
  const laborText = labor ?? (preview ? String(preview.labor) : '');

  const validate = (): string | null => {
    if (!manifest && loading === null) return 'اختر تحميل العربية: نعم أو لا';
    if (loading && !(Number(loadingAmount) > 0)) return 'اكتب مبلغ التحميل';
    if (mode === 'MANUAL' && !(count > 0)) return 'اكتب عدد كراتين الشفتنة';
    if (count > 0 && !(Number(priceText) > 0)) return 'اكتب سعر الكرتونة';
    return null;
  };
  const payload = (): ManifestCosts => ({
    ...(loading === null ? {} : { loadingAmount: loading ? Number(loadingAmount) : 0 }),
    ...(mode === null ? {} : {
      shiftMode: mode,
      ...(mode === 'MANUAL' ? { shiftCartons: count } : {}),
      ...(count > 0 ? { shiftPrice: Number(priceText) || 0, shiftLabor: Number(laborText) || 0 } : {}),
    }),
  });

  return {
    loading, setLoading, loadingAmount, setLoadingAmount, mode, setMode, cartons, setCartons,
    priceText, setPrice, laborText, setLabor, preview, isFetching, error, count, load, validate, payload,
    /** اختيار فاتورة على كشف قديم: الشفتنة تتبعها */
    followDoc: () => setMode((m) => m ?? 'AUTO'),
  };
}

function YesNo({ value, onChange }: { value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <button type="button" aria-pressed={value === true} className={`btn btn-sm ${value === true ? 'btn-primary' : 'btn-ghost'}`} onClick={() => onChange(true)}>نعم</button>
      <button type="button" aria-pressed={value === false} className={`btn btn-sm ${value === false ? 'btn-primary' : 'btn-ghost'}`} onClick={() => onChange(false)}>لا</button>
    </div>
  );
}

export function ManifestCostsFields({ c }: { c: ReturnType<typeof useManifestCosts> }) {
  const p = c.preview;
  const shifting = c.mode === null ? null : c.mode === 'NONE' ? false : c.mode === 'MANUAL' ? true : (c.isFetching && !p ? null : c.count > 0);
  const cartonsCost = c.count * (Number(c.priceText) || 0);
  const laborCost = c.count * (Number(c.laborText) || 0);
  const billed = p && p.total > 0 ? (p.qty ? (p.total / p.qty) * c.count : p.total) : 0;
  const profit = billed - cartonsCost - laborCost;
  const muted = { fontSize: 12.5, gridColumn: '1 / -1' } as const;

  const pickShifting = (yes: boolean) => {
    if (!yes) return c.setMode('NONE');
    if (p && p.cartons > 0) return c.setMode('AUTO');
    if (!c.cartons && c.load) c.setCartons(String(c.load));
    c.setMode('MANUAL');
  };

  return (
    <>
      <div className="form-sec">التحميل والشفتنة</div>
      <Field label="تحميل العربية"><YesNo value={c.loading} onChange={c.setLoading} /></Field>
      {c.loading && (
        <Field label="مبلغ التحميل (رصيد للعمالة)"><MoneyInput value={c.loadingAmount} onChange={c.setLoadingAmount} placeholder="0.00" /></Field>
      )}
      <Field label="شفتنة" full><YesNo value={shifting} onChange={pickShifting} /></Field>
      {c.error && <div className="err-text" style={muted}>تعذر تحميل شفتنة الفاتورة</div>}
      {shifting && (
        <>
          <Field label={c.mode === 'AUTO' ? 'عدد الكراتين (من الفاتورة)' : 'عدد الكراتين'}>
            <MoneyInput
              value={c.mode === 'AUTO' ? String(c.count || '') : c.cartons}
              onChange={(v) => { c.setCartons(v); c.setMode('MANUAL'); }}
              placeholder="0"
            />
          </Field>
          <Field label="سعر الكرتونة"><MoneyInput value={c.priceText} onChange={c.setPrice} placeholder="0.00" /></Field>
          <Field label="عمالة الكرتونة"><MoneyInput value={c.laborText} onChange={c.setLabor} placeholder="0.00" /></Field>
          {c.mode === 'MANUAL' && p && p.cartons > 0 && p.cartons !== c.count && (
            <div className="muted" style={muted}>
              العدد في الفاتورة {QTY(p.cartons)} كرتونة.{' '}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => c.setMode('AUTO')}>استخدام عدد الفاتورة</button>
            </div>
          )}
          {c.count > 0 && (
            <div style={{ ...muted, display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              <span>من رصيد الكراتين: <b className="num">{EGP(cartonsCost)}</b></span>
              <span>للعمالة: <b className="num">{EGP(laborCost)}</b></span>
              {billed > 0
                ? <><span>على العميل: <b className="num">{EGP(billed)}</b></span><span className={profit >= 0 ? 'cre' : 'deb'}>{profit >= 0 ? 'مكسب' : 'خسارة'} الشفتنة: <b className="num">{EGP(Math.abs(profit))}</b></span></>
                : <span className="deb" style={{ fontWeight: 600 }}>الشفتنة غير محسوبة على العميل في الفاتورة</span>}
            </div>
          )}
        </>
      )}
    </>
  );
}
