import { useContext, useEffect, useRef } from 'react';
import { WindowedContext } from './windowed';
import { CloseGuardContext, type CloseGuard } from './closeGuard';
import { isLeaving } from './drafts';

const MSG = 'توجد بيانات لم تُحفظ. هل تريد المغادرة بدون حفظ؟';

/**
 * يحمي شاشة فيها تغيير لم يُحفظ (isDirty):
 *  • تحديث الصفحة أو إغلاق المتصفح: تحذير المتصفح، داخل النوافذ أيضاً.
 *  • إغلاق النافذة أو القسم (✕): سؤال windows.tsx.
 *  • التنقل بين الأقسام: بدون سؤال داخل النوافذ لأنها تبقى مفتوحة، وبسؤال خارجها.
 * ترجع confirmClose لأزرار «إلغاء» و«رجوع» داخل الشاشة، بنفس السؤال.
 */
export function useNavigationGuard(isDirty: boolean, draft?: Pick<CloseGuard, 'saveDraft' | 'discard'>) {
  const windowed = useContext(WindowedContext);
  const scope = useContext(CloseGuardContext);
  const now = useRef({ isDirty, draft });
  now.current = { isDirty, draft };
  const guard = useRef<CloseGuard>({
    isDirty: () => now.current.isDirty,
    saveDraft: draft ? () => now.current.draft?.saveDraft?.() ?? true : undefined,
    discard: () => now.current.draft?.discard(),
  });

  useEffect(() => scope?.add(guard.current), [scope]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isLeaving()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    // Next.js <Link> renders as <a> — intercept in capture phase before router acts
    const handleClick = (e: MouseEvent) => {
      const href = (e.target as HTMLElement).closest('a[href]')?.getAttribute('href') ?? '';
      if (!href || href.startsWith('#')) return;
      if (!window.confirm(MSG)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    if (!windowed) window.addEventListener('click', handleClick, true);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('click', handleClick, true);
    };
  }, [isDirty, windowed]);

  return (onClose: () => void) => {
    if (scope) scope.ask([guard.current], onClose);
    else if (!isDirty || window.confirm(MSG)) onClose();
  };
}
