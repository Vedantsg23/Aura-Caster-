import { AnimatePresence, motion } from 'framer-motion';
import { COMBOS, POWERS } from '../../data/presets';
import type { SealState } from '../../engine/comboEngine';
import type { DojoPack } from '../../engine/storage';
import { SignGlyph } from '../ui';

/** Locked seals in order, with a bar that shrinks as the window closes. */
export function SealStrip({ seals, pack, compact, align = 'center' }: { seals: SealState; pack: DojoPack; compact?: boolean; align?: 'center' | 'start' | 'end' }) {
  const find = (id: string) => [...POWERS, ...pack.powers].find((p) => p.id === id);
  if (!seals.chain.length) return null;
  // Where the chain can go from here. Hidden combos stay hidden.
  const ideas = seals.next.flatMap((n) => {
    const c = [...COMBOS, ...pack.combos].find((x) => x.id === n.comboId);
    return c && !c.secret && find(n.signId) ? [{ ...n, name: c.name }] : [];
  }).slice(0, 4);
  const slots = Array.from({ length: seals.target }, (_, i) => seals.chain[i]);
  return (
    <motion.div initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className={`glass w-fit max-w-full rounded-2xl ${compact ? 'p-1.5' : 'p-2'} ${align === 'end' ? 'self-end' : align === 'center' ? 'self-center' : ''}`}>
      <ol className="flex items-center gap-1.5">
        {slots.map((id, i) => {
          const p = id ? find(id) : null;
          return (
            <li key={i} className="flex items-center gap-1.5">
              {i > 0 && <span className="readout text-white/40">→</span>}
              <AnimatePresence mode="popLayout">
                <motion.span key={id ?? 'open'} initial={{ scale: 1.7 }} animate={{ scale: 1 }}
                  className={`readout flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-2 font-semibold ${compact ? 'h-7' : 'h-9'} ${p ? 'text-ink' : 'border-dashed border-white/25 text-white/40'}`}
                  style={p ? { background: p.palette.main, borderColor: p.palette.main } : undefined}>
                  {p && !compact && <SignGlyph id={p.id} className="h-7 w-8" stroke="#0A0A0C" fill="#ffffff" />}
                  {p ? p.short : compact ? i + 1 : `SEAL ${i + 1}`}
                </motion.span>
              </AnimatePresence>
            </li>
          );
        })}
      </ol>
      {!compact && ideas.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Next signs">
          {ideas.map((n) => {
            const p = find(n.signId)!;
            return (
              <li key={n.comboId} className="flex items-center gap-1 rounded-lg bg-white/10 pr-2 text-[12px] font-medium text-bone">
                <SignGlyph id={p.id} className="h-7 w-8" stroke="#0A0A0C" fill={p.palette.main} star={p.palette.main} />
                {n.name}
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
        <div className="h-full origin-left rounded-full bg-forge transition-transform duration-100 ease-linear" style={{ transform: `scaleX(${Math.max(0, seals.remaining)})` }} />
      </div>
    </motion.div>
  );
}
