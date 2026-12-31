import { useEffect } from 'react';

/** ارتفاع الأشرطة المثبتة أعلى الصفحة: الشريط العلوي، والتابات لو القائمة علوية. */
function barsBottom() {
  let bottom = 0;
  for (const el of document.querySelectorAll<HTMLElement>('header.appbar, nav.tabs')) {
    const css = getComputedStyle(el);
    if (css.display !== 'none' && css.position === 'sticky') bottom = Math.max(bottom, (parseFloat(css.top) || 0) + el.offsetHeight);
  }
  return bottom;
}

const scrolls = (css: CSSStyleDeclaration) => /auto|scroll|hidden/.test(css.overflowY);

function place(wrap: HTMLElement, bars: number) {
  const table = wrap.querySelector<HTMLElement>(':scope > table');
  const head = table?.querySelector<HTMLElement>(':scope > thead');
  if (!table || !head || !head.offsetHeight) return;

  // أقرب عنصر يمرَّر رأسياً، وهل يوجد أي عنصر يمنع position: sticky
  let clipped = false, scroller: HTMLElement | null = null;
  for (let el = wrap.parentElement; el && el !== document.body; el = el.parentElement) {
    if (!scrolls(getComputedStyle(el))) continue;
    clipped = true;
    if (el.scrollHeight > el.clientHeight + 1 || el.classList.contains('draft-overlay')) { scroller = el; break; }
  }
  const fits = table.scrollWidth <= wrap.clientWidth + 1;
  const sticky = fits && !clipped;
  wrap.classList.toggle('head-sticky', sticky);
  wrap.classList.toggle('head-shift', !sticky);
  if (sticky) return;

  // جدول أعرض من الشاشة أو داخل نافذة: العنوان ينزل بمقدار التمرير
  // شريط النافذة ثابت أعلاها، فالعنوان يقف تحته
  const bar = wrap.closest('.draft-overlay-inner, .modal')?.querySelector<HTMLElement>(':scope > .win-chrome, :scope > .modal-head');
  const top = scroller ? Math.max(scroller.getBoundingClientRect().top + (bar && scroller.contains(bar) ? bar.offsetHeight : 0), 0) : bars;
  const box = table.getBoundingClientRect();
  const shift = Math.min(Math.max(top - box.top, 0), Math.max(box.height - head.offsetHeight * 2, 0));
  table.style.setProperty('--head-shift', `${Math.round(shift)}px`);
}

/** تثبيت عناوين الجداول الطويلة تحت الشريط العلوي أثناء التمرير، في الصفحات والنوافذ. */
export function useStickyHeads() {
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const bars = barsBottom();
      document.documentElement.style.setProperty('--bars', `${bars}px`);
      for (const wrap of document.querySelectorAll<HTMLElement>('.tbl-wrap')) {
        if (wrap.closest('.mf-sheet, .pdf-capture')) continue; // ورق للطباعة
        const box = wrap.getBoundingClientRect();
        if (box.height && box.bottom > 0 && box.top < window.innerHeight) place(wrap, bars);
      }
    };
    const schedule = () => { frame ||= requestAnimationFrame(update); };
    schedule();
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
    };
  }, []);
}
