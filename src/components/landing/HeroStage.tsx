/** The key visual: one illustrated hero at a time, animated live on a 2D canvas. */
import { useEffect, useRef } from 'react';
import { clamp, easeOut, easeOutBack } from '../../engine/math';
import { speedLines } from '../../engine/vfx/draw';
import { drawAura, drawHero } from '../../heroes/draw';
import { HEROES } from '../../heroes/roster';

const SWAP = 0.55;

export default function HeroStage({ active, onReady }: { active: number; onReady: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(active);
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    target.current = active;
    redraw.current();
  }, [active]);

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const n = HEROES.length;
    let current = target.current;
    let previous = -1;
    let dir = 1;
    let since = 9;
    let t = 0;
    const look = { x: 0, y: 0 };
    const aim = { x: 0, y: 0 };

    const resize = () => {
      const k = Math.min(devicePixelRatio, 2) * Math.min(1, 1500 / Math.max(1, el.clientWidth));
      el.width = Math.max(2, Math.round(el.clientWidth * k));
      el.height = Math.max(2, Math.round(el.clientHeight * k));
    };
    const frame = (dt: number) => {
      t += dt;
      since += dt;
      if (target.current !== current) {
        previous = current;
        current = target.current;
        dir = (current - previous + n) % n === 1 ? 1 : -1;
        since = still ? 9 : 0;
      }
      look.x += (aim.x - look.x) * Math.min(1, dt * 6);
      look.y += (aim.y - look.y) * Math.min(1, dt * 6);
      const { width: w, height: h } = el;
      const narrow = w / h < 0.9;
      // Tall screens keep the text above the head, so the hero stands lower and fills the width.
      const k = narrow ? Math.min(w / 750, h / 1250) : h / 1010;
      const y = h * (narrow ? 0.5 : 0.35);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      speedLines(c, w, h, { x: w / 2, y: y + 160 * k }, { count: 74, inner: 560 * k, color: '#0A0A0C', seed: Math.floor(t * (still ? 0 : 7)) + current * 9, alpha: 0.85, width: 0.022 });
      // Fade the lines out where the intro text sits.
      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.translate(w * (narrow ? 0.3 : 0.11), h * (narrow ? 0.2 : 0.25));
      c.scale(w * (narrow ? 0.75 : 0.21), h * (narrow ? 0.14 : 0.24));
      const fade = c.createRadialGradient(0, 0, 0.55, 0, 0, 1);
      fade.addColorStop(0, '#000');
      fade.addColorStop(1, 'transparent');
      c.fillStyle = fade;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
      const put = (i: number, x: number, smear: number, power: number) => {
        c.save();
        c.translate(w / 2 + x, y);
        // A smear frame: stretched along the move while it is fast.
        c.transform(k * (1 + smear * 0.45), 0, -dir * smear * 0.25, k * (1 - smear * 0.12), 0, 0);
        const f = { t: t + i * 1.7, power, look, pose: 'act' as const };
        drawAura(c, HEROES[i].id, f);
        drawHero(c, HEROES[i].id, f);
        c.restore();
      };
      const u = clamp(since / SWAP);
      if (u < 0.45 && previous >= 0) put(previous, -dir * easeOut(u / 0.45) * w * 1.1, u / 0.45, 1);
      const land = easeOutBack(u);
      const surge = 0.86 + 0.14 * Math.sin(t * 1.6) + 0.35 * Math.max(0, 1 - since / 0.9);
      put(current, dir * (1 - land) * w, clamp((1 - u) * 1.2), surge * clamp(since / 0.3));
    };
    redraw.current = () => still && frame(0);

    let raf = 0;
    let last = 0;
    let visible = true;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      frame(Math.min(0.05, (now - last) / 1000 || 0.016));
      last = now;
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (visible && !document.hidden && !still) raf = requestAnimationFrame(loop);
    };
    const point = (e: PointerEvent) => {
      aim.x = (e.clientX / innerWidth) * 2 - 1;
      aim.y = (e.clientY / innerHeight) * 2 - 1;
    };
    const ro = new ResizeObserver(() => {
      resize();
      frame(0);
    });
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      run();
    });
    io.observe(el);
    addEventListener('pointermove', point);
    document.addEventListener('visibilitychange', run);
    resize();
    frame(0);
    run();
    onReady();
    if (import.meta.env.DEV) {
      (window as unknown as { heroStep: (s: number) => void }).heroStep = (s) => {
        cancelAnimationFrame(raf);
        frame(s);
      };
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      removeEventListener('pointermove', point);
      document.removeEventListener('visibilitychange', run);
    };
    // Built once. The chosen hero is read from a ref on every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />;
}
