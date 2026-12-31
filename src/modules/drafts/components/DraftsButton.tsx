'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useDrafts, type StoredDraft } from '@/lib/drafts';
import { DraftList } from './DraftList';

/** زر «المسودات» في قائمة الفواتير أو الكشوفات. لا يظهر بدون مسودات. */
export function DraftsButton({ type }: { type: StoredDraft['type'] }) {
  const { user } = useAuth();
  const drafts = useDrafts(user?.id).filter((d) => d.type === type);
  const [open, setOpen] = useState(false);
  if (!drafts.length) return null;
  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>المسودات ({drafts.length})</button>
      {open && (
        <div className="modal-overlay" onClick={() => setOpen(false)}>
          <div className="modal start-panel" role="dialog" aria-modal="true" aria-label="المسودات" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><b>المسودات</b><button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label="إغلاق">×</button></div>
            <div className="modal-body modal-scroll"><DraftList drafts={drafts} onOpened={() => setOpen(false)} /></div>
          </div>
        </div>
      )}
    </>
  );
}
