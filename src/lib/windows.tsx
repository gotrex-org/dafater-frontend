'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CloseGuardContext, type CloseGuard } from './closeGuard';
import { WindowedContext, SectionActiveContext } from './windowed';

// Window manager mounted once at the app root. Two kinds of windows:
//  • Sections (كشف الحساب، الإدخال اليومي …): render INLINE as normal full pages.
//  • Editors (فاتورة، بيع خارجي، مرتجع…): open as an overlay window on top.
//
// Both behave like browser tabs: they stay mounted — with everything you typed, the row
// you opened, the filter you set — until you actually close them (×). تصغير just sends a
// window to the background; it never throws it away.
//
// A section can be open more than once. Clicking its tab in the top nav:
//   • القسم ظاهر قدامك دلوقتي     → مفيش حاجة تحصل
//   • مفتوح في الخلفية (مش مصغّر) → بيرجع لقدام
//   • كله مصغّر (أو مش مفتوح)      → بيفتح نسخة جديدة
// يعني تقدر تفتح كشف حساب، تصغّره، وتفتح كشف حساب تاني جنبه — والاتنين يفضلوا في
// شريط التابات تحت لحد ما تقفلهم.

interface EditorOpts {
  id?: string;
  title: string;
  render: (close: () => void) => ReactNode;
  /** الضغط خارج النافذة يقفلها. للعرض فقط: نافذة فيها إدخال تفقد ما كُتب. */
  closeOnOutside?: boolean;
}
type EditorWin = EditorOpts & { id: string };
interface SectionWin { id: string; view: string; title: string; href: string; node: ReactNode; }
interface SectionSpec { view: string; title: string; href: string; node: ReactNode }

interface WindowsCtx {
  // editors (overlay)
  open: (opts: EditorOpts) => void;
  close: (id: string) => void;
  // sections (inline)
  /** فتح/الرجوع لقسم حسب قاعدة التابات فوق — ده اللي بيتنادى من النافبار والراوتر. */
  navigateSection: (s: SectionSpec) => void;
  /** نسخة جديدة من القسم دايمًا، حتى لو فيه واحدة مفتوحة. */
  newSection: (s: SectionSpec) => void;
  minimizeSection: (id: string) => void;
  restoreSection: (id: string) => void;
  closeSection: (id: string) => void;
  /** إغلاق بزر ✕: يسأل أولاً لو داخل النافذة أو القسم تغيير لم يُحفظ. */
  requestClose: (id: string) => void;
  /** محررات كل نافذة أو قسم، للسؤال عنها قبل الإغلاق */
  addGuard: (windowId: string, g: CloseGuard) => () => void;
  askBeforeClose: (guards: CloseGuard[], onClose: () => void) => void;
  /** نافذة أو سؤال ظاهر فوق الصفحة الآن */
  overlayOpen: boolean;
  sections: SectionWin[];
  activeSectionId: string | null;
  /** القسم الظاهر دلوقتي (المفتاح مش الـ id) — عشان النافبار يعلّم عليه. */
  activeSectionView: string | null;
  minimizedSectionIds: string[];
}

const Ctx = createContext<WindowsCtx | null>(null);

export function useWindows() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useWindows must be used within WindowsProvider');
  return c;
}

let _seq = 0;

/** يربط المحررات داخل النافذة بها، فيُسأل عنها عند إغلاقها. */
function CloseScope({ id, children }: { id: string; children: ReactNode }) {
  const { addGuard, askBeforeClose } = useWindows();
  const scope = useMemo(() => ({ add: (g: CloseGuard) => addGuard(id, g), ask: askBeforeClose }), [id, addGuard, askBeforeClose]);
  return <CloseGuardContext.Provider value={scope}>{children}</CloseGuardContext.Provider>;
}

function CloseDialog({ guards, onClose, onContinue }: { guards: CloseGuard[]; onClose: () => void; onContinue: () => void }) {
  const [failed, setFailed] = useState(false);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  const canDraft = guards.every((g) => g.saveDraft);
  const saveDraft = () => {
    // تعذر الحفظ (مساحة المتصفح ممتلئة): لا تُغلق النافذة حتى لا تضيع البيانات
    if (guards.map((g) => g.saveDraft!()).includes(false)) setFailed(true);
    else onClose();
  };
  return (
    <div className="modal-overlay close-ask">
      <div className="modal" style={{ maxWidth: 440 }} role="alertdialog" aria-modal="true" aria-label="بيانات لم تُحفظ" onKeyDown={(e) => { if (e.key === 'Escape') onContinue(); }}>
        <div className="modal-head"><b>توجد بيانات لم تُحفظ</b></div>
        <div className="modal-body">
          <div style={{ fontSize: 14, marginBottom: 14 }}>
            {canDraft ? 'يمكن إكمالها الآن، أو حفظها كمسودة وإكمالها لاحقاً. تبقى المسودة 7 أيام على هذا الجهاز.' : 'إغلاق النافذة الآن يحذف ما كتبته.'}
          </div>
          {failed && <div className="err-text" style={{ marginBottom: 10 }}>تعذر حفظ المسودة على هذا الجهاز. أكمل البيانات واحفظها.</div>}
          <div style={{ display: 'grid', gap: 8 }}>
            <button ref={first} type="button" className="btn btn-primary" style={{ justifyContent: 'center' }} onClick={onContinue}>إكمال</button>
            {canDraft && <button type="button" className="btn btn-ghost" style={{ justifyContent: 'center' }} onClick={saveDraft}>حفظ كمسودة وإغلاق</button>}
            <button type="button" className="btn btn-danger" style={{ justifyContent: 'center' }} onClick={() => { guards.forEach((g) => g.discard()); onClose(); }}>حذف وإغلاق</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WindowsProvider({ children }: { children: ReactNode }) {
  const [editors, setEditors] = useState<EditorWin[]>([]);
  const [editorFg, setEditorFg] = useState<string | null>(null);
  const [sections, setSections] = useState<SectionWin[]>([]);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [minimizedSectionIds, setMinimizedSectionIds] = useState<string[]>([]);

  // Mirrors of the committed state, so the callbacks below can decide what to do
  // (focus vs. open a new tab) without going stale inside an event handler.
  const sectionsRef = useRef(sections); sectionsRef.current = sections;
  const activeRef = useRef(activeSectionId); activeRef.current = activeSectionId;
  const minRef = useRef(minimizedSectionIds); minRef.current = minimizedSectionIds;
  const editorFgRef = useRef(editorFg); editorFgRef.current = editorFg;

  // الضغطة بدأت خارج النافذة؟ تحديد نص ينتهي خارجها لا يقفلها.
  const pressedOutside = useRef(false);

  // ── editors ──
  const open = useCallback((opts: EditorOpts) => {
    const id = opts.id ?? `win_${++_seq}_${Date.now()}`;
    setEditors((list) =>
      list.some((w) => w.id === id)
        ? list.map((w) => (w.id === id ? { ...opts, id } : w))
        : [...list, { ...opts, id }],
    );
    setEditorFg(id);
  }, []);
  const close = useCallback((id: string) => {
    setEditors((list) => list.filter((w) => w.id !== id));
    setEditorFg((cur) => (cur === id ? null : cur));
  }, []);

  // ── sections ──
  const mount = useCallback((s: SectionSpec) => {
    const id = `${s.view}#${++_seq}`;
    setSections((list) => [...list, { id, ...s }]);
    setMinimizedSectionIds((ids) => ids.filter((x) => x !== id));
    setActiveSectionId(id);
    setEditorFg(null); // a section coming to the front closes any editor overlay over it
  }, []);

  const focus = useCallback((id: string) => {
    setMinimizedSectionIds((ids) => ids.filter((x) => x !== id));
    setActiveSectionId(id);
    setEditorFg(null);
  }, []);

  const newSection = useCallback((s: SectionSpec) => mount(s), [mount]);

  const navigateSection = useCallback((s: SectionSpec) => {
    const mine = sectionsRef.current.filter((x) => x.view === s.view);
    // ظاهر قدامك بالفعل — سيبه زي ما هو (ومتفتحش نسخة كل ما تدوس على نفس التاب)
    if (!editorFgRef.current && mine.some((x) => x.id === activeRef.current)) return;
    // مفتوح في الخلفية ومش مصغّر → رجّعه لقدام (آخر واحد استعملته)
    const inBackground = [...mine].reverse().find((x) => !minRef.current.includes(x.id));
    if (inBackground) return focus(inBackground.id);
    // مفيش غير نسخ مصغّرة (أو ولا نسخة) → نسخة جديدة، والمصغّرة تفضل في مكانها
    mount(s);
  }, [focus, mount]);

  const minimizeSection = useCallback((id: string) => {
    setMinimizedSectionIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
    setActiveSectionId((cur) => (cur === id ? null : cur));
  }, []);
  const restoreSection = useCallback((id: string) => focus(id), [focus]);
  const closeSection = useCallback((id: string) => {
    setSections((list) => list.filter((x) => x.id !== id));
    setMinimizedSectionIds((ids) => ids.filter((x) => x !== id));
    setActiveSectionId((cur) => (cur === id ? null : cur));
  }, []);

  // ── الإغلاق بزر ✕ ──
  const guards = useRef(new Map<string, Set<CloseGuard>>());
  const [asking, setAsking] = useState<{ guards: CloseGuard[]; close: () => void; show?: () => void } | null>(null);
  const addGuard = useCallback((windowId: string, g: CloseGuard) => {
    const set = guards.current.get(windowId) ?? new Set<CloseGuard>();
    guards.current.set(windowId, set.add(g));
    return () => { set.delete(g); };
  }, []);
  const askBeforeClose = useCallback((list: CloseGuard[], onClose: () => void, show?: () => void) => {
    const dirty = list.filter((g) => g.isDirty());
    if (dirty.length) setAsking({ guards: dirty, close: onClose, show });
    else onClose();
  }, []);
  const requestClose = useCallback((id: string) => {
    const section = sectionsRef.current.some((s) => s.id === id);
    askBeforeClose(
      [...(guards.current.get(id) ?? [])],
      () => (section ? closeSection(id) : close(id)),
      // «إكمال» على نافذة مصغّرة يعرضها
      () => (section ? focus(id) : setEditorFg(id)),
    );
  }, [askBeforeClose, close, closeSection, focus]);

  const activeSectionView = sections.find((s) => s.id === activeSectionId)?.view ?? null;

  // ── the tab strip ──
  // Numbered only where it's needed: a second كشف حساب reads «كشف الحساب (2)».
  const countByView = new Map<string, number>();
  for (const s of sections) countByView.set(s.view, (countByView.get(s.view) ?? 0) + 1);
  const seenByView = new Map<string, number>();
  const tabs = [
    ...sections.map((s) => {
      const n = (seenByView.get(s.view) ?? 0) + 1;
      seenByView.set(s.view, n);
      return {
        id: s.id,
        icon: '🗔',
        label: (countByView.get(s.view) ?? 1) > 1 ? `${s.title} (${n})` : s.title,
        active: !editorFg && s.id === activeSectionId,
        onOpen: () => focus(s.id),
        onClose: () => requestClose(s.id),
      };
    }),
    ...editors.map((e) => ({
      id: e.id,
      icon: '🧾',
      label: e.title,
      active: e.id === editorFg,
      onOpen: () => setEditorFg(e.id),
      onClose: () => requestClose(e.id),
    })),
  ];
  // تاب واحد ظاهر قدامك مش محتاج شريط — الشريط بيبان أول ما يبقى فيه أكتر من نافذة
  // أو نافذة واحدة مصغّرة مستنياك.
  const showTabs = tabs.length > 1 || tabs.some((t) => !t.active);
  // على الموبايل الشريط صف واحد: التاب المفتوح يبقى ظاهراً
  const dock = useRef<HTMLDivElement>(null);
  const activeTab = tabs.find((t) => t.active)?.id;
  useEffect(() => { dock.current?.querySelector('.is-active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }, [activeTab, showTabs]);

  return (
    <Ctx.Provider value={{
      open, close, navigateSection, newSection, minimizeSection, restoreSection, closeSection,
      requestClose, addGuard, askBeforeClose, overlayOpen: !!editorFg || !!asking, sections, activeSectionId, activeSectionView, minimizedSectionIds,
    }}>
      {children}

      {/* Editor overlays — foreground visible, others mounted but hidden */}
      {editors.map((w) => (
        <div
          key={w.id} className="draft-overlay" style={{ display: w.id === editorFg ? 'flex' : 'none' }}
          onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget; }}
          onClick={(e) => { if (w.closeOnOutside && pressedOutside.current && e.target === e.currentTarget) requestClose(w.id); }}
        >
          <div className="draft-overlay-inner">
            <div className="win-chrome">
              <span className="win-title">{w.title}</span>
              <span style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-ghost btn-sm" title="تصغير. تبقى النافذة مفتوحة في الشريط السفلي" onClick={() => setEditorFg(null)}>−</button>
                <button className="btn btn-ghost btn-sm" title="إغلاق النافذة" onClick={() => requestClose(w.id)}>✕</button>
              </span>
            </div>
            <div className="win-body">
              <WindowedContext.Provider value={true}>
                <CloseScope id={w.id}>{w.render(() => close(w.id))}</CloseScope>
              </WindowedContext.Provider>
            </div>
          </div>
        </div>
      ))}

      {asking && (
        <CloseDialog
          guards={asking.guards}
          onClose={() => { setAsking(null); asking.close(); }}
          onContinue={() => { setAsking(null); asking.show?.(); }}
        />
      )}

      {/* Tab strip — every open window, foreground or not, until you close it */}
      {showTabs && (
        <div className="draft-dock" ref={dock}>
          {tabs.map((t) => (
            <div key={t.id} className={t.active ? 'draft-chip is-active' : 'draft-chip'} title={t.label}>
              <button className="draft-chip-open" onClick={t.onOpen}>
                <span className="draft-chip-icon">{t.icon}</span>
                <span className="draft-chip-label">{t.label}</span>
              </button>
              <button className="draft-chip-x" title="إغلاق" onClick={t.onClose}>×</button>
            </div>
          ))}
        </div>
      )}
    </Ctx.Provider>
  );
}

// Renders the section windows inline in the page flow — the active one is shown as a
// normal full page; the rest stay mounted but hidden, so switching back is instant and
// nothing you typed is lost.
export function SectionOutlet() {
  const { sections, activeSectionId, minimizeSection, requestClose } = useWindows();
  return (
    <>
      {sections.map((s) => (
        <div key={s.id} style={{ display: s.id === activeSectionId ? 'block' : 'none' }}>
          <div className="toolbar" style={{ justifyContent: 'flex-end', marginBottom: 4, gap: 4 }}>
            <button className="btn btn-ghost btn-sm" title="تصغير. يبقى القسم مفتوحاً في الشريط السفلي" onClick={() => minimizeSection(s.id)}>−</button>
            <button className="btn btn-ghost btn-sm" title="إغلاق القسم" onClick={() => requestClose(s.id)}>✕</button>
          </div>
          <WindowedContext.Provider value={true}>
            <SectionActiveContext.Provider value={s.id === activeSectionId}><CloseScope id={s.id}>{s.node}</CloseScope></SectionActiveContext.Provider>
          </WindowedContext.Provider>
        </div>
      ))}
    </>
  );
}
