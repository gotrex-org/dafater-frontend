export type Direction = 'IN' | 'OUT';
export type RecordType = 'MANIFEST' | 'PURCHASE' | 'ADJUSTMENT' | 'NONE';
export type ReadStatus = 'PENDING' | 'READ' | 'UNCLEAR' | 'FAILED';

export interface LinkStatus {
  linked: boolean; phone: string | null; browser: boolean; group: string | null; lastSyncAt: string | null; nextSyncAt: string | null; lastError: string | null;
  phase: 'idle' | 'connecting' | 'qr' | 'syncing'; qr: string | null; code: string | null; reader: boolean; waiting: number; readerError: string | null; reading: boolean;
}

export interface WaGroup {
  id: string; name: string; status: 'SEARCHING' | 'FOUND' | 'NOT_FOUND' | 'NOT_GROUP'; similar: string[]; readAt: string | null; warehouse: { id: string; name: string } | null; instructions: string;
  recordIn: RecordType; recordOut: RecordType; review: number; messages: number; lastAt: string | null; open: number; digest: { day: string; text: string } | null;
}

export interface WaMovement {
  id: string; direction: Direction; rawItem: string; rawQty: number; rawUnit: string | null; item: string; qty: number; unit: string | null; price: number | null;
  vehicleNo: string | null; partyName: string | null; recordType: RecordType | null; recordUid: string | null; product: { id: string; name: string } | null;
}

export interface GroupMessage {
  id: string; senderName: string | null; fromMe: boolean; type: string; text: string | null; typed: string | null; sentAt: string; edited: boolean; revoked: boolean;
  readStatus: ReadStatus; goods: boolean; question: string | null; corrected: boolean;
  mediaMime: string | null; mediaName: string | null; mediaError: string | null; hasFile: boolean; movements: WaMovement[];
  /** من إذن التسليم المصور. sameDoc: وقت رسالة أخرى سُجلت بنفس رقمه */
  docNo: string | null; docDate: string | null; docTotal: number | null; sameDoc: string | null;
}

export type CompareState = 'MATCH' | 'DIFF' | 'MISSING';
export interface SummaryMovement extends WaMovement {
  message: { id: string; sentAt: string; senderName: string | null; readStatus: ReadStatus };
  state: CompareState; record: { uid: string; type: RecordType; no: string | null; day: string; qty: number } | null;
}
export interface Summary {
  items: { item: string; unit: string | null; in: number; out: number }[]; movements: SummaryMovement[]; digests: { day: string; text: string }[];
  unclear: number; waiting: number; messages: number;
}

export interface MovementInput { was?: number; direction: Direction; productId: string | null; item: string; qty: number; unit: string | null; price: number | null; vehicleNo: string | null; partyName: string | null }
export interface ReadingInput { movements: MovementInput[]; typed?: string; docNo?: string | null; docDate?: string | null; docTotal?: number | null }
export interface Learned { key: string; text: string }
export interface WaRule { id: string; kind: 'ITEM' | 'UNIT' | 'EXAMPLE' | 'NOTE'; text: string; createdAt: string }
export type GroupSettings = Partial<{ name: string; warehouseId: string | null; instructions: string; recordIn: RecordType; recordOut: RecordType }>;

/** مجموع الأصناف مقابل إجمالي الورقة. null = لا توجد أسعار كاملة للمقارنة. */
export function paperTotal(rows: { qty: number; price: number | null }[], total: number | null) {
  if (!rows.length || rows.some((r) => r.price === null)) return null;
  const sum = rows.reduce((s, r) => s + r.qty * r.price!, 0);
  return { sum, same: total ? Math.abs(sum - total) <= Math.max(1, sum * 0.0005) : null };
}

export const DIRECTION: Record<Direction, string> = { IN: 'نزل', OUT: 'اترفع' };
export const RECORD: Record<RecordType, string> = { MANIFEST: 'كشف عربية', PURCHASE: 'فاتورة شراء', ADJUSTMENT: 'تسوية مخزن', NONE: 'لا تُسجل' };
/** ما يصلح لكل اتجاه: الكشف لما يخرج، وفاتورة الشراء لما يدخل */
export const RECORD_FOR: Record<Direction, RecordType[]> = { IN: ['PURCHASE', 'ADJUSTMENT', 'NONE'], OUT: ['MANIFEST', 'ADJUSTMENT', 'NONE'] };
