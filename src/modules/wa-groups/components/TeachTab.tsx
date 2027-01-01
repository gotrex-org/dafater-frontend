'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useAllWarehouses } from '../../warehouses/hooks';
import { waGroupsApi } from '../api';
import { DIRECTION, RECORD, RECORD_FOR, type GroupSettings, type RecordType, type WaGroup } from '../dtos';
import { useRules, useWaAction } from '../hooks';

export function TeachTab({ group, canRead }: { group: WaGroup; canRead: boolean }) {
  const { data: warehouses } = useAllWarehouses();
  const { data: rules } = useRules(group.id);
  const [text, setText] = useState(group.instructions);
  const [note, setNote] = useState('');
  const update = useWaAction((dto: GroupSettings) => waGroupsApi.update(group.id, dto));
  const add = useWaAction((t: string) => waGroupsApi.addNote(group.id, t));
  const forget = useWaAction((id: string) => waGroupsApi.forget(group.id, id));
  const remove = useWaAction(() => waGroupsApi.remove(group.id));
  const { user } = useAuth();
  const reread = useWaAction(() => waGroupsApi.reread(group.id));
  const error = [update, add, forget, reread, remove].find((m) => m.error)?.error;
  return (
    <div className="wg-teach">
      <section className="card">
        <h3>تعليمات الجروب</h3>
        <p className="muted">اكتب كيف تُقرأ رسائل هذا الجروب، وكيف تريد الملخص.</p>
        <textarea className="wg-input" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="مثال: «عافية» يعني زيت عافية 1 لتر. في الملخص ابدأ بالعربيات التي خرجت، ثم ما نزل المخزن." />
        <button className="btn btn-primary" disabled={update.isPending || text === group.instructions} onClick={() => update.mutate({ instructions: text })}>حفظ التعليمات</button>
        <hr />
        <div className="field">
          <label htmlFor="wg-wh">مخزن الجروب</label>
          <select id="wg-wh" value={group.warehouse?.id ?? ''} disabled={update.isPending} onChange={(e) => update.mutate({ warehouseId: e.target.value || null })}>
            <option value="">لم يُحدد</option>
            {(warehouses?.data ?? []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        {(['IN', 'OUT'] as const).map((d) => (
          <div className="field" key={d}>
            <label htmlFor={`wg-${d}`}>ما {DIRECTION[d]} يُسجل في</label>
            <select id={`wg-${d}`} value={d === 'IN' ? group.recordIn : group.recordOut} disabled={update.isPending} onChange={(e) => update.mutate({ [d === 'IN' ? 'recordIn' : 'recordOut']: e.target.value as RecordType })}>
              {RECORD_FOR[d].map((r) => <option key={r} value={r}>{RECORD[r]}</option>)}
            </select>
          </div>
        ))}
        <hr />
        <p className="muted">بعد تغيير التعليمات، يمكنك قراءة آخر 7 أيام من جديد. ما راجعته بنفسك لا يتغيّر.</p>
        <button className="btn btn-ghost btn-sm" disabled={!canRead || reread.isPending} onClick={() => reread.mutate()}>قراءة آخر 7 أيام من جديد</button>
        {reread.data && <p className="muted" role="status">ستتم قراءة {reread.data.count} رسالة من جديد.</p>}
        {error && <p className="err-text">{error.message}</p>}
        {user?.isPrimary && <button className="btn btn-ghost btn-sm" disabled={remove.isPending} onClick={() => { if (window.confirm('إيقاف متابعة هذا الجروب؟ رسائله وما تعلمه الـ agent تبقى، وترجع لو أضفته مرة أخرى.')) remove.mutate(); }}>إيقاف متابعة الجروب</button>}
      </section>
      <section className="card">
        <h3>ما تعلمه الـ agent</h3>
        <p className="muted">محفوظ دائماً حتى تغيّره. يزيد كلما صححت رسالة.</p>
        <form className="wg-row" onSubmit={(e) => { e.preventDefault(); if (note.trim()) add.mutate(note.trim(), { onSuccess: () => setNote('') }); }}>
          <input className="wg-input" aria-label="علّمه شيئاً" placeholder="علّمه شيئاً، مثل: سيد هو أمين المخزن" value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} />
          <button className="btn btn-primary btn-sm" disabled={!note.trim() || add.isPending}>إضافة</button>
        </form>
        <ul className="wg-rules">
          {(rules ?? []).map((r) => (
            <li key={r.id}><span>{r.text}</span><button className="btn btn-ghost btn-sm" disabled={forget.isPending} onClick={() => { if (window.confirm(`حذف «${r.text}»؟ لن يستخدمها الـ agent بعد ذلك.`)) forget.mutate(r.id); }}>حذف</button></li>
          ))}
        </ul>
        {rules && !rules.length && <p className="muted">لم يتعلم شيئاً بعد.</p>}
      </section>
    </div>
  );
}
