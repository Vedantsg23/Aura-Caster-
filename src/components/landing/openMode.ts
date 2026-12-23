import type { MouseEvent } from 'react';
import type { Mode } from '../../engine/castSession';

/** Gives every mode its own named window. Without popup support the link opens a tab as usual. */
export const modeLink = (id: Mode) => ({
  href: `/cast/${id}`,
  target: `aura-${id}`,
  onClick: (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || !matchMedia('(pointer: fine) and (min-width: 900px)').matches) return;
    const w = Math.min(1360, screen.availWidth);
    const h = Math.min(860, screen.availHeight);
    const win = window.open(`/cast/${id}`, `aura-${id}`, `popup,width=${w},height=${h},left=${(screen.availWidth - w) / 2},top=${(screen.availHeight - h) / 2}`);
    if (win) {
      e.preventDefault();
      win.focus();
    }
  },
});
