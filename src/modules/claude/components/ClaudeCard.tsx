'use client';

import { ReactNode, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

/** إطار الشاشتين خارج أقسام البرنامج. بدون دخول: شاشة الدخول، ثم رجوع إلى نفس الرابط. */
export function ClaudeCard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !user) router.replace('/login'); }, [user, loading, router]);
  return (
    <main className="login-bg claude-bg">
      <div className="login-card">
        <div className="logo">دفا<b>تر</b></div>
        {loading || !user ? <p className="muted">جاري التحميل…</p> : children}
      </div>
    </main>
  );
}
