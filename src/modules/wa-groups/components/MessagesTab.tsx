'use client';

import { Fragment } from 'react';
import { cairoDay, dayTitle } from '../../whatsapp/format';
import { RECORD, type GroupMessage, type WaGroup } from '../dtos';
import { useGroupMessages } from '../hooks';
import { MessageBody, ReadingText } from './MessageBody';
import type { Prepare } from './MessagePanel';

export type Show = '' | 'goods' | 'open' | 'unclear';
const SHOW: [Show, string][] = [['', 'الكل'], ['open', 'لم تُسجل'], ['goods', 'بضاعة'], ['unclear', 'غير واضحة']];

/** تسجيل مباشر من الرسالة: قراءة واضحة لم تُسجل، بنوع التسجيل المعتاد للجروب. */
function RecordButton({ m, group, onPrepare }: { m: GroupMessage; group: WaGroup; onPrepare: (p: Prepare) => void }) {
  const next = m.readStatus === 'READ' ? m.movements.find((x) => !x.recordType) : undefined;
  const type = next && (next.direction === 'IN' ? group.recordIn : group.recordOut);
  if (!next || !type || type === 'NONE') return null;
  return <button className="btn btn-primary btn-sm" onClick={() => onPrepare({ message: m, direction: next.direction, type, always: false })}>تسجيل {RECORD[type]}</button>;
}

export function MessagesTab({ group, show, setShow, onOpen, onPrepare }: { group: WaGroup; show: Show; setShow: (s: Show) => void; onOpen: (id: string) => void; onPrepare: (p: Prepare) => void }) {
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } = useGroupMessages(group.id, show);
  // الأحدث أولاً، والحاوية معكوسة: تُفتح على آخر رسالة ويبقى المكان عند تحميل الأقدم
  const list = (data?.pages ?? []).flatMap((p) => [...p.data].reverse());
  return (
    <>
      <div className="toolbar"><div className="wa-statuses">
        {SHOW.map(([key, label]) => <button key={key} className={`btn btn-sm ${show === key ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setShow(key)}>{label}{key === 'open' && !!group.open && ` (${group.open})`}</button>)}
      </div></div>
      <div className="wa-chat wg-chat">
        {list.map((m, i) => {
          const day = cairoDay(m.sentAt);
          return (
            <Fragment key={m.id}>
              <article className="wa-msg" data-status={m.readStatus === 'UNCLEAR' ? 'NEW' : 'REVIEWED'}>
                <MessageBody m={m} />
                {!m.revoked && <footer className="wg-foot"><ReadingText m={m} /><span className="wg-actions"><RecordButton m={m} group={group} onPrepare={onPrepare} /><button className="btn btn-ghost btn-sm" onClick={() => onOpen(m.id)}>{m.readStatus === 'UNCLEAR' ? 'مراجعة' : 'تعديل'}</button></span></footer>}
              </article>
              {(i === list.length - 1 || cairoDay(list[i + 1].sentAt) !== day) && <h3 className="wa-day"><span>{dayTitle(day)}</span></h3>}
            </Fragment>
          );
        })}
        {hasNextPage && <button className="btn btn-ghost btn-sm wa-older" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? 'جاري التحميل…' : 'عرض رسائل أقدم'}</button>}
        {!list.length && <p className="wa-empty">{isLoading ? 'جاري التحميل…' : error ? error.message : show === 'open' ? 'لا توجد بضاعة لم تُسجل' : show === 'unclear' ? 'لا توجد رسائل تحتاج مراجعة' : 'لا توجد رسائل'}</p>}
      </div>
    </>
  );
}
