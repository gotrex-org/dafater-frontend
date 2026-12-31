'use client';

import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { PageTitle } from '@/components/common';
import { useAuth } from '@/lib/auth';
import type { MessageFilters, MessageStatus, WhatsAppMessage } from '../dtos';
import { cairoDay, dayTitle } from '../format';
import { useWhatsAppCounts, useWhatsAppMessages, useWhatsAppSections, useWhatsAppSenders, useWhatsAppStatus } from '../hooks';
import { MessageItem } from './MessageItem';
import { SectionsManager } from './SectionsManager';
import { SenderForm, SendersManager } from './SendersManager';

const STATUSES: { key: MessageStatus | ''; label: string }[] = [
  { key: '', label: 'الكل' }, { key: 'NEW', label: 'جديدة' }, { key: 'REVIEWED', label: 'تمت المراجعة' }, { key: 'IGNORED', label: 'متجاهلة' },
];

function Messages({ blocked, sectionId }: { blocked: boolean; sectionId: string }) {
  const { user } = useAuth();
  const { data: sections } = useWhatsAppSections();
  const targets = user?.isPrimary && !blocked ? (sections ?? []).filter((s) => s.active) : undefined;
  const [filters, setFilters] = useState<MessageFilters>({ status: '', senderId: '', sectionId, from: '', to: '', blocked });
  const set = (patch: Partial<MessageFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const { data: senders } = useWhatsAppSenders();
  const { data, isLoading, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useWhatsAppMessages(filters);
  const [more, setMore] = useState(false); // على الموبايل: المرسل والتاريخ خلف زر
  const [allowing, setAllowing] = useState<WhatsAppMessage | null>(null);
  const messages = data ? [...data.pages].reverse().flatMap((p) => p.data) : [];
  const byDetails = !!(filters.senderId || filters.from || filters.to);
  const filtered = byDetails || !!filters.status;

  // مثل المحادثة: تُفتح على آخر رسالة، وتبقى مكانها عند تحميل الأقدم أو وصول جديد أثناء القراءة
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef({ filters, first: '', height: 0, atEnd: true });
  const first = messages[0]?.id ?? '';
  const last = messages[messages.length - 1]?.id ?? '';
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const s = seen.current;
    if (s.filters !== filters || !s.first || s.atEnd) el.scrollTop = el.scrollHeight;
    else if (s.first !== first) el.scrollTop += el.scrollHeight - s.height;
    seen.current = { filters, first, height: el.scrollHeight, atEnd: el.scrollHeight - el.scrollTop - el.clientHeight < 80 };
  }, [filters, first, last]);
  // الصور تكبر بعد تحميلها، فنتابع آخر المحادثة طالما المستخدم عندها
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!content.current) return;
    const grow = new ResizeObserver(() => {
      const el = box.current;
      if (!el) return;
      if (seen.current.atEnd) el.scrollTop = el.scrollHeight;
      seen.current.height = el.scrollHeight;
    });
    grow.observe(content.current);
    return () => grow.disconnect();
  }, []);

  return (
    <>
      <div className="toolbar wa-filters" data-more={more}>
        <div className="wa-statuses">
          {STATUSES.map((s) => (
            <button key={s.key} className={`btn btn-sm ${filters.status === s.key ? 'btn-primary' : 'btn-ghost'}`} onClick={() => set({ status: s.key })}>{s.label}</button>
          ))}
          <button className={`btn btn-sm wa-more ${byDetails ? 'btn-primary' : 'btn-ghost'}`} aria-expanded={more} onClick={() => setMore(!more)}>{blocked ? 'التاريخ' : 'المرسل والتاريخ'} {more ? '▴' : '▾'}</button>
        </div>
        {!blocked && (
          <select aria-label="المرسل" value={filters.senderId} onChange={(e) => set({ senderId: e.target.value })}>
            <option value="">كل المرسلين</option>
            {(senders ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}{s.warehouse ? ` (${s.warehouse.name})` : ''}</option>)}
          </select>
        )}
        <label>من <input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => set({ from: e.target.value })} /></label>
        <label>إلى <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set({ to: e.target.value })} /></label>
        {filtered && <button className="btn btn-ghost btn-sm" onClick={() => set({ status: '', senderId: '', from: '', to: '' })}>مسح الفلتر</button>}
      </div>

      <div
        ref={box}
        className="wa-chat"
        onScroll={(e) => { const el = e.currentTarget; seen.current.atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
      >
        <div ref={content} className="wa-chat-in">
          {hasNextPage && (
            <button className="btn btn-ghost btn-sm wa-older" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
              {isFetchingNextPage ? 'جاري التحميل…' : 'عرض رسائل أقدم'}
            </button>
          )}
          {messages.map((m, i) => {
            const day = cairoDay(m.sentAt);
            return (
              <Fragment key={m.id}>
                {(i === 0 || cairoDay(messages[i - 1].sentAt) !== day) && <h3 className="wa-day"><span>{dayTitle(day)}</span></h3>}
                <MessageItem m={m} sections={targets} onAllow={blocked ? setAllowing : undefined} />
              </Fragment>
            );
          })}
          {!messages.length && (
            <p className="wa-empty">
              {isLoading ? 'جاري التحميل…' : isError
                ? <button className="btn btn-ghost btn-sm" onClick={() => refetch()}>تعذر تحميل الرسائل. إعادة المحاولة</button>
                : filtered ? 'لا توجد رسائل بهذا الفلتر' : sectionId === 'none' ? 'كل الرسائل لها قسم' : 'لا توجد رسائل حتى الآن'}
            </p>
          )}
        </div>
      </div>

      {allowing && (
        <div className="modal-overlay" onClick={() => setAllowing(null)}>
          <div className="modal" style={{ overflow: 'visible' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><b>السماح لهذا المرسل</b><button className="btn btn-ghost btn-sm" onClick={() => setAllowing(null)} aria-label="إغلاق">×</button></div>
            <div className="modal-body">
              <p className="muted">رسائله السابقة ستنتقل إلى الوارد.</p>
              <SenderForm message={allowing} onDone={() => setAllowing(null)} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function WhatsAppView() {
  const { user } = useAuth();
  // all، أو none (بدون قسم)، أو معرّف قسم، أو blocked / senders / sections للمالك
  const [tab, setTab] = useState('all');
  const { data: sections } = useWhatsAppSections();
  const { data: status } = useWhatsAppStatus();
  const { data: counts } = useWhatsAppCounts();
  // قسم موقوف يبقى تابه ظاهراً طالما فيه رسائل جديدة
  const shown = (sections ?? []).filter((s) => s.active || !!counts?.sections[s.id]);
  const inbox = [
    { key: 'all', label: 'الكل', count: counts?.new },
    ...shown.map((s) => ({ key: s.id, label: s.name, count: counts?.sections[s.id] })),
    ...(shown.length ? [{ key: 'none', label: 'بدون قسم', count: counts?.unsorted }] : []),
  ];
  const manage = [
    { key: 'blocked', label: 'أرقام غير مسموحة', count: counts?.blocked },
    { key: 'senders', label: 'المرسلون', count: 0 },
    { key: 'sections', label: 'الأقسام', count: 0 },
  ];
  const button = (t: { key: string; label: string; count?: number }) => (
    <button key={t.key} className={tab === t.key ? 'active' : ''} aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
      {t.label}{!!t.count && <b className="task-badge">{t.count > 99 ? '99+' : t.count}</b>}
    </button>
  );
  return (
    <>
      <PageTitle title="وارد واتساب" subtitle="عرض ومراجعة فقط. لا تؤثر الرسائل على الفواتير أو المخزون أو الحسابات" />
      {status && !status.configured && <div className="card wa-off">ربط واتساب غير مفعّل على السيرفر، ولن تصل رسائل جديدة حتى يتم تفعيله.</div>}
      <div className="wa-tabs">
        {inbox.map(button)}
        {user?.isPrimary && <><span className="wa-tabs-gap" />{manage.map(button)}</>}
      </div>
      {tab === 'senders' ? <SendersManager /> : tab === 'sections' ? <SectionsManager />
        : <Messages key={tab} blocked={tab === 'blocked'} sectionId={tab === 'all' || tab === 'blocked' ? '' : tab} />}
    </>
  );
}
