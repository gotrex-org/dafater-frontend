import type { CashDir, CashTarget } from '../dtos';
import { cashDirLabel } from '../cash';

/** بدون value: أول الشاشة، اختياران كبيران فقط. */
export function CashDirPicker({ value, target, onPick }: { value: CashDir | null; target?: CashTarget; onPick: (d: CashDir) => void }) {
  return (
    <div className={`cash-dirs${value ? ' picked' : ''}`}>
      {(['out', 'in'] as const).map((d) => {
        const { title, hint } = cashDirLabel(d, value ? target : undefined);
        return (
          <button key={d} type="button" className={`cash-dir ${d}${value === d ? ' on' : ''}`} aria-pressed={value === d} onClick={() => onPick(d)}>
            <b>{title}</b>
            <span>{hint}</span>
          </button>
        );
      })}
    </div>
  );
}
