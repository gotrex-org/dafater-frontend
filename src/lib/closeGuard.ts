'use client';

import { createContext } from 'react';

/** محرر داخل نافذة أو قسم، يُسأل عنه قبل الإغلاق لو فيه تغيير لم يُحفظ. */
export interface CloseGuard {
  isDirty: () => boolean;
  /** يحفظ مسودة، ويرجع false لو تعذر الحفظ. غير موجود = الشاشة بدون مسودات */
  saveDraft?: () => boolean;
  /** إهمال التغييرات وحذف مسودتها */
  discard: () => void;
}

interface CloseScope {
  add: (g: CloseGuard) => () => void;
  /** سؤال المستخدم ثم الإغلاق؛ يغلق مباشرة لو لا يوجد تغيير */
  ask: (guards: CloseGuard[], onClose: () => void) => void;
}

export const CloseGuardContext = createContext<CloseScope | null>(null);
