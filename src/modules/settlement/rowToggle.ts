import type { HTMLAttributes, MouseEvent } from 'react';

/**
 * تحديد السطر بالضغط على أي مكان فيه، مش المربع بس. الضغط على المربع نفسه أو خانة
 * الكمية أو زر جوه السطر يفضل زي ما هو.
 */
export const rowToggle = (toggle: () => void): HTMLAttributes<HTMLTableRowElement> => ({
  style: { cursor: 'pointer' },
  onClick: (e: MouseEvent<HTMLTableRowElement>) => {
    if ((e.target as HTMLElement).closest('input, button, a, select, label')) return;
    toggle();
  },
});
