'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { cairoTime, shortDay } from '../../whatsapp/format';
import { waGroupsApi } from '../api';
import type { WaGroup } from '../dtos';
import { useWaAction } from '../hooks';

/** لم يُعثر عليه: السبب، والأسماء القريبة، وتصحيح الاسم. */
function Missing({ g, owner }: { g: WaGroup; owner: boolean }) {
  const [name, setName] = useState(g.name);
  const rename = useWaAction((n: string) => waGroupsApi.update(g.id, { name: n }));
  const remove = useWaAction(() => waGroupsApi.remove(g.id));
  const again = useWaAction(waGroupsApi.sync);
  const busy = rename.isPending || remove.isPending || again.isPending;
  const error = rename.error ?? remove.error ?? again.error;
  return (
    <div className="card wg-missing">
      <b>{g.name}</b>
      <p className="wg-warn">{g.status === 'NOT_GROUP' ? 'هذا اسم شخص وليس جروباً.' : 'لم أجد جروباً بهذا الاسم في واتساب.'}</p>
      {owner && (
        <>
          {!!g.similar.length && <p className="muted">هل تقصد؟</p>}
          <div className="wg-row">{g.similar.map((s) => <button key={s} className="btn btn-ghost btn-sm" disabled={busy} onClick={() => rename.mutate(s)}>{s}</button>)}</div>
          <form className="wg-row" onSubmit={(e) => { e.preventDefault(); if (name.trim() === g.name) again.mutate(); else rename.mutate(name.trim()); }}>
            <input className="wg-input" aria-label="اسم الجروب" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn btn-primary btn-sm" disabled={busy || !name.trim()}>بحث مرة أخرى</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove.mutate()}>حذف</button>
          </form>
          {error && <p className="err-text">{error.message}</p>}
        </>
      )}
    </div>
  );
}

export function GroupList({ groups, linked, busy, current, onOpen }: { groups: WaGroup[]; linked: boolean; busy: boolean; current?: string; onOpen: (id: string) => void }) {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const add = useWaAction(waGroupsApi.add);
  return (
    <section className="wg-groups">
      <h2>الجروبات</h2>
      {user?.linksWa && (
        <form className="wg-row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate(name.trim(), { onSuccess: () => setName('') }); }}>
          <input className="wg-input" aria-label="اسم الجروب" placeholder="اسم الجروب كما هو في واتساب" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn btn-primary btn-sm" disabled={!name.trim() || add.isPending}>إضافة</button>
        </form>
      )}
      {add.error && <p className="err-text">{add.error.message}</p>}
      {groups.map((g) => (g.status === 'NOT_FOUND' || g.status === 'NOT_GROUP' ? <Missing key={g.id + g.name} g={g} owner={!!user?.linksWa} /> : (
        <button key={g.id} className="card wg-group" aria-current={g.id === current} onClick={() => onOpen(g.id)}>
          <span className="wg-link-head"><b>{g.name}</b>{g.review ? <span className="wg-review">{g.review} تحتاج مراجعة</span> : g.status === 'FOUND' && <span className="pill">تم العثور عليه</span>}</span>
          <span className="muted">{g.status === 'SEARCHING' ? (!linked ? 'سيتم البحث عنه بعد الربط' : busy ? 'جاري البحث عنه في واتساب…' : 'سيتم البحث عنه في التحديث القادم') : g.warehouse?.name ?? 'لم يُحدد المخزن'}</span>
          {g.status === 'FOUND' && <span className="muted">{g.messages && g.lastAt ? `عدد الرسائل: ${g.messages}، آخرها ${shortDay(g.lastAt)} ${cairoTime(g.lastAt)}` : 'لا توجد رسائل بعد'}</span>}
          {!!g.open && <span className="wg-todo">لم تُسجل: {g.open}</span>}
          {g.digest && <span className="wg-digest">{g.digest.text}</span>}
        </button>
      )))}
      {!groups.length && <p className="muted">{user?.linksWa ? 'اكتب اسم أول جروب.' : 'لا توجد جروبات بعد.'}</p>}
    </section>
  );
}
