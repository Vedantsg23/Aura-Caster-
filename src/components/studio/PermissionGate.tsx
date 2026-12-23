/** First screen of the webcam page: explains the camera request and offers demo mode. */
import { motion } from 'framer-motion';
import { MODES } from '../../data/modes';
import type { CastSession, View } from '../../engine/castSession';
import { Icon, Magnetic, SignGlyph } from '../ui';

const ERRORS: Record<NonNullable<View['error']>, string> = {
  denied: 'The camera is blocked for this site. Allow it from the icon in the address bar, then try again.',
  missing: 'No camera was found. Plug one in, or use demo mode.',
  busy: 'Another app is using the camera. Close it, then try again.',
  insecure: 'Browsers only open the camera on a secure https page.',
  model: 'The hand tracking model did not load. Check your connection, then try again.',
  unknown: 'The camera did not start. Try again, or use demo mode.',
};
const DRIFT = ['void', 'rasengan', 'saiyan', 'chidori', 'purple', 'blackflash', 'kamehameha'];

export function PermissionGate({ session, view }: { session: CastSession; view: View }) {
  const mode = MODES.find((m) => m.id === view.mode)!;
  const loading = view.status === 'loading';
  return (
    <div className="absolute inset-0 z-20 overflow-hidden text-bone transition-colors duration-700" style={{ background: `radial-gradient(90% 90% at 78% 110%, ${mode.color} 0%, color-mix(in srgb, ${mode.color} 34%, #0A0A0C) 34%, #0A0A0C 74%)` }}>
      <motion.div key={mode.id} initial={{ opacity: 0, x: 120 }} animate={{ opacity: 1, x: 0 }} aria-hidden
        className="pointer-events-none absolute -bottom-[0.16em] right-[-0.04em] select-none font-kanji text-[min(86vh,62vw)] leading-none text-ink/80">
        {mode.kanji}
      </motion.div>
      <div aria-hidden className="pointer-events-none absolute right-6 top-6 hidden gap-3 lg:flex">
        {DRIFT.map((id, i) => (
          <motion.div key={id} animate={{ y: [0, -8, 0] }} transition={{ duration: 2.6, repeat: Infinity, delay: i * 0.18, ease: 'easeInOut' }}>
            <SignGlyph id={id} className="h-14 w-16 text-bone" />
          </motion.div>
        ))}
      </div>

      <div className="relative flex h-full max-w-2xl flex-col justify-end gap-6 p-5 sm:p-10">
        <motion.h1 key={mode.name} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="display text-[clamp(2.8rem,9vw,7rem)]">
          {mode.name}
        </motion.h1>
        <p className="max-w-md text-lg leading-snug text-bone/85">{mode.detail}</p>
        {view.error && (
          <p role="alert" className="max-w-md rounded-xl bg-ink/80 p-4 text-[15px] leading-snug text-bone">
            {ERRORS[view.error]}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Magnetic disabled={loading} onClick={() => void session.startCamera()} className="flex h-14 items-center gap-4 rounded-full bg-bone pl-6 pr-2 font-semibold text-ink disabled:opacity-70">
            {loading ? view.loading : view.error ? 'Try the camera again' : 'Open the camera'}
            <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-bone">
              {loading ? <motion.span className="h-4 w-4 rounded-full border-2 border-bone border-t-transparent" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }} /> : <Icon name="camera" />}
            </span>
          </Magnetic>
          <Magnetic disabled={loading} onClick={() => void session.startDemo()} className="h-14 rounded-full border border-bone/50 px-6 font-medium disabled:opacity-40">
            Demo mode, no camera
          </Magnetic>
        </div>
        <p className="max-w-md text-sm leading-snug text-bone/70">Your video is read on this device and never uploaded. Expect bright flashes: turn on reduced motion in your system settings to tone them down.</p>
      </div>
    </div>
  );
}
