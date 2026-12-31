/** رقم واتساب الدولي بدون +. الرقم المصري 01xxxxxxxxx يصبح 201xxxxxxxxx. null = لا يوجد رقم صالح. */
export function waNumber(phone?: string | null): string | null {
  // أكثر من رقم في الخانة: الأول
  const first = (phone ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .split(/[\/,،;\n]|\s-\s/).map((s) => s.replace(/[^\d]/g, '')).find((s) => s.length >= 8);
  if (!first) return null;
  if (/^01\d{9}$/.test(first)) return `2${first}`;
  const intl = first.replace(/^00/, '');
  return intl.startsWith('0') ? null : intl; // رقم أرضي محلي لا يفتح محادثة
}

/** رابط محادثة بالرسالة مكتوبة. بدون رقم يختار المستخدم المحادثة. الإرسال بيد المستخدم. */
export const waLink = (phone: string | null | undefined, text: string) =>
  `https://wa.me/${waNumber(phone) ?? ''}?text=${encodeURIComponent(text)}`;

/** موبايل أو تابلت يقدر يشارك الملف نفسه */
export const canShareFile = (file: File) => {
  const mobile = /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return mobile && !!navigator.canShare?.({ files: [file] });
};
