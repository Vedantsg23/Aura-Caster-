<div align="center">

<img src="docs/media/hero.webp" alt="Three original anime heroes throwing hand signs at the viewer in front of the Aura Caster wordmark" width="100%">

# AURA CASTER

**Make the hand sign. Your webcam casts the technique.**

![React 19](https://img.shields.io/badge/React_19-0A0A0C?logo=react&logoColor=00E5FF)
![TypeScript](https://img.shields.io/badge/TypeScript-0A0A0C?logo=typescript&logoColor=38BDF8)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_4-0A0A0C?logo=tailwindcss&logoColor=00E5FF)
![MediaPipe](https://img.shields.io/badge/MediaPipe-0A0A0C?logo=google&logoColor=C6FF00)
![MIT](https://img.shields.io/badge/License-MIT-FFD600)

</div>

Aura Caster reads your hands through the webcam and draws anime techniques over the live picture. Cross two fingers and a domain opens behind you. Cup your hands and push, and a beam leaves them. There is a two-player arena, a trainer for signs you invent, and an exporter that turns any moment into a manga page.

Everything runs in the browser. There is no server and no account.

> **Flashing effects.** Casts use bright flashes and screen shake. They are toned down when your system asks for reduced motion.

## The modes

The main page opens each mode in its own window.

| Mode | What it does |
| --- | --- |
| **Free Cast** | All nine signs, the ultimates, Chant Boost and music |
| **Versus Arena** | Two players on one webcam, or you against the computer |
| **Sign Dojo** | Record your own sign, give it a power, build your own ultimate |
| **Aura Scouter** | Hold a hand beside your eye to read your aura level |

No camera? Every mode has a **demo mode**. Its drawn hands go through the same sign reader as real ones. Only recording a new sign needs a camera.

<img src="docs/media/versus.webp" alt="A versus round: a beam clash in the middle of the screen, then a K.O." width="100%">

## The signs

| | | |
| :---: | :---: | :---: |
| <img src="docs/media/void.webp" width="280" alt="Infinite Void"><br>**Infinite Void**<br>Cross middle finger over index, pointing up | <img src="docs/media/purple.webp" width="280" alt="Hollow Purple"><br>**Hollow Purple**<br>Touch thumb to middle finger | <img src="docs/media/blackflash.webp" width="280" alt="Black Flash"><br>**Black Flash**<br>Close one fist |
| <img src="docs/media/rasengan.webp" width="280" alt="Rasengan"><br>**Rasengan**<br>Open palm to the camera | <img src="docs/media/chidori.webp" width="280" alt="Chidori"><br>**Chidori**<br>Peace sign | <img src="docs/media/katon.webp" width="280" alt="Katon"><br>**Katon: Fireball**<br>Crossed fingers, hand tipped sideways |
| <img src="docs/media/kamehameha.webp" width="280" alt="Kamehameha"><br>**Kamehameha**<br>Cup both hands, then push apart | <img src="docs/media/spiritbomb.webp" width="280" alt="Spirit Bomb"><br>**Spirit Bomb**<br>Open palm above your head | <img src="docs/media/saiyan.webp" width="280" alt="Super Saiyan Aura"><br>**Super Saiyan Aura**<br>Clench both fists |

Infinite Void and Katon share the same crossed fingers. The angle of the hand decides which one you cast. With your face in the frame, Katon leaves your mouth. Without it, the fire starts at your fingertips.

### Hold, lock, cast

1. **Raise your hand.** The sign being read lights up in the dock.
2. **Hold it.** Energy winds into your hand while a brushed ring closes around it. It waits while your fingers are still moving, so passing through one sign on the way to another does not cast.
3. **The hit lands.** A drawn ink frame freezes for a beat, then the technique opens on your hand and follows it for as long as you hold the sign.

Not locking? A small card names the closest sign and the one thing to change, such as "Tuck your thumb in".

## The ultimates

Lock each seal within three seconds of the last.

| | Ultimate | Seals | Power |
| :---: | --- | --- | :---: |
| <img src="docs/media/u-overdrive.webp" width="300" alt="Unlimited Hollow Overdrive"> | **Unlimited Hollow Overdrive** | Black Flash → Hollow Purple → Infinite Void | 135 |
| <img src="docs/media/u-shuriken.webp" width="300" alt="Rasenshuriken"> | **Rasenshuriken** | Rasengan → Chidori → Rasengan | 125 |
| <img src="docs/media/u-final.webp" width="300" alt="Final Kamehameha"> | **Final Kamehameha** | Super Saiyan Aura → Kamehameha | 130 |

There is one more chain. The app does not list it.

## Versus rules

- Casting costs energy, and energy refills on its own. Super Saiyan Aura is free: it refills faster for a while and makes your next hit 1.4 times stronger.
- Answer an attack before it lands and the two techniques **clash**. Mash <kbd>A</kbd> (left) or <kbd>L</kbd> (right), or tap the on-screen buttons.
- An early Infinite Void cancels Naruto and Dragon Ball attacks outright, apart from ultimates.
- A round lasts 99 seconds or until a K.O.

## Dojo, Scouter and manga panels

| Sign Dojo | Aura Scouter |
| :---: | :---: |
| <img src="docs/media/mode-dojo.jpg" alt="Building a custom ultimate in the Dojo"> | <img src="docs/media/mode-scouter.jpg" alt="The scouter glass breaking at over 9,000"> |

- **Train a sign.** Hold it for 15 or more samples and tilt your hand a little as it records. Export your pack as JSON to share it.
- **Chant Boost.** Say the name of a technique as you cast it for 1.5 times the power.
- **Music.** Three built-in loops or your own clip. The grid pulses on the beat, and three different techniques in a row push the tempo up.

| Black and white, wide | Color, story |
| :---: | :---: |
| <img src="docs/media/panel-wide.jpg" height="300" alt="Black and white manga panel with colored energy"> | <img src="docs/media/panel-story.jpg" height="300" alt="Color manga panel in story size"> |

## Keys

| Key | Action |
| --- | --- |
| <kbd>1</kbd> to <kbd>9</kbd> | Cast a technique |
| <kbd>S</kbd> | Capture a manga panel |
| <kbd>A</kbd> / <kbd>L</kbd> | Push the beam in a clash |
| <kbd>Space</kbd> | Record samples in the Dojo |

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # sign reader, combos, battle rules, packs
npm run build
```

Browsers only open the camera on `localhost` or over HTTPS. The repository deploys to Vercel as it is; `vercel.json` holds the routes and headers.

## How it works

```
webcam ─► MediaPipe hand + face landmarks ─► sign reader ─► charge ─► seal chain ─► canvas VFX, sound, battle
                                              ▲
                                   your trained signs (k-NN)
```

```
src/
├── pages/                Main page and webcam page
├── components/landing/   Hero key visual, modes, signs, ultimates
├── components/studio/    HUD, dock, Dojo, versus, manga modal
├── data/                 Techniques, ultimates, balance
├── engine/
│   ├── handTracking.ts       Camera and MediaPipe
│   ├── gestureClassifier.ts  Built-in signs, live tips and the k-NN trainer
│   ├── comboEngine.ts        Charging, settling, seals, overdrive
│   ├── battleEngine.ts       Health, energy, clashes, computer player
│   ├── vfxEngine.ts, vfx/    Effects, particles, impact frames
│   ├── audioEngine.ts        Synthesized sounds and music
│   ├── mangaExporter.ts      Ink filter and page layout
│   └── castSession.ts        Ties it all together
└── heroes/               The illustrated heroes and the demo stage
```

## Privacy

- Video is processed on your device and never uploaded. The deployed site's security policy also blocks the page from contacting any other server.
- Chant Boost is off until you turn it on. It uses your browser's speech recognition, and some browsers send that audio to their maker.
- Trained signs are kept in your browser's local storage.

## Credits

A fan project, not affiliated with or endorsed by the owners of Jujutsu Kaisen, Naruto or Dragon Ball. Technique names belong to their creators and publishers. **Oboro**, **Hayate** and **Kaji** are original characters, drawn and animated in code. Hand and face models are from [MediaPipe](https://ai.google.dev/edge/mediapipe) (Apache 2.0). Lettering uses [Dela Gothic One](https://fonts.google.com/specimen/Dela+Gothic+One) (SIL OFL).

Code is under the [MIT license](LICENSE).
