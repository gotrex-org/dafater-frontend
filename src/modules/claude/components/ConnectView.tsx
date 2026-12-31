'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { takeTarget } from '@/lib/push';
import type { ApproveDto } from '../dtos';
import { useApproveConnect } from '../hooks';
import { ClaudeCard } from './ClaudeCard';

/** طلب الربط كما يصل من Claude في الرابط. null = ناقص أو بطريقة غير مدعومة. */
function requestFrom(search: string): ApproveDto | null {
  const q = new URLSearchParams(search);
  const clientId = q.get('client_id');
  const redirectUri = q.get('redirect_uri');
  const codeChallenge = q.get('code_challenge');
  if (!clientId || !redirectUri || !codeChallenge) return null;
  if (q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256') return null;
  return { clientId, redirectUri, codeChallenge, state: q.get('state') ?? undefined };
}

export function ConnectView() {
  const { user, logout } = useAuth();
  const [req, setReq] = useState<ApproveDto | null | undefined>(undefined);
  const [refused, setRefused] = useState(false);
  const approve = useApproveConnect();
  useEffect(() => { setReq(requestFrom(location.search)); }, []);

  const allow = () => {
    if (!req || approve.isPending || approve.isSuccess) return;
    approve.mutate(req, { onSuccess: ({ redirect }) => { takeTarget(); location.replace(redirect); } });
  };
  const local = !!req && !req.redirectUri.startsWith('https://claude.ai/');

  return (
    <ClaudeCard>
      {req === undefined ? null
        : req === null ? <p className="err-text" role="alert">رابط الربط غير مكتمل. ابدأ الربط من Claude مرة أخرى</p>
        : refused ? <p role="status">لم يتم الربط. يمكنك إغلاق هذه الصفحة.</p> : (
          <>
            <h1 className="claude-title">ربط Claude بدفاتر</h1>
            <p className="muted">
              الحساب: <b>{user?.name}</b>{' '}
              <button className="claude-link" onClick={logout}>تغيير الحساب</button>
            </p>
            {local && <p className="muted">الربط مع Claude على هذا الجهاز.</p>}
            <ul className="claude-list">
              <li>يقرأ ما تراه أنت في دفاتر، وتُرسل هذه البيانات إلى خدمة Claude للرد عليك.</li>
              <li>يجهّز حركات نقدية فقط. لا تُسجَّل أي حركة قبل تأكيدك من دفاتر.</li>
              <li>لا يعدّل ولا يحذف أي شيء.</li>
            </ul>
            <p className="muted claude-hint">وافق فقط إذا بدأت الربط بنفسك من Claude.</p>
            {approve.error && <p className="err-text" role="alert">{(approve.error as Error).message}</p>}
            <div className="claude-actions">
              <button className="btn btn-primary" onClick={allow} disabled={approve.isPending || approve.isSuccess}>
                {approve.isPending || approve.isSuccess ? 'جاري الربط…' : 'موافقة'}
              </button>
              <button className="btn btn-ghost" onClick={() => { takeTarget(); setRefused(true); }} disabled={approve.isPending || approve.isSuccess}>رفض</button>
            </div>
          </>
        )}
    </ClaudeCard>
  );
}
