'use client';

import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from '@/components/common';
import { DriverTripDetailById } from '../../driver-trips/components/DriverTripDetail';
import { invoicesApi } from '../../invoices/api';
import { InvoiceEditor } from '../../invoices/components/InvoiceEditor';
import { manifestsApi } from '../../manifests/api';
import { ManifestEditor } from '../../manifests/components/ManifestEditor';
import { DriverTab } from '../../manifests/components/ManifestLinkTabs';

/**
 * إصلاح المهمة من نفس السطر: المحرر يفتح مباشرة بنسخة من السيرفر وقت الفتح، لا من الذاكرة، ولا
 * تتغير تحت يد المستخدم أثناء الكتابة. `onDone` بعد الحفظ أو الرجوع.
 */
function Doc<T>({ name, id, get, children }: { name: string; id: string; get: (id: string) => Promise<T>; children: (doc: T) => ReactNode }) {
  const { data, error, refetch } = useQuery({
    queryKey: ['task-doc', name, id], queryFn: () => get(id),
    gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  if (data) return <>{children(data)}</>;
  if (!error) return <Spinner />;
  return (
    <div className="err-text" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
      تعذر تحميل البيانات.
      <button className="btn btn-ghost btn-sm" onClick={() => refetch()}>إعادة المحاولة</button>
    </div>
  );
}

export function ManifestFix({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  return (
    <Doc name="manifest" id={id} get={manifestsApi.get}>
      {(m) => <ManifestEditor manifest={m} onClose={onClose} onCreated={onDone} />}
    </Doc>
  );
}

/** الناولون من رحلة السائق: رحلة مسجلة بدون ناولون تُفتح نفسها، وإلا رحلة جديدة أو ربط رحلة. */
export function FreightFix({ id, onDone }: { id: string; onDone: () => void }) {
  return (
    <Doc name="freight" id={id} get={manifestsApi.get}>
      {(m) => {
        const trip = m.driverTrips?.find((t) => t.uid);
        return trip ? <DriverTripDetailById uid={trip.uid!} onBack={onDone} /> : <DriverTab m={m} onBack={onDone} />;
      }}
    </Doc>
  );
}

export function InvoiceFix({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  return (
    <Doc name="invoice" id={id} get={invoicesApi.get}>
      {(inv) => <InvoiceEditor kind={inv.kind} invoice={inv} onClose={onClose} onUpdated={onDone} />}
    </Doc>
  );
}
