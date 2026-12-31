'use client';

import { useState } from 'react';
import { Combobox, Field } from '@/components/common';
import { useAllWarehouses } from '@/modules/warehouses/hooks';
import type { WhatsAppMessage, WhatsAppSender } from '../dtos';
import { phoneText } from '../format';
import { useSaveSender, useWhatsAppSections, useWhatsAppSenders } from '../hooks';

export function SenderForm({ sender, message, onDone }: { sender?: WhatsAppSender; message?: WhatsAppMessage; onDone: () => void }) {
  const save = useSaveSender();
  const { data: warehouses } = useAllWarehouses();
  const [name, setName] = useState(sender?.name ?? message?.profileName ?? '');
  const [phone, setPhone] = useState(sender?.phone ?? '');
  const [warehouseId, setWarehouseId] = useState(sender?.warehouse?.id ?? '');
  const { data: allSections } = useWhatsAppSections();
  const sections = (allSections ?? []).filter((s) => s.active);
  const [sectionIds, setSectionIds] = useState<string[]>(sender?.sections.map((s) => s.id) ?? []);
  const [tried, setTried] = useState(false); // الأخطاء بعد أول ضغطة حفظ، وتختفي مع التصحيح
  const missing = {
    name: name.trim() ? undefined : 'اكتب اسم المرسل',
    phone: message || phone.trim() || (sender && !sender.phone) ? undefined : 'اكتب رقم الهاتف',
    warehouse: warehouseId ? undefined : 'اختر المخزن',
    sections: sectionIds.length ? undefined : 'اختر قسماً واحداً على الأقل',
  };
  const errors: Partial<typeof missing> = tried ? missing : {};

  const submit = () => {
    setTried(true);
    if (Object.values(missing).some(Boolean)) return;
    save.mutate(
      { id: sender?.id, dto: { name: name.trim(), warehouseId, sectionIds, ...(message ? { messageId: message.id } : phone.trim() ? { phone: phone.trim() } : {}) } },
      { onSuccess: onDone },
    );
  };

  return (
    <div className="form-grid wa-form">
      <Field label="الاسم" error={errors.name}><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="رقم واتساب" error={errors.phone}>
        {message
          ? <input value={phoneText(message.phone)} dir="ltr" disabled />
          : <input value={phone} dir="ltr" inputMode="tel" placeholder="01012345678" onChange={(e) => setPhone(e.target.value)} />}
      </Field>
      <Field label="المخزن" error={errors.warehouse}>
        <Combobox options={warehouses?.data ?? []} value={warehouseId} onChange={setWarehouseId} placeholder="اختر المخزن…" />
      </Field>
      <Field label="الأقسام" full error={errors.sections}>
        <div className="wa-checks">
          {sections.map((s) => (
            <label key={s.id}>
              <input type="checkbox" checked={sectionIds.includes(s.id)} onChange={(e) => setSectionIds(e.target.checked ? [...sectionIds, s.id] : sectionIds.filter((x) => x !== s.id))} />
              {s.name}
            </label>
          ))}
          {allSections && !sections.length && <span className="muted">أضف قسماً من تاب «الأقسام» أولاً</span>}
        </div>
        {sectionIds.length > 1 && <div className="muted" style={{ fontSize: 12.5 }}>له أكثر من قسم، فتظهر رسائله في «بدون قسم» حتى تختار القسم.</div>}
      </Field>
      <div className="full" style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-primary btn-sm" disabled={save.isPending} onClick={submit}>حفظ</button>
        <button className="btn btn-ghost btn-sm" onClick={onDone}>إلغاء</button>
      </div>
    </div>
  );
}

/** المرسلون المسموح لهم. للمالك فقط. */
export function SendersManager() {
  const { data, isLoading } = useWhatsAppSenders();
  const save = useSaveSender();
  const [editing, setEditing] = useState<string | null>(null); // معرّف المرسل، أو new
  return (
    <div className="card wa-manage">
      <p className="muted">رسائل هذه الأرقام فقط تظهر في الوارد. رسائل أي رقم آخر تُحفظ في «أرقام غير مسموحة».</p>
      {editing === 'new'
        ? <SenderForm onDone={() => setEditing(null)} />
        : <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>+ إضافة مرسل</button>}
      <div className="wa-senders">
        {(data ?? []).map((s) => (editing === s.id ? <SenderForm key={s.id} sender={s} onDone={() => setEditing(null)} /> : (
          <div key={s.id} className="wa-sender" data-off={!s.active}>
            <div>
              <b>{s.name}</b> {!s.active && <span className="pill">موقوف</span>}
              <div className="muted"><span dir="ltr">{phoneText(s.phone)}</span> · {s.warehouse?.name ?? 'بدون مخزن'}</div>
              <div className="muted">الأقسام: {s.sections.map((x) => x.name).join('، ') || 'لا يوجد قسم نشط'}</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(s.id)}>تعديل</button>
            <button className="btn btn-ghost btn-sm" disabled={save.isPending} onClick={() => save.mutate({ id: s.id, dto: { active: !s.active } })}>{s.active ? 'إيقاف' : 'تفعيل'}</button>
          </div>
        )))}
        {!data?.length && <p className="muted">{isLoading ? 'جاري التحميل…' : 'لا يوجد مرسلون حتى الآن'}</p>}
      </div>
    </div>
  );
}
