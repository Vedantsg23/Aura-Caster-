/** Cel-shaded particle pool. Flat fills and hard edges, so everything reads as drawn, not blurred. */
import { TAU, rand } from '../math';
import { burst, disc, star4, type Ctx } from './draw';

export type Shape = 'streak' | 'dot' | 'shard' | 'star' | 'puff' | 'pebble' | 'glass';

export interface Particle {
  x: number; y: number; vx: number; vy: number;
  size: number; life: number; max: number;
  color: string; shape: Shape;
  gravity: number; drag: number; rot: number; spin: number;
  /** Optional homing target for absorption effects. */
  to?: () => { x: number; y: number };
}

const MAX = 700;

export class Particles {
  list: Particle[] = [];

  add(p: Partial<Particle> & { x: number; y: number; color: string }) {
    if (this.list.length >= MAX) return;
    const life = p.life ?? 0.7;
    this.list.push({
      vx: 0, vy: 0, size: 4, shape: 'dot', gravity: 0, drag: 1, rot: rand(0, TAU), spin: rand(-6, 6),
      ...p, life, max: life,
    });
  }

  /** Radial explosion. */
  explode(x: number, y: number, count: number, speed: number, colors: string[], shape: Shape, size: number, life = 0.7) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const v = speed * rand(0.25, 1);
      this.add({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: colors[i % colors.length], shape,
        size: size * rand(0.5, 1.3), life: life * rand(0.6, 1.2), drag: 2.4,
      });
    }
  }

  update(dt: number) {
    for (const p of this.list) {
      p.life -= dt;
      if (p.to) {
        const t = p.to();
        const k = Math.min(1, dt * (2 + (1 - p.life / p.max) * 14));
        p.x += (t.x - p.x) * k;
        p.y += (t.y - p.y) * k;
      }
      const f = Math.exp(-p.drag * dt);
      p.vx *= f;
      p.vy = p.vy * f + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  draw(ctx: Ctx) {
    for (const p of this.list) {
      const k = p.life / p.max;
      const s = p.size;
      ctx.fillStyle = p.color;
      switch (p.shape) {
        case 'streak': {
          const v = Math.hypot(p.vx, p.vy) || 1;
          const l = Math.min(s * 9, v * 0.05 + s) * k;
          const nx = (p.vx / v) * l;
          const ny = (p.vy / v) * l;
          const w = s * 0.35 * k;
          ctx.beginPath();
          ctx.moveTo(p.x + nx, p.y + ny);
          ctx.lineTo(p.x - (p.vy / v) * w, p.y + (p.vx / v) * w);
          ctx.lineTo(p.x - nx, p.y - ny);
          ctx.lineTo(p.x + (p.vy / v) * w, p.y - (p.vx / v) * w);
          ctx.fill();
          break;
        }
        case 'dot':
          disc(ctx, p.x, p.y, s * k, p.color);
          break;
        case 'star':
          star4(ctx, p.x, p.y, s * (0.4 + k * 0.6), p.rot * 0.2);
          ctx.fill();
          break;
        case 'shard':
        case 'glass': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha *= p.shape === 'glass' ? Math.min(1, k * 1.6) * 0.75 : 1;
          ctx.beginPath();
          ctx.moveTo(-s, -s * 0.3);
          ctx.lineTo(s * 0.5, -s * 0.7);
          ctx.lineTo(s * (p.shape === 'glass' ? 1.1 : 0.8 * k), s * 0.6);
          ctx.closePath();
          ctx.fill();
          if (p.shape === 'glass') {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.restore();
          break;
        }
        case 'puff': {
          const r = s * (1.3 - k * 0.6);
          ctx.save();
          ctx.globalAlpha *= Math.min(1, k * 2);
          disc(ctx, p.x, p.y, r + 2.5, '#0A0A0C');
          disc(ctx, p.x, p.y, r, p.color);
          disc(ctx, p.x - r * 0.25, p.y - r * 0.28, r * 0.55, 'rgba(255,255,255,0.16)');
          ctx.restore();
          break;
        }
        case 'pebble':
          ctx.save();
          ctx.globalAlpha *= Math.min(1, k * 3);
          burst(ctx, p.x, p.y, s, 4, Math.round(s * 10), 0.8);
          ctx.fillStyle = '#0A0A0C';
          ctx.fill();
          burst(ctx, p.x - s * 0.1, p.y - s * 0.15, s * 0.7, 4, Math.round(s * 10), 0.8);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.restore();
          break;
      }
    }
  }
}
