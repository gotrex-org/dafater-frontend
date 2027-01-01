'use client';

import { Fragment } from 'react';
import { cairoDay, dayTitle } from '../../whatsapp/format';
import type { WaGroup } from '../dtos';
import { useGroupMessages } from '../hooks';
import { MessageBody, ReadingText } from './MessageBody';

export type Show = '' | 'goods' | 'unclear';
const SHOW: [Show, string][] = [['', 'الكل'], ['goods', 'بضاعة'], ['unclear', 'غير واضحة']];

export function MessagesTab({ group, show, setShow, onOpen }: { group: WaGroup; show: Show; setShow: (s: Show) => void; onOpen: (id: string) => void }) {
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } = useGroupMessages(group.id, show);
  // الأحدث أولاً، والحاوية معكوسة: تُفتح على آخر رسالة ويبقى المكان عند تحميل الأقدم
  const list = (data?.pages ?? []).flatMap((p) => [...p.data].reverse());
  return (
    <>
      <div className="toolbar"><div className="wa-statuses">
        {SHOW.map(([key, label]) => <button key={key} className={`btn btn-sm ${show === key ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setShow(key)}>{label}</button>)}
      </div></div>
      <div className="wa-chat wg-chat">
        {list.map((m, i) => {
          const day = cairoDay(m.sentAt);
          return (
            <Fragment key={m.id}>
              <article className="wa-msg" data-status={m.readStatus === 'UNCLEAR' ? 'NEW' : 'REVIEWED'}>
                <MessageBody m={m} />
                {!m.revoked && <footer><ReadingText m={m} /><button className="btn btn-ghost btn-sm" onClick={() => onOpen(m.id)}>{m.readStatus === 'UNCLEAR' ? 'مراجعة' : 'تعديل'}</button></footer>}
              </article>
              {(i === list.length - 1 || cairoDay(list[i + 1].sentAt) !== day) && <h3 className="wa-day"><span>{dayTitle(day)}</span></h3>}
            </Fragment>
          );
        })}
        {hasNextPage && <button className="btn btn-ghost btn-sm wa-older" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? 'جاري التحميل…' : 'عرض رسائل أقدم'}</button>}
        {!list.length && <p className="wa-empty">{isLoading ? 'جاري التحميل…' : error ? error.message : show === 'unclear' ? 'لا توجد رسائل تحتاج مراجعة' : 'لا توجد رسائل'}</p>}
      </div>
    </>
  );
}
