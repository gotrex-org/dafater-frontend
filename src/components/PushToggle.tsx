'use client';

import { useEffect, useState } from 'react';
import { disablePush, enablePush, pushState, PUSH_STATE_EVENT, refreshPush, type PushState } from '@/lib/push';
import { toast } from '@/lib/toast';

const HELP: Partial<Record<PushState, { title: string; steps: string[] }>> = {
  'needs-install': {
    title: 'تفعيل الإشعارات على الآيفون',
    steps: [
      'افتح الموقع من متصفح Safari.',
      'اضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية».',
      'افتح «دفاتر» من الأيقونة الجديدة وسجّل الدخول.',
      'اضغط «تفعيل الإشعارات» ووافق.',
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
      {help && info && (
        <div className="modal-overlay" onClick={() => setHelp(false)}>
          <div className="modal" style={{ maxWidth: 440, width: '94%', color: 'var(--ink)' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><span>{info.title}</span><button className="btn btn-ghost btn-sm" onClick={() => setHelp(false)}>×</button></div>
            <div className="modal-body"><ol style={{ margin: 0, paddingInlineStart: 20, display: 'grid', gap: 8 }}>{info.steps.map((s) => <li key={s}>{s}</li>)}</ol></div>
          </div>
        </div>
      )}
    </>
  );
}
