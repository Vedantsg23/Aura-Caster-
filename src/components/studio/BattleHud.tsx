import { motion } from 'framer-motion';
import type { CastSession, View } from '../../engine/castSession';
import { Magnetic } from '../ui';
import { SealStrip } from './SealStrip';

const COLORS = ['#00E5FF', '#FF003C'] as const;

export function BattleHud({ session, view }: { session: CastSession; view: View }) {
  const b = view.battle;
  const over = b.phase === 'ko' || b.phase === 'timeup';
  const names = ['P1', view.cpu ? 'CPU' : 'P2'];
  return (
    <>
      {/* Divider */}
      <motion.div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 z-[5] w-px bg-white"
        animate={{ opacity: [0.5, 1, 0.5], boxShadow: ['0 0 6px #00E5FF', '0 0 18px #FF003C', '0 0 6px #00E5FF'] }} transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }} />

      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-4">
        {([0, 1] as const).map((side) => (
          <div key={side} className={`flex flex-col gap-1.5 ${side ? 'order-3' : 'order-1'}`}>
            <div className={`flex items-baseline justify-between ${side ? 'flex-row-reverse' : ''}`}>
              <span className="font-kanji text-xl text-white sm:text-2xl" style={{ WebkitTextStroke: '5px #0A0A0C', paintOrder: 'stroke fill' }}>{names[side]}</span>
              <span className="readout rounded bg-ink/70 px-1.5 text-white">{Math.round(b.hp[side])}</span>
            </div>
            <div role="meter" aria-label={`${names[side]} health`} aria-valuenow={Math.round(b.hp[side])} aria-valuemin={0} aria-valuemax={100}
              className="skew-bar relative h-6 overflow-hidden border-2 border-ink bg-ink/80 outline outline-1 outline-white/50">
              {/* The pale bar drains late, so the size of the last hit stays readable. */}
              <motion.div className={`absolute inset-0 bg-white ${side ? 'origin-left' : 'origin-right'}`} initial={false} animate={{ scaleX: b.hp[side] / 100 }} transition={{ delay: 0.45, duration: 0.6, ease: 'easeOut' }} />
              <motion.div className={`absolute inset-0 ${side ? 'origin-left' : 'origin-right'}`} style={{ background: b.hp[side] < 26 ? '#FF9100' : COLORS[side] }} initial={false} animate={{ scaleX: b.hp[side] / 100 }} transition={{ duration: 0.12 }} />
            </div>
            <div className={`flex items-center gap-2 ${side ? 'flex-row-reverse' : ''}`}>
              <div role="meter" aria-label={`${names[side]} energy`} aria-valuenow={Math.round(b.energy[side])} aria-valuemin={0} aria-valuemax={100} className={`flex gap-1 ${side ? 'flex-row-reverse' : ''}`}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className="skew-bar relative h-2.5 w-4 sm:w-7 overflow-hidden bg-ink/80 outline outline-1 outline-white/30">
                    <span className={`absolute inset-0 bg-forge ${side ? 'origin-right' : 'origin-left'}`} style={{ transform: `scaleX(${Math.min(1, Math.max(0, (b.energy[side] - i * 20) / 20))})` }} />
                  </span>
                ))}
              </div>
              {b.buff[side] && <span className="readout rounded-full bg-forge px-2 font-semibold text-ink">×1.4</span>}
              {b.guard[side] && <span className="readout rounded-full bg-bone px-2 font-semibold text-ink">GUARD</span>}
              {b.burn[side] && <span className="readout rounded-full bg-[#FF4D00] px-2 font-semibold text-ink">BURN</span>}
              {b.chill[side] && <span className="readout rounded-full bg-gale px-2 font-semibold text-ink">CHILL</span>}
            </div>
            <SealStrip seals={view.seals[side]} pack={view.pack} compact align={side ? 'end' : 'start'} />
          </div>
        ))}
        <div className="order-2 flex flex-col items-center gap-2">
          <span className="min-w-[1.9em] rounded-lg bg-ink px-2 py-1 text-center font-kanji text-4xl tabular-nums text-white sm:text-5xl" aria-label={`${b.timer} seconds left`}>{b.timer}</span>
          <button type="button" aria-pressed={view.cpu} onClick={() => session.setCpu(!view.cpu)} disabled={view.status === 'demo'}
            className="readout pointer-events-auto rounded-full bg-ink px-3 py-1.5 font-semibold text-white outline outline-1 outline-white/30 enabled:hover:outline-white">
            {view.cpu ? 'VS CPU' : 'VS PLAYER 2'}
          </button>
        </div>
      </div>

      {b.phase === 'clash' && (
        <div className="absolute inset-x-3 bottom-40 z-20 flex justify-between">
          <TapButton label="A" color={COLORS[0]} onTap={() => session.tapClash(0)} />
          {!view.cpu && <TapButton label="L" color={COLORS[1]} onTap={() => session.tapClash(1)} />}
        </div>
      )}

      {over && !view.banner && !view.panel && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 z-20 grid place-items-center bg-ink/60">
          <motion.div initial={{ scale: 0.7, y: 40 }} animate={{ scale: 1, y: 0 }} className="flex flex-col items-center gap-6 px-6 text-center">
            <p className="font-kanji text-[clamp(3rem,10vw,8rem)] leading-none" style={{ color: b.winner === null ? '#fff' : COLORS[b.winner], WebkitTextStroke: '12px #0A0A0C', paintOrder: 'stroke fill' }}>
              {b.winner === null ? 'DRAW' : `${names[b.winner]} WINS`}
            </p>
            {b.winner !== null && <p className="readout -mt-3 text-[13px] text-bone">ARENA CHAMPION</p>}
            <div className="flex flex-wrap justify-center gap-3">
              <Magnetic onClick={() => session.rematch()} className="h-14 rounded-full bg-forge px-8 text-lg font-bold text-ink">Rematch</Magnetic>
              {view.offer && <Magnetic onClick={() => session.openOffer()} className="h-14 rounded-full bg-bone px-6 font-semibold text-ink">See the manga panel</Magnetic>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </>
  );
}

function TapButton({ label, color, onTap }: { label: string; color: string; onTap: () => void }) {
  return (
    <motion.button type="button" onPointerDown={onTap} animate={{ scale: [1, 1.12, 1] }} transition={{ repeat: Infinity, duration: 0.28 }} whileTap={{ scale: 0.85 }}
      className="h-24 w-24 rounded-3xl border-4 border-ink font-kanji text-5xl text-ink" style={{ background: color }} aria-label={`Push the beam (${label})`}>
      {label}
    </motion.button>
  );
}
