/** Looks up the effect for each kind of technique. */
import type { VfxKind } from '../types';
import { CinderSerpent, DayMeetsNight, ForgeEruption, GrindingGears, IronColossus, IronFortress, NightOfFireworks } from './chainsForge';
import { BreakingWave, CometThread, CraneMigration, FeatherWaltz, HeronConstellation, SkyLoom, TwinTyphoon } from './chainsGale';
import { FallingMoon, InkTide, LanternTide, MidnightToll, PaperTheatre, ParadeDragon, StormAntlers } from './chainsVeil';
import { ArcLightning, BeamWave, BodyAura, GemOrb, SealRing, Torch } from './custom';
import type { Effect, EffectOptions } from './effect';
import { EmberKoi, FurnaceHeart, IronGuard, RivetShot, StarHammer } from './forge';
import { CraneSquall, SkyNeedle, SpireOfWind, StarRiver, TripleKite } from './gale';
import { AnvilRain, CraneCyclone, KiteFestival, KoiAscending, MoltenRiver, Nightfall, PaperMoon, WildHunt } from './ultimates';
import { DuskBell, InkBreaker, LanternParade, MoonlessCourt, NightStag } from './veil';

const REGISTRY: Record<VfxKind, new (o: EffectOptions) => Effect> = {
  eclipse: MoonlessCourt, bell: DuskBell, inkbreak: InkBreaker, stag: NightStag, lantern: LanternParade,
  cranes: CraneSquall, needle: SkyNeedle, river: StarRiver, spire: SpireOfWind, kites: TripleKite,
  koi: EmberKoi, hammer: StarHammer, furnace: FurnaceHeart, rivets: RivetShot, guard: IronGuard,
  orb: GemOrb, lightning: ArcLightning, fire: Torch, ring: SealRing, beam: BeamWave, aura: BodyAura,
  nightfall: Nightfall, cyclone: CraneCyclone, molten: MoltenRiver,
  hunt: WildHunt, festival: KiteFestival, ascend: KoiAscending, anvils: AnvilRain, papermoon: PaperMoon,
  tide: LanternTide, toll: MidnightToll, inktide: InkTide, moonfall: FallingMoon, screens: PaperTheatre, antlers: StormAntlers, dragon: ParadeDragon,
  loom: SkyLoom, typhoon: TwinTyphoon, wave: BreakingWave, comet: CometThread, stars: HeronConstellation, feathers: FeatherWaltz, migration: CraneMigration,
  gears: GrindingGears, fortress: IronFortress, serpent: CinderSerpent, eruption: ForgeEruption, fireworks: NightOfFireworks, colossus: IronColossus, daynight: DayMeetsNight,
};

export const createEffect = (kind: VfxKind, o: EffectOptions): Effect => new REGISTRY[kind](o);
