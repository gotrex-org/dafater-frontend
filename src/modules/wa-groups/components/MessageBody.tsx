'use client';

import { QTY } from '@/lib/format';
import { ReadyMedia } from '../../whatsapp/components/MessageMedia';
import { cairoTime, shortDay, typeLabel } from '../../whatsapp/format';
import { waGroupsApi } from '../api';
import { DIRECTION, RECORD, paperTotal, type GroupMessage } from '../dtos';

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
  const total = paperTotal(m.movements, m.docTotal);
  const party = m.movements.find((x) => x.partyName)?.partyName;
  const paper = [party && `${m.movements[0].direction === 'IN' ? 'المورد' : 'العميل'}: ${party}`, m.docNo && `إذن رقم ${m.docNo}`, m.docDate && `بتاريخ ${m.docDate.split('-').reverse().join('/')}`].filter(Boolean).join('، ');
  return (
    <span className="wg-read">
      {paper && <span className="wg-paper">{paper}</span>}
      {m.readStatus === 'UNCLEAR' && <b className="wg-ask">{m.question ?? 'غير واضحة'}</b>}
      {m.movements.map((x) => (
        <span key={x.id}><i className={`wg-dir ${x.direction}`}>{DIRECTION[x.direction]}</i> {QTY(x.qty)} {x.unit} {x.item}{x.price !== null && <b className="wg-price"> × {QTY(x.price)} = {QTY(x.qty * x.price)}</b>}{x.vehicleNo && `، عربية ${x.vehicleNo}`}{x.recordType && <small className="muted"> ({x.recordUid ? `سُجلت: ${RECORD[x.recordType]}` : 'لا تُسجل'})</small>}</span>
      ))}
      {total && !(total.same === false && m.question) && <span className={total.same === false ? 'wg-ask' : 'wg-total'}>الإجمالي {QTY(total.sum)}{total.same ? '، مطابق للورقة' : total.same === false ? `، والمكتوب في الورقة ${QTY(m.docTotal!)}` : ''}</span>}
      {m.sameDoc && !m.movements.some((x) => x.recordUid) && <span className="wg-ask">إذن رقم {m.docNo} سُجل من رسالة {shortDay(m.sameDoc)} {cairoTime(m.sameDoc)}. راجعها قبل التسجيل</span>}
      {!m.movements.length && m.readStatus === 'READ' && <span className="muted">ليست بضاعة</span>}
    </span>
  );
}
