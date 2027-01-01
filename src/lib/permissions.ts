// Granular permission catalog: each page (parent "view" key) + its fine-grained
// actions. Stored on user.views as a flat string[]; checked with useAuth().can(key).

export interface PermGroup {
  page: string; // the page-level "view" key (lets the user open the page)
  label: string;
  actions: { key: string; label: string }[];
  ownerOnly?: boolean; // يمنحها المالك فقط، ولا يأخذها المدير تلقائياً
}

export const PERMISSIONS: PermGroup[] = [
  { page: 'dash', label: 'لوحة التحكم', actions: [] },
  {
    page: 'entry', label: 'الإدخال اليومي', actions: [
      { key: 'entry.collect',       label: 'تحصيل' },
      { key: 'entry.pay',           label: 'دفع لمورد' },
      { key: 'entry.expense',       label: 'مصروف' },
      { key: 'entry.transfer',      label: 'تحويل بين خزائن' },
      { key: 'entry.adjust',        label: 'تسوية مخزن' },
      { key: 'entry.unknown',       label: 'تحصيل مجهول' },
      { key: 'entry.resolve',       label: 'ترحيل المعلّق' },
      { key: 'entry.partyTransfer',   label: 'تحويل بين حسابات' },
      { key: 'entry.driverPayment',   label: 'دفع ناولون / عطلة سائق' },
      { key: 'entry.edit',            label: 'تعديل حركة' },
      { key: 'entry.delete',          label: 'حذف حركة' },
      { key: 'entry.ownOnly',         label: 'يشوف حركاته فقط (لا يشوف حركات الآخرين)' },
    ],
  },
  {
    page: 'invoices', label: 'الفواتير (شراء وبيع)', actions: [
      { key: 'invoices.createSale',      label: 'إنشاء فاتورة بيع' },
      { key: 'invoices.createPurchase',  label: 'إنشاء فاتورة شراء' },
      { key: 'invoices.edit',            label: 'تعديل فاتورة' },
      { key: 'invoices.delete',          label: 'حذف فاتورة' },
      { key: 'invoices.registerProduct', label: 'تسجيل صنف جديد' },
    ],
  },
  {
    page: 'deals', label: 'البيع الخارجي', actions: [
      { key: 'deals.create', label: 'إنشاء' },
      { key: 'deals.edit',   label: 'تعديل' },
      { key: 'deals.delete', label: 'حذف' },
    ],
  },
  {
    page: 'manifests', label: 'كشوفات العربيات', actions: [
      { key: 'manifests.create',      label: 'إنشاء كشف عربية' },
      { key: 'manifests.edit',        label: 'تعديل كشف' },
      { key: 'manifests.delete',      label: 'حذف كشف' },
      { key: 'manifests.print',       label: 'طباعة' },
      { key: 'manifests.close',       label: 'قفل تاب العربية في الفاتورة' },
      { key: 'manifests.shipping',    label: 'تكاليف الشحن في كشف العربية (جمرك وتخليص وربط البنود)' },
    ],
  },
  { page: 'shipping', label: 'الشحن (تكاليف العربيات)', actions: [] },
  { page: 'driver-trips', label: 'كشف السائقين', actions: [] },
  {
    page: 'clearance', label: 'مكاتب التخليص', actions: [
      { key: 'clearance.offices', label: 'إضافة / تعديل / أرشفة / حذف مكتب تخليص' },
      { key: 'clearance.expense', label: 'تخليص عربية (على حساب المكتب أو نقدي)' },
      { key: 'clearance.pay',     label: 'دفعة لمكتب تخليص' },
      { key: 'clearance.edit',    label: 'تعديل حركة تخليص' },
      { key: 'clearance.delete',  label: 'حذف حركة تخليص' },
    ],
  },
  {
    page: 'contractors', label: 'النوالين الداخلية', actions: [
      { key: 'contractors.edit', label: 'إضافة وتعديل المقاولين والنقلات' },
      { key: 'contractors.pay',  label: 'دفعة لمقاول' },
    ],
  },
  { page: 'ledger', label: 'كشف الحساب', actions: [] },
  {
    page: 'inventory', label: 'المخازن والمخزون', actions: [
      { key: 'inventory.addWarehouse', label: 'إضافة / تعديل مخزن' },
      { key: 'inventory.loans',        label: 'البضاعة المعارة (العاريات)' },
    ],
  },
  {
    page: 'treasury', label: 'الخزنة وحركة النقد', actions: [
      { key: 'treasury.settle',    label: 'إيداع / سحب من خزنة' },
      { key: 'treasury.movements', label: 'كل الحركات النقدية' },
      { key: 'treasury.expenses',  label: 'المصروفات حسب البند' },
      { key: 'treasury.add',       label: 'إضافة / تعديل خزنة' },
      { key: 'treasury.forex',     label: 'وسطاء الصرف' },
    ],
  },
  {
    page: 'settings', label: 'الإعدادات', actions: [
      { key: 'settings.users',   label: 'إدارة المستخدمين' },
      { key: 'settings.general', label: 'الإعدادات العامة' },
    ],
  },
  { page: 'audit', label: 'سجل النشاط', actions: [] },
  { page: 'whatsapp', label: 'واتساب (الوارد والجروبات)', actions: [], ownerOnly: true },
  {
    page: 'settlement', label: 'تصفية', actions: [
      { key: 'settlement.prices', label: 'إدخال وتعديل قوائم أسعار المورد (التصفية برأس المال)' },
    ],
  },
];
