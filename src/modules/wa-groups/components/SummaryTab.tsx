'use client';

import { useState } from 'react';
import { QTY } from '@/lib/format';
import { cairoDay, cairoTime, dayTitle } from '../../whatsapp/format';
import { DIRECTION, RECORD, type CompareState, type SummaryMovement, type WaGroup } from '../dtos';
import { useSummary } from '../hooks';

const STATE: Record<CompareState, string> = { MATCH: 'مطابقة', DIFF: 'الكمية مختلفة', MISSING: 'غير مسجلة في دفاتر' };
const back = (n: number) => cairoDay(new Date(Date.now() - n * 86_400_000));

function Movement({ m, onOpen }: { m: SummaryMovement; onOpen: () => void }) {
  const skipped = m.recordType === 'NONE';
  return (
    <button className="wg-move" onClick={onOpen}>
      <span className={`wg-dir ${m.direction}`}>{DIRECTION[m.direction]}</span>
      <span className="wg-move-main">
        <b>{QTY(m.qty)} {m.unit} {m.item}</b>
        <small className="muted">{[m.message.senderName, cairoDay(m.message.sentAt).slice(5).split('-').reverse().join('/'), cairoTime(m.message.sentAt), m.vehicleNo && `عربية ${m.vehicleNo}`, m.partyName].filter(Boolean).join('، ')}</small>
        {m.record && <small>في دفاتر: {QTY(m.record.qty)}، {RECORD[m.record.type]}{m.record.no ? ` رقم ${m.record.no}` : ''}</small>}
      </span>
      <span className="wg-state" data-state={skipped ? 'NONE' : m.state}>{skipped ? 'لا تُسجل' : STATE[m.state]}</span>
    </button>
  );
}

export function SummaryTab({ group, onOpen, onUnclear }: { group: WaGroup; onOpen: (messageId: string) => void; onUnclear: () => void }) {
  const [[from, to], setPeriod] = useState<[string, string]>([back(0), back(0)]);
  const [state, setState] = useState<CompareState | ''>('');
  const { data, isLoading, error } = useSummary(group.id, from, to);
  const periods: [string, string, string][] = [['اليوم', back(0), back(0)], ['أمس', back(1), back(1)], ['آخر 7 أيام', back(6), back(0)]];
  const count = (s: CompareState) => data?.movements.filter((m) => m.recordType !== 'NONE' && m.state === s).length ?? 0;
  const shown = (data?.movements ?? []).filter((m) => !state || (m.recordType !== 'NONE' && m.state === state));
  return (
    <>
      <div className="toolbar wa-filters">
        <div className="wa-statuses">
          {periods.map(([label, a, b]) => <button key={label} className={`btn btn-sm ${from === a && to === b ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setPeriod([a, b])}>{label}</button>)}
        </div>
        <label>من <input type="date" value={from} max={to || undefined} onChange={(e) => setPeriod([e.target.value, to])} /></label>
        <label>إلى <input type="date" value={to} min={from || undefined} onChange={(e) => setPeriod([from, e.target.value])} /></label>
      </div>
      {error && <p className="err-text">{error.message}</p>}
      {isLoading && <p className="muted">جاري التحميل…</p>}
      {data && (
        <>
          {!!data.unclear && <button className="card wg-alert" onClick={onUnclear}><b>{data.unclear} رسالة غير واضحة</b><span>راجعها ليكتمل الملخص</span></button>}
          {!!data.waiting && <p className="muted">{data.waiting} رسالة لم تُقرأ بعد.</p>}
          {!data.messages ? <p className="wa-empty">لا توجد رسائل في هذه الفترة</p> : (
            <div className="wg-summary">
              <div>
                {data.digests.map((d) => <section key={d.day} className="card wg-day-text"><h3>{dayTitle(d.day)}</h3><p>{d.text}</p></section>)}
                {!!data.items.length && (
                  <section className="card wg-items">
                    <table>
                      <thead><tr><th>الصنف</th><th>نزل المخزن</th><th>اترفع منه</th></tr></thead>
                      <tbody>{data.items.map((i) => (
                        <tr key={`${i.item}|${i.unit}`}><td>{i.item}{i.unit && <small className="muted"> {i.unit}</small>}</td><td className="IN">{i.in ? QTY(i.in) : '—'}</td><td className="OUT">{i.out ? QTY(i.out) : '—'}</td></tr>
                      ))}</tbody>
                    </table>
                  </section>
                )}
              </div>
              <section>
                <div className="wa-statuses wg-states">
                  <button className={`btn btn-sm ${state ? 'btn-ghost' : 'btn-primary'}`} onClick={() => setState('')}>كل الحركة ({data.movements.length})</button>
                  {(['MISSING', 'DIFF', 'MATCH'] as const).map((s) => <button key={s} className={`btn btn-sm ${state === s ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setState(s)}>{STATE[s]} ({count(s)})</button>)}
                </div>
                <div className="card wg-moves">
                  {shown.map((m) => <Movement key={m.id} m={m} onOpen={() => onOpen(m.message.id)} />)}
                  {!shown.length && <p className="muted">لا توجد حركة بضاعة هنا</p>}
                </div>
                <p className="muted wg-note">المقارنة للعرض فقط، ولا تغيّر شيئاً في دفاتر.</p>
              </section>
            </div>
          )}
        </>
      )}
    </>
  );
}
