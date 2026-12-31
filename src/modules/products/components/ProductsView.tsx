import { PageTitle } from '@/components/common';
import { ProductsManager } from './ProductsManager';

export function ProductsView() {
  return (
    <>
      <PageTitle title="سجل الأصناف" subtitle="تسجيل الأصناف وتعديلها ودمجها. الفواتير تختار من الأصناف المسجّلة هنا فقط" />
      <ProductsManager />
    </>
  );
}
