/** Everything the quest says over its 3D world: the stage picker, hearts, goal, giant and result. */
import { motion } from 'framer-motion';
import { useRef, useState } from 'react';
import type { CastSession, View } from '../../engine/castSession';
import { HEARTS, STAGES, type QuestView, type StageInfo } from '../../realm/quest';
import { Magnetic } from '../ui';

const INK = { WebkitTextStroke: '6px #0A0A0C', paintOrder: 'stroke fill' } as const;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function QuestHud({ session, view }: { session: CastSession; view: View }) {
  const q = view.quest;
  if (view.noWorld) return <Note text="This browser could not start 3D graphics. Turn on hardware acceleration in its settings, or play another mode." />;
  if (!q) return <Note text="Building the world" />;
  if (q.phase === 'menu') return <Picker session={session} q={q} demo={view.status === 'demo'} />;
  return (
    <>
      <Playing session={session} q={q} view={view} />
      {q.phase === 'playing' && <Stick session={session} />}
      {(q.phase === 'won' || q.phase === 'lost') && <Result session={session} q={q} />}
    </>
  );
}

const Note = ({ text }: { text: string }) => (
  <div className="absolute inset-0 z-10 grid place-items-center p-6">
    <p role="status" className="max-w-md rounded-2xl bg-ink/80 px-6 py-4 text-center text-lg text-bone">{text}</p>
  </div>
);

const Stars = ({ n, size = 'text-2xl' }: { n: number; size?: string }) => (
  <span role="img" aria-label={`${n} of 3 stars`} className={`${size} leading-none tracking-wider`}>
    {[0, 1, 2].map((i) => <span key={i} className={i < n ? 'text-forge' : 'text-white/25'}>★</span>)}
  </span>
);

function Picker({ session, q, demo }: { session: CastSession; q: QuestView; demo: boolean }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 z-10 flex flex-col gap-3 overflow-y-auto bg-gradient-to-t from-ink via-ink/55 to-transparent p-4 sm:p-8">
      <h1 className="display mt-auto text-[clamp(1.9rem,7vw,5.5rem)] text-bone sm:pb-2">Pick a stage</h1>
      <p className="max-w-2xl text-[17px] leading-snug text-bone/90">
        {demo
          ? 'Press, drag and let go to slice. Click to cast at the pointer, and use keys 1 to 9 or the dock to change technique. Walk with W A S D and turn with Q and E, or use the stick on a touch screen.'
          : 'Hold a sign and the technique grows in your hand. Change the sign and it flies to the ring above your fingers. Pinch thumb and index, drag a line and let go to slice. Lean toward the camera to walk, and move your hand to the left or right edge to turn all the way around.'}
      </p>
      <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
        {STAGES.map((s, i) => (
          <motion.li key={s.id} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.06 * i, type: 'spring', stiffness: 260, damping: 24 }}>
            <StageCard s={s} best={q.best[s.id]} onPick={() => session.startStage(s.id)} />
          </motion.li>
        ))}
      </ul>
    </motion.div>
  );
}

function StageCard({ s, best, onPick }: { s: StageInfo; best: QuestView['best'][StageInfo['id']]; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} className="group flex h-full w-full flex-col gap-1.5 rounded-3xl bg-bone p-5 text-left text-ink transition-transform hover:-translate-y-1.5 focus-visible:-translate-y-1.5">
      <span className="display text-[1.9rem] leading-none xl:text-[1.45rem] 2xl:text-[1.9rem]">{s.name}</span>
      <span className="text-[15px] font-medium leading-snug">{s.goal}</span>
      <span className="mt-auto flex min-h-7 items-end justify-between pt-3 text-sm font-semibold">
        {s.par === 0 ? <span>Free play</span> : best ? (
          <>
            <span role="img" aria-label={`${best.stars} of 3 stars`} className="text-xl leading-none">{'★'.repeat(best.stars)}<span className="text-ink/25">{'★'.repeat(3 - best.stars)}</span></span>
            <span className="tabular-nums">{clock(best.seconds)}</span>
          </>
        ) : <span>Three stars: under {clock(s.par)}, 4 hearts left</span>}
      </span>
    </button>
  );
}

/** A thumb stick for screens without a keyboard. Up and down walk, left and right turn. */
function Stick({ session }: { session: CastSession }) {
  const base = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const move = (x: number, y: number) => {
    const r = base.current!.getBoundingClientRect();
    const dx = (x - r.left - r.width / 2) / (r.width / 2);
    const dy = (y - r.top - r.height / 2) / (r.height / 2);
    const l = Math.max(1, Math.hypot(dx, dy));
    setAt({ x: dx / l, y: dy / l });
    session.setStick(dx / l, -dy / l);
  };
  const rest = () => {
    setAt({ x: 0, y: 0 });
    session.setStick(0, 0);
  };
  return (
    <div
      ref={base} aria-label="Walk and turn" role="application"
      className="absolute bottom-36 left-4 z-10 hidden h-28 w-28 [@media(max-height:480px)]:bottom-[7.25rem] [@media(max-height:480px)]:h-[4.5rem] [@media(max-height:480px)]:w-[4.5rem] touch-none place-items-center rounded-full border-2 border-white/50 bg-ink/40 pointer-coarse:grid"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e.clientX, e.clientY)}
      onPointerUp={rest} onPointerCancel={rest}
    >
      <span className="h-2/5 w-2/5 rounded-full bg-bone" style={{ transform: `translate(${at.x * 70}%, ${at.y * 70}%)` }} />
    </div>
  );
}

function Playing({ session, q, view }: { session: CastSession; q: QuestView; view: View }) {
  const demo = view.status === 'demo';
  const s = STAGES.find((x) => x.id === q.stage)!;
  const free = q.stage === 'playground';
  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-10 grid grid-cols-2 items-start gap-3 sm:grid-cols-[1fr_auto_1fr]">
      <div className="flex flex-col items-start gap-2">
        {!free && (
          <div role="meter" aria-label="Hearts" aria-valuenow={q.hearts} aria-valuemin={0} aria-valuemax={HEARTS} className="flex text-[26px] leading-none sm:text-[34px]">
            {Array.from({ length: HEARTS }, (_, i) => (
              <motion.span key={i} animate={{ scale: i < q.hearts ? 1 : 0.7 }} style={INK} className={i < q.hearts ? 'text-[#FF3B5C]' : 'text-white/25'}>♥</motion.span>
            ))}
          </div>
        )}
        <button type="button" onClick={() => session.leaveStage()} className="pointer-events-auto rounded-full bg-ink/75 px-3 py-1.5 text-[13px] font-semibold text-bone hover:bg-ink">
          Leave stage
        </button>
      </div>

      <div className="flex flex-col items-center gap-1.5 text-center max-sm:order-last max-sm:col-span-2">
        <p className="font-kanji text-xl text-white sm:text-3xl" style={INK}>{free ? s.name : q.stage === 'giant' ? 'DONDARU' : `${q.done} / ${q.total}`}</p>
        {q.stage === 'giant' && (
          <div className="flex gap-1.5" role="img" aria-label={`Dondaru has ${q.total - q.done} pieces left`}>
            {q.boss.map((hp, i) => (
              <span key={i} className={`relative h-4 overflow-hidden rounded-sm border-2 border-ink bg-ink/80 outline outline-1 outline-white/50 ${i === 4 ? 'w-16 sm:w-24' : 'w-10 sm:w-16'}`}>
                <span className="absolute inset-0 origin-left transition-transform duration-150" style={{ background: i === 4 ? '#FFD600' : '#FF3B5C', transform: `scaleX(${hp})` }} />
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col items-end gap-1.5">
        <span className="font-kanji text-xl tabular-nums text-white sm:text-3xl" style={INK}>{q.score.toLocaleString('en-US')}</span>
        <span className="flex items-center gap-2">
          {q.chain > 2 && <span className="rounded-full bg-forge px-2.5 py-0.5 text-sm font-bold text-ink">{q.chain} hits</span>}
          {!free && <span className="rounded-full bg-ink/75 px-2.5 py-0.5 text-sm font-semibold tabular-nums text-bone">{clock(q.seconds)}</span>}
        </span>
        {free && <button type="button" onClick={() => session.rebuildStage()} className="pointer-events-auto rounded-full bg-forge px-4 py-2 text-sm font-bold text-ink">Rebuild (R)</button>}
        {(q.seconds < 9 || free) && q.phase === 'playing' && (
          <motion.p initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mt-1 max-w-[17rem] rounded-2xl bg-ink/75 px-4 py-2 text-left text-[15px] leading-snug text-bone max-sm:hidden">
            {demo && q.stage === 'towers' ? 'Press on one side of a tower, drag across it, let go' : s.tip}
            <span className="mt-1 block text-bone/75 pointer-coarse:hidden">{demo ? 'W A S D to walk, Q and E or right mouse drag to look around' : 'Lean in to walk. Hand to the screen edge, lean sideways or drag the mouse to look around'}</span>
          </motion.p>
        )}
      </div>
    </div>
  );
}

function Result({ session, q }: { session: CastSession; q: QuestView }) {
  const won = q.phase === 'won';
  const at = STAGES.findIndex((s) => s.id === q.stage);
  const next = won ? STAGES[at + 1] : undefined;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.6, duration: 0.3 }} className="absolute inset-0 z-20 grid place-items-center bg-ink/65 p-4">
      <div className="flex flex-col items-center gap-5 text-center">
        <p className="font-kanji text-[clamp(2.6rem,8vw,6.5rem)] leading-none" style={{ ...INK, color: won ? '#FFD600' : '#FF3B5C', WebkitTextStroke: '12px #0A0A0C' }}>{won ? 'STAGE CLEAR' : 'TRY AGAIN'}</p>
        {won && <Stars n={q.stars} size="text-6xl" />}
        <p className="text-lg text-bone">{won ? `${q.score.toLocaleString('en-US')} points in ${clock(q.seconds)}` : STAGES[at].tip}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {next && <Magnetic onClick={() => session.startStage(next.id)} className="h-14 rounded-full bg-forge px-8 text-lg font-bold text-ink">Next: {next.name}</Magnetic>}
          <Magnetic onClick={() => session.startStage(q.stage)} className={`h-14 rounded-full px-7 text-lg font-semibold text-ink ${next ? 'bg-bone' : 'bg-forge'}`}>Play again</Magnetic>
          <Magnetic onClick={() => session.leaveStage()} className="h-14 rounded-full border border-bone/60 px-7 text-lg font-semibold text-bone">All stages</Magnetic>
        </div>
      </div>
    </motion.div>
  );
}
