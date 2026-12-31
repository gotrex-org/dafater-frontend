'use client';

import type { MessageStatus, WhatsAppMessage, WhatsAppSection } from '../dtos';
import { cairoTime, phoneText, typeLabel } from '../format';
import { useSetMessageSection, useSetMessageStatus } from '../hooks';
import { MessageMedia } from './MessageMedia';

const PLAIN = ['text', 'image', 'audio', 'video', 'document', 'sticker', 'button', 'interactive'];

interface Props {
  m: WhatsAppMessage;
  /** للمالك: الأقسام التي يمكن النقل إليها. بدونها يظهر اسم القسم فقط */
  sections?: WhatsAppSection[];
  onAllow?: (m: WhatsAppMessage) => void;
}

function SectionPicker({ m, sections }: { m: WhatsAppMessage; sections: WhatsAppSection[] }) {
  const move = useSetMessageSection();
  const current = m.section;
  return (
    <select
      className="wa-section" aria-label="القسم" title="نقل الرسالة إلى قسم آخر" data-empty={!current}
      value={current?.id ?? ''} disabled={move.isPending} onChange={(e) => move.mutate({ id: m.id, sectionId: e.target.value })}
    >
      {!current && <option value="" disabled>اختر القسم</option>}
      {current && !sections.some((s) => s.id === current.id) && <option value={current.id} disabled>{current.name} (موقوف)</option>}
      {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  );
}

export function MessageItem({ m, sections, onAllow }: Props) {
  const set = useSetMessageStatus();
  const to = (status: MessageStatus) => set.mutate({ id: m.id, status });
  return (
    <article className="wa-msg" data-status={m.status}>
      <header>
        <b>{m.sender?.name ?? m.profileName ?? 'مرسل غير معروف'}</b>
        {m.sender ? m.sender.warehouse && <span className="muted">{m.sender.warehouse.name}</span> : <span className="muted" dir="ltr">{phoneText(m.phone)}</span>}
        <time dateTime={m.sentAt}>{cairoTime(m.sentAt)}</time>
      </header>
      {m.isReply && (
        <blockquote>
          {m.replyTo ? <><b>{m.replyTo.senderName}</b> {m.replyTo.text ?? typeLabel(m.replyTo.type)}</> : 'رد على رسالة غير موجودة هنا'}
        </blockquote>
      )}
      <MessageMedia m={m} />
      {!PLAIN.includes(m.type) && <p className="wa-kind">{typeLabel(m.type)}</p>}
      {m.text && <p className="wa-text">{m.text}</p>}
      {m.changedLater && <p className="wa-changed">{m.changedLater === 'edit' ? 'عدّل المرسل هذه الرسالة لاحقاً' : 'حذف المرسل هذه الرسالة لاحقاً'}</p>}
      <footer>
        {m.status === 'NEW' ? (
          <>
            <button className="btn btn-primary btn-sm" disabled={set.isPending} onClick={() => to('REVIEWED')}>تمت المراجعة</button>
            <button className="btn btn-ghost btn-sm" disabled={set.isPending} onClick={() => to('IGNORED')}>تجاهل</button>
          </>
        ) : (
          <>
            <span className="wa-done">
              {m.status === 'REVIEWED' ? '✓ تمت المراجعة' : 'تم التجاهل'}{m.reviewedBy && ` · ${m.reviewedBy.name}`}{m.reviewedAt && ` · ${cairoTime(m.reviewedAt)}`}
            </span>
            <button className="btn btn-ghost btn-sm" disabled={set.isPending} onClick={() => to('NEW')}>تراجع</button>
          </>
        )}
        {sections?.length ? <SectionPicker m={m} sections={sections} /> : m.section && <span className="muted">{m.section.name}</span>}
        {onAllow && <button className="btn btn-ghost btn-sm" onClick={() => onAllow(m)}>السماح لهذا المرسل</button>}
      </footer>
    </article>
  );
}
