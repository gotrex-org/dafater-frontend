'use client';

import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

const CONTROLS = 'input:not([type=checkbox]):not([type=radio]), select, textarea, button';

/** يضع aria-invalid على أول خانة داخل العنصر، والإطار الأحمر يأتي منه (globals.css). */
function useInvalid(ref: RefObject<HTMLElement>, error?: string) {
  useEffect(() => {
    const el = error ? ref.current?.querySelector<HTMLElement>(CONTROLS) : null;
    if (!el) return;
    el.setAttribute('aria-invalid', 'true');
    return () => el.removeAttribute('aria-invalid');
  });
}

interface Props {
  label: ReactNode;
  children: ReactNode;
  /** span the full width of a form-grid */
  full?: boolean;
  /** كلاس إضافي على الحقل — لإزاحة أو تعديل موضعي من غير wrapper زيادة */
  className?: string;
  /** رسالة تحت الخانة مع إطار أحمر */
  error?: string;
}

/** label + control wrapper used inside `.form-grid` forms. */
export function Field({ label, children, full, className, error }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useInvalid(ref, error);
  return (
    <div ref={ref} data-error={error ? '' : undefined} className={['field', full ? 'full' : '', className ?? ''].filter(Boolean).join(' ')}>
      <label>{label}</label>
      {children}
      {error && <div className="field-error" role="alert">{error}</div>}
    </div>
  );
}

/** نفس خطأ Field لخانة داخل سطر جدول، بدون عنوان. */
export function CellField({ children, error }: { children: ReactNode; error?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useInvalid(ref, error);
  return (
    <div ref={ref} data-error={error ? '' : undefined}>
      {children}
      {error && <div className="field-error" role="alert">{error}</div>}
    </div>
  );
}
