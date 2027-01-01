'use client';

import type { ComponentType } from 'react';
import { DashboardView } from '@/modules/dashboard/components/DashboardView';
import { EntryForm } from '@/modules/transactions/components/EntryForm';
import { InvoicesView } from '@/modules/invoices/components/InvoicesView';
import { DealsView } from '@/modules/deals/components/DealsView';
import { ManifestsView } from '@/modules/manifests/components/ManifestsView';
import { ShippingView } from '@/modules/manifests/components/ShippingView';
import { ClearanceView } from '@/modules/clearance/components/ClearanceView';
import { ContractorsView } from '@/modules/contractors/components/ContractorsView';
import { DriverTripsView } from '@/modules/driver-trips/components/DriverTripsView';
import { RequestsView } from '@/modules/requests/components/RequestsView';
import { LedgerView } from '@/modules/parties/components/LedgerView';
import { InventoryView } from '@/modules/inventory/components/InventoryView';
import { TreasuryView } from '@/modules/treasury/components/TreasuryView';
import { SettingsView } from '@/modules/settings/components/SettingsView';
import { ProductsView } from '@/modules/products/components/ProductsView';
import { AuditView } from '@/modules/audit/components/AuditView';
import { ReportsSection } from '@/modules/reports/components/ReportsView';
import { ForexView } from '@/modules/forex/components/ForexView';
import { OrdersView } from '@/modules/orders/components/OrdersView';
import { SettlementView } from '@/modules/settlement/components/SettlementView';
import { NotificationsView } from '@/modules/notifications/components/NotificationsView';
import { ClosingView } from '@/modules/treasury-closing/components/ClosingView';
import { WhatsAppView } from '@/modules/whatsapp/components/WhatsAppView';
import { WaGroupsView } from '@/modules/wa-groups/components/WaGroupsView';

// Every app section. `nav` marks the ones shown in the top bar (in this order); `view` is
// the permission key. `primaryOnly` restricts to the owner account. Sections stay mounted
// so their state survives minimizing to the dock.
export interface SectionDef {
  view: string;
  href: string;
  label: string;
  Component: ComponentType;
  nav?: boolean;
  primaryOnly?: boolean;
}

export const SECTIONS: SectionDef[] = [
  { view: 'dash',         href: '/dashboard',    label: 'لوحة التحكم',       Component: DashboardView,  nav: true },
  { view: 'entry',        href: '/entry',        label: 'الإدخال اليومي',    Component: EntryForm,      nav: true },
  { view: 'whatsapp',     href: '/whatsapp',     label: 'وارد واتساب',       Component: WhatsAppView,   nav: true },
  { view: 'wa-groups',    href: '/wa-groups',    label: 'جروبات واتساب',     Component: WaGroupsView,   nav: true },
  { view: 'invoices',     href: '/invoices',     label: 'الفواتير',          Component: InvoicesView,   nav: true },
  { view: 'deals',        href: '/deals',        label: 'البيع الخارجي',     Component: DealsView },
  { view: 'manifests',    href: '/manifests',    label: 'كشوفات العربيات',   Component: ManifestsView,  nav: true },
  { view: 'driver-trips', href: '/driver-trips', label: 'كشف السائقين',      Component: DriverTripsView, nav: true },
  { view: 'clearance',    href: '/clearance',    label: 'مكاتب التخليص',  Component: ClearanceView,  nav: true },
  { view: 'contractors',  href: '/contractors',  label: 'النوالين الداخلية', Component: ContractorsView, nav: true },
  // الشحن جنب النوالين الداخلية (قرار المالك 2026-12-26)
  { view: 'shipping',     href: '/shipping',     label: 'الشحن',             Component: ShippingView,   nav: true },
  // قسم الطلبيات متلغي من البار (قرار المالك 2026-12-23) — البيانات والصفحة محفوظين.
  { view: 'requests',     href: '/requests',     label: 'الطلبيات',          Component: RequestsView },
  { view: 'ledger',       href: '/ledger',       label: 'كشف الحساب',        Component: LedgerView,     nav: true },
  { view: 'inventory',    href: '/inventory',    label: 'المخازن',           Component: InventoryView,  nav: true },
  { view: 'treasury',     href: '/treasury',     label: 'الخزنة',            Component: TreasuryView,   nav: true },
  { view: 'closing',      href: '/closing',      label: 'تقفيل الخزنة',      Component: ClosingView,    nav: true },
  // سجل الأصناف داخل المخازن (قرار المالك 2026-12-31). يظهر في القائمة فقط لمن لا يفتح المخازن (inNav)
  { view: 'products',     href: '/products',     label: 'سجل الأصناف',       Component: ProductsView,   nav: true },
  { view: 'settings',     href: '/settings',     label: 'الإعدادات',         Component: SettingsView,   nav: true },
  { view: 'audit',        href: '/audit',        label: 'سجل النشاط',        Component: AuditView,      nav: true },
  { view: 'settlement',   href: '/settlement',   label: 'تصفية',             Component: SettlementView, nav: true },
  { view: 'today',        href: '/today',        label: 'التقارير',          Component: ReportsSection, nav: true, primaryOnly: true },
  { view: 'forex',        href: '/forex',        label: 'الدولار',           Component: ForexView },
  { view: 'orders',       href: '/orders',       label: 'الطلبيات',          Component: OrdersView },
  // يُفتح من جرس الإشعارات
  { view: 'notifications', href: '/notifications', label: 'الإشعارات',        Component: NotificationsView },
];

export const sectionByHref = (path: string): SectionDef | undefined =>
  SECTIONS.find((s) => path === s.href || path.startsWith(s.href + '/'));

/** هل المستخدم مسموح له يفتح السكشن ده؟ */
export const canOpenSection = (
  s: SectionDef,
  can: (view: string) => boolean,
  isPrimary: boolean,
) => (s.primaryOnly ? isPrimary : can(s.view));

/** هل يظهر القسم في القائمة؟ */
export const inNav = (s: SectionDef, can: (view: string) => boolean, isPrimary: boolean) =>
  !!s.nav && canOpenSection(s, can, isPrimary) && !(s.view === 'products' && can('inventory'));

/**
 * أول تاب المستخدم مسموح له بيه — بيستخدمها التوجيه بعد الدخول وبعد أي محاولة فتح
 * صفحة مش من حقه. حساب زي اللي بيشوف «تصفية» بس مابيشوفش لوحة التحكم أصلاً.
 */
export const firstAllowedSection = (
  can: (view: string) => boolean,
  isPrimary: boolean,
): SectionDef | undefined => SECTIONS.find((s) => inNav(s, can, isPrimary));
