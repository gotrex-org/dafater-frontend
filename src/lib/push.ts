// إشعارات الموبايل (Web Push). الاشتراك على الجهاز نفسه ومستقل عن جلسة الدخول، فالإشعارات
// تصل والموقع مقفول. الإشعار يفتح /treasury?t=<الخزنة>.
import { api } from './api';

export type PushState = 'on' | 'off' | 'denied' | 'needs-install' | 'unsupported';

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyBytes(base64url: string): Uint8Array {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

const save = (sub: PushSubscription, confirm: boolean) => {
  const { endpoint, keys } = sub.toJSON();
  return api.post('/push/subscribe', { endpoint, keys, confirm }, { silent: true });
};

async function subscription() {
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function subscribe(confirm: boolean) {
  const { key } = await api.get<{ key: string }>('/push/key');
  const bytes = keyBytes(key);
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, bytes)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes as BufferSource });
  await save(sub, confirm);
}

export async function pushState(): Promise<PushState> {
  if (!supported()) return isIos() && !isInstalled() ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && (await subscription()) ? 'on' : 'off';
}

/** لازم تُستدعى من ضغطة زر: المتصفح لا يطلب الإذن بغير ذلك. */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  await subscribe(true);
  return 'on';
}

/** عند فتح الموقع: يعيد تسجيل الجهاز لو تغيّر عنوانه أو الحساب المستخدم عليه. */
export const refreshPush = () => subscribe(false);

export async function disablePush() {
  const sub = await subscription();
  if (!sub) return;
  await api.post('/push/unsubscribe', { endpoint: sub.endpoint }, { silent: true });
  await sub.unsubscribe();
}

// ---- فتح الخزنة من الإشعار ----

const TARGET_KEY = 'dafater-notification-target';
export const OPEN_TREASURY_EVENT = 'dafater:open-treasury';

const targetIn = (search: string) => new URLSearchParams(search).get('t');

/** الجلسة غالباً منتهية وقت الضغط على الإشعار: نحفظ الوجهة لما بعد الدخول. */
export function rememberTarget() {
  if (location.pathname === '/treasury' && targetIn(location.search)) {
    sessionStorage.setItem(TARGET_KEY, location.pathname + location.search);
  }
}

export function takeTarget(): string | null {
  const t = sessionStorage.getItem(TARGET_KEY);
  sessionStorage.removeItem(TARGET_KEY);
  return t;
}

export const treasuryFromUrl = () =>
  (typeof window !== 'undefined' && location.pathname === '/treasury' && targetIn(location.search)) || '';
