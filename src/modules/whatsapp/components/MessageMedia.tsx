'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { WhatsAppMessage } from '../dtos';
import { typeLabel } from '../format';
import { useMediaUrl, useRetryMedia } from '../hooks';

function ImageViewer({ url, onClose }: { url: string; onClose: () => void }) {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <div className="wa-viewer" role="dialog" aria-label="عرض الصورة" onClick={onClose}>
      <div className="wa-viewer-bar" onClick={(e) => e.stopPropagation()}>
        <button className="btn btn-ghost btn-sm" onClick={() => setFull(!full)}>{full ? 'ملء الشاشة' : 'تكبير'}</button>
        <a className="btn btn-ghost btn-sm" href={url} download="whatsapp">تنزيل</a>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>إغلاق</button>
      </div>
      <div className="wa-viewer-body" data-full={full}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" onClick={(e) => { e.stopPropagation(); setFull(!full); }} />
      </div>
    </div>,
    document.body,
  );
}

type MediaOf = Pick<WhatsAppMessage, 'id' | 'type' | 'text' | 'mediaMime' | 'mediaName'>;
/** load: من أين يُطلب الملف، والافتراضي وارد واتساب. */
export function ReadyMedia({ m, load }: { m: MediaOf; load?: (id: string) => Promise<Blob> }) {
  const mime = m.mediaMime ?? '';
  const kind = /^image\/(jpeg|png|webp|gif)/.test(mime) ? 'image' : /^audio\//.test(mime) ? 'audio' : /^video\//.test(mime) ? 'video' : 'file';
  const ref = useRef<HTMLDivElement>(null);
  // الصورة والصوت عند ظهورهما على الشاشة، والفيديو والملف بالضغط
  const [wanted, setWanted] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [unplayable, setUnplayable] = useState(false);
  const { url, isError, isFetching, refetch } = useMediaUrl(m.id, wanted, load);

  useEffect(() => {
    if (wanted || !ref.current || (kind !== 'image' && kind !== 'audio')) return;
    const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setWanted(true); }, { root: ref.current.closest('.wa-chat'), rootMargin: '600px 0px' });
    seen.observe(ref.current);
    return () => seen.disconnect();
  }, [wanted, kind]);

  const name = m.mediaName ?? typeLabel(m.type);
  const save = (u: string) => <a className="btn btn-ghost btn-sm" href={u} download={m.mediaName ?? 'whatsapp'}>تنزيل {name}</a>;
  let body;
  if (isError) body = <button className="btn btn-ghost btn-sm" onClick={() => refetch()}>تعذر فتح الملف. إعادة المحاولة</button>;
  else if (!url) {
    body = kind === 'image' || kind === 'audio'
      ? <div className={`wa-media-wait ${kind}`}>جاري التحميل…</div>
      : <button className="btn btn-ghost btn-sm" disabled={isFetching} onClick={() => setWanted(true)}>{isFetching ? 'جاري التحميل…' : `فتح ${name}`}</button>;
  } else if (kind === 'image') {
    body = (
      <button className="wa-thumb" onClick={() => setZoom(true)} aria-label="تكبير الصورة">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={m.text ?? 'صورة'} />
      </button>
    );
  } else if (unplayable) body = <div><p className="muted">لا يمكن تشغيل هذا الملف في المتصفح.</p>{save(url)}</div>;
  else if (kind === 'audio') body = <audio controls preload="metadata" src={url} onError={() => setUnplayable(true)} />;
  else if (kind === 'video') body = <video controls playsInline src={url} onError={() => setUnplayable(true)} />;
  else body = save(url);
  return <div ref={ref} className="wa-media">{body}{zoom && url && <ImageViewer url={url} onClose={() => setZoom(false)} />}</div>;
}

export function MessageMedia({ m }: { m: WhatsAppMessage }) {
  const retry = useRetryMedia();
  if (m.mediaStatus === 'NONE') return null;
  if (m.mediaStatus === 'READY') return <ReadyMedia m={m} />;
  const label = m.mediaName ?? typeLabel(m.type);
  const again = (text: string) => <button className="btn btn-ghost btn-sm" disabled={retry.isPending} onClick={() => retry.mutate(m.id)}>{text}</button>;
  return (
    <div className="wa-media wa-media-state" data-failed={m.mediaStatus === 'FAILED'}>
      {m.mediaStatus === 'HELD' && <><span>{label}: لم يتم تنزيله لأن الرقم غير مسموح.</span>{again('تنزيل الملف')}</>}
      {m.mediaStatus === 'FAILED' && <><span>{label}: تعذر التنزيل.</span>{again('إعادة المحاولة')}</>}
      {m.mediaStatus === 'PENDING' && (m.mediaAttempts
        ? <><span>{label}: لم يتم التنزيل بعد. ستتم إعادة المحاولة تلقائياً.</span>{again('إعادة المحاولة الآن')}</>
        : <span>{label}: جاري التنزيل…</span>)}
    </div>
  );
}
