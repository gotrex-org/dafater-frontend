'use client';

import { useState } from 'react';
import { QTY, fmtDate, todayISO } from '@/lib/format';
import { Field, Combobox, DataTable, withAdded, type Column } from '@/components/common';
import { NewProductModal } from '../../products/components/NewProductModal';
import { useAuth } from '@/lib/auth';
import { normalizeAr } from '@/lib/arabicSearch';
import { useWarehouseStock } from '../../warehouses/hooks';
import { useAdjustments, useCreateAdjustment, useDeleteAdjustment } from '../hooks';
import type { Adjustment } from '../dtos';
import type { StockRow } from '../../warehouses/dtos';
import type { Product } from '../../products/dtos';

export function StockAdjustment({ warehouseId }: { warehouseId: string }) {
  const { user } = useAuth();
  const { data: stockRows = [] } = useWarehouseStock(warehouseId);
  const { data: adjData, isLoading } = useAdjustments(warehouseId);
  const createAdj = useCreateAdjustment();
  const deleteAdj = useDeleteAdjustment();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [listErr, setListErr] = useState('');
  const [adjSearch, setAdjSearch] = useState('');

  const [productId, setProductId] = useState('');
  const [mode, setMode] = useState<'actual' | 'delta'>('actual');
  const [actualQty, setActualQty] = useState('');
  const [deltaQty, setDeltaQty] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [newProduct, setNewProduct] = useState<Product | null>(null);
  const [creatingProduct, setCreatingProduct] = useState<string | null>(null);

  const selectedRow = stockRows.find((r) => r.productId === productId);
  const currentQty = selectedRow?.qty ?? 0;

  const computedDelta = mode === 'actual'
    ? (actualQty !== '' ? Number(actualQty) - currentQty : null)
    : (deltaQty !== '' ? Number(deltaQty) : null);

  const reset = () => {
    setProductId(''); setActualQty(''); setDeltaQty(''); setNote(''); setErr('');
  };

  const save = () => {
    setErr('');
    if (!productId) return setErr('اختر الصنف');
    if (computedDelta === null || isNaN(computedDelta)) return setErr('اكتب الكمية');
    if (computedDelta === 0) return setErr('لا يوجد فرق في الكمية');
    createAdj.mutate(
      { date, warehouseId, productId, qty: computedDelta, note: note.trim() || undefined },
      { onSuccess: reset, onError: (e: any) => setErr(e.message) },
    );
  };

  const allAdjustments = adjData?.data ?? [];
  // فلتر السجل: بالصنف أو البيان أو التاريخ — السجل بيعرض كل التسويات من غير صفحات.
  const qn = normalizeAr(adjSearch.trim());
  const adjustments = qn
    ? allAdjustments.filter((r) => normalizeAr([r.product.name, r.note ?? '', fmtDate(r.date), r.date.slice(0, 10)].join(' ')).includes(qn))
    : allAdjustments;
  const isTransfer = (r: Adjustment) => /^تحويل (من|إلى) /.test(r.note ?? '');

  const removeAdj = (r: Adjustment) => {
    const msg = isTransfer(r)
      ? `حذف التحويل؟ سيتم حذفه من المخزنين معاً (${r.product.name} ${QTY(Math.abs(r.qty))}).`
      : `حذف تسوية ${r.product.name} (${r.qty > 0 ? '+' : ''}${QTY(r.qty)})؟`;
    if (!window.confirm(msg)) return;
    setListErr('');
    setDeletingId(r.id);
    deleteAdj.mutate(r.id, {
      onError: (e: any) => setListErr(e?.message || 'تعذّر حذف التسوية'),
      onSettled: () => setDeletingId(null),
    });
  };

  const cols: Column<Adjustment>[] = [
    { header: 'التاريخ', cell: (r) => fmtDate(r.date), className: 'muted' },
    { header: 'الصنف', cell: (r) => r.product.name },
    {
      header: 'الكمية',
      cell: (r) => (
        <span className={r.qty > 0 ? 'cre' : 'deb'}>
          {r.qty > 0 ? '+' : ''}{QTY(r.qty)}
        </span>
      ),
      className: 'num',
    },
    { header: 'البيان', cell: (r) => r.note || '—', className: 'muted' },
    {
      header: '',
      cell: (r) => user?.admin ? (
        <button
          className="btn btn-danger btn-sm"
          style={{ fontSize: 'var(--f11)', padding: '2px 8px' }}
          disabled={deletingId === r.id}
          onClick={(e) => { e.stopPropagation(); removeAdj(r); }}
        >{deletingId === r.id ? '...' : 'حذف'}</button>
      ) : null,
    },
  ];

  // Options are what this warehouse actually holds, not the whole catalog — a product
  // added from here simply starts at zero, which is exactly the "found goods that aren't
  // on the system" case a stocktake runs into.
  const productOptions = withAdded(
    stockRows.map((r) => ({ id: r.productId, name: r.name })),
    newProduct && { id: newProduct.id, name: newProduct.name },
  );

  return (
    <div>
      {/* Form */}
      <div className="card" style={{ padding: 18, marginBottom: 16 }}>
        <b style={{ fontSize: 14, display: 'block', marginBottom: 12 }}>تسوية جديدة</b>

        <div className="toolbar" style={{ marginBottom: 12 }}>
          <button
            className={`btn btn-sm ${mode === 'actual' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setMode('actual')}
          >كمية فعلية</button>
          <button
            className={`btn btn-sm ${mode === 'delta' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setMode('delta')}
          >تعديل مباشر (+/-)</button>
        </div>

        <div className="form-grid">
          <Field label="التاريخ">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="الصنف">
            <Combobox
              options={productOptions}
              value={productId}
              onChange={(v) => { setProductId(v); setActualQty(''); setDeltaQty(''); }}
              placeholder="اختر الصنف…"
            />
          </Field>

          {productId && (
            <Field label="الرصيد الحالي">
              <div style={{ padding: '10px 12px', background: 'var(--surface)', borderRadius: 8, fontSize: 14, fontWeight: 700 }}>
                {QTY(currentQty)} {selectedRow?.unit || ''}
              </div>
            </Field>
          )}

          {mode === 'actual' ? (
            <Field label="الكمية الفعلية (جرد)">
              <input
                type="number"
                value={actualQty}
                onChange={(e) => setActualQty(e.target.value)}
                placeholder="0"
                min="0"
              />
            </Field>
          ) : (
            <Field label="التعديل (+ زيادة / - نقص)">
              <input
                type="number"
                value={deltaQty}
                onChange={(e) => setDeltaQty(e.target.value)}
                placeholder="مثال: 5 أو -3"
              />
            </Field>
          )}

          {computedDelta !== null && computedDelta !== 0 && (
            <Field label="الفرق">
              <div style={{
                padding: '10px 12px', borderRadius: 8, fontSize: 14, fontWeight: 700,
                background: computedDelta > 0 ? 'var(--credit-bg)' : 'var(--debit-bg)',
                color: computedDelta > 0 ? 'var(--credit)' : 'var(--debit)',
              }}>
                {computedDelta > 0 ? '+' : ''}{QTY(computedDelta)}
              </div>
            </Field>
          )}

          <Field label="البيان" full>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="سبب التسوية (اختياري)…" />
          </Field>
        </div>

        {err && <div className="err-text" style={{ marginTop: 8 }}>{err}</div>}
        <div className="toolbar" style={{ marginTop: 12 }}>
          <button className="btn btn-primary btn-sm" onClick={save} disabled={createAdj.isPending}>
            {createAdj.isPending ? '...' : 'تسجيل التسوية'}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={reset}>مسح</button>
        </div>
        {creatingProduct !== null && (
          <NewProductModal
            initialName={creatingProduct}
            onCreated={(p) => { setNewProduct(p); setProductId(p.id); setActualQty(''); setDeltaQty(''); setCreatingProduct(null); }}
            onClose={() => setCreatingProduct(null)}
          />
        )}
      </div>

      {/* History */}
      <div style={{ marginTop: 16 }}>
        <div className="toolbar" style={{ marginBottom: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>سجل التسويات</div>
          <div style={{ flex: 1 }} />
          <input
            value={adjSearch}
            onChange={(e) => setAdjSearch(e.target.value)}
            placeholder="فلتر: صنف، بيان، تاريخ…"
            style={{ minWidth: 200, padding: '6px 10px', border: '1.5px solid var(--line)', borderRadius: 10, fontSize: 13 }}
          />
          <span className="muted" style={{ fontSize: 12, fontWeight: 700 }}>
            {qn ? `${adjustments.length} من ${allAdjustments.length}` : `${allAdjustments.length} تسوية`}
          </span>
        </div>
        {listErr && <div className="err-text" style={{ marginBottom: 8 }}>{listErr}</div>}
        <DataTable
          columns={cols}
          rows={adjustments}
          rowKey={(r) => r.id}
          loading={isLoading}
          emptyText="لا توجد تسويات لهذا المخزن"
        />
      </div>
    </div>
  );
}
