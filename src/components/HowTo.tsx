/** The how-to-cast pictures and steps, shared by the front page and the webcam guide. */
import { Fragment } from 'react';
import { CHAIN_LINE, comboTip, holdLine, SIGN_GUIDE } from '../data/guide';
import { COMBOS, POWERS, STYLES } from '../data/presets';
import { DEMO_MOVES } from '../engine/demoHands';
import type { Combo } from '../engine/types';
import { SignGlyph } from './ui';

const styleLine = (c: Combo) => (c.style ? `${STYLES[c.style].label} style. ${STYLES[c.style].line}` : '');
const signOf = (id: string) => POWERS.find((p) => p.id === id)!;

/** The hand pose, large. A raised sign is shown over a head, and a sign with a finish shows both halves. */
export function SignPicture({ id, className = '' }: { id: string; className?: string }) {
  const p = signOf(id);
  const steps = DEMO_MOVES[id];
  if (steps[0].raise) {
    return (
      <div className={`relative overflow-hidden ${className}`} role="img" aria-label={p.sign}>
        <svg viewBox="0 0 200 120" className="absolute inset-0 h-full w-full" aria-hidden>
          <path d="M52 124c4-22 22-30 34-32v-8h28v8c12 2 30 10 34 32z" fill="#0A0A0C" opacity="0.32" />
          <ellipse cx="100" cy="68" rx="19" ry="23" fill="#0A0A0C" opacity="0.32" />
          <path d="M44 42h112" stroke="#0A0A0C" strokeWidth="1.500" strokeDasharray="5 4" />
        </svg>
        <SignGlyph id={id} className="absolute left-1/2 top-[2%] h-[38%] w-[38%] -translate-x-1/2" stroke="#0A0A0C" fill="#ffffff" />
      </div>
    );
  }
  return (
    <div className={`flex items-center justify-center gap-2 ${className}`} role="img" aria-label={p.sign}>
      {steps.map((_, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="font-mono text-2xl text-ink" aria-hidden>→</span>}
          <SignGlyph id={id} part={i} className="h-[88%] min-w-0 max-w-[210px] flex-1" stroke="#0A0A0C" fill="#ffffff" />
        </Fragment>
      ))}
    </div>
  );
}

export function SignHow({ id }: { id: string }) {
  const g = SIGN_GUIDE[id];
  return (
    <div className="text-[15px] leading-snug">
      <ol className="flex flex-col gap-1.5">
        {g.steps.map((s, i) => (
          <li key={s} className="flex gap-2.5"><span className="readout mt-px w-4 shrink-0 text-[14px] font-semibold">{i + 1}</span>{s}</li>
        ))}
        <li className="flex gap-2.5 font-semibold"><span className="readout mt-px w-4 shrink-0 text-[14px]">{g.steps.length + 1}</span>{holdLine(id)}</li>
      </ol>
      <h4 className="mb-1.5 mt-4 font-semibold">If it does not cast</h4>
      <ul className="flex flex-col gap-1.5">
        {g.mistakes.map((m) => <li key={m} className="opacity-80">{m}</li>)}
      </ul>
    </div>
  );
}

export function ComboHow({ id, onSign }: { id: string; onSign?: (id: string) => void }) {
  const c = COMBOS.find((x) => x.id === id)!;
  return (
    <div className="text-[15px] leading-snug">
      <ol className="flex flex-col gap-2">
        {c.sequence.map((s, i) => {
          const p = signOf(s);
          const body = (
            <>
              <SignGlyph id={s} className="h-14 w-16 shrink-0" stroke="#0A0A0C" fill={p.palette.main} />
              <span><span className="block font-semibold">{i + 1}. {p.name}</span><span className="block opacity-80">{p.sign}.</span></span>
            </>
          );
          return (
            <li key={i}>
              {onSign
                ? <button type="button" onClick={() => onSign(s)} className="flex w-full items-center gap-3 rounded-xl p-1 text-left hover:bg-white/10">{body}</button>
                : <span className="flex items-center gap-3 p-1">{body}</span>}
            </li>
          );
        })}
      </ol>
      <p className="mt-3">{CHAIN_LINE}</p>
      <p className="mt-2 font-semibold">{comboTip(id)}</p>
      <p className="mt-2 opacity-80">{styleLine(c)}</p>
    </div>
  );
}
