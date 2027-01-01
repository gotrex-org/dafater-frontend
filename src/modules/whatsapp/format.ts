const TZ = 'Africa/Cairo';

/** يوم الرسالة بتوقيت القاهرة، مهما كان توقيت الجهاز. */
export const cairoDay = (at: string | Date) => new Date(at).toLocaleDateString('en-CA', { timeZone: TZ });
export const cairoTime = (at: string) => new Date(at).toLocaleTimeString('ar-EG-u-nu-latn', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });

export function dayTitle(day: string): string {
  const name = new Date(`${day}T12:00:00Z`).toLocaleDateString('ar-EG-u-nu-latn', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (day === cairoDay(new Date())) return `اليوم، ${name}`;
  if (day === cairoDay(new Date(Date.now() - 86_400_000))) return `أمس، ${name}`;
  return name;
}

/** اليوم، أو أمس، أو 28/12 */
export function shortDay(at: string): string {
  const day = cairoDay(at);
  if (day === cairoDay(new Date())) return 'اليوم';
  if (day === cairoDay(new Date(Date.now() - 86_400_000))) return 'أمس';
  const [, m, d] = day.split('-');
  return `${+d}/${+m}`;
}

const TYPES: Record<string, string> = {
  image: 'صورة', audio: 'رسالة صوتية', video: 'فيديو', document: 'ملف', sticker: 'ملصق', location: 'موقع', contacts: 'جهة اتصال',
  reaction: 'تفاعل', edit: 'تعديل رسالة سابقة', revoke: 'حذف رسالة سابقة',
};
export const typeLabel = (type: string) => TYPES[type] ?? 'رسالة غير مدعومة هنا. افتحها من واتساب';

export const phoneText = (phone: string | null) => (phone ? `+${phone}` : 'رقم غير ظاهر');
