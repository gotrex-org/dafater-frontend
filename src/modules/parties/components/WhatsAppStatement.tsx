'use client';

import { useState } from 'react';
import { elementToPdf, savePdf } from '@/lib/pdf';
import { canShareFile, waLink, waNumber } from '@/lib/whatsapp';

interface Props { sheet: () => HTMLElement | null; filename: string; phone?: string | null; message: string }

/**
 * «إرسال واتساب»: الموبايل يشارك ملف الـ PDF نفسه، والكمبيوتر يحمّل الملف ويفتح المحادثة
 * والمستخدم يرفقه بنفسه. لا يُرسل شيء تلقائياً.
 */
export function WhatsAppStatement({ sheet, filename, phone, message }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // share: الملف جاهز وينتظر ضغطة (المتصفح يرفض المشاركة بعد تجهيز طويل) · chat: الملف حُمّل
  const [step, setStep] = useState<{ kind: 'share'; file: File } | { kind: 'chat' } | null>(null);

  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file], text: message });
      setStep(null);
    } catch (e: any) {
      if (e?.name === 'AbortError') setStep(null); // المستخدم ألغى المشاركة
      else if (e?.name === 'NotAllowedError') setStep({ kind: 'share', file });
      else sendByChat(file);
    }
  };
  const sendByChat = (file: File) => {
    savePdf(file);
    setStep({ kind: 'chat' });
    const w = window.open(waLink(phone, message), '_blank');
    if (w) w.opener = null;
  };

  const start = async () => {
    const el = sheet();
    if (!el || busy) return;
    setBusy(true);
    setError('');
    try {
      const file = await elementToPdf(el, filename);
      if (canShareFile(file)) await share(file);
      else sendByChat(file);
    } catch { setError('تعذر تجهيز ملف الكشف. حاول مرة أخرى'); } finally { setBusy(false); }
  };

  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={start} disabled={busy}>{busy ? 'جاري التجهيز…' : 'إرسال واتساب'}</button>
      {error && <span className="err-text">{error}</span>}
      {step && (
        <div className="modal-overlay no-print" onClick={() => setStep(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="إرسال واتساب" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><b>إرسال واتساب</b><button className="btn btn-ghost btn-sm" onClick={() => setStep(null)} aria-label="إغلاق">×</button></div>
            <div className="modal-body" style={{ display: 'grid', gap: 12, fontSize: 14, paddingTop: 12 }}>
              {step.kind === 'share' ? (
                <>
                  <div>ملف الكشف جاهز. اختر واتساب من قائمة المشاركة.</div>
                  <button className="btn btn-primary" onClick={() => share(step.file)}>مشاركة الملف</button>
                </>
              ) : (
                <>
                  <div>
                    تم تحميل ملف الكشف على الجهاز، والرسالة مكتوبة في واتساب. <b>أرفق الملف من داخل المحادثة</b>، لأن الرابط لا يرفق الملفات.
                    {!waNumber(phone) && ' لا يوجد رقم مسجل لهذا الحساب، فاختر المحادثة من واتساب.'}
                  </div>
                  <a className="btn btn-primary" href={waLink(phone, message)} target="_blank" rel="noopener noreferrer">فتح واتساب</a>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
