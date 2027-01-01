'use client';

import { QTY } from '@/lib/format';
import { ReadyMedia } from '../../whatsapp/components/MessageMedia';
import { cairoTime, typeLabel } from '../../whatsapp/format';
import { waGroupsApi } from '../api';
import { DIRECTION, RECORD, type GroupMessage } from '../dtos';

/** الرسالة الأصلية كما وصلت. */
export function MessageBody({ m }: { m: GroupMessage }) {
  return (
    <>
      <header><b>{m.fromMe ? 'أنت' : m.senderName ?? 'غير معروف'}</b><time>{cairoTime(m.sentAt)}</time></header>
      {m.type !== 'text' && !m.hasFile && <p className="wa-kind">{typeLabel(m.type)}{m.mediaError && `: ${m.mediaError}`}</p>}
      {m.hasFile && <ReadyMedia m={m} load={waGroupsApi.media} />}
      {m.text && <p className="wa-text">{m.text}</p>}
      {m.typed && <blockquote>كتبت: {m.typed}</blockquote>}
      {m.revoked ? <p className="wa-changed">حذفها المرسل، ولا تدخل في الملخص</p> : m.edited && <p className="wa-kind">عدّلها المرسل</p>}
    </>
  );
}

/** ما فهمه الـ agent من الرسالة. */
export function ReadingText({ m }: { m: GroupMessage }) {
  if (m.revoked) return null;
  if (m.readStatus === 'PENDING') return <span className="wg-read muted">لم تُقرأ بعد</span>;
  if (m.readStatus === 'FAILED') return <span className="wg-read muted">تعذرت قراءتها، وستتم إعادة المحاولة</span>;
  return (
    <span className="wg-read">
      {m.readStatus === 'UNCLEAR' && <b className="wg-ask">{m.question ?? 'غير واضحة'}</b>}
      {m.movements.map((x) => (
        <span key={x.id}><i className={`wg-dir ${x.direction}`}>{DIRECTION[x.direction]}</i> {QTY(x.qty)} {x.unit} {x.item}{x.vehicleNo && `، عربية ${x.vehicleNo}`}{x.recordType && <small className="muted"> ({x.recordUid ? `سُجلت: ${RECORD[x.recordType]}` : 'لا تُسجل'})</small>}</span>
      ))}
      {!m.movements.length && m.readStatus === 'READ' && <span className="muted">ليست بضاعة</span>}
    </span>
  );
}
