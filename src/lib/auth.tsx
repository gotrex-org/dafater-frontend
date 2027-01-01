'use client';

import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { setToken } from './api';
import { authApi } from '@/modules/auth/api';
import type { AuthUser } from './types';
import { rememberTarget } from './push';
import { enterApp, leaveApp } from './drafts';

const USER_KEY = 'dafater-user';
const TOKEN_KEY = 'dafater-token';
// آخر حركة فعلية للمستخدم (ماوس/كيبورد) — محفوظة برة الصفحة عشان العداد يكمل لو
// اللابتوب نام أو البراوزر اتقفل. نفس مدة الخمول على السيرفر (SESSION_IDLE_MINUTES).
const ACTIVITY_KEY = 'dafater-last-activity';
const IDLE_MS = 30 * 60 * 1000; // 30 minutes
const ACTIVITY_WRITE_MS = 15_000;
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'] as const;

const lastActivity = () => Number(localStorage.getItem(ACTIVITY_KEY) || 0);
const markActivity = () => localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
const idleExpired = () => Date.now() - lastActivity() > IDLE_MS;

// مسح الدخول من البراوزر وفتح صفحة الدخول من جديد بالكامل (مش تنقّل جوه التطبيق)،
// فما يفضلش أي حاجة من المستخدم السابق في الذاكرة، وزرار الرجوع ما يرجّعهاش.
function clearAndGoToLogin() {
  leaveApp(); // حفظ مسودات الفواتير والكشوف المفتوحة قبل إعادة التحميل
  setToken(null);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(ACTIVITY_KEY);
  // /order صفحة طلب عامة من غير دخول — نفس استثناء الـ 401 في api.ts
  if (!location.pathname.startsWith('/login') && !location.pathname.startsWith('/order')) location.replace('/login');
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (userId: string, pin: string) => Promise<void>;
  logout: () => void;
  can: (view: string) => boolean;
  syncUser: (patch: Partial<AuthUser>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutRef = useRef<() => void>(() => {});

  useEffect(() => {
    rememberTarget();
    // Load user from localStorage immediately (no flash on refresh)
    // فتح تاني يوم / بعد نوم اللابتوب: آخر حركة عدى عليها أكتر من مدة الخمول → خروج.
    if (localStorage.getItem(USER_KEY) && idleExpired()) {
      authApi.logout().catch(() => {});
      clearAndGoToLogin();
      setLoading(false);
      return;
    }
    const raw = typeof window !== 'undefined' ? localStorage.getItem(USER_KEY) : null;
    let hasLocal = false;
    if (raw) {
      try {
        setUser(JSON.parse(raw));
        hasLocal = true;
      } catch { /* ignore */ }
    }
    if (!hasLocal) { setLoading(false); return; }
    // Refresh from server so admin changes (ledgerPartyIds, views, etc.)
    // take effect immediately without requiring re-login
    authApi.me().then((fresh) => {
      localStorage.setItem(USER_KEY, JSON.stringify(fresh));
      setUser(fresh);
    }).catch(() => {
      // 401 → api interceptor clears localStorage and redirects to /login
    }).finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string) => {
    const res = await authApi.login({ username, password });
    enterApp();
    setToken(res.token);
    markActivity();
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    setUser(res.user);
  };

  // الخروج: الجلسة تتقفل على السيرفر الأول (التوكن ما يشتغلش تاني)، وبعدين مسح وإعادة تحميل.
  // مسح التوكن بيوصل للتابات التانية بحدث storage فتخرج هي كمان.
  const logout = () => {
    const done = () => { setUser(null); clearAndGoToLogin(); };
    authApi.logout().catch(() => {}).finally(done);
  };

  // keep logoutRef in sync so the idle handler always calls the latest version
  logoutRef.current = logout;

  // idle-logout: attach listeners only while a user is logged in
  useEffect(() => {
    if (!user) return;

    // العداد بيتحسب من آخر حركة محفوظة (مشتركة بين التابات)، مش من وقت تشغيله — فحركة
    // في تاب تانية بتمد الجلسة، ونوم اللابتوب ما يصفّرهوش.
    const schedule = () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      const left = IDLE_MS - (Date.now() - lastActivity());
      idleTimer.current = setTimeout(() => {
        if (idleExpired()) logoutRef.current();
        else schedule();
      }, Math.max(1000, left));
    };
    let lastWrite = 0;
    const onActivity = () => {
      if (idleExpired()) { logoutRef.current(); return; }
      if (Date.now() - lastWrite < ACTIVITY_WRITE_MS) return;
      lastWrite = Date.now();
      markActivity();
      schedule();
    };
    // رجوع للتاب أو صحيان من النوم أو رجوع بزرار الرجوع (نسخة الصفحة المحفوظة في البراوزر).
    const recheck = () => {
      if (!localStorage.getItem(TOKEN_KEY) || idleExpired()) { logoutRef.current(); return; }
      schedule();
    };
    const onVisible = () => { if (document.visibilityState === 'visible') recheck(); };
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) recheck(); };
    // تاب تانية عملت خروج أو دخلت بمستخدم تاني → التاب دي تتحمّل من جديد.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== TOKEN_KEY) return;
      if (!e.newValue) clearAndGoToLogin();
      else { leaveApp(); location.reload(); }
    };

    if (!lastActivity()) markActivity();
    schedule();
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', recheck);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('storage', onStorage);

    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', recheck);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('storage', onStorage);
    };
  }, [user?.id ?? null]);

  // online heartbeat — يحدّث "آخر ظهور" كل دقيقة طول ما التطبيق مفتوح ومسجّل دخول
  useEffect(() => {
    if (!user) return;
    const ping = () => { authApi.heartbeat().catch(() => {}); };
    ping();
    const iv = setInterval(ping, 60_000);
    return () => clearInterval(iv);
  }, [user?.id ?? null]);

  const can = (view: string) => {
    if (!user) return false;
    // التصفية بالربط مش بالصلاحية: المالك، أو حساب مربوط باسم — حتى الأدمن غير المربوط لأ
    if (view === 'settlement') return !!user.isPrimary || !!user.settlementLinked;
    // الإشعارات للمالك (حركة الحسابات) ولمن حُددت له خزن يتابعها
    if (view === 'notifications') return !!user.isPrimary || !!user.notifyTreasuryIds?.length;
    // التقفيل لمن حُدد له فقط، حتى المالك لا يراه
    if (view === 'closing') return !!user.closeTreasuryIds?.length;
    // وارد واتساب للمالك ولمن أعطاه الصلاحية، والمدير لا يدخل تلقائياً
    if (view === 'whatsapp' || view === 'wa-groups') return !!user.isPrimary || user.views.includes('whatsapp');
    // سجل الأصناف كان داخل الإعدادات، فيبقى لمن يفتح الإعدادات
    if (view === 'products') return user.admin || user.views.includes('settings');
    return user.admin || user.views.includes(view);
  };

  const syncUser = (patch: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      localStorage.setItem(USER_KEY, JSON.stringify(next));
      return next;
    });
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, can, syncUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
