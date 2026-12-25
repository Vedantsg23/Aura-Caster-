import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { MODES } from '../../data/modes';
import type { CastSession, Mode, View } from '../../engine/castSession';
import { Icon, SPRING, type IconName } from '../ui';

export function TopBar({ session, view, onMode }: { session: CastSession; view: View; onMode: (m: Mode) => void }) {
  const running = view.status === 'live' || view.status === 'demo';
  const status = view.status === 'live' ? 'CAM LIVE' : view.status === 'demo' ? 'DEMO' : 'IDLE';
  const dot = view.status === 'live' ? 'bg-dojo' : view.status === 'demo' ? 'bg-forge' : 'bg-white/30';
  return (
    <header className="mb-2 flex h-12 shrink-0 items-center gap-2 sm:mb-3 sm:gap-4">
      <Link to="/" className="readout shrink-0 whitespace-nowrap rounded-full px-2 text-[13px] font-semibold text-bone">
        <span className="sm:hidden" aria-label="Aura Caster home"><Icon name="back" /></span>
        <span className="hidden sm:inline">AURA CASTER</span> <span className="hidden text-ash lg:inline">// v2.4.1</span>
      </Link>
      <span className="readout hidden items-center gap-2 text-ash md:flex">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {status}
      </span>

      <nav aria-label="Mode" className="no-scrollbar mx-auto flex min-w-0 overflow-x-auto rounded-full bg-coal p-1">
        {MODES.map((m) => {
          const on = m.id === view.mode;
          return (
            <button key={m.id} type="button" onClick={() => onMode(m.id)} aria-pressed={on}
              className={`relative whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-medium transition-colors sm:px-4 ${on ? 'text-ink' : 'text-ash hover:text-bone'}`}>
              {on && <motion.span layoutId="mode" className="absolute inset-0 rounded-full" style={{ background: m.color }} transition={SPRING} />}
              <span className="relative">{{ quest: 'Quest', solo: 'Solo', training: 'Training', versus: 'Versus', dojo: 'Dojo', gauge: 'Gauge' }[m.id]}{m.id === 'versus' && <span className="hidden sm:inline"> 2P</span>}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-1.5">
        <Toggle icon={view.sound ? 'sound' : 'mute'} label={view.sound ? 'Mute sound' : 'Turn sound on'} on={view.sound} onClick={() => session.toggleSound()} />
        <Toggle icon="bones" label="Hand skeleton" on={view.skeleton} onClick={() => session.toggleSkeleton()} className="hidden sm:grid" />
        <motion.button type="button" whileTap={{ scale: 0.92 }} disabled={!running} onClick={() => session.capturePanel()} title="Capture panel (S)"
          className="flex h-10 items-center gap-2 rounded-full bg-bone px-3 text-[13px] font-semibold text-ink transition-opacity disabled:opacity-30 sm:px-4">
          <Icon name="camera" />
          <span className="hidden md:inline">Capture panel</span>
        </motion.button>
      </div>
    </header>
  );
}

function Toggle({ icon, label, on, onClick, className = 'grid' }: { icon: IconName; label: string; on: boolean; onClick: () => void; className?: string }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={onClick} aria-label={label} aria-pressed={on} title={label}
      className={`${className} h-10 w-10 place-items-center rounded-full border transition-colors ${on ? 'border-white/40 text-bone' : 'border-white/12 text-ash'} hover:border-white/60`}>
      <Icon name={icon} />
    </motion.button>
  );
}
