'use client';

import { useState } from 'react';
import { PageTitle } from '@/components/common';
import { toast } from '@/lib/toast';
import { useAuth } from '@/lib/auth';
import type { WaGroup } from '../dtos';
import { useGroups, useLink } from '../hooks';
import { GroupList } from './GroupList';
import { LinkCard } from './LinkCard';
import { MessagePanel, type Prepare } from './MessagePanel';
import { MessagesTab, type Show } from './MessagesTab';
import { PrepareRecord } from './PrepareRecord';
import { SummaryTab } from './SummaryTab';
import { TeachTab } from './TeachTab';

type Tab = 'summary' | 'messages' | 'teach';
const TABS: [Tab, string][] = [['summary', 'الملخص'], ['messages', 'الرسائل'], ['teach', 'تعليم الـ agent']];

const ASK = 'اقرأ رسائل الجروبات الجديدة في دفاتر';

/** بدون مفتاح على السيرفر: القراءة يطلبها المستخدم من Claude المربوط بدفاتر. */
function AskClaude({ waiting }: { waiting: number }) {
  const copy = () => navigator.clipboard.writeText(ASK).then(() => toast.success('تم النسخ'), () => toast.error('تعذر النسخ'));
  return (
    <div className="card wa-off wg-claude">
      <div><b>رسائل تنتظر القراءة: {waiting}</b><p>افتح Claude المربوط بدفاتر واكتب: «{ASK}»</p></div>
      <button className="btn btn-primary btn-sm" onClick={copy}>نسخ الجملة</button>
    </div>
  );
}

function GroupPanel({ group, onBack, onOpen, onPrepare }: { group: WaGroup; onBack: () => void; onOpen: (id: string) => void; onPrepare: (p: Prepare) => void }) {
  const [tab, setTab] = useState<Tab>('summary');
  const [show, setShow] = useState<Show>('');
  return (
    <section className="wg-main">
      <div className="wg-title"><button className="btn btn-ghost btn-sm wg-back" onClick={onBack}>→ الجروبات</button><h2>{group.name}</h2></div>
      <div className="wa-tabs">
        {TABS.map(([key, label]) => (
          <button key={key} className={tab === key ? 'active' : ''} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}{key === 'messages' && !!group.review && <b className="task-badge">{group.review}</b>}</button>
        ))}
      </div>
      {tab === 'summary' && <SummaryTab group={group} onOpen={onOpen} onUnclear={() => { setShow('unclear'); setTab('messages'); }} />}
      {tab === 'messages' && <MessagesTab group={group} show={show} setShow={setShow} onOpen={onOpen} onPrepare={onPrepare} />}
      {tab === 'teach' && <TeachTab group={group} />}
    </section>
  );
}

export function WaGroupsView() {
  const { user } = useAuth();
  const { data: link, error } = useLink();
  const { data: groups } = useGroups();
  const [picked, setPicked] = useState('');
  const [message, setMessage] = useState('');
  const [prepare, setPrepare] = useState<Prepare | null>(null);
  // جروب لم يُعثر عليه يُصحح اسمه من القائمة، ولا يُفتح
  const selected = (groups ?? []).filter((g) => g.status === 'FOUND' || g.status === 'SEARCHING');
  // على الكمبيوتر يُفتح أول جروب، وعلى الموبايل تظهر القائمة حتى يختار
  const group = selected.find((g) => g.id === picked) ?? selected[0];
  const close = () => { setPrepare(null); setMessage(''); };
  return (
    <>
      {/* الشاشة تبقى مكانها تحت نموذج التسجيل، فيرجع المستخدم إلى نفس الموضع */}
      {prepare && group && <PrepareRecord p={prepare} group={group} onClose={close} />}
      <div hidden={!!prepare}>
        <PageTitle title="جروبات واتساب" subtitle="ما نزل المخزن وما اترفع منه، من رسائل الجروبات" />
        {error && <p className="err-text">{error.message}</p>}
        {link && !link.reader && !!link.waiting && <AskClaude waiting={link.waiting} />}
        {link?.readerError && <div className="card wa-off">{link.readerError}</div>}
        {link && (
          <div className="wg-layout" data-open={!!picked && !!group}>
            <aside>
              <LinkCard link={link} />
              {groups && <GroupList groups={groups} linked={link.linked} busy={link.phase !== 'idle'} current={group?.id} onOpen={setPicked} />}
            </aside>
            {group ? <GroupPanel key={group.id} group={group} onBack={() => setPicked('')} onOpen={setMessage} onPrepare={setPrepare} />
              : <section className="wg-main wg-start"><p className="muted">{user?.linksWa ? 'اكتب اسم الجروب كما هو في واتساب، واربط الرقم. سيبحث دفاتر عنه ويخبرك هل وجده.' : 'لا توجد جروبات بعد.'}</p></section>}
          </div>
        )}
        {message && group && !prepare && <MessagePanel key={message} id={message} group={group} onClose={() => setMessage('')} onPrepare={setPrepare} />}
      </div>
    </>
  );
}
