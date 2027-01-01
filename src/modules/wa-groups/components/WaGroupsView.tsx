'use client';

import { useState } from 'react';
import { PageTitle } from '@/components/common';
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

function GroupPanel({ group, canRead, onBack, onOpen }: { group: WaGroup; canRead: boolean; onBack: () => void; onOpen: (id: string) => void }) {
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
      {tab === 'messages' && <MessagesTab group={group} show={show} setShow={setShow} onOpen={onOpen} />}
      {tab === 'teach' && <TeachTab group={group} canRead={canRead} />}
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
        {link && !link.reader && <div className="card wa-off">القراءة التلقائية غير مفعّلة على السيرفر. الرسائل تصل، ويمكنك كتابة قراءتها بنفسك.</div>}
        {link?.readerError && <div className="card wa-off">{link.readerError}</div>}
        {link && (
          <div className="wg-layout" data-open={!!picked && !!group}>
            <aside>
              <LinkCard link={link} />
              {groups && <GroupList groups={groups} linked={link.linked} busy={link.phase !== 'idle'} current={group?.id} onOpen={setPicked} />}
            </aside>
            {group ? <GroupPanel key={group.id} group={group} canRead={link.reader} onBack={() => setPicked('')} onOpen={setMessage} />
              : <section className="wg-main wg-start"><p className="muted">{user?.isPrimary ? 'اكتب اسم الجروب كما هو في واتساب، واربط الرقم. سيبحث دفاتر عنه ويخبرك هل وجده.' : 'لا توجد جروبات بعد.'}</p></section>}
          </div>
        )}
        {message && group && !prepare && <MessagePanel key={message} id={message} group={group} onClose={() => setMessage('')} onPrepare={setPrepare} />}
      </div>
    </>
  );
}
