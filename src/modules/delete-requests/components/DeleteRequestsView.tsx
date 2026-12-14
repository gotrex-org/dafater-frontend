'use client';

import { useState } from 'react';
import { fmtDate } from '@/lib/format';
import { Spinner } from '@/components/common';
import { ENTITY } from '@/modules/audit/components/AuditView';
import { useDecideDelete, useDeleteRequests } from '../hooks';
import type { DeleteMode, DeleteRequest } from '../api';

interface Conflict { id: string; message: string; canCascade: boolean; canArchive: boolean }

/**
 * طلبات الحذف من غير المالك: العنصر باقي كما هو لحد الموافقة (يُحذف) أو الرفض (يُلغى الطلب).
 * لو العنصر عليه سجلات مرتبطة، المالك يختار حذفها معه أو أرشفته.
 */
export function DeleteRequestsView() {
  const { data, isLoading } = useDeleteRequests();
  const decide = useDecideDelete();
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [error, setError] = useState('');

  if (isLoading || !data) return <Spinner />;
  if (!data.length) return <div className="muted" style={{ padding: 16 }}>لا توجد طلبات حذف بانتظار الموافقة.</div>;

  const approve = (r: DeleteRequest, mode?: DeleteMode) => {
    setError('');
    decide.mutate({ id: r.id, approve: true, mode }, {
      onSuccess: () => setConflict(null),
      onError: (e: any) => {
        if (e?.status === 409 && !mode) {
          // canCascade غير موجود في بعض الأقسام: الحذف مع المرتبط متاح فيها دائماً
          setConflict({ id: r.id, message: e.body?.message ?? e.message, canCascade: e.body?.canCascade ?? !e.body?.canArchive, canArchive: !!e.body?.canArchive });
        } else {
          setConflict(null);
          setError(e.message);
        }
      },
    });
  };
  const reject = (r: DeleteRequest) => {
    if (!window.confirm('رفض طلب الحذف؟ العنصر يبقى كما هو.')) return;
    setError('');
    decide.mutate({ id: r.id, approve: false }, { onError: (e: any) => setError(e.message) });
  };

  return (
    <>
      {error && <div className="err-text" style={{ marginBottom: 8 }}>{error}</div>}
      <div className="card tbl-wrap">
        <table>
          <thead>
            <tr><th>النوع</th><th>العنصر</th><th>طلب الحذف</th><th>الوقت</th><th style={{ width: 190 }} /></tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id}>
                <td><b>{ENTITY[r.entity] ?? r.entity}</b></td>
                <td>
                  {r.summary ?? <span className="muted">—</span>}
                  {/cascade=true/.test(r.path) && <div className="deb" style={{ fontSize: 12 }}>مع حذف السجلات المرتبطة</div>}
                  {/archive=true/.test(r.path) && <div className="muted" style={{ fontSize: 12 }}>أرشفة مع بقاء السجلات المرتبطة</div>}
                </td>
                <td>{r.requestedBy ?? '—'}</td>
                <td className="muted" style={{ fontSize: 12 }}>{fmtDate(r.createdAt)}</td>
                <td>
                  {conflict?.id === r.id ? (
                    <div style={{ display: 'grid', gap: 6 }}>
                      <span style={{ fontSize: 12.5 }}>{conflict.message}</span>
                      {conflict.canArchive && <button className="btn btn-primary btn-sm" disabled={decide.isPending} onClick={() => approve(r, 'archive')}>أرشفة وإبقاء السجلات</button>}
                      {conflict.canCascade && <button className="btn btn-sm" style={{ background: 'var(--debit)', color: '#fff' }} disabled={decide.isPending} onClick={() => approve(r, 'cascade')}>حذف مع السجلات المرتبطة</button>}
                      <button className="btn btn-ghost btn-sm" onClick={() => setConflict(null)}>إلغاء</button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-danger btn-sm" disabled={decide.isPending} onClick={() => { if (window.confirm('الموافقة على الحذف؟ لا يمكن التراجع عنه.')) approve(r); }}>موافقة وحذف</button>
                      <button className="btn btn-ghost btn-sm" disabled={decide.isPending} onClick={() => reject(r)}>رفض</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
