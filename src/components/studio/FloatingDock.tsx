import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { COMBOS, SCHOOLS, POWERS, STYLES } from '../../data/presets';
import type { CastSession, View } from '../../engine/castSession';
import type { Combo, SchoolFilter, Power } from '../../engine/types';
import { Icon, SignGlyph, SPRING, type IconName } from '../ui';
import { SealStrip } from './SealStrip';

const TABS: SchoolFilter[] = ['ALL', 'VEIL', 'GALE', 'FORGE', 'ULTIMATES'];

interface Props {
  session: CastSession;
  view: View;
  shifted: boolean;
  dojoOpen: boolean;
  guideOpen: boolean;
  musicOpen: boolean;
  onMusic: () => void;
  onDojo: () => void;
  onGuide: () => void;
}

/** Technique selector. Clicking a pill casts it. Hovering shows how to make the sign. */
export function FloatingDock({ session, view, shifted, dojoOpen, guideOpen, musicOpen, onMusic, onDojo, onGuide }: Props) {
  const [hint, setHint] = useState<Power | Combo | null>(null);
  const all: Power[] = [...POWERS, ...view.pack.powers];
  // The hidden chain stays off the list. Players have to find it.
  const ults: Combo[] = [...COMBOS.filter((c) => !c.secret), ...view.pack.combos];
  const powers = view.filter === 'ALL' ? all : all.filter((p) => p.school === view.filter);
  const items: (Power | Combo)[] = view.filter === 'ULTIMATES' ? ults : powers;
  /** In the quest the hands need the lower part of the screen, and with a camera nobody clicks a technique. */
  const quest = view.mode === 'quest';
  const slim = quest && view.status === 'live';
  const name = (id: string) => all.find((p) => p.id === id)?.short ?? '?';

  return (
    <div className={`pointer-events-none absolute bottom-3 left-3 z-10 flex flex-col items-center gap-2 transition-[right] duration-300 ${shifted ? 'right-3 lg:right-[408px]' : 'right-3'}`}>
      {view.mode !== 'versus' && <div className={quest ? 'self-start' : ''}><SealStrip seals={view.seals[0]} pack={view.pack} /></div>}
      <AnimatePresence>
        {hint && (
          <motion.div key={hint.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass hidden max-w-lg items-center gap-3 rounded-2xl px-4 py-2.5 text-sm text-bone md:flex">
            {'sequence' in hint ? (
              <span className="readout text-[12px]">
                {hint.sequence.map(name).join(' → ')} {hint.style && <span className="text-ash">{STYLES[hint.style].line}</span>}
              </span>
            ) : (
              <span>
                {hint.sign}. <span className="text-ash">{hint.power ? `Power ${hint.power}` : hint.id === 'guard' ? 'Blocks the next hit' : 'Next hit ×1.4'}, {hint.type.toLowerCase()}.</span>
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className={`glass pointer-events-auto rounded-[22px] p-2 ${slim ? 'self-end' : 'w-full max-w-4xl'}`}>
        <div className={`flex items-center gap-1 ${slim ? '' : 'mb-2'}`}>
          {!slim && <div className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto" role="group" aria-label="School filter">
            {TABS.map((t) => {
              const on = view.filter === t;
              const color = t === 'ALL' || t === 'ULTIMATES' ? '#F4F2EE' : SCHOOLS[t].colors[t === 'VEIL' ? 1 : 0];
              return (
                <button key={t} type="button" aria-pressed={on} onClick={() => session.setFilter(t)}
                  className={`readout relative whitespace-nowrap rounded-full px-3 py-1.5 font-semibold ${on ? 'text-ink' : 'text-ash hover:text-bone'}`}>
                  {on && <motion.span layoutId="filter" transition={SPRING} className="absolute inset-0 rounded-full" style={{ background: color }} />}
                  <span className="relative">{t}</span>
                </button>
              );
            })}
          </div>}
          {slim && <Tool icon="walk" label="Lean to walk" on={view.leanWalk} onClick={() => session.setLeanWalk(!view.leanWalk)} title="Lean toward the camera to walk forward, back to step back, sideways to turn" />}
          {slim && <Tool icon="centre" label="Recentre" on={false} onClick={() => session.recentre()} title="Measure the aim again from how you sit now (C)" />}
          <Tool icon="mic" label="Chant" on={view.chant} onClick={() => session.toggleChant()} title="Chant Boost: say the technique's name for ×1.5" />
          <Tool icon="music" label="Music" on={musicOpen || view.track !== 'off'} onClick={onMusic} title="Music" />
          {!slim && <Tool icon="hand" label="Dojo" on={dojoOpen} onClick={onDojo} title="Sign Dojo" />}
          {(view.mode === 'solo' || view.mode === 'training') && <Tool icon="dummy" label="Dummy" on={view.dummy} onClick={() => session.toggleDummy()} title="Practice dummy" />}
          <Tool icon="book" label="Guide" on={guideOpen} onClick={onGuide} title="How to cast every sign and combo (H)" />
          {view.mode === 'gauge' && view.status === 'demo' && <Tool icon="scan" label="Scan" on={view.scan.active} onClick={() => session.startScan()} title="Scan aura level" />}
        </div>
        {!slim && <ul className="no-scrollbar flex gap-1.5 overflow-x-auto" onPointerLeave={() => setHint(null)}>
          <AnimatePresence initial={false} mode="popLayout">
            {items.map((p) => (
              <motion.li key={p.id} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} className="shrink-0">
                <motion.button type="button" whileHover={{ y: -4 }} whileTap={{ scale: 0.9 }} onClick={() => session.trigger(p.id)}
                  onPointerEnter={() => setHint(p)} onFocus={() => setHint(p)} onBlur={() => setHint(null)} aria-label={`Cast ${p.name}`}
                  className="relative flex h-12 items-center gap-1.5 overflow-hidden rounded-2xl border border-white/12 bg-white/5 pl-1.5 pr-3 text-[13px] font-semibold text-bone transition-colors hover:text-ink"
                  style={{ ['--c' as string]: p.palette.main }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = p.palette.main)} onMouseLeave={(e) => (e.currentTarget.style.background = '')}>
                  {p.id === view.signId && <span aria-hidden className="absolute inset-0 rounded-2xl border-2" style={{ borderColor: p.palette.main }} />}
                  <SignGlyph id={'sequence' in p ? '' : p.id} className="h-9 w-10" stroke="#0A0A0C" fill={p.palette.main} star={p.palette.main} />
                  {p.name}
                </motion.button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>}
      </div>
      {view.chantNote && <p role="status" className="glass rounded-xl px-3 py-1.5 text-sm text-bone">{view.chantNote}</p>}
    </div>
  );
}

function Tool({ icon, label, on, onClick, title }: { icon: IconName; label: string; on: boolean; onClick: () => void; title: string }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={onClick} aria-pressed={on} title={title} aria-label={label}
      className={`flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium transition-colors ${on ? 'bg-dojo text-ink' : 'text-ash hover:text-bone'}`}>
      <Icon name={icon} size={16} />
      <span className="hidden sm:inline">{label}</span>
    </motion.button>
  );
}
