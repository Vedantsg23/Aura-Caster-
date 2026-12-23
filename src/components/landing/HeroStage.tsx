/** The 3D line-up: three fighters on an arc, with the active one on a glowing ring pedestal. */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Fighter, FIGHTERS, lightRig } from '../../three/fighters';

const TAU = Math.PI * 2;

export default function HeroStage({ active, onReady, onFail }: { active: number; onReady: () => void; onFail: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(active);
  target.current = active;

  useEffect(() => {
    const el = canvas.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch {
      onFail();
      return;
    }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
    const rig = lightRig('#ffffff');
    scene.add(rig.group);
    const fighters = FIGHTERS.map((f) => new Fighter(f));
    fighters.forEach((f) => scene.add(f.root));

    // Pedestal: an inked drum with two bright rings that pulse outward.
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.34, 64), new THREE.MeshBasicMaterial({ color: '#0A0A0C' }));
    drum.position.y = -0.19;
    const glow = [new THREE.MeshBasicMaterial({ color: '#ffffff' }), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true })];
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.045, 10, 90), glow[0]);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.0;
    const pulse = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.03, 8, 90), glow[1]);
    pulse.rotation.x = Math.PI / 2;
    pulse.position.y = -0.2;
    scene.add(drum, rim, pulse);

    const n = fighters.length;
    let turn = target.current;
    let speed = 0;
    const look = { x: 0, y: 0 };
    const aim = { x: 0, y: 0 };
    const color = new THREE.Color(FIGHTERS[target.current].color);
    let t = 0;

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Narrow screens stand further back and look higher, which leaves room for the text above.
      const narrow = camera.aspect < 0.9;
      camera.position.set(0, narrow ? 3.3 : 2.75, narrow ? 16 : 12.6);
      camera.lookAt(0, narrow ? 2.7 : 2.35, 0);
      camera.updateProjectionMatrix();
    };
    const frame = (dt: number) => {
      t += dt;
      // Spring toward the chosen fighter along the shortest way around.
      let to = target.current;
      to += Math.round((turn - to) / n) * n;
      if (still) turn = to;
      else {
        speed += ((to - turn) * 90 - speed * 13) * dt;
        turn += speed * dt;
      }
      look.x += (aim.x - look.x) * 0.08;
      look.y += (aim.y - look.y) * 0.08;
      const reach = Math.min(3.55, 2 + camera.aspect);
      fighters.forEach((f, i) => {
        const d = ((((i - turn + n / 2) % n) + n) % n) - n / 2;
        const a = d * (TAU / 3) * 0.62;
        const near = Math.max(0, 1 - Math.abs(d));
        f.root.position.set(Math.sin(a) * reach, near > 0.9 ? 0 : -0.2 * (1 - near), (Math.cos(a) - 1) * 3.4);
        f.root.rotation.y = -a * 0.35 + speed * 0.16 * near;
        f.power = near;
        f.update(t + i * 1.7, near > 0.5 ? look : { x: -d * 0.7, y: 0 });
      });
      color.lerp(new THREE.Color(FIGHTERS[target.current].glow), 0.12);
      rig.rim.color.copy(color);
      const p = (t * 0.55) % 1;
      pulse.scale.setScalar(1 + p * 0.28);
      glow[1].opacity = 1 - p;
      renderer.render(scene, camera);
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      frame(dt);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const point = (e: PointerEvent) => {
      aim.x = (e.clientX / innerWidth) * 2 - 1;
      aim.y = (e.clientY / innerHeight) * 2 - 1;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      run();
    });
    io.observe(el);
    addEventListener('pointermove', point);
    document.addEventListener('visibilitychange', run);
    resize();
    frame(0.016);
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
      fighters.forEach((f) => f.dispose());
      [drum, rim, pulse].forEach((m) => m.geometry.dispose());
      glow.forEach((m) => m.dispose());
      renderer.dispose();
    };
    // The scene is built once. The active fighter is read from a ref on every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />;
}
