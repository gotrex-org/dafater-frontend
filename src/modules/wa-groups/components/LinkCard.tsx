'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { cairoDay, cairoTime } from '../../whatsapp/format';
import { waGroupsApi } from '../api';
import type { LinkStatus } from '../dtos';
import { useWaAction } from '../hooks';

const when = (at: string) => `${cairoDay(at) === cairoDay(new Date()) ? '' : `${cairoDay(at).slice(5).split('-').reverse().join('/')} `}${cairoTime(at)}`;

/** ربط برقم الموبايل أو بتصوير كود، أو حالة الرقم بعد الربط. */
export function LinkCard({ link }: { link: LinkStatus }) {
  const { user } = useAuth();
  const [phone, setPhone] = useState('');
  const [copied, setCopied] = useState(false);
  const start = useWaAction(waGroupsApi.startLink);
  const cancel = useWaAction(waGroupsApi.cancelLink);
  const sync = useWaAction(waGroupsApi.sync);
  const unlink = useWaAction(waGroupsApi.unlink);
  const error = [start, cancel, sync, unlink].find((m) => m.error)?.error?.message ?? link.lastError;

  if (!link.linked) {
    const working = link.phase !== 'idle';
    return (
      <section className="card wg-link">
        <h2>ربط واتساب</h2>
        {!user?.linksWa ? <p className="muted">الرقم غير مربوط.</p> : link.code ? (
          <>
            <output className="wg-code" dir="ltr" aria-label="كود الربط">{link.code.slice(0, 4)}-{link.code.slice(4)}</output>
            <div className="wg-row">
              <button className="btn btn-primary btn-sm" onClick={() => navigator.clipboard?.writeText(link.code!).then(() => setCopied(true), () => {})}>{copied ? 'تم النسخ' : 'نسخ الكود'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => cancel.mutate()}>إلغاء</button>
            </div>
            <ol>
              <li>افتح واتساب أو واتساب بيزنس صاحب الرقم</li>
              <li>الإعدادات، ثم «الأجهزة المرتبطة»، ثم «ربط جهاز»</li>
              <li>اضغط «الربط برقم الهاتف» تحت الكاميرا، واكتب الكود</li>
            </ol>
          </>
        ) : link.qr ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="wg-qr" src={link.qr} alt="كود الربط" />
            <ol>
              <li>افتح واتساب على موبايل الرقم الموجود في الجروبات</li>
              <li>الإعدادات، ثم «الأجهزة المرتبطة»</li>
              <li>اضغط «ربط جهاز» وصوّر الكود</li>
            </ol>
            <button className="btn btn-ghost btn-sm" onClick={() => cancel.mutate()}>إلغاء</button>
          </>
        ) : working ? <p className="muted" role="status">{link.phase === 'syncing' ? 'تم الربط. جاري البحث عن الجروبات…' : 'جاري فتح واتساب ويب…'}</p> : (
          <>
            <p className="muted">يفتح دفاتر واتساب ويب، ويدخل الجروبات التي تكتب أسماءها فقط، وينسخ رسائلها. لا يرسل شيئاً، لكن الرسائل ستظهر مقروءة لأعضاء الجروب.</p>
            <p className="wg-warn">الفتح الآلي مخالف لشروط واتساب، وقد يوقف واتساب الرقم.</p>
            <form className="wg-row" onSubmit={(e) => { e.preventDefault(); setCopied(false); start.mutate(phone); }}>
              <input className="wg-input" type="tel" dir="ltr" autoComplete="tel" aria-label="رقم الموبايل" placeholder="رقم واتساب" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} />
              <button className="btn btn-primary" disabled={start.isPending || !link.browser || !phone.trim()}>ربط برقم الموبايل</button>
            </form>
            <button className="btn btn-ghost btn-sm" disabled={start.isPending || !link.browser} onClick={() => start.mutate(undefined)}>الربط بتصوير كود من جهاز آخر</button>
            {!link.browser && <p className="muted">المتصفح غير مجهّز على السيرفر.</p>}
          </>
        )}
        {error && !working && <p className="err-text">{error}</p>}
      </section>
    );
  }
  const working = link.phase !== 'idle';
  return (
    <section className="card wg-link">
      <div className="wg-link-head"><b>واتساب</b><span className="pill">مربوط</span></div>
      {link.phone && <span className="muted" dir="ltr">+{link.phone}</span>}
      <p className="muted" role="status">
        {working ? (link.group ? `جاري قراءة «${link.group}»…` : 'جاري فتح واتساب ويب…') : <>يتحدث كل 3 ساعات.{link.lastSyncAt && <> آخر تحديث {when(link.lastSyncAt)}.</>}{link.nextSyncAt && <> القادم {when(link.nextSyncAt)}.</>}</>}
      </p>
      {error && !working && <p className="err-text">{error}</p>}
      <div className="wg-row">
        <button className="btn btn-primary btn-sm" disabled={working || sync.isPending} onClick={() => sync.mutate()}>تحديث الآن</button>
        {user?.linksWa && (
          <button
            className="btn btn-ghost btn-sm" disabled={working || unlink.isPending}
            onClick={() => { if (window.confirm('فصل الرقم من دفاتر؟ الرسائل المحفوظة وما تعلمه الـ agent يبقى. احذف الجهاز أيضاً من «الأجهزة المرتبطة» على الموبايل.')) unlink.mutate(); }}
          >{unlink.isPending ? 'جاري الفصل…' : 'فصل'}</button>
        )}
      </div>
    </section>
  );
}
