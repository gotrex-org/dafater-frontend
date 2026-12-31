'use client';

import { useEffect, useState } from 'react';
import { JUST_LOGGED_IN, useAuth } from '@/lib/auth';
import { useDrafts } from '@/lib/drafts';
import { useWindows } from '@/lib/windows';
import { Spinner } from '@/components/common';
import { DraftList, draftsQuestion } from '../../drafts/components/DraftList';
import { tasksCount } from '../api';
import { useDailyTasks } from '../hooks';
import { OPEN_DAILY_TASKS } from '../open';
import { TaskSections } from './TaskSections';

/**
 * نافذة البداية: بعد الدخول «مهام معلقة» وأولها المسودات، وبعد تحديث الصفحة
 * المسودات فقط. نافذة واحدة، ولا تظهر فوق نافذة أخرى (blocked).
 */
export function StartPanel({ blocked }: { blocked: boolean }) {
  const { user } = useAuth();
  const { overlayOpen } = useWindows();
  const drafts = useDrafts(user?.id);
  const [loggedIn] = useState(() => sessionStorage.getItem(JUST_LOGGED_IN) === '1');
  const [mode, setMode] = useState<'tasks' | 'drafts' | null>(null);
  // العرض التلقائي مرة واحدة: بعد ظهور الصفحة، وبعد إغلاق أي نافذة فُتحت من إشعار
  const [waiting, setWaiting] = useState(true);

  useEffect(() => { sessionStorage.removeItem(JUST_LOGGED_IN); }, []);

  const { data, isLoading, error, refetch } = useDailyTasks();

  const settled = !loggedIn || !!data || !!error;
  useEffect(() => {
    if (!waiting || blocked || overlayOpen || !settled) return;
    // مهلة قصيرة لقراءة المسودات بعد أول عرض
    const t = setTimeout(() => {
      setWaiting(false);
      if (loggedIn && data && tasksCount(data)) setMode('tasks');
      else if (drafts.length) setMode('drafts');
    }, 300);
    return () => clearTimeout(t);
  }, [waiting, blocked, overlayOpen, settled, loggedIn, data, drafts.length]);

  useEffect(() => {
    const open = () => { setWaiting(false); setMode('tasks'); refetch(); };
    window.addEventListener(OPEN_DAILY_TASKS, open);
    return () => window.removeEventListener(OPEN_DAILY_TASKS, open);
  }, [refetch]);

  const close = () => setMode(null);
  // آخر مسودة حُذفت من النافذة نفسها
  const empty = mode === 'drafts' && !drafts.length;
  useEffect(() => { if (empty) setMode(null); }, [empty]);
  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode]);

  if (!mode || empty) return null;
  const title = mode === 'tasks' ? 'مهام معلقة' : 'مسودات لم تكتمل';
  return (
    <div className="modal-overlay" onClick={close}>
      <div
        className="modal start-panel" role="dialog" aria-modal="true" aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head"><b>{title}</b><button className="btn btn-ghost btn-sm" onClick={close} aria-label="إغلاق">×</button></div>
        <div className="modal-body modal-scroll">
          {drafts.length > 0 && (
            <section className="task-section">
              <h3>{draftsQuestion(drafts)}</h3>
              <DraftList drafts={drafts} onOpened={close} />
            </section>
          )}
          {mode === 'tasks' && (isLoading ? <Spinner /> : error && !data ? (
            <div className="err-text" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              تعذر تحميل المهام المعلقة.
              <button className="btn btn-ghost btn-sm" onClick={() => refetch()}>إعادة المحاولة</button>
            </div>
          ) : data && (tasksCount(data)
            ? <TaskSections tasks={data} onOpened={close} />
            : !drafts.length && <div className="muted" style={{ padding: '14px 0' }}>لا توجد مهام معلقة.</div>
          ))}
        </div>
      </div>
    </div>
  );
}
