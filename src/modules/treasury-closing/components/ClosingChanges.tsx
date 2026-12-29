import { fmtDate, fmtDateTime } from '@/lib/format';
import type { ClosingChange } from '../api';

export function ClosingChanges({ list }: { list: ClosingChange[] }) {
  return (
    <ul className="closing-list">
      {list.map((c, i) => (
        <li key={`${c.at}-${i}`}>
          <span>{c.text}</span>
          {c.kind === 'backdated' && <span>سُجلت بتاريخ قديم: {fmtDate(c.date)}</span>}
          <small>{[c.actor, fmtDateTime(c.at)].filter(Boolean).join(' · ')}</small>
        </li>
      ))}
    </ul>
  );
}
