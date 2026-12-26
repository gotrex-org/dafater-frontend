'use client';

import { useEffect, useRef, useState } from 'react';
import { todayISO, fmtDate } from '@/lib/format';
import { useNavigationGuard } from '@/lib/useNavigationGuard';
import { fieldNavKeyDown } from '@/lib/field-nav';
import { PageTitle, Field, Combobox, MoneyInput, PlateInput, parsePlate, buildPlate } from '@/components/common';
import { VEHICLE_SOURCE_LABEL, type VehicleSource } from '../dtos';
import { ProductCombobox } from '../../products/components/ProductCombobox';
import { PartyCombobox } from '../../invoices/components/PartyCombobox';
import { useAllProducts } from '../../products/hooks';
import { useAllParties } from '../../parties/hooks';
import { useInvoices } from '../../invoices/hooks';
import { useDeals } from '../../deals/hooks';
import { useAddLoading, useCreateManifest, useUpdateManifest } from '../hooks';
import { manifestsApi } from '../api';
import { invoicesApi } from '../../invoices/api';
import { dealsApi } from '../../deals/api';
import { DriverTripEditor } from '../../driver-trips/components/DriverTripEditor';
import { DriverCombo } from '../../drivers/components/DriverCombo';
import { useAddClearanceExpense, useClearanceAgents } from '../../clearance/hooks';
import { useAuth } from '@/lib/auth';
import type { Manifest, ManifestItem } from '../dtos';
import type { Party } from '../../parties/dtos';
import type { DriverTrip } from '../../driver-trips/dtos';

const blankItem = (): ManifestItem => ({ name: '', qty: 0 });
const SAVED_CLIENT = '__saved_client__';


interface Props {
  onClose: () => void;
  onCreated: (m: Manifest) => void;
  /** prefill (e.g. when starting a manifest from a just-saved invoice) */
  // invoiceId بيربط العربية بالفاتورة — من غيره العربية بتفضل كشف مستقل وماتظهرش
  // كتاب في الفاتورة (شوف ManifestTabs).
  // dealId نفس الفكرة لعملية بيع خارجي — الكشف بيتربط بواحد منهم بس.
  initial?: { clientName?: string; items?: ManifestItem[]; note?: string; invoiceId?: string; dealId?: string };
  /** when editing an existing manifest */
  manifest?: Manifest;
}

export function ManifestEditor({ onClose, onCreated, initial, manifest }: Props) {
  const isEdit = !!manifest;
  const createManifest = useCreateManifest();
  const updateManifest = useUpdateManifest();
  const { data: products } = useAllProducts();
  const { data: parties } = useAllParties('CLIENT');

  const vehParsed = parsePlate(manifest?.vehicleNo);
  const trlParsed = parsePlate(manifest?.trailerNo);

  const [no, setNo] = useState(manifest?.no ?? '');
  const [date, setDate] = useState(manifest?.date?.slice(0, 10) ?? todayISO());
  const [clientName, setClientName] = useState(manifest?.clientName ?? initial?.clientName ?? '');
  // الفاتورة المرتبطة — منها بتظهر العربية كتاب جوّه الفاتورة.
  // المستند المربوط: فاتورة أو عملية بيع خارجي، بقيمة واحدة في الاختيار ('inv:uid' / 'deal:uid').
  const [link, setLink] = useState(() => {
    const inv = manifest?.invoice?.id ?? initial?.invoiceId;
    const deal = manifest?.deal?.id ?? initial?.dealId;
    return inv ? `inv:${inv}` : deal ? `deal:${deal}` : '';
  });
  const invoiceId = link.startsWith('inv:') ? link.slice(4) : '';
  const dealId = link.startsWith('deal:') ? link.slice(5) : '';
  // فواتير العميل المختار عشان قايمة الاختيار. البحث بيدوّر على اسم الطرف كمان.
  const { data: invoicesPage, isLoading: loadingInvoices } = useInvoices(
    clientName.trim() ? { search: clientName.trim(), pageSize: 200 } : {},
  );
  const clientInvoices = (invoicesPage?.data ?? []).filter((inv) => inv.party?.name === clientName.trim());
  const { data: dealsPage, isLoading: loadingDeals } = useDeals(
    clientName.trim() ? { search: clientName.trim(), pageSize: 200 } : {},
  );
  const clientDeals = (dealsPage?.data ?? []).filter((d) => d.client?.name === clientName.trim());

  // Auto-fill manifest number when clientName is set/changed (create mode only)
  useEffect(() => {
    if (!clientName.trim() || isEdit) return;
    manifestsApi.nextNo(clientName.trim()).then(({ no: n }) => setNo(n)).catch(() => {});
  }, [clientName, isEdit]);
  // partyId is only used to drive the combobox selection; clientName is the stored value.
  // الاختيار المعروض مشتق من clientName مش محسوب مرة واحدة عند الفتح — قبل كده لو قايمة
  // العملاء لسه ما حملتش، اسم العميل كان بيظهر فاضي في التعديل. واسم مش في القايمة
  // (عميل مؤرشف أو اسم قديم) بيظهر كما هو بدل حقل فاضي.
  const [partyId, setPartyId] = useState('');
  const matchedClient = parties?.data.find((p) => p.name === clientName);
  const savedClientOnly = !!parties && !partyId && !matchedClient && !!clientName;
  const clientOptions = savedClientOnly
    ? [...parties!.data, { id: SAVED_CLIENT, name: clientName } as Party]
    : parties?.data ?? [];
  const clientValue = partyId || matchedClient?.id || (savedClientOnly ? SAVED_CLIENT : '');
  const [driverName, setDriverName] = useState(manifest?.driverName ?? '');
  const [driverNID, setDriverNID] = useState(manifest?.driverNID ?? '');
  const [driverPhone, setDriverPhone] = useState(manifest?.driverPhone ?? '');
  const [vehL, setVehL] = useState(vehParsed.letters);
  const [vehNumbers, setVehNumbers] = useState(vehParsed.numbers);
  // مسمّى العربية (عربية الزيتون / عربية ديدي) — بيتخزّن على الكشف والرحلة،
  // وبيظهر في بيان «عطلة عربية» على كشف حساب العميل
  const [vehicleLabel, setVehicleLabel] = useState(manifest?.vehicleLabel ?? '');
  const [trlL, setTrlL] = useState(trlParsed.letters);
  const [trlNumbers, setTrlNumbers] = useState(trlParsed.numbers);
  const [note, setNote] = useState(manifest?.note ?? initial?.note ?? '');
  const [items, setItems] = useState<ManifestItem[]>(
    manifest?.items.length
      ? manifest.items.map((it) => ({ name: it.name, qty: it.qty }))
      : initial?.items?.length
        ? initial.items.map((it) => ({ name: it.name, qty: it.qty }))
        : [blankItem()],
  );
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<Manifest | null>(null);
  const [makeDriverTrip, setMakeDriverTrip] = useState(false);
  // بعد حفظ كشف جديد: رسالة «إضافة تحميل؟» قبل سؤال كشف السائقين.
  const [loadingAsked, setLoadingAsked] = useState(false);
  // مصدر العربية: من عندنا (وساعتها السلسلة بتكمل — كشف سائق وتخليص وجمارك)
  // ولا مكتب شحن تابع للعميل (اسم المكتب بس).
  const [vehicleSource, setVehicleSource] = useState<VehicleSource>(manifest?.vehicleSource ?? 'OURS');
  const [shippingOffice, setShippingOffice] = useState(manifest?.shippingOffice ?? '');
  const isOurs = vehicleSource === 'OURS';
  // الجمرك والتخليص وانت بتكتب الكشف (عربيتنا بس، وفي الكشف الجديد) — بيترحّل على حساب
  // مكتب التخليص بعد حفظ الكشف، زي «+ جمرك وتخليص» في تكاليف الشحن بالظبط.
  const { can } = useAuth();
  const canCustoms = can('clearance.expense') || can('manifests.shipping');
  const { data: clearanceAgents } = useClearanceAgents();
  const addCustoms = useAddClearanceExpense();
  const [customsOn, setCustomsOn] = useState(false);
  const [customsAgent, setCustomsAgent] = useState('');
  const [customsAmount, setCustomsAmount] = useState('');
  const [customsNote, setCustomsNote] = useState('');
  const withCustoms = !isEdit && isOurs && canCustoms && customsOn && !!Number(customsAmount);

  // اختيار الفاتورة (أو البيع الخارجي) المرتبطة بينزّل أصنافها في الكشف تلقائياً — الصنف المكرر
  // في أكثر من سطر بيتجمع، وبنود الخدمة مالهاش حمولة. لو في أصناف مكتوبة بنسأل قبل الاستبدال.
  const [docItemsErr, setDocItemsErr] = useState('');
  const [loadingDocItems, setLoadingDocItems] = useState(false);
  // آخر أصناف نزلت من مستند، ورقم الدفعة: تغيير المستند يستبدلها من غير سؤال لو ما اتعدّلتش،
  // والرقم بيتغيّر مع كل تعبئة فسطور الأصناف بتتبني من جديد وأسماؤها تظهر.
  const autoItems = useRef<string | null>(null);
  const [itemsVer, setItemsVer] = useState(0);
  const sig = (list: ManifestItem[]) => JSON.stringify(list.filter((it) => it.name.trim() || it.qty).map((it) => [it.name.trim(), Number(it.qty) || 0]));
  const pickLink = async (value: string) => {
    setLink(value);
    setDocItemsErr('');
    // أصناف المستند السابق ما اتعدّلتش؟ تتبدّل لوحدها (أو تتمسح لو مفيش مستند جديد).
    const untouched = autoItems.current !== null && sig(items) === autoItems.current;
    const replace = (next: ManifestItem[]) => {
      autoItems.current = next.length ? sig(next) : null;
      setItems(next.length ? next : [blankItem()]);
      setItemsVer((v) => v + 1);
    };
    if (!value) { if (untouched) replace([]); return; }
    setLoadingDocItems(true);
    try {
      const lines: { name: string; qty: number }[] = value.startsWith('inv:')
        ? (await invoicesApi.get(value.slice(4))).items
            .filter((it) => it.product?.name)
            .map((it) => ({ name: it.product!.name, qty: Number(it.qty) || 0 }))
        : (await dealsApi.getById(value.slice(5))).items
            .filter((it) => it.product?.name && !it.product.service)
            .map((it) => ({ name: it.product!.name, qty: Number(it.qty) || 0 }));
      const merged = new Map<string, number>();
      for (const l of lines) if (l.qty > 0) merged.set(l.name, (merged.get(l.name) ?? 0) + l.qty);
      const next = [...merged].map(([name, qty]) => ({ name, qty }));
      if (!next.length) { if (untouched) replace([]); return; }
      const hasTyped = !untouched && items.some((it) => it.name.trim() || it.qty);
      if (hasTyped && !window.confirm('استبدال الأصناف المكتوبة في الكشف بأصناف الفاتورة؟')) return;
      replace(next);
    } catch (e: any) {
      setDocItemsErr(e?.message || 'تعذر تحميل أصناف الفاتورة');
    } finally {
      setLoadingDocItems(false);
    }
  };

  const setItem = (i: number, patch: Partial<ManifestItem>) =>
    setItems((its) => its.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));

  const isDirty = isEdit || !!clientName || !!driverName || items.some((it) => !!(it.name || it.qty));
  useNavigationGuard(isDirty);
  const handleClose = () => {
    if (isDirty && !window.confirm('في بيانات لم تُحفظ — هل تريد المغادرة بدون حفظ؟')) return;
    onClose();
  };

  const save = () => {
    setError('');
    const goods = items.filter((it) => it.name.trim() && it.qty > 0);
    if (!clientName.trim()) return setError('اكتب اسم العميل');
    if (goods.length === 0) return setError('أضف صنفًا واحدًا على الأقل');
    if (withCustoms && !customsAgent) return setError('اختر مكتب التخليص للجمرك');

    const payload = {
      date,
      clientName: clientName.trim(),
      driverName: driverName.trim() || undefined,
      driverNID: driverNID.trim() || undefined,
      driverPhone: driverPhone.trim() || undefined,
      vehicleNo: buildPlate(vehL, vehNumbers),
      vehicleLabel: vehicleLabel.trim() || undefined,
      trailerNo: buildPlate(trlL, trlNumbers),
      vehicleSource,
      // اسم المكتب بيتمسح لو رجّعنا النوع لعربيتنا، عشان مايفضلش اسم قديم معلّق
      shippingOffice: isOurs ? '' : shippingOffice.trim(),
      note: note.trim() || undefined,
      items: goods.map((it) => ({ name: it.name.trim(), qty: Number(it.qty) || 0 })),
    };

    if (isEdit) {
      // سلسلة فاضية = فك الربط بالفاتورة (الباك بيفهمها كده) — عشان كده بنبعتها دايمًا.
      updateManifest.mutate(
        { id: manifest!.id, dto: { ...payload, invoiceId, dealId } },
        { onSuccess: onCreated, onError: (e: any) => setError(e.message) },
      );
    } else {
      createManifest.mutate(
        { ...payload, no: no.trim() || undefined, invoiceId: invoiceId || undefined, dealId: dealId || undefined },
        {
          onSuccess: (m) => {
            if (!withCustoms) return setSaved(m);
            addCustoms.mutate(
              { manifestId: m.id, agentId: customsAgent, date, amount: Number(customsAmount), note: customsNote.trim() || undefined },
              {
                onSuccess: () => setSaved(m),
                onError: (e: any) => {
                  window.alert(`الكشف اتحفظ، لكن الجمرك ما اتسجّلش: ${e?.message || 'خطأ'}
سجّله من «تكاليف الشحن» في الكشف.`);
                  setSaved(m);
                },
              },
            );
          },
          onError: (e: any) => setError(e.message),
        },
      );
    }
  };

  const vehNumRef = useRef<HTMLInputElement>(null!);
  const trlNumRef = useRef<HTMLInputElement>(null!);
  const isPending = isEdit ? updateManifest.isPending : createManifest.isPending || addCustoms.isPending;

  if (saved && !loadingAsked) {
    return <LoadingPrompt manifest={saved} onDone={() => setLoadingAsked(true)} />;
  }

  // كشف السائق للعربيات بتاعتنا بس — عربية مكتب العميل مالهاش رحلة عندنا.
  if (saved && makeDriverTrip && saved.vehicleSource === 'OURS') {
    return (
      <DriverTripEditor
        manifest={saved}
        onSaved={(_trip: DriverTrip) => onCreated(saved)}
        onSkip={() => onCreated(saved)}
      />
    );
  }

  // عربية مكتب العميل: مافيش سؤال كشف سائق — بنقفل على طول.
  if (saved && saved.vehicleSource !== 'OURS') {
    onCreated(saved);
    return null;
  }

  if (saved) {
    return (
      <>
        <PageTitle title={`تم حفظ الكشف رقم ${saved.no} ✅`} />
        <div className="card" style={{ padding: 22 }}>
          <p style={{ fontSize: 16, fontWeight: 700, marginTop: 0 }}>هل تريد تسجيله في كشف السائقين؟</p>
          <p className="muted" style={{ marginTop: -6 }}>سيتم نقل بيانات السائق والعربية والعميل تلقائيًا.</p>
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <button className="btn btn-primary" onClick={() => setMakeDriverTrip(true)}>نعم، سجّل في كشف السائقين</button>
            <button className="btn btn-ghost" onClick={() => onCreated(saved)}>لا، تم</button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={handleClose}>→ رجوع لقائمة الكشوفات</button>
      <PageTitle
        title={isEdit ? `تعديل كشف رقم ${manifest?.no}` : 'كشف استلام جديد'}
        subtitle={isEdit ? undefined : 'كشف مستقل لاستلام وتوصيل البضاعة — غير مرتبط بفاتورة'}
      />
      <div className="card" onKeyDown={fieldNavKeyDown}>
        {/* mf-form = ٣ أعمدة على الشاشات العريضة — الفورم فيه حقول قصيرة كتير
            (أرقام ولوحات وتواريخ) فعمودين كانوا بيسيبوا فراغ ويطوّلوا الفورم. */}
        <div className="form-grid mf-form">
          {/* نفس شكل «رقم الفاتورة»: العرض على قد الرقم بالـ ch، متوسّط وبولد.
              الفرق إن رقم الكشف يدوي — تقدر تغيّره، مش readOnly. */}
          {!isEdit && (
            <Field label="رقم الكشف" className="fld-beige">
              <input
                value={no}
                onChange={(e) => setNo(e.target.value)}
                placeholder=""
                title="رقم تلقائي — يمكن تغييره"
                className="num-fit"
                style={{ width: `${Math.max(no?.length || 0, 3) + 1}ch` }}
              />
            </Field>
          )}
          <Field label="التاريخ" className="fld-end">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="form-sec">بيانات الكشف</div>
          <Field label="اسم العميل" full className="fld-beige">
            <PartyCombobox
              parties={clientOptions}
              value={clientValue}
              onChange={(id, p) => {
                setPartyId(id);
                // `p` covers a client created right here, which isn't in the list yet
                const picked = p ?? clientOptions.find((x) => x.id === id);
                if (picked) {
                  // فاتورة العميل السابق لا تخص العميل الجديد — يُلغى الربط ويُختار من فواتيره
                  if (picked.name !== clientName) setLink('');
                  setClientName(picked.name);
                }
              }}
              role="CLIENT"
            />
          </Field>
          {/* الربط بالفاتورة: هو اللي بيخلّي العربية تظهر كتاب جوّه الفاتورة بأصنافها
              ومصاريفها. بيتفعّل بعد اختيار العميل عشان نجيب فواتيره. */}
          <Field label="الفاتورة المرتبطة">
            <select
              value={link}
              onChange={(e) => pickLink(e.target.value)}
              disabled={!clientName.trim() || loadingInvoices || loadingDeals || loadingDocItems}
              style={{ width: '100%', padding: '11px 12px', border: '1.5px solid var(--line)', borderRadius: 10, background: '#fff' }}
            >
              <option value="">
                {!clientName.trim() ? 'اختر العميل أولاً' : loadingInvoices || loadingDeals ? 'جاري التحميل…' : 'كشف مستقل — غير مرتبط بفاتورة'}
              </option>
              {clientInvoices.map((inv) => (
                <option key={inv.id} value={`inv:${inv.id}`}>
                  فاتورة {inv.kind === 'SALE' ? 'بيع' : 'شراء'} رقم {inv.no} — {fmtDate(inv.date)}
                </option>
              ))}
              {clientDeals.map((d) => (
                <option key={d.id} value={`deal:${d.id}`}>
                  بيع خارجي رقم {d.no} — {fmtDate(d.date)}
                </option>
              ))}
              {/* المستند المربوط يبقى ظاهراً حتى قبل تحميل القائمة */}
              {invoiceId && !clientInvoices.some((inv) => inv.id === invoiceId) && (
                <option value={link}>
                  {manifest?.invoice?.id === invoiceId
                    ? `فاتورة ${manifest.invoice.kind === 'SALE' ? 'بيع' : 'شراء'} رقم ${manifest.invoice.no} — ${fmtDate(manifest.invoice.date)}`
                    : 'فاتورة مرتبطة'}
                </option>
              )}
              {dealId && !clientDeals.some((d) => d.id === dealId) && (
                <option value={link}>بيع خارجي{manifest?.deal?.no ? ` رقم ${manifest.deal.no}` : ''}</option>
              )}
            </select>
            {loadingDocItems && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>جاري تحميل أصناف الفاتورة…</div>}
            {docItemsErr && <div className="err-text" style={{ fontSize: 12, marginTop: 4 }}>{docItemsErr}</div>}
          </Field>
          {/* نوع العربية هو اللي بيحدد السلسلة: من عندنا → كشف سائق وتخليص وجمارك،
              مكتب العميل → اسم المكتب وبس. */}
          <Field label="العربية">
            <select
              value={vehicleSource}
              onChange={(e) => setVehicleSource(e.target.value as VehicleSource)}
              style={{ width: '100%', padding: '11px 12px', border: '1.5px solid var(--line)', borderRadius: 10, background: '#fff' }}
            >
              <option value="OURS">{VEHICLE_SOURCE_LABEL.OURS}</option>
              <option value="CLIENT_OFFICE">{VEHICLE_SOURCE_LABEL.CLIENT_OFFICE}</option>
            </select>
          </Field>
          {!isOurs && (
            <Field label="اسم مكتب الشحن">
              <input
                value={shippingOffice}
                onChange={(e) => setShippingOffice(e.target.value)}
                placeholder="اسم المكتب الذي شحن عنده العميل"
              />
            </Field>
          )}
          <div className="form-sec">السائق</div>
          <Field label="اسم السائق">
            <DriverCombo
              value={driverName}
              onChange={setDriverName}
              onSelect={(d) => {
                setDriverName(d.name);
                if (d.nationalId) setDriverNID(d.nationalId);
                if (d.phone) setDriverPhone(d.phone);
                const veh = parsePlate(d.vehicleNo ?? '');
                if (veh.letters.some(Boolean) || veh.numbers) { setVehL(veh.letters); setVehNumbers(veh.numbers); }
                if (d.vehicleLabel) setVehicleLabel(d.vehicleLabel);
                const trl = parsePlate(d.trailerNo ?? '');
                if (trl.letters.some(Boolean) || trl.numbers) { setTrlL(trl.letters); setTrlNumbers(trl.numbers); }
                if (d.note && !note) setNote(d.note);
              }}
            />
          </Field>
          <Field label="الرقم القومي للسائق"><input inputMode="numeric" value={driverNID} onChange={(e) => setDriverNID(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="رقم تليفون السائق"><input inputMode="numeric" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value.replace(/\D/g, ''))} /></Field>
          <div className="form-sec">العربية</div>
          <Field label="مسمّى العربية">
            <input value={vehicleLabel} onChange={(e) => setVehicleLabel(e.target.value)} placeholder="عربية الزيتون / عربية ديدي" />
          </Field>
          <Field label="رقم العربية (٣ حروف / أرقام)">
            <PlateInput letters={vehL} numbers={vehNumbers} onLettersChange={setVehL} onNumbersChange={setVehNumbers} numRef={vehNumRef} />
          </Field>
          <Field label="رقم المقطورة (٣ حروف / أرقام)">
            <PlateInput letters={trlL} numbers={trlNumbers} onLettersChange={setTrlL} onNumbersChange={setTrlNumbers} numRef={trlNumRef} />
          </Field>
          {!isEdit && isOurs && canCustoms && (
            <>
              <div className="form-sec">الجمرك والتخليص</div>
              <Field label="إضافة جمرك" full>
                <label className="check-inline">
                  <input type="checkbox" checked={customsOn} onChange={(e) => setCustomsOn(e.target.checked)} />
                  أضف جمرك وتخليص على العربية دي (يترحّل على حساب مكتب التخليص، أو المورد المربوط بيه)
                </label>
              </Field>
              {customsOn && (!(clearanceAgents ?? []).length ? (
                <div className="muted" style={{ fontSize: 13, gridColumn: '1 / -1' }}>لا توجد مكاتب تخليص. أضف مكتباً من صفحة «مكاتب التخليص» أولاً.</div>
              ) : (
                <>
                  <Field label="مكتب التخليص">
                    <select
                      value={customsAgent} onChange={(e) => setCustomsAgent(e.target.value)}
                      style={{ width: '100%', padding: '11px 12px', border: '1.5px solid var(--line)', borderRadius: 10, background: '#fff' }}
                    >
                      <option value="">اختر المكتب</option>
                      {(clearanceAgents ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </Field>
                  <Field label="مبلغ الجمرك"><MoneyInput value={customsAmount} onChange={setCustomsAmount} placeholder="0.00" /></Field>
                  <Field label="بيان الجمرك (اختياري)"><input value={customsNote} onChange={(e) => setCustomsNote(e.target.value)} /></Field>
                  {(() => {
                    const sup = (clearanceAgents ?? []).find((a) => a.id === customsAgent)?.supplier;
                    return customsAgent ? (
                      <div className="muted" style={{ fontSize: 12.5, gridColumn: '1 / -1' }}>
                        {sup ? <>المكتب مربوط بالمورد <b>{sup.name}</b> — المبلغ هيترحّل على حساب المورد.</> : 'المبلغ هيترحّل على حساب مكتب التخليص.'}
                      </div>
                    ) : null;
                  })()}
                </>
              ))}
            </>
          )}
          <div className="form-sec">ملاحظات</div>
          <Field label="ملاحظات (اختياري)" full><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>

        <div className="tbl-wrap combo-table">
          <table>
            <thead><tr><th>الصنف</th><th>الكمية</th><th></th></tr></thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={`${itemsVer}-${i}`}>
                  <td style={{ minWidth: 240 }}>
                    <ProductCombobox
                      products={products?.data ?? []}
                      value={it.name}
                      onChange={(name) => setItem(i, { name })}
                      freeText
                    />
                  </td>
                  <td><MoneyInput value={String(it.qty || '')} onChange={(v) => setItem(i, { qty: Number(v) || 0 })} placeholder="0" style={{ width: 90 }} /></td>
                  <td><button className="btn btn-danger btn-sm" onClick={() => setItems((its) => its.filter((_, idx) => idx !== i))}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ padding: '10px 16px' }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setItems((its) => [...its, blankItem()])}>+ إضافة صنف</button>
        </div>

        <div className="err-text" style={{ padding: '0 16px' }}>{error}</div>
        <div className="toolbar" style={{ padding: 16 }}>
          <button className="btn btn-primary" onClick={save} disabled={isPending}>
            {isPending ? '...' : isEdit ? 'حفظ التعديلات' : 'حفظ الكشف'}
          </button>
          <button className="btn btn-ghost" onClick={handleClose}>إلغاء</button>
        </div>
      </div>
    </>
  );
}

/**
 * رسالة «إضافة تحميل؟» بعد حفظ الكشف. نعم = مبلغ التحميل يترحّل رصيداً على حساب «مصروفات التحميل»
 * (تاب في صفحة الشحن)، ويدخل تكاليف العربية في عمود «تحميل».
 */
function LoadingPrompt({ manifest, onDone }: { manifest: Manifest; onDone: () => void }) {
  const add = useAddLoading();
  const [yes, setYes] = useState(false);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');

  const save = () => {
    setErr('');
    if (!(Number(amount) > 0)) return setErr('اكتب مبلغ التحميل');
    add.mutate(
      { id: manifest.id, dto: { amount: Number(amount), date: manifest.date.slice(0, 10), note: note.trim() || undefined } },
      { onSuccess: onDone, onError: (e: any) => setErr(e?.message || 'تعذر حفظ التحميل') },
    );
  };

  return (
    <>
      <PageTitle title={`تم حفظ الكشف رقم ${manifest.no} ✅`} />
      <div className="card" style={{ padding: 22 }}>
        <p style={{ fontSize: 16, fontWeight: 700, marginTop: 0 }}>إضافة تحميل؟</p>
        <p className="muted" style={{ marginTop: -6 }}>المبلغ يترحّل رصيداً على حساب «مصروفات التحميل» في صفحة الشحن، ويدخل تكاليف العربية.</p>
        {!yes ? (
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <button className="btn btn-primary" onClick={() => setYes(true)}>نعم</button>
            <button className="btn btn-ghost" onClick={onDone}>لا</button>
          </div>
        ) : (
          <>
            <div className="form-grid">
              <Field label="مبلغ التحميل">
                <MoneyInput value={amount} onChange={setAmount} placeholder="0.00" autoFocus />
              </Field>
              <Field label="البيان (اختياري)"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            </div>
            {err && <div className="deb" style={{ fontSize: 13, fontWeight: 600, marginTop: 6 }}>{err}</div>}
            <div className="toolbar" style={{ marginBottom: 0, marginTop: 10 }}>
              <button className="btn btn-primary" onClick={save} disabled={add.isPending}>{add.isPending ? '…' : 'حفظ التحميل'}</button>
              <button className="btn btn-ghost" onClick={onDone} disabled={add.isPending}>إلغاء</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
