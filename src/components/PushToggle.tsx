'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { disablePush, enablePush, pushState, PUSH_STATE_EVENT, refreshPush, type PushState } from '@/lib/push';
import { toast } from '@/lib/toast';

const HELP: Partial<Record<PushState, { title: string; steps: string[] }>> = {
  'needs-install': {
    title: 'تفعيل الإشعارات على الآيفون',
    steps: [
      'اضغط زر المشاركة في Safari (مربع يخرج منه سهم لأعلى). إذا لم يظهر، اضغط زر النقاط الثلاث أولاً.',
      'انزل في القائمة واختر «إضافة إلى الشاشة الرئيسية»، ثم «إضافة».',
      'أغلق Safari وافتح «دفاتر» من الأيقونة الجديدة، وسجّل الدخول.',
      'اضغط «تفعيل الإشعارات»، ثم «السماح».',
      'يلزم إصدار iOS 16.4 أو أحدث.',
    ],
  },
  denied: {
    title: 'الإشعارات محظورة على هذا الجهاز',
    steps: [
      'افتح إعدادات الموقع من المتصفح، أو إعدادات تطبيق «دفاتر» على الآيفون.',
      'اسمح بالإشعارات، ثم أعد فتح الموقع.',
    ],
  },
  unsupported: {
    title: 'هذا المتصفح لا يدعم الإشعارات',
    steps: ['افتح الموقع برابط https من متصفح Chrome محدّث على الأندرويد، أو Safari على الآيفون.'],
  },
};

// يظهر فقط لمستخدم حُددت له خزن في «إشعارات الخزن». hideWhenOn: زر البار العلوي يختفي بعد التفعيل،
// والتحكم يبقى من قائمة الجرس.
export function PushToggle({ className = 'logout', hideWhenOn = false }: { className?: string; hideWhenOn?: boolean }) {
  const [state, setLocal] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);

  // زر البار وزر القائمة يعرضان نفس الحالة
  const setState = (s: PushState) => window.dispatchEvent(new CustomEvent(PUSH_STATE_EVENT, { detail: s }));

  useEffect(() => {
    const sync = (e: Event) => setLocal((e as CustomEvent<PushState>).detail);
    window.addEventListener(PUSH_STATE_EVENT, sync);
    pushState().then((s) => {
      setLocal(s);
      if (s === 'on') refreshPush().catch(() => {});
    }).catch(() => setLocal('unsupported'));
    return () => window.removeEventListener(PUSH_STATE_EVENT, sync);
  }, []);

  if (!state || (hideWhenOn && state === 'on')) return null;

  const click = async () => {
    if (HELP[state]) { setHelp(true); return; }
    if (state === 'on' && !window.confirm('إيقاف الإشعارات على هذا الجهاز؟')) return;
    setBusy(true);
    try {
      if (state === 'on') { await disablePush(); setState('off'); } else setState(await enablePush());
    } catch {
      toast.error('تعذر تغيير حالة الإشعارات. حاول مرة أخرى');
    } finally {
      setBusy(false);
    }
  };

  const info = HELP[state];
  return (
    <>
      <button className={className} onClick={click} disabled={busy} title={state === 'on' ? 'الإشعارات مفعّلة على هذا الجهاز' : undefined}>
        {state === 'on' ? 'إيقاف على هذا الجهاز' : 'تفعيل الإشعارات'}
      </button>
      {help && info && createPortal(
        <div className="push-help" onClick={() => setHelp(false)}>
          <div className="push-help-box" role="dialog" aria-label={info.title} onClick={(e) => e.stopPropagation()}>
            <b>{info.title}</b>
            <ol>{info.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            <button className="btn btn-primary" onClick={() => setHelp(false)}>حسناً</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
