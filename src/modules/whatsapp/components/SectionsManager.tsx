'use client';

import { useState } from 'react';
import { Combobox, Field } from '@/components/common';
import { useAllParties } from '@/modules/parties/hooks';
import { useAllWarehouses } from '@/modules/warehouses/hooks';
import type { WhatsAppSection } from '../dtos';
import { useSaveSection, useWhatsAppSections } from '../hooks';

type Link = 'none' | 'party' | 'warehouse';

function SectionForm({ section, onDone }: { section?: WhatsAppSection; onDone: () => void }) {
  const save = useSaveSection();
  const { data: clients } = useAllParties('CLIENT');
  const { data: warehouses } = useAllWarehouses();
  const [name, setName] = useState(section?.name ?? '');
  const [instructions, setInstructions] = useState(section?.instructions ?? '');
  const [link, setLink] = useState<Link>(section?.party ? 'party' : section?.warehouse ? 'warehouse' : 'none');
  const [partyId, setPartyId] = useState(section?.party?.id ?? '');
  const [warehouseId, setWarehouseId] = useState(section?.warehouse?.id ?? '');
  const [tried, setTried] = useState(false); // الأخطاء بعد أول ضغطة حفظ، وتختفي مع التصحيح
  const missing = {
    name: name.trim() ? undefined : 'اكتب اسم القسم',
    link: link === 'party' && !partyId ? 'اختر العميل' : link === 'warehouse' && !warehouseId ? 'اختر المخزن' : undefined,
  };
  const errors: Partial<typeof missing> = tried ? missing : {};

  const submit = () => {
    setTried(true);
    if (Object.values(missing).some(Boolean)) return;
    save.mutate(
      { id: section?.id, dto: { name: name.trim(), instructions: instructions.trim(), partyId: link === 'party' ? partyId : null, warehouseId: link === 'warehouse' ? warehouseId : null } },
      { onSuccess: onDone },
    );
  };

  return (
    <div className="form-grid wa-form">
      <Field label="اسم القسم" error={errors.name}><input value={name} maxLength={80} placeholder="مثال: المخزن" onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="ربط القسم (اختياري)">
        <select value={link} onChange={(e) => setLink(e.target.value as Link)}>
          <option value="none">بدون ربط</option>
          <option value="party">عميل</option>
          <option value="warehouse">مخزن</option>
        </select>
      </Field>
      {link === 'party' && <Field label="العميل" error={errors.link}><Combobox options={clients?.data ?? []} value={partyId} onChange={setPartyId} placeholder="اختر العميل…" /></Field>}
      {link === 'warehouse' && <Field label="المخزن" error={errors.link}><Combobox options={warehouses?.data ?? []} value={warehouseId} onChange={setWarehouseId} placeholder="اختر المخزن…" /></Field>}
      <Field label="التعليمات" full>
        <textarea rows={5} maxLength={10000} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="اكتب كيف تُقرأ رسائل هذا القسم" />
        <div className="muted" style={{ fontSize: 12.5 }}>تُحفظ فقط لاستخدامها لاحقاً، ولا يتم تنفيذ أي شيء الآن.</div>
      </Field>
      <div className="full" style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-primary btn-sm" disabled={save.isPending} onClick={submit}>حفظ</button>
        <button className="btn btn-ghost btn-sm" onClick={onDone}>إلغاء</button>
      </div>
    </div>
  );
}

/** أقسام الوارد. للمالك فقط. */
export function SectionsManager() {
  const { data, isLoading } = useWhatsAppSections();
  const save = useSaveSection();
  const [editing, setEditing] = useState<string | null>(null); // معرّف القسم، أو new
  return (
    <div className="card wa-manage">
      <p className="muted">رسائل المرسل المرتبط بقسم واحد تدخل فيه تلقائياً. المرسل المرتبط بأكثر من قسم تظهر رسائله في «بدون قسم» حتى تختار القسم.</p>
      {editing === 'new'
        ? <SectionForm onDone={() => setEditing(null)} />
        : <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>+ إضافة قسم</button>}
      <div className="wa-senders">
        {(data ?? []).map((s) => (editing === s.id ? <SectionForm key={s.id} section={s} onDone={() => setEditing(null)} /> : (
          <div key={s.id} className="wa-sender" data-off={!s.active}>
            <div>
              <b>{s.name}</b> {!s.active && <span className="pill">موقوف</span>}
              {(s.party || s.warehouse) && <div className="muted">{s.party ? `العميل: ${s.party.name}` : `المخزن: ${s.warehouse!.name}`}</div>}
              <div className="muted wa-instructions">{s.instructions || 'بدون تعليمات'}</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(s.id)}>تعديل</button>
            <button className="btn btn-ghost btn-sm" disabled={save.isPending} onClick={() => save.mutate({ id: s.id, dto: { active: !s.active } })}>{s.active ? 'إيقاف' : 'تفعيل'}</button>
          </div>
        )))}
        {!data?.length && <p className="muted">{isLoading ? 'جاري التحميل…' : 'لا توجد أقسام حتى الآن'}</p>}
      </div>
    </div>
  );
}
