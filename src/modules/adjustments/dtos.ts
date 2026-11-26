// الـ API بيرجّع الـ uid في `id` (UidSerializerInterceptor) — مفيش حقل `uid` في الريسبونس.
// كان مكتوب `uid` هنا، فالحذف كان بيبعت /adjustments/undefined.
export interface Adjustment {
  id: string;
  date: string;
  qty: number;
  note?: string | null;
  product: { id: string; name: string };
  warehouse: { id: string; name: string };
}

export interface CreateAdjustmentDto {
  date: string;
  warehouseId: string;
  productId: string;
  qty: number;
  note?: string;
}

export interface TransferStockItem { productId: string; qty: number; }
export interface TransferStockDto {
  date: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  items: TransferStockItem[];
  note?: string;
}
