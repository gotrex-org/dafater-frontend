'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { CustomerPortal } from '@/modules/portal/CustomerPortal';
import { UnsavedProvider } from '@/lib/unsaved';
import { WindowsProvider, SectionOutlet, useWindows } from '@/lib/windows';
import {
  SECTIONS, canOpenSection, firstAllowedSection, inNav, sectionByHref, type SectionDef,
} from '@/lib/sections';
import { useReminderDueCount } from '@/modules/reminders/hooks';
import { useWarehouseDueCount } from '@/modules/warehouse-expenses/hooks';
import { RemindersView } from '@/modules/reminders/components/RemindersView';
import { useDeleteRequests } from '@/modules/delete-requests/hooks';
import { DeleteRequestsView } from '@/modules/delete-requests/components/DeleteRequestsView';
import { PushToggle } from '@/components/PushToggle';
import { NavIcon, SideNav } from '@/components/SideNav';
import { WhatsAppBadge } from '@/modules/whatsapp/components/WhatsAppBadge';
import { useStickyHeads } from '@/lib/stickyHeads';
import { useRefreshTasksOnSave } from '@/modules/daily-tasks/hooks';
import { setNavMini, useNavLayout } from '@/lib/nav-layout';
import { LedgerDetailById } from '@/modules/parties/components/LedgerView';
import { announceTreasury, GO_EVENT, notificationIn, partyIn } from '@/lib/push';
import { NotificationBell } from '@/modules/notifications/components/NotificationBell';
import { notificationKeys, useSetRead } from '@/modules/notifications/hooks';
import { useQueryClient } from '@tanstack/react-query';
import { TasksBadge } from '@/modules/daily-tasks/components/TasksBadge';
import { openDailyTasks } from '@/modules/daily-tasks/open';
import { StartPanel } from '@/modules/daily-tasks/components/StartPanel';

// Sections render as normal full pages inside <SectionOutlet/>, but each is a mounted
// window with a "🗕 تصغير" button — minimizing sends it to the bottom dock with its state
// intact. Route children aren't rendered here; the outlet renders the active section.
function Desktop({ userName, isPrimary, onLogout }: { userName: string; isPrimary: boolean; onLogout: () => void }) {
  const { can, user } = useAuth();
  const { navigateSection, newSection, activeSectionView, open: openWindow } = useWindows();
  const pathname = usePathname();
  const router = useRouter();
  const { data: due } = useReminderDueCount(isPrimary);
  const { data: whDue } = useWarehouseDueCount(isPrimary);
  const [remindersOpen, setRemindersOpen] = useState(false);
  // أي حذف من غير المالك بيستنى موافقته
  const { data: deleteRequests } = useDeleteRequests(isPrimary);
  const [deletesOpen, setDeletesOpen] = useState(false);
  useStickyHeads();
  useRefreshTasksOnSave();
  const { place, mini } = useNavLayout();
  const side = place === 'side';
  const [menuOpen, setMenuOpen] = useState(false); // القائمة الجانبية على الموبايل
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const spec = (s: SectionDef) => ({ view: s.view, title: s.label, href: s.href, node: <s.Component /> });
  const openSection = (s: SectionDef) => navigateSection(spec(s));

  // Any navigation (nav click, dashboard tile, login redirect, direct URL) shows that
  // section's page. navigateSection keeps it mounted so its state survives.
  // A URL the user has no permission for is bounced to their first allowed tab — the nav
  // already hides those tabs, but a typed/bookmarked address would otherwise open them.
  useEffect(() => {
    const s = sectionByHref(pathname);
    if (!s) return;
    if (canOpenSection(s, can, isPrimary)) { openSection(s); return; }
    // إشعار خزنة لمن لا يملك صلاحية الخزنة
    if (['treasury', 'ledger'].includes(s.view) && notificationIn(location.search)) { router.replace('/notifications'); return; }
    const fallback = firstAllowedSection(can, isPrimary);
    if (fallback && fallback.href !== pathname) router.replace(fallback.href);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const qc = useQueryClient();
  const { mutate: setRead } = useSetRead();
  const notified = can('notifications');

  // فُتح الموقع من إشعار الموبايل: الإشعار يصير مقروءاً
  useEffect(() => {
    const n = notificationIn(location.search);
    if (n) setRead({ id: n, read: true });
  }, [pathname, setRead]);

  // كشف حساب من إشعار: نافذة فوق الصفحة، فلا يضيع كشف مفتوح
  const openStatement = (uid: string) => openWindow({
    id: `ledger-${uid}`, title: 'كشف حساب', closeOnOutside: true, render: (close) => <LedgerDetailById uid={uid} onBack={close} />,
  });
  useEffect(() => {
    const uid = pathname === '/ledger' ? partyIn(location.search) : null;
    if (uid && can('ledger')) openStatement(uid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const go = (url: string) => {
    const s = sectionByHref(url.split('?')[0]);
    if (!s || !canOpenSection(s, can, isPrimary)) return;
    const uid = s.view === 'ledger' ? partyIn(url.split('?')[1] ?? '') : null;
    if (uid) { openStatement(uid); return; }
    if (s.view === 'treasury') announceTreasury(url);
    openSection(s);
    router.push(url);
  };
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    const onGo = (e: Event) => goRef.current((e as CustomEvent<string>).detail);
    window.addEventListener(GO_EVENT, onGo);
    return () => window.removeEventListener(GO_EVENT, onGo);
  }, []);

  // رسائل public/sw.js: وصل إشعار، أو ضغط عليه والموقع مفتوح
  useEffect(() => {
    if (!notified || !('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'notification') { qc.invalidateQueries({ queryKey: notificationKeys.all }); return; }
      const url = e.data?.type === 'open' ? String(e.data.url) : '';
      const view = url.startsWith('/treasury') ? 'treasury' : url.startsWith('/ledger') ? 'ledger' : '';
      if (!view) return;
      const n = notificationIn(url.split('?')[1] ?? '');
      if (n) setRead({ id: n, read: true });
      goRef.current(can(view) ? url : '/notifications');
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notified, qc, setRead]);

  const navSections = SECTIONS.filter((s) => inNav(s, can, isPrimary));
  const dueCount = (due?.count ?? 0) + (whDue?.count ?? 0);

  const navButton = (s: SectionDef) => ({
    className: activeSectionView === s.view ? 'active' : '',
    title: `${s.label}. اضغط مع Shift أو بزر الماوس الأوسط لفتح نسخة أخرى`,
    // Shift/middle click = نسخة تانية دايمًا، زي ما بتعمل في المتصفح.
    onClick: (e: React.MouseEvent) => { if (e.shiftKey) newSection(spec(s)); else openSection(s); router.push(s.href); closeMenu(); },
    onAuxClick: (e: React.MouseEvent) => { if (e.button === 1) { e.preventDefault(); newSection(spec(s)); router.push(s.href); closeMenu(); } },
  });

  return (
    <>
      <div className={side ? `with-side${mini ? ' mini' : ''}` : undefined}>
      <header className="appbar">
        {side && <button className="sidenav-menu sidenav-open" onClick={() => setMenuOpen(true)} aria-label="فتح القائمة"><NavIcon name="menu" /></button>}
        <span className="logo">دفا<b>تر</b></span>
        <div className="userbox">
          {isPrimary && (
            <button
              className="rem-bell"
              title={dueCount > 0 ? `${dueCount} تذكير قريب/مستحق` : 'لا توجد تذكيرات قريبة'}
              onClick={() => setRemindersOpen(true)}
            >
              <span className="rem-bell-dot" data-due={dueCount > 0}>{dueCount > 0 ? dueCount : '!'}</span>
            </button>
          )}
          {isPrimary && !!deleteRequests?.length && (
            <button className="btn btn-danger btn-sm" onClick={() => setDeletesOpen(true)} title="طلبات حذف بانتظار موافقتك">
              🗑 {deleteRequests.length} طلب حذف
            </button>
          )}
          {notified && <PushToggle hideWhenOn />}
          {!side && <span>أهلاً بك <b>{userName}</b></span>}
          {notified && <NotificationBell />}
          {!side && <button className="logout" onClick={onLogout}>خروج</button>}
        </div>
      </header>
      {side ? (
        <SideNav sections={navSections} buttonProps={navButton} open={menuOpen} onClose={closeMenu} onToggleMini={() => setNavMini(!mini)} userName={userName} onLogout={onLogout} />
      ) : (
        <nav className="tabs">
          {navSections.map((s, i) => (
            <Fragment key={s.view}>
              <button {...navButton(s)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>{s.label}{s.view === 'whatsapp' && <WhatsAppBadge />}</button>
              {i === 0 && user?.seesTasks && <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer' }} onClick={openDailyTasks}>مهام معلقة<TasksBadge /></button>}
            </Fragment>
          ))}
        </nav>
      )}
      <main className="page"><SectionOutlet /></main>
      </div>

      <StartPanel blocked={remindersOpen || deletesOpen} />

      {remindersOpen && (
        <div className="modal-overlay" onClick={() => setRemindersOpen(false)}>
          <div className="modal" style={{ maxWidth: 720, width: '94%', maxHeight: '86vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><b>التذكيرات</b><button className="btn btn-ghost btn-sm" onClick={() => setRemindersOpen(false)}>×</button></div>
            <div className="modal-body"><RemindersView embedded /></div>
          </div>
        </div>
      )}

      {deletesOpen && (
        <div className="modal-overlay" onClick={() => setDeletesOpen(false)}>
          <div className="modal" style={{ maxWidth: 900, width: '96%', maxHeight: '86vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><b>طلبات الحذف بانتظار الموافقة</b><button className="btn btn-ghost btn-sm" onClick={() => setDeletesOpen(false)}>×</button></div>
            <div className="modal-body"><DeleteRequestsView /></div>
          </div>
        </div>
      )}
    </>
  );
}

export default function AppLayout() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [user, loading, router]);

  if (loading || !user) return <div className="empty">جاري التحميل…</div>;

  // Customer accounts get a dedicated portal with no staff desktop
  if (user.role === 'CUSTOMER') {
    return (
      <>
        <header className="appbar">
          <span className="logo">دفا<b>تر</b></span>
          <div className="userbox">
            <span>أهلاً بك <b>{user.name}</b></span>
            <button className="logout" onClick={logout}>خروج</button>
          </div>
        </header>
        <main className="page"><CustomerPortal user={user} /></main>
      </>
    );
  }

  return (
    <UnsavedProvider>
      <WindowsProvider>
        <Desktop userName={user.name} isPrimary={!!user.isPrimary} onLogout={logout} />
      </WindowsProvider>
    </UnsavedProvider>
  );
}
