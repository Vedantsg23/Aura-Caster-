/** The webcam page. One instance runs per window, in the mode named by the URL. */
import { AnimatePresence } from 'framer-motion';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BannerSlam } from '../components/studio/BannerSlam';
import { BattleHud } from '../components/studio/BattleHud';
import { DojoDrawer } from '../components/studio/DojoDrawer';
import { FloatingDock } from '../components/studio/FloatingDock';
import { GuideDrawer, type GuidePage } from '../components/studio/GuideDrawer';
import { MangaModal, OfferCard } from '../components/studio/MangaModal';
import { QuestHud } from '../components/studio/QuestHud';
import { PermissionGate } from '../components/studio/PermissionGate';
import { SignCoach } from '../components/studio/SignCoach';
import { SoundPanel } from '../components/studio/SoundPanel';
import { Telemetry } from '../components/studio/Telemetry';
import { TrainingPanel } from '../components/studio/TrainingPanel';
import { TopBar } from '../components/studio/TopBar';
import { Corners } from '../components/ui';
import { COMBOS, POWERS } from '../data/presets';
import { isMode, MODES } from '../data/modes';
import { CastSession, type Mode } from '../engine/castSession';
import { REST } from '../realm/walker';

const WALK_KEYS = new Set(['w', 'a', 's', 'd', 'q', 'e', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);

export default function Studio() {
  const { mode } = useParams();
  const [session, setSession] = useState<CastSession | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const demo = useRef<HTMLCanvasElement>(null);
  const vfx = useRef<HTMLCanvasElement>(null);
  const world = useRef<HTMLCanvasElement>(null);
  /** Where the pointer was while it drags the view around. */
  const drag = useRef<{ x: number; y: number } | null>(null);
  const start = isMode(mode) ? mode : 'solo';

  useEffect(() => {
    const s = new CastSession(stage.current!, video.current!, demo.current!, vfx.current!, world.current!, start);
    setSession(s);
    if (import.meta.env.DEV) (window as unknown as { aura: CastSession }).aura = s;
    return () => s.dispose();
    // The session outlives mode changes, which go through setMode instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ink p-2 sm:p-3">
      {session && <Bar session={session} />}
      <div className="relative min-h-0 flex-1 text-white/60">
        <div
          ref={stage}
          data-mode={start}
          className="stage absolute inset-0 overflow-hidden border border-white/15 bg-coal will-change-transform"
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            e.currentTarget.setPointerCapture(e.pointerId);
            if (session?.mouseLooks || e.button === 2) {
              drag.current = { x: e.clientX, y: e.clientY };
              return;
            }
            session?.strokeStart((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
          }}
          onPointerUp={() => {
            drag.current = null;
            session?.strokeEnd();
          }}
          onPointerCancel={() => {
            drag.current = null;
            session?.strokeEnd();
          }}
          onContextMenu={(e) => session?.getView().mode === 'quest' && e.preventDefault()}
          onPointerLeave={() => session?.setPointerIn(false)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            if (drag.current) {
              session?.setPointerIn(false);
              session?.look((e.clientX - drag.current.x) / r.width, (e.clientY - drag.current.y) / r.height);
              drag.current = { x: e.clientX, y: e.clientY };
              return;
            }
            session?.setPointerIn(e.pointerType === 'mouse');
            session?.setPointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
          }}
        >
          <canvas ref={world} className="stage-world absolute inset-0 h-full w-full" />
          <video ref={video} playsInline muted className="stage-cam absolute inset-0 h-full w-full -scale-x-100 object-cover" />
          <canvas ref={demo} className="stage-demo absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden className="stage-grid absolute inset-0" />
          <canvas ref={vfx} className="absolute inset-0 h-full w-full" />
        </div>
        <Corners />
        {session && <Overlay session={session} />}
      </div>
    </div>
  );
}

const useView = (s: CastSession) => useSyncExternalStore(s.subscribe, s.getView);

function Bar({ session }: { session: CastSession }) {
  const view = useView(session);
  const go = useNavigate();
  const switchMode = (m: Mode) => {
    session.setMode(m);
    go(`/cast/${m}`, { replace: true });
  };
  return <TopBar session={session} view={view} onMode={switchMode} />;
}

function Overlay({ session }: { session: CastSession }) {
  const go = useNavigate();
  const view = useView(session);
  const [music, setMusic] = useState(false);
  const roundOver = view.mode === 'versus' && (view.battle.phase === 'ko' || view.battle.phase === 'timeup');
  const running = view.status === 'live' || view.status === 'demo';
  const [dojo, setDojo] = useState(view.mode === 'dojo');
  const [guide, setGuide] = useState(false);
  const [page, setPage] = useState<GuidePage>({ tab: 'signs', id: null });
  /** The Dojo and the guide share the right edge, so only one is open. */
  const toggleDojo = () => {
    setGuide(false);
    setDojo((d) => !d);
  };
  const toggleGuide = () => {
    setDojo(false);
    setGuide((g) => !g);
  };
  const practise = (id: string) => {
    session.practise(id);
    go('/cast/training', { replace: true });
  };
  const showHow = (id: string) => {
    setPage({ tab: !id || COMBOS.some((c) => c.id === id) ? 'combos' : 'signs', id: id || null });
    setDojo(false);
    setGuide(true);
  };

  useEffect(() => {
    setDojo(view.mode === 'dojo');
    if (view.mode === 'dojo') setGuide(false);
  }, [view.mode]);
  useEffect(() => {
    document.title = `${MODES.find((m) => m.id === view.mode)!.name} // Aura Caster`;
  }, [view.mode]);

  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
    const held = new Set<string>();
    /** Walking keys of the quest. Returns false for any other key. */
    const walkKey = (k: string, on: boolean) => {
      if (k === ' ') {
        if (on && !held.has(k)) session.jump();
      } else if (!WALK_KEYS.has(k)) return false;
      if (on) held.add(k);
      else held.delete(k);
      const axis = (plus: string[], minus: string[]) => Number(plus.some((x) => held.has(x))) - Number(minus.some((x) => held.has(x)));
      session.setKeys({ forward: axis(['w', 'arrowup'], ['s', 'arrowdown']), side: axis(['d'], ['a']), turn: axis(['e', 'arrowright'], ['q', 'arrowleft']), tilt: 0, run: held.has('shift') });
      return true;
    };
    const letGo = () => {
      held.clear();
      session.setKeys(REST);
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const v = session.getView();
      if (v.mode === 'quest' && v.quest?.phase === 'playing' && walkKey(k, true)) return e.preventDefault();
      if (k === 'c' && !e.repeat && v.mode === 'quest') session.recentre();
      else if (k === 'a' && !e.repeat) session.tapClash(0);
      else if (k === 'l' && !e.repeat) session.tapClash(1);
      else if (k === 's' && !e.repeat && !v.panel) session.capturePanel();
      else if (k === 'h' && !e.repeat) {
        setDojo(false);
        setGuide((g) => !g);
      } else if (k === 'escape') {
        if (v.panel) session.closePanel();
        else setGuide(false);
      }
      else if (k === ' ' && v.mode === 'dojo') {
        e.preventDefault();
        if (!e.repeat) session.startCapture();
      } else if (k === 'r' && !e.repeat && v.mode === 'quest') session.rebuildStage();
      else if (/^[1-9]$/.test(k) && !e.repeat) session.trigger(POWERS[Number(k) - 1].id);
    };
    const up = (e: KeyboardEvent) => {
      walkKey(e.key.toLowerCase(), false);
      if (e.key === ' ') session.stopCapture();
    };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', letGo);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', letGo);
    };
  }, [session]);

  if (!running) return <PermissionGate session={session} view={view} />;
  return (
    <>
      {view.mode !== 'quest' && <Telemetry view={view} />}
      {view.mode === 'quest' && <QuestHud session={session} view={view} />}
      {view.mode === 'training' && !music && <TrainingPanel session={session} view={view} onHelp={showHow} />}
      {view.mode === 'versus' && <BattleHud session={session} view={view} />}
      {!music && !view.panel && view.mode !== 'training' && <SignCoach view={view} />}
      <BannerSlam banner={view.banner} />
      {(view.mode !== 'quest' || view.quest?.phase === 'playing') && <FloatingDock
        session={session} view={view} shifted={dojo || guide} dojoOpen={dojo} guideOpen={guide} musicOpen={music}
        onMusic={() => setMusic((m) => !m)} onDojo={toggleDojo} onGuide={toggleGuide}
      />}
      <AnimatePresence>
        {music && <SoundPanel key="music" session={session} view={view} onClose={() => setMusic(false)} />}
        {dojo && <DojoDrawer key="dojo" session={session} view={view} onClose={() => setDojo(false)} />}
        {guide && (
          <GuideDrawer key="guide" quest={view.mode === 'quest'} page={page} onPage={setPage} onClose={() => setGuide(false)}
            onPractise={(id) => {
              setGuide(false);
              practise(id);
            }} />
        )}
        {view.offer && !view.panel && !(roundOver && !view.banner) && <OfferCard key="offer" session={session} snap={view.offer} shifted={dojo || guide} />}
        {view.panel && <MangaModal key="panel" session={session} snap={view.panel} />}
      </AnimatePresence>
    </>
  );
}
