/** Looks up the effect for each kind of technique. */
import type { VfxKind } from '../types';
import { BlackFlash, Chidori, HollowPurple, InfiniteVoid, Kamehameha, Katon, Rasengan, SaiyanAura, SpiritBomb } from './anime';
import { FinalBeam, Overdrive, Rasenshuriken } from './animeUltimates';
import { CinderSerpent, DayMeetsNight, ForgeEruption, GrindingGears, IronColossus, IronFortress, NightOfFireworks } from './chainsForge';
import { BreakingWave, CometThread, CraneMigration, FeatherWaltz, HeronConstellation, SkyLoom, TwinTyphoon } from './chainsGale';
import { FallingMoon, InkTide, LanternTide, MidnightToll, PaperTheatre, ParadeDragon, StormAntlers } from './chainsVeil';
import { ArcLightning, BeamWave, BodyAura, GemOrb, SealRing, Torch } from './custom';
import type { Effect, EffectOptions } from './effect';
import { IronGuard, RivetShot } from './forge';
import { SpireOfWind, TripleKite } from './gale';
import { RedHawk, RubberBazooka, RubberGatling, RubberPistol } from './rubber';
import { AnvilRain, KiteFestival, KoiAscending, PaperMoon, WildHunt } from './ultimates';
import { LanternParade, NightStag } from './veil';

const REGISTRY: Record<VfxKind, new (o: EffectOptions) => Effect> = {
  eclipse: InfiniteVoid, bell: HollowPurple, inkbreak: BlackFlash, stag: NightStag, lantern: LanternParade,
  cranes: Rasengan, needle: Chidori, river: Kamehameha, spire: SpireOfWind, kites: TripleKite,
  koi: Katon, hammer: SpiritBomb, furnace: SaiyanAura, pistol: RubberPistol, rivets: RivetShot, guard: IronGuard,
  orb: GemOrb, lightning: ArcLightning, fire: Torch, ring: SealRing, beam: BeamWave, aura: BodyAura,
  nightfall: Overdrive, cyclone: Rasenshuriken, molten: FinalBeam, gatling: RubberGatling, bazooka: RubberBazooka, redhawk: RedHawk,
  hunt: WildHunt, festival: KiteFestival, ascend: KoiAscending, anvils: AnvilRain, papermoon: PaperMoon,
  tide: LanternTide, toll: MidnightToll, inktide: InkTide, moonfall: FallingMoon, screens: PaperTheatre, antlers: StormAntlers, dragon: ParadeDragon,
  loom: SkyLoom, typhoon: TwinTyphoon, wave: BreakingWave, comet: CometThread, stars: HeronConstellation, feathers: FeatherWaltz, migration: CraneMigration,
  gears: GrindingGears, fortress: IronFortress, serpent: CinderSerpent, eruption: ForgeEruption, fireworks: NightOfFireworks, colossus: IronColossus, daynight: DayMeetsNight,
};

export const createEffect = (kind: VfxKind, o: EffectOptions): Effect => new REGISTRY[kind](o);
