import { motion } from 'framer-motion';
import { useState } from 'react';
import { TRACK_LIST } from '../../engine/audioEngine';
import type { CastSession, View } from '../../engine/castSession';
import { Icon } from '../ui';

/** Music picker. The grid lines pulse with whichever track is playing. */
export function SoundPanel({ session, view, onClose }: { session: CastSession; view: View; onClose: () => void }) {
  const [note, setNote] = useState('');
  return (
    <motion.section aria-label="Music" initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }}
      className="glass absolute bottom-40 left-3 z-20 w-72 rounded-3xl p-4 text-bone">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Music</h2>
        <button type="button" onClick={onClose} aria-label="Close music" className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10"><Icon name="close" /></button>
      </div>
      <div className="flex flex-col gap-1">
        {TRACK_LIST.map((t) => (
          <button key={t.id} type="button" onClick={() => session.setTrack(t.id)} aria-pressed={view.track === t.id}
            className={`rounded-xl px-3 py-2 text-left font-medium transition-colors ${view.track === t.id ? 'bg-dojo text-ink' : 'hover:bg-white/10'}`}>
            {t.label}
          </button>
        ))}
        <label className={`cursor-pointer rounded-xl px-3 py-2 font-medium focus-within:outline-2 focus-within:outline-dojo ${view.track === 'upload' ? 'bg-dojo text-ink' : 'hover:bg-white/10'}`}>
          Use my own clip
          <input type="file" accept="audio/*" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              await session.uploadTrack(f);
              setNote(f.name);
            } catch {
              setNote('This browser cannot play that file. Try an MP3 or WAV.');
            }
          }} />
        </label>
      </div>
      <p className="mt-3 text-sm leading-snug text-ash">{note || 'Land three different techniques to push the tempo into overdrive.'}</p>
    </motion.section>
  );
}
