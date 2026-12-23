/** Shared timing for the seal-chain ultimates: an opening strike, then one jolt for every beat. */
import { Effect, strike, type Stage } from './effect';

export abstract class Finale extends Effect {
  protected life = 3.3;
  protected out = 0.45;
  protected maxHold = 0;
  /** How dark the camera picture gets behind the effect. */
  protected shade = 0.6;
  /** Seconds after the cast when the effect lands a blow. The last one is the biggest. */
  protected abstract beats: number[];
  protected landed = 0;

  protected enter(s: Stage) {
    strike(s, this.o.anchor(), this.o.palette.main, 0.11);
    s.shake(24);
  }
  /** Where a beat lands, for its shock ring and debris. */
  protected at(_i: number, _s: Stage): { x: number; y: number } {
    return this.o.anchor();
  }
  protected blow(_i: number, _at: { x: number; y: number }, _s: Stage) {}

  protected tick(_dt: number, s: Stage) {
    s.dim(this.shade * this.a);
    if (this.landed < this.beats.length && this.t >= this.beats[this.landed]) {
      const i = this.landed++;
      const last = this.landed === this.beats.length;
      const at = this.at(i, s);
      s.shake(last ? 56 : 28);
      s.impact(last ? 'white' : 'chroma', last ? 0.13 : 0.1);
      if (last) {
        s.impact('chroma', 0.3);
        s.hitstop(0.08);
      }
      s.pulse(at.x, at.y, this.o.palette.main, last ? 8 : 4);
      s.fx.explode(at.x, at.y, last ? 60 : 22, s.h * (last ? 2.1 : 1.4), ['#ffffff', this.o.palette.main, this.o.palette.accent], 'streak', last ? 17 : 12, 0.9);
      this.blow(i, at, s);
    }
  }
  /** Seconds since beat `i`, or a negative number before it. */
  protected since(i: number) {
    return this.t - this.beats[i];
  }
}
