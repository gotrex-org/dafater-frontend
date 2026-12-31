'use client';

import { matchesAr } from '@/lib/arabicSearch';
import { useState } from 'react';
import { EGP } from '@/lib/format';
import { SearchInput, MoneyInput } from '@/components/common';
import { useAuth } from '@/lib/auth';
import { useWindows } from '@/lib/windows';
import { useProducts, useCreateProduct, useUpdateProduct, useDeleteProduct, useMergeProducts } from '../hooks';
import { useDeleteWithRelated } from '@/lib/deleteWithRelated';
import { ProductMovements } from '../../inventory/components/ProductMovements';
import type { Product } from '../dtos';

function ProductRow({ product, canManage, selected, selectDisabled, onToggle }: {
  product: Product; canManage: boolean;
  // مربع الاختيار للدمج
  selected: boolean; selectDisabled: boolean; onToggle: () => void;
}) {
  // `open` هنا محجوز لتوسيع سطر التعديل — فنافذة الكارت اسمها openWin
  const { open: openWin } = useWindows();
  const update = useUpdateProduct();
  const del = useDeleteProduct();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(product.name);
  const [unit, setUnit] = useState(product.unit ?? '');
  const [service, setService] = useState(!!product.service);
  const [price, setPrice] = useState(product.price ? String(product.price) : '');
  const [purchasePrice, setPurchasePrice] = useState(product.purchasePrice ? String(product.purchasePrice) : '');
  const [salePrice, setSalePrice] = useState(product.salePrice ? String(product.salePrice) : '');
  const [msg, setMsg] = useState('');

  const save = () => {
    if (!name.trim()) return setMsg('اكتب الاسم');
    update.mutate(
      { id: product.id, dto: { name: name.trim(), unit: unit.trim() || undefined, service, price: Number(price) || 0, purchasePrice: Number(purchasePrice) || 0, salePrice: Number(salePrice) || 0 } },
      { onSuccess: () => { setMsg('تم الحفظ ✓'); setOpen(false); }, onError: (e: any) => setMsg(e.message) },
    );
  };

  // A product nothing points at just goes. One with history asks what to do with it first.
  const { start: startDelete, modal: deleteModal } = useDeleteWithRelated(del, {
    onError: (e) => setMsg(e.message),
  });

  const remove = () => {
    if (!confirm(`حذف ${product.name}؟`)) return;
    startDelete(product.id, product.name);
  };

  return (
    <div style={{ border: `1px solid ${selected ? 'var(--accent)' : 'var(--line)'}`, borderRadius: 10, padding: 12, marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {canManage && (
          <input
            type="checkbox"
            checked={selected}
            disabled={selectDisabled}
            onChange={onToggle}
            title={selectDisabled ? 'لا يُدمج بند خدمة مع صنف مخزني' : 'اختيار للدمج'}
            style={{ width: 18, height: 18, cursor: selectDisabled ? 'not-allowed' : 'pointer' }}
          />
        )}
        <span style={{ flex: 1, fontWeight: 700, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
          {product.name}
          {product.unit && <span className="muted" style={{ fontSize: 12, fontWeight: 400, marginInlineStart: 8 }}>({product.unit})</span>}
          {product.service && <span className="pill" style={{ marginInlineStart: 6 }}>خدمة</span>}
          {!!product.price && <span className="muted num" style={{ fontSize: 12, fontWeight: 400, marginInlineStart: 8 }}>تقييم يدوي: {EGP(product.price)}</span>}
          {!!product.purchasePrice && <span className="muted num" style={{ fontSize: 12, fontWeight: 400, marginInlineStart: 8 }}>شراء: {EGP(product.purchasePrice)}</span>}
          {!!product.salePrice && <span className="muted num" style={{ fontSize: 12, fontWeight: 400, marginInlineStart: 8 }}>بيع: {EGP(product.salePrice)}</span>}
        </span>
        {/* كارت الصنف من هنا كمان — شاشة المخزن بتستبعد بنود الخدمة، فده الطريق الوحيد
            ليها بعد ما تتعلّم «بند خدمة» */}
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => openWin({
            id: `product-card:${product.id}`,
            title: `كارت الصنف — ${product.name}`,
            closeOnOutside: true,
            render: (close) => <ProductMovements productId={product.id} name={product.name} onBack={close} backLabel="إغلاق" />,
          })}
        >كارت الصنف</button>
        {canManage && <button className="btn btn-ghost btn-sm" onClick={() => setOpen((o) => !o)}>{open ? 'إغلاق' : 'تعديل'}</button>}
        {canManage && <button className="btn btn-danger btn-sm" onClick={remove} disabled={del.isPending}>حذف</button>}
      </div>
      {open && (
        <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input placeholder="الاسم" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 130 }} />
          <input placeholder="الوحدة (اختياري)" value={unit} onChange={(e) => setUnit(e.target.value)} style={{ maxWidth: 140 }} />
          <MoneyInput value={price} onChange={setPrice} placeholder="تقييم يدوي (بدون شراء)" style={{ maxWidth: 140 }} />
          <MoneyInput value={purchasePrice} onChange={setPurchasePrice} placeholder="آخر سعر شراء" style={{ maxWidth: 140 }} />
          <MoneyInput value={salePrice} onChange={setSalePrice} placeholder="آخر سعر بيع" style={{ maxWidth: 140 }} />
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>
            <input type="checkbox" checked={service} onChange={(e) => setService(e.target.checked)} />
            بند خدمة (بدون مخزون)
          </label>
          <button className="btn btn-primary btn-sm" onClick={save} disabled={update.isPending}>حفظ</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>إلغاء</button>
          {msg && <span className="muted">{msg}</span>}
        </div>
      )}
      {!open && msg && <div className="muted" style={{ marginTop: 8, fontSize: 13 }}>{msg}</div>}
      {deleteModal}
    </div>
  );
}

/**
 * دمج أصناف: بتعلّم على الأصناف من مربع الاختيار جنب كل صنف، وبعدين من بينهم الاسم
 * اللي هيفضل. باقي الأصناف كل فواتير شرائها وبيعها ومرتجعاتها وحركات مخزنها وقوائم
 * أسعارها وأصناف التصفية بتنتقل للاسم ده، وبعدين بتتحذف. الرصيد مشتق، فالكميات
 * بتتجمع تلقائياً.
 */
function MergeBar({ picked, onToggle, onDone }: { picked: Product[]; onToggle: (id: string) => void; onDone: () => void }) {
  const merge = useMergeProducts();
  const [targetId, setTargetId] = useState('');
  const [err, setErr] = useState('');

  const target = picked.find((p) => p.id === targetId);
  const sources = picked.filter((p) => p.id !== targetId);

  const run = () => {
    setErr('');
    if (picked.length < 2) return setErr('اختر صنفين على الأقل');
    if (!target) return setErr('اختر الاسم الذي يبقى');
    const names = sources.map((p) => `«${p.name}»`).join('، ');
    if (!confirm(`دمج ${names} في «${target.name}»؟\nكل فواتير الشراء والبيع والكميات تنتقل إلى «${target.name}»، والأصناف الأخرى تُحذف. لا يمكن التراجع.`)) return;
    merge.mutate(
      { targetId: target.id, sourceIds: sources.map((p) => p.id) },
      { onSuccess: onDone, onError: (e: any) => setErr(e.message) },
    );
  };

  return (
    <div className="card" style={{ padding: 14, marginBottom: 12, position: 'sticky', top: 0, zIndex: 2, border: '1.5px solid var(--accent)' }}>
      <b>دمج {picked.length} صنف</b>
      <div className="muted" style={{ fontSize: 12.5, margin: '4px 0 8px' }}>
        اختر الاسم الذي يبقى. كل فواتير الشراء والبيع والمرتجعات وحركات المخزن وقوائم الأسعار وأصناف التصفية
        تنتقل لهذا الاسم وتتجمع كمياته، ثم تُحذف الأصناف الأخرى.
      </div>
      {picked.map((p) => (
        <label key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0', cursor: 'pointer' }}>
          <input type="radio" name="merge-target" checked={targetId === p.id} onChange={() => setTargetId(p.id)} />
          <span style={{ fontWeight: targetId === p.id ? 700 : 400 }}>{p.name}</span>
          {targetId === p.id && <span className="pill" style={{ fontSize: 'var(--f11)' }}>يبقى</span>}
          <button
            className="btn btn-ghost btn-sm"
            style={{ marginInlineStart: 'auto' }}
            onClick={(e) => { e.preventDefault(); if (p.id === targetId) setTargetId(''); onToggle(p.id); }}
          >×</button>
        </label>
      ))}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
        <button className="btn btn-primary btn-sm" onClick={run} disabled={merge.isPending || !target || !sources.length}>
          {merge.isPending ? '…' : 'دمج'}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={onDone}>إلغاء الاختيار</button>
        {picked.length < 2 && <span className="muted" style={{ fontSize: 12 }}>اختر صنفاً آخر على الأقل</span>}
        {err && <span className="err-text">{err}</span>}
      </div>
    </div>
  );
}

export function ProductsManager() {
  const { user, can } = useAuth();
  const [search, setSearch] = useState('');
  const { data, isLoading } = useProducts({ all: true });
  const createProduct = useCreateProduct();
  const [adding, setAdding] = useState(false);
  // الأصناف المعلّمة للدمج
  const [selected, setSelected] = useState<string[]>([]);
  const [pName, setPName] = useState('');
  const [pUnit, setPUnit] = useState('');
  const [pService, setPService] = useState(false);
  const [pPrice, setPPrice] = useState('');
  const [pPurchase, setPPurchase] = useState('');
  const [pSale, setPSale] = useState('');
  const [pErr, setPErr] = useState('');

  const canManage = !!user?.admin || can('settings');

  const addProduct = () => {
    if (!pName.trim()) { setPErr('اكتب الاسم'); return; }
    setPErr('');
    createProduct.mutate(
      { name: pName.trim(), unit: pUnit.trim() || undefined, service: pService, price: Number(pPrice) || 0, purchasePrice: Number(pPurchase) || 0, salePrice: Number(pSale) || 0 },
      { onSuccess: () => { setPName(''); setPUnit(''); setPService(false); setPPrice(''); setPPurchase(''); setPSale(''); setAdding(false); }, onError: (e: any) => setPErr(e.message) },
    );
  };

  const all: Product[] = data?.data ?? [];
  const filtered = all
    .filter((p) => matchesAr(p.name, search))
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const picked = selected.map((id) => all.find((p) => p.id === id)).filter((p): p is Product => !!p);
  // الخدمي مايتدمجش مع المخزني — أول صنف معلّم بيحدد النوع
  const kindOf = picked[0] ? !!picked[0].service : null;
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <>
      <div className="toolbar" style={{ marginBottom: 10 }}>
        <SearchInput value={search} onChange={setSearch} placeholder="بحث بالاسم…" />
        {!adding && canManage && (
          <button className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>+ صنف جديد</button>
        )}
        {canManage && all.length > 1 && !picked.length && (
          <span className="muted" style={{ fontSize: 12 }}>للدمج: علّم على الأصناف من المربع بجانب كل صنف</span>
        )}
      </div>

      {canManage && picked.length > 0 && <MergeBar picked={picked} onToggle={toggle} onDone={() => setSelected([])} />}

      {adding && (
        <div className="card" style={{ padding: 14, marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input autoFocus placeholder="اسم الصنف" value={pName} onChange={(e) => setPName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') addProduct(); if (e.key === 'Escape') setAdding(false); }}
            style={{ flex: 1, minWidth: 150 }} />
          <input placeholder="الوحدة (اختياري)" value={pUnit} onChange={(e) => setPUnit(e.target.value)} style={{ maxWidth: 150 }} />
          <MoneyInput value={pPrice} onChange={setPPrice} placeholder="تقييم يدوي (اختياري)" style={{ maxWidth: 150 }} />
          <MoneyInput value={pPurchase} onChange={setPPurchase} placeholder="سعر شراء (اختياري)" style={{ maxWidth: 150 }} />
          <MoneyInput value={pSale} onChange={setPSale} placeholder="سعر بيع (اختياري)" style={{ maxWidth: 150 }} />
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>
            <input type="checkbox" checked={pService} onChange={(e) => setPService(e.target.checked)} />
            بند خدمة (بدون مخزون)
          </label>
          <button className="btn btn-primary btn-sm" onClick={addProduct} disabled={createProduct.isPending}>حفظ</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { setAdding(false); setPName(''); setPErr(''); }}>إلغاء</button>
          {pErr && <span className="err-text">{pErr}</span>}
        </div>
      )}

      <div>
        {isLoading && <div className="empty">جاري التحميل…</div>}
        {!isLoading && filtered.length === 0 && <div className="empty">لا يوجد</div>}
        {!isLoading && filtered.length > 0 && <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{filtered.length} صنف</div>}
        {filtered.map((p) => (
          <ProductRow
            key={p.id}
            product={p}
            canManage={canManage}
            selected={selected.includes(p.id)}
            selectDisabled={kindOf !== null && !selected.includes(p.id) && !!p.service !== kindOf}
            onToggle={() => toggle(p.id)}
          />
        ))}
      </div>
    </>
  );
}
