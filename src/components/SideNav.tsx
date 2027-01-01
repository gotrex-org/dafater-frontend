'use client';

import { useEffect, type ButtonHTMLAttributes } from 'react';
import { useAuth } from '@/lib/auth';
import type { SectionDef } from '@/lib/sections';
import { TasksBadge } from '@/modules/daily-tasks/components/TasksBadge';
import { WhatsAppBadge } from '@/modules/whatsapp/components/WhatsAppBadge';
import { openDailyTasks } from '@/modules/daily-tasks/open';

const ICONS: Record<string, string> = {
  dash: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  tasks: 'M9 4h6v3H9zM9 5H5v16h14V5h-4M8.5 14l2.5 2.5 4.5-5',
  entry: 'M4 20l1-5L16 4l4 4L9 19z',
  whatsapp: 'M4 20l1.3-4A8 8 0 1112 20a8 8 0 01-4-1zM9 10h6M9 13.5h4',
  'wa-groups': 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 19a6 6 0 0112 0M16 5.5a3 3 0 010 5.5M18 14a6 6 0 013 5',
  invoices: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
  ledger: 'M5 4h14v16H5zM9 4v16M12 9h4',
  settlement: 'M12 4v16M7 20h10M5 7h14M5 7l-2 6h4zM19 7l-2 6h4z',
  manifests: 'M2 6h12v10H2zM14 10h4l4 3v3h-8M6 19a2 2 0 100-4 2 2 0 000 4M18 19a2 2 0 100-4 2 2 0 000 4',
  'driver-trips': 'M12 11a4 4 0 100-8 4 4 0 000 8M4 21c0-5 4-7 8-7s8 2 8 7',
  clearance: 'M9 13V8a3 3 0 116 0v5M5 13h14v4H5zM5 21h14',
  contractors: 'M8 3L4 21M16 3l4 18M12 4v3M12 11v3M12 18v3',
  shipping: 'M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9',
  inventory: 'M3 10l9-6 9 6v11H3zM8 21v-7h8v7',
  treasury: 'M3 5h18v14H3zM12 15a3 3 0 100-6 3 3 0 000 6M6 19v2M18 19v2',
  closing: 'M6 11V8a6 6 0 1112 0v3M4 11h16v10H4zM12 15v2',
  products: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  today: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  audit: 'M12 21a9 9 0 100-18 9 9 0 000 18M12 7v5l3 2',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 100-4 2 2 0 000 4M9 19a2 2 0 100-4 2 2 0 000 4',
  logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  menu: 'M4 6h16M4 12h16M4 18h16',
};

const GROUPS: { title: string; views: string[] }[] = [
  { title: '', views: ['dash', 'entry', 'whatsapp', 'wa-groups'] },
  { title: 'الحسابات', views: ['invoices', 'ledger', 'settlement'] },
  { title: 'النقل والشحن', views: ['manifests', 'driver-trips', 'clearance', 'contractors', 'shipping'] },
  { title: 'المخازن والخزنة', views: ['inventory', 'treasury', 'closing', 'products'] },
  { title: 'الإدارة', views: ['today', 'audit', 'settings'] },
];

export function NavIcon({ name }: { name: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name] ?? 'M5 5h14v14H5z'} />
    </svg>
  );
}

interface Props {
  sections: SectionDef[]; // المسموح للمستخدم فقط
  buttonProps: (s: SectionDef) => ButtonHTMLAttributes<HTMLButtonElement>;
  open: boolean; // على الموبايل: القائمة ظاهرة فوق الصفحة
  onClose: () => void;
  onToggleMini: () => void;
  userName: string;
  onLogout: () => void;
}

export function SideNav({ sections, buttonProps, open, onClose, onToggleMini, userName, onLogout }: Props) {
  const { user } = useAuth();
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, onClose]);

  const grouped = new Set(GROUPS.flatMap((g) => g.views));
  const groups = [
    ...GROUPS.map((g) => ({ title: g.title, items: g.views.flatMap((v) => sections.filter((s) => s.view === v)) })),
    // قسم جديد لم يُضف إلى مجموعة يظهر في الآخر
    { title: 'أخرى', items: sections.filter((s) => !grouped.has(s.view)) },
  ].filter((g) => g.items.length || !g.title);

  // «مهام معلقة» نافذة وليست قسماً، ومكانها بعد لوحة التحكم
  const tasks = user?.seesTasks && (
    <button key="tasks" type="button" title="مهام معلقة" onClick={() => { onClose(); openDailyTasks(); }}>
      <NavIcon name="tasks" /><span>مهام معلقة</span><TasksBadge />
    </button>
  );
  const link = (s: SectionDef) => <button key={s.view} {...buttonProps(s)}><NavIcon name={s.view} /><span>{s.label}</span>{s.view === 'whatsapp' && <WhatsAppBadge />}</button>;

  return (
    <div className="sidenav-slot" data-open={open}>
      <div className="sidenav-veil" onClick={onClose} />
      <aside className="sidenav">
        <div className="sidenav-top">
          <span className="logo">دفا<b>تر</b></span>
          <button className="sidenav-menu sidenav-shrink" onClick={onToggleMini} title="تصغير القائمة أو توسيعها" aria-label="تصغير القائمة أو توسيعها"><NavIcon name="menu" /></button>
          <button className="sidenav-menu sidenav-close" onClick={onClose} aria-label="إغلاق القائمة">✕</button>
        </div>
        <nav aria-label="الأقسام">
          {groups.map((g) => (
            <div key={g.title} className="sidenav-group">
              {g.title && <h2>{g.title}</h2>}
              {g.title ? g.items.map(link) : [
                ...g.items.filter((s) => s.view === 'dash').map(link), tasks, ...g.items.filter((s) => s.view !== 'dash').map(link),
              ]}
            </div>
          ))}
        </nav>
        <div className="sidenav-user">
          <span className="sidenav-hello">أهلاً بك <b>{userName}</b></span>
          <button onClick={onLogout} title={`خروج (${userName})`} aria-label="خروج"><NavIcon name="logout" /><span>خروج</span></button>
        </div>
      </aside>
    </div>
  );
}
