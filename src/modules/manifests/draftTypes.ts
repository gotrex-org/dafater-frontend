import { parsePlate } from '@/components/common/PlateInput';
import type { Manifest, ManifestItem, ShiftMode, VehicleSource } from './dtos';

/** تحميل وشفتنة الكشف كما في المحرر. null = لم يُختر أو لم يُكتب */
export interface CostsState {
  loading: boolean | null;
  loadingAmount: string;
  mode: ShiftMode | null;
  cartons: string;
  price: string | null;
  labor: string | null;
}

// حالة محرر كشف العربية كبيانات قابلة للحفظ، مثل invoices/draftTypes.ts.
export interface ManifestDraftState {
  no: string;
  /** الرقم تلقائي ولم يكتبه المستخدم، فيُطلب من جديد عند إكمال المسودة */
  noAuto: boolean;
  date: string;
  clientName: string;
  link: string;
  driverName: string;
  driverNID: string;
  driverPhone: string;
  vehL: string[];
  vehNumbers: string;
  vehicleLabel: string;
  trlL: string[];
  trlNumbers: string;
  note: string;
  items: ManifestItem[];
  vehicleSource: VehicleSource;
  shippingOffice: string;
  customsOn: boolean;
  customsAgent: string;
  customsAmount: string;
  customsNote: string;
  costs: CostsState;
}

export const DEFAULT_LOADING = '5000';

export const newCosts = (): CostsState => ({ loading: null, loadingAmount: DEFAULT_LOADING, mode: 'AUTO', cartons: '', price: null, labor: null });

const costsOf = (m: Manifest): CostsState => ({
  loading: m.loadingAmount == null ? null : m.loadingAmount > 0,
  loadingAmount: m.loadingAmount ? String(m.loadingAmount) : DEFAULT_LOADING,
  mode: m.shiftMode ?? null,
  cartons: m.shiftCartons ? String(m.shiftCartons) : '',
  price: m.shiftPrice != null ? String(m.shiftPrice) : null,
  labor: m.shiftLabor != null ? String(m.shiftLabor) : null,
});

export function manifestToState(m: Manifest): ManifestDraftState {
  const veh = parsePlate(m.vehicleNo), trl = parsePlate(m.trailerNo);
  return {
    no: m.no, noAuto: false,
    date: m.date.slice(0, 10),
    clientName: m.clientName,
    link: m.invoice ? `inv:${m.invoice.id}` : m.deal ? `deal:${m.deal.id}` : '',
    driverName: m.driverName ?? '', driverNID: m.driverNID ?? '', driverPhone: m.driverPhone ?? '',
    vehL: veh.letters, vehNumbers: veh.numbers, vehicleLabel: m.vehicleLabel ?? '',
    trlL: trl.letters, trlNumbers: trl.numbers,
    note: m.note ?? '',
    items: m.items.map((it) => ({ name: it.name, qty: it.qty })),
    vehicleSource: m.vehicleSource, shippingOffice: m.shippingOffice ?? '',
    customsOn: false, customsAgent: '', customsAmount: '', customsNote: '',
    costs: costsOf(m),
  };
}

/** بصمة الكشف كما هو على السيرفر، لمعرفة هل تغيّر بعد حفظ مسودة تعديله. */
export const manifestBase = (m: Manifest) => JSON.stringify(manifestToState(m));
