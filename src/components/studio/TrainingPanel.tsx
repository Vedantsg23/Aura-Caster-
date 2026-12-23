/** The Training Hall's lesson card: what to do now, how it is going, and what comes next. */
import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { COMBOS, POWERS } from '../../data/presets';
import type { CastSession, View } from '../../engine/castSession';
import { LESSONS, type Goal } from '../../engine/trainer';
import { Icon, Magnetic, plate, SignGlyph } from '../ui';

const HEAD = { try: 'Try it', fix: 'Almost', hold: 'Hold' } as const;
const power = (id: string) => POWERS.find((p) => p.id === id)!;

export function TrainingPanel({ session, view, onHelp }: { session: CastSession; view: View; onHelp: (id: string) => void }) {
  const [list, setList] = useState(false);
  const t = view.training;
  if (!t) return null;
  const goal = t.lesson.goals[t.goal];
  const start = (i: number) => {
    session.startLesson(i);
    setList(false);
  };
  return (
    <section aria-label="Lesson" className="glass absolute left-3 top-3 z-10 flex max-h-[calc(100%-200px)] w-[min(330px,calc(100%-24px))] flex-col overflow-y-auto rounded-3xl p-3 text-bone sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-ash">{t.index < 0 ? 'Practice' : `Lesson ${t.index + 1} of ${LESSONS.length}`}</p>
          <h2 className="text-xl font-semibold leading-tight">{t.lesson.name}</h2>
        </div>
        <button type="button" onClick={() => setList((l) => !l)} aria-expanded={list} className="shrink-0 rounded-full border border-white/20 px-3 py-1.5 text-[13px] font-medium hover:border-white">{list ? 'Back' : 'Lessons'}</button>
      </div>

      {list ? (
        <ol className="mt-3 flex flex-col gap-1">
          {LESSONS.map((l, i) => (
            <li key={l.id}>
              <button type="button" onClick={() => start(i)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left ${i === t.index ? 'bg-white/15' : 'hover:bg-white/10'}`}>
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold ${t.done.includes(l.id) ? 'bg-dojo text-ink' : 'border border-white/30'}`}>
                  {t.done.includes(l.id) ? <Icon name="check" size={14} /> : i + 1}
                </span>
                <span className="font-medium leading-tight">{l.name}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : t.finished ? (
        <div className="mt-3">
          <p className="mb-3 leading-snug">{t.index === LESSONS.length - 1 ? 'That was the last lesson. The Versus Arena is waiting.' : 'Done. Your hands know this one now.'}</p>
          <div className="flex gap-2">
            {t.index < LESSONS.length - 1 && <Magnetic strength={0.12} onClick={() => session.nextLesson()} className="h-11 flex-1 rounded-full bg-dojo font-semibold text-ink">{t.index < 0 ? 'Go to the lessons' : 'Next lesson'}</Magnetic>}
            <button type="button" onClick={() => (t.index < 0 ? session.practise(t.lesson.goals[0].kind === 'sign' || t.lesson.goals[0].kind === 'combo' ? t.lesson.goals[0].id : '') : start(t.index))} className="h-11 rounded-full border border-white/25 px-4 font-medium hover:border-white">Again</button>
          </div>
        </div>
      ) : (
        <>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={`${t.lesson.id}-${t.goal}`} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }} className="mt-3">
              {goal.kind === 'sign' && <SignGoal id={goal.id} view={view} />}
              {goal.kind === 'combo' && <ComboGoal id={goal.id} view={view} linked={t.linked} />}
              {goal.kind === 'damage' && <p className="text-lg font-semibold leading-snug">Deal {goal.reps} damage to Moku, with any signs you like.</p>}
              {goal.kind === 'ultimates' && <p className="text-lg font-semibold leading-snug">Land {goal.reps} different combos on Moku.</p>}
            </motion.div>
          </AnimatePresence>
          <Reps goal={goal} reps={t.reps} />
          <div className="mt-3 flex items-center justify-between text-[14px] font-medium">
            {'id' in goal
              ? <button type="button" onClick={() => onHelp(goal.id)} className="rounded-full border border-white/20 px-3 py-1.5 hover:border-white">Show me how</button>
              : <button type="button" onClick={() => onHelp('')} className="rounded-full border border-white/20 px-3 py-1.5 hover:border-white">Combo list</button>}
            <button type="button" onClick={() => session.skipGoal()} className="px-2 py-1.5 text-ash hover:text-bone">Skip</button>
          </div>
        </>
      )}
    </section>
  );
}

/** The live tip from the hand reader, or the plain instruction while nobody is trying yet. */
function Tip({ id, view }: { id: string; view: View }) {
  const c = view.coach?.powerId === id ? view.coach : null;
  return (
    <span aria-live="polite" className="block">
      <span className="block text-lg font-semibold leading-tight">{c ? `${HEAD[c.state]}: ${power(id).name}` : power(id).name}</span>
      <span className="mt-1 block text-[15px] leading-snug text-bone/85">{c && c.state === 'fix' ? `${c.tip}.` : `${power(id).sign}.`}</span>
    </span>
  );
}

function SignGoal({ id, view }: { id: string; view: View }) {
  const p = power(id);
  const holding = view.coach?.powerId === id && view.coach.state === 'hold';
  return (
    <div className="max-sm:flex max-sm:items-center max-sm:gap-3">
      <div className="relative overflow-hidden rounded-2xl max-sm:w-24 max-sm:shrink-0 sm:mb-3" style={{ background: `color-mix(in srgb, ${p.palette.main} 45%, #0A0A0C)` }}>
        <span aria-hidden className="absolute inset-0 origin-left transition-transform duration-100 ease-linear" style={{ background: p.palette.main, transform: `scaleX(${holding ? view.charge[0] : 0})` }} />
        <SignGlyph id={id} className="relative mx-auto h-20 w-full sm:h-32" stroke="#0A0A0C" fill="#ffffff" />
      </div>
      <Tip id={id} view={view} />
    </div>
  );
}

function ComboGoal({ id, view, linked }: { id: string; view: View; linked: number }) {
  const c = COMBOS.find((x) => x.id === id)!;
  return (
    <div>
      <p className="mb-2 font-semibold" style={{ color: plate(c.palette.main) }}>{c.name}</p>
      <ol className="mb-3 flex gap-1.5">
        {c.sequence.map((s, i) => {
          const on = i === linked;
          return (
            <li key={i} aria-current={on ? 'step' : undefined} className={`relative flex-1 rounded-2xl pb-1.5 pt-1 text-center text-ink transition-opacity ${on ? 'outline-2 outline-offset-2 outline-bone' : i < linked ? '' : 'opacity-45'}`} style={{ background: plate(power(s).palette.main) }}>
              <SignGlyph id={s} className="mx-auto h-12 w-full sm:h-16" stroke="#0A0A0C" fill="#ffffff" />
              <span className="readout font-semibold">{power(s).short}</span>
              {i < linked && <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-dojo"><Icon name="check" size={14} /></span>}
            </li>
          );
        })}
      </ol>
      <Tip id={c.sequence[Math.min(linked, c.sequence.length - 1)]} view={view} />
    </div>
  );
}

function Reps({ goal, reps }: { goal: Goal; reps: number }) {
  if (goal.kind === 'damage') {
    return (
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/15" role="meter" aria-label="Damage dealt" aria-valuemin={0} aria-valuemax={goal.reps} aria-valuenow={Math.round(reps)}>
        <motion.div className="h-full origin-left rounded-full bg-forge" initial={false} animate={{ scaleX: Math.min(1, reps / goal.reps) }} />
      </div>
    );
  }
  if (goal.reps < 2) return null;
  return (
    <div className="mt-3 flex gap-1.5" role="meter" aria-label="Times done" aria-valuemin={0} aria-valuemax={goal.reps} aria-valuenow={reps}>
      {Array.from({ length: goal.reps }, (_, i) => <span key={i} className={`h-2.5 flex-1 rounded-full ${i < reps ? 'bg-dojo' : 'bg-white/15'}`} />)}
    </div>
  );
}
