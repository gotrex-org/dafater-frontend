// Shared, cross-module types only. Entity DTOs live in each module's dtos.ts.

export interface PageMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface AuthUser {
  id: string;
  name: string;
  admin: boolean;
  isPrimary?: boolean;
  views: string[];
  ledgerPartyIds: string[];   // empty = all; otherwise restricted to these party UIDs
  treasuryIds: string[];      // empty = all; otherwise restricted to these treasury UIDs
  notifyTreasuryIds?: string[]; // خزن تصل إشعارات حركاتها على الموبايل؛ فارغة = لا شيء
  closeTreasuryIds?: string[];  // خزن يقفلها هذا المستخدم؛ فارغة = لا تظهر شاشة التقفيل
  role: 'STAFF' | 'CUSTOMER';
  partyId?: string;
  partyName?: string;
  /** مربوط باسم في التصفية — قسم التصفية يظهر له (تصفيته هو بس) */
  settlementLinked?: boolean;
  /** تظهر له «مهام معلقة» */
  seesTasks?: boolean;
  /** يربط رقم واتساب ويختار الجروبات */
  linksWa?: boolean;
}
