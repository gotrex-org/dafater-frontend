'use client';

import { useEffect, useRef, useState } from 'react';

type Values = Record<string, unknown>;
type Checks = Record<string, string | false | null | undefined>;

/**
 * أخطاء الخانات: `check` يعرض كل الناقص مرة واحدة وينتقل إلى أوله، والخطأ يختفي بمجرد
 * تغيّر قيمة خانته. `values` قيمة كل خانة الآن، بنفس مفاتيح `check`.
 */
export function useFormErrors(values: Values) {
  const root = useRef<HTMLDivElement>(null);
  const latest = useRef(values);
  latest.current = values;
  const [shown, setShown] = useState<{ errors: Record<string, string>; at: Values }>({ errors: {}, at: {} });

  // أول خانة بترتيب الصفحة. data-quiet يمنع فتح قائمة الاختيار فوق رسالة الخطأ.
  useEffect(() => {
    if (!Object.keys(shown.errors).length) return;
    const field = root.current?.querySelector<HTMLElement>('[data-error]');
    const el = field?.querySelector<HTMLElement>('[aria-invalid]');
    field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (!el) return;
    el.dataset.quiet = '1';
    el.focus({ preventScroll: true });
    delete el.dataset.quiet;
  }, [shown]);

  return {
    root,
    /** true = لا توجد أخطاء */
    check(checks: Checks) {
      const errors: Record<string, string> = {};
      for (const [k, v] of Object.entries(checks)) if (v) errors[k] = v;
      setShown({ errors, at: { ...latest.current } });
      return !Object.keys(errors).length;
    },
    at: (key: string): string | undefined => (Object.is(shown.at[key], values[key]) ? shown.errors[key] : undefined),
    clear: () => setShown({ errors: {}, at: {} }),
  };
}
