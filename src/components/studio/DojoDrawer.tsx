/** Slide-over trainer with two tabs: teach a sign, or chain signs into an ultimate. */
import { motion } from 'framer-motion';
import { useState } from 'react';
import { ARCHETYPES, FRANCHISES, PALETTES, POWERS, ULTIMATE_PRESETS } from '../../data/presets';
import { SAMPLE_TARGET, type CastSession, type View } from '../../engine/castSession';
import type { Combo, Franchise, Palette, Power, VfxKind } from '../../engine/types';
import { Icon, SignGlyph, SPRING } from '../ui';

const slug = (s: string) => `c-${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 24)}-${Date.now().toString(36)}`;
const TYPES: Partial<Record<VfxKind, string>> = { orb: 'ORB', lightning: 'PIERCE', fire: 'FIRE', ring: 'VOID', beam: 'BEAM', aura: 'STRIKE' };
const MIN = 15;

export function DojoDrawer({ session, view, onClose }: { session: CastSession; view: View; onClose: () => void }) {
  const [tab, setTab] = useState<'sign' | 'combo'>('sign');
  const [note, setNote] = useState('');
  const customs = view.pack.powers;
  const retrained = view.pack.signs.filter((s) => !customs.some((p) => p.id === s.powerId));

  const share = () => {
    const url = URL.createObjectURL(new Blob([session.exportPack()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aura-caster-pack.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.aside aria-label="Sign Dojo" initial={{ x: 420 }} animate={{ x: 0 }} exit={{ x: 420 }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="glass absolute inset-y-3 right-3 z-20 flex w-[min(390px,calc(100%-24px))] flex-col rounded-[28px] text-bone">
      <div className="flex items-center justify-between p-4 pb-3">
        <h2 className="display text-3xl">Sign Dojo</h2>
        <button type="button" onClick={onClose} aria-label="Close Dojo" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><Icon name="close" /></button>
      </div>
      <div role="tablist" className="mx-4 flex rounded-full bg-ink p-1">
        {([['sign', 'Train sign'], ['combo', 'Build combo']] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`relative flex-1 rounded-full py-2 text-sm font-semibold ${tab === id ? 'text-ink' : 'text-ash'}`}>
            {tab === id && <motion.span layoutId="dojo-tab" transition={SPRING} className="absolute inset-0 rounded-full bg-dojo" />}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === 'sign' ? <TrainSign session={session} view={view} say={setNote} /> : <BuildCombo session={session} view={view} say={setNote} />}

        {(customs.length > 0 || view.pack.combos.length > 0 || retrained.length > 0) && (
          <section className="mt-6 border-t border-white/12 pt-4">
            <h3 className="mb-2 font-semibold">Your scroll</h3>
            <ul className="flex flex-col gap-1.5">
              {customs.map((p) => {
                const n = view.pack.signs.find((s) => s.powerId === p.id)?.samples.length ?? 0;
                return <Item key={p.id} color={p.palette.main} name={p.name} meta={`${n} samples, power ${p.power}`} onCast={() => session.trigger(p.id)} onDelete={() => session.deleteSign(p.id)} />;
              })}
              {retrained.map((s) => (
                <Item key={s.powerId} color="#F4F2EE" name={POWERS.find((p) => p.id === s.powerId)?.name ?? s.powerId} meta={`Retrained with ${s.samples.length} samples`} onCast={() => session.trigger(s.powerId)} onDelete={() => session.deleteSign(s.powerId)} />
              ))}
              {view.pack.combos.map((c) => (
                <Item key={c.id} color={c.palette.main} name={c.name} meta={`${c.sequence.length} seals, power ${c.power}`} onCast={() => session.trigger(c.id)} onDelete={() => session.deleteCombo(c.id)} />
              ))}
            </ul>
          </section>
        )}
      </div>
      <div className="flex items-center gap-2 border-t border-white/12 p-3">
        <button type="button" onClick={share} disabled={!view.pack.signs.length && !view.pack.combos.length} className="h-10 flex-1 rounded-full border border-white/25 text-sm font-semibold disabled:opacity-40">Export pack</button>
        <label className="grid h-10 flex-1 cursor-pointer place-items-center rounded-full border border-white/25 text-sm font-semibold focus-within:outline-2 focus-within:outline-dojo">
          Import pack
          <input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) setNote(session.importPack(await f.text()) ?? 'Pack added. Its signs are live now.');
          }} />
        </label>
      </div>
      {note && <p role="status" className="px-4 pb-3 text-sm leading-snug text-dojo">{note}</p>}
    </motion.aside>
  );
}

function Item({ color, name, meta, onCast, onDelete }: { color: string; name: string; meta: string; onCast: () => void; onDelete: () => void }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white/5 p-2 pl-3">
      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color }} />
      <button type="button" onClick={onCast} className="min-w-0 flex-1 text-left">
        <span className="block truncate font-medium">{name}</span>
        <span className="block text-xs text-ash">{meta}</span>
      </button>
      <button type="button" onClick={onDelete} aria-label={`Delete ${name}`} className="grid h-9 w-9 place-items-center rounded-full text-ash hover:bg-white/10 hover:text-bone"><Icon name="trash" size={16} /></button>
    </li>
  );
}

const field = 'h-11 w-full rounded-xl border border-white/20 bg-ink px-3 text-bone placeholder:text-white/40';

function Palettes({ value, onChange }: { value: Palette; onChange: (p: Palette) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-ash">Colors</legend>
      <div className="flex items-center gap-2">
        {PALETTES.map((p) => (
          <motion.button key={p.name} type="button" whileTap={{ scale: 0.85 }} aria-label={p.name} aria-pressed={value.main === p.main} onClick={() => onChange({ main: p.main, accent: p.accent, core: p.core })}
            className={`h-9 w-9 rounded-full ${value.main === p.main ? 'outline-2 outline-offset-2 outline-white' : ''}`} style={{ background: `linear-gradient(135deg, ${p.main} 50%, ${p.accent} 50%)` }} />
        ))}
        <input type="color" aria-label="Main color" value={value.main} onChange={(e) => onChange({ ...value, main: e.target.value })} className="ml-auto h-9 w-9 cursor-pointer rounded-full border-0 bg-transparent p-0" />
        <input type="color" aria-label="Accent color" value={value.accent} onChange={(e) => onChange({ ...value, accent: e.target.value })} className="h-9 w-9 cursor-pointer rounded-full border-0 bg-transparent p-0" />
      </div>
    </fieldset>
  );
}

function Chips<T extends string>({ legend, options, value, onChange }: { legend: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-ash">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <motion.button key={o.id} type="button" whileTap={{ scale: 0.92 }} aria-pressed={value === o.id} onClick={() => onChange(o.id)}
            className={`h-9 rounded-full px-3.5 text-sm font-medium ${value === o.id ? 'bg-bone text-ink' : 'bg-white/8 text-bone hover:bg-white/15'}`}>
            {o.label}
          </motion.button>
        ))}
      </div>
    </fieldset>
  );
}

function PowerRange({ min, max, value, onChange, color }: { min: number; max: number; value: number; onChange: (n: number) => void; color: string }) {
  return (
    <label className="block text-sm text-ash">
      <span className="mb-2 flex justify-between">Battle power <span className="readout text-[13px] text-bone">{value}</span></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" style={{ ['--thumb' as string]: color }} />
    </label>
  );
}

function TrainSign({ session, view, say }: { session: CastSession; view: View; say: (s: string) => void }) {
  const [target, setTarget] = useState('new');
  const [name, setName] = useState('');
  const [franchise, setFranchise] = useState<Franchise>('CUSTOM');
  const [vfx, setVfx] = useState<VfxKind>('orb');
  const [power, setPower] = useState(80);
  const [palette, setPalette] = useState<Palette>(PALETTES[0]);
  const { count, active, hands } = view.capture;
  const live = view.status === 'live';
  const isNew = target === 'new';
  const ready = count >= MIN && (!isNew || name.trim().length > 1);

  const save = () => {
    const n = name.trim();
    const id = isNew ? slug(n) : target;
    const p: Power | null = isNew
      ? {
          id, name: n, short: n.slice(0, 8).toUpperCase(), kanji: n.toUpperCase(), franchise, sign: 'Your trained sign', power, type: TYPES[vfx] ?? 'CUSTOM', vfx, palette,
          chargeMs: 350, chants: [n.toLowerCase()], hands: 1, custom: true,
        }
      : null;
    const problem = session.saveSign(p, id);
    say(problem ?? `${isNew ? n : 'That sign'} is live. Make the sign to cast it.`);
    if (!problem) {
      setName('');
      setTarget('new');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <label className="block text-sm text-ash">
        <span className="mb-1.5 block">What to train</span>
        <select value={target} onChange={(e) => { setTarget(e.target.value); session.clearCapture(); }} className={field}>
          <option value="new">A new technique</option>
          {view.pack.powers.map((p) => <option key={p.id} value={p.id}>Retrain {p.name}</option>)}
          {POWERS.map((p) => <option key={p.id} value={p.id}>My version of {p.name}</option>)}
        </select>
      </label>
      {isNew && (
        <>
          <label className="block text-sm text-ash">
            <span className="mb-1.5 block">Name</span>
            <input value={name} maxLength={28} onChange={(e) => setName(e.target.value)} placeholder="Shadow Clone" className={field} />
          </label>
          <Chips legend="Effect" options={ARCHETYPES} value={vfx} onChange={setVfx} />
          <Palettes value={palette} onChange={setPalette} />
          <Chips legend="Badge" options={(Object.keys(FRANCHISES) as Franchise[]).map((id) => ({ id, label: FRANCHISES[id].label }))} value={franchise} onChange={setFranchise} />
          <PowerRange min={50} max={100} value={power} onChange={setPower} color={palette.main} />
        </>
      )}

      <div className="flex items-center gap-4 rounded-3xl bg-ink p-4">
        <Ring value={count / SAMPLE_TARGET} color={isNew ? palette.main : '#C6FF00'} label={`${count}`} />
        <div className="flex-1">
          <p className="mb-3 text-sm leading-snug text-ash">
            {!live ? 'Recording needs your camera. Demo mode can only preview.' : active && !hands ? 'Show your hand to the camera.' : count >= MIN ? 'Enough to save. More angles make it steadier.' : 'Hold the sign and tilt your hand a little as it records.'}
          </p>
          <motion.button type="button" whileTap={{ scale: 0.94 }} disabled={!live} onPointerDown={() => session.startCapture()} onPointerUp={() => session.stopCapture()} onPointerLeave={() => session.stopCapture()}
            className="h-11 w-full select-none rounded-full bg-bone font-semibold text-ink disabled:opacity-30">
            {active ? 'Recording…' : 'Hold to capture'}
          </motion.button>
          <p className="readout mt-2 text-center text-white/45">OR HOLD SPACE</p>
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => session.clearCapture()} disabled={!count} className="h-12 rounded-full px-4 font-medium text-ash hover:text-bone disabled:opacity-40">Start over</button>
        <motion.button type="button" whileTap={{ scale: 0.95 }} disabled={!ready} onClick={save} className="h-12 flex-1 rounded-full bg-dojo font-bold text-ink disabled:opacity-30">Save sign</motion.button>
      </div>
    </div>
  );
}

function Ring({ value, color, label }: { value: number; color: string; label: string }) {
  const C = 2 * Math.PI * 34;
  return (
    <svg viewBox="0 0 84 84" className="h-24 w-24 shrink-0" role="img" aria-label={`${label} of ${SAMPLE_TARGET} samples`}>
      <circle cx="42" cy="42" r="34" fill="none" stroke="rgb(255 255 255 / .14)" strokeWidth="7" />
      <circle cx="42" cy="42" r="34" fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, value))} transform="rotate(-90 42 42)" style={{ transition: 'stroke-dashoffset .12s' }} opacity={value ? 1 : 0} />
      <text x="42" y="43" textAnchor="middle" dominantBaseline="middle" fill="currentColor" fontFamily="var(--font-mono)" fontWeight="700" fontSize="20">{label}</text>
      <text x="42" y="58" textAnchor="middle" fill="currentColor" opacity=".5" fontFamily="var(--font-mono)" fontSize="8">/ {SAMPLE_TARGET}</text>
    </svg>
  );
}

function BuildCombo({ session, view, say }: { session: CastSession; view: View; say: (s: string) => void }) {
  const [name, setName] = useState('');
  const [seq, setSeq] = useState<string[]>([]);
  const [vfx, setVfx] = useState<VfxKind>('overdrive');
  const [power, setPower] = useState(130);
  const [palette, setPalette] = useState<Palette>(PALETTES[2]);
  const all = [...POWERS, ...view.pack.powers];
  const ready = seq.length >= 2 && name.trim().length > 1;

  const add = (id: string) => {
    // The same sign twice in a row cannot be told apart from holding it.
    if (seq.length < 3 && seq[seq.length - 1] !== id) setSeq([...seq, id]);
  };
  const save = () => {
    const n = name.trim();
    const combo: Combo = { id: slug(n), name: n, short: n.slice(0, 9).toUpperCase(), kanji: n.toUpperCase(), franchise: 'CUSTOM', sequence: seq, power, vfx, palette, chants: [n.toLowerCase()], custom: true };
    say(session.saveCombo(combo) ?? `${n} is ready. Chain its seals to cast it.`);
    setName('');
    setSeq([]);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-3xl bg-ink p-3">
        <ol className="flex gap-2">
          {[0, 1, 2].map((i) => {
            const p = all.find((x) => x.id === seq[i]);
            return (
              <li key={i} className="flex-1">
                <button type="button" disabled={!p} onClick={() => setSeq(seq.slice(0, i))} aria-label={p ? `Remove ${p.name} and later seals` : `Seal ${i + 1} is empty`}
                  className={`flex h-24 w-full flex-col items-center justify-center rounded-2xl text-xs font-semibold ${p ? 'text-ink' : 'border border-dashed border-white/25 text-white/45'}`} style={p ? { background: p.palette.main } : undefined}>
                  {p ? <><SignGlyph id={p.id} className="h-14 w-16" stroke="#0A0A0C" fill="#fff" />{p.short}</> : i === 2 ? 'Optional' : `Seal ${i + 1}`}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {all.map((p) => (
          <motion.button key={p.id} type="button" whileTap={{ scale: 0.9 }} onClick={() => add(p.id)} disabled={seq.length >= 3} className="flex h-10 items-center gap-1 rounded-full bg-white/8 pl-1 pr-3 text-[13px] font-medium hover:bg-white/15 disabled:opacity-40">
            <SignGlyph id={p.id} className="h-8 w-9" stroke="#0A0A0C" fill={p.palette.main} />{p.name.replace(': Fireball', '').replace(' Aura', '')}
          </motion.button>
        ))}
      </div>
      <label className="block text-sm text-ash">
        <span className="mb-1.5 block">Ultimate name</span>
        <input value={name} maxLength={28} onChange={(e) => setName(e.target.value)} placeholder="Midnight Parade" className={field} />
      </label>
      <Chips legend="Finish" options={ULTIMATE_PRESETS} value={vfx} onChange={setVfx} />
      <Palettes value={palette} onChange={setPalette} />
      <PowerRange min={120} max={140} value={power} onChange={setPower} color={palette.main} />
      <motion.button type="button" whileTap={{ scale: 0.95 }} disabled={!ready} onClick={save} className="h-12 rounded-full bg-dojo font-bold text-ink disabled:opacity-30">Save ultimate</motion.button>
    </div>
  );
}
