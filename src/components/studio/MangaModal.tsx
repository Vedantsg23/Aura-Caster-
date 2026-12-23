import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import type { CastSession } from '../../engine/castSession';
import { copyCard, downloadCard, renderCard, type MangaAspect, type MangaStyle, type Snapshot } from '../../engine/mangaExporter';
import { Icon, SPRING } from '../ui';

/** Small card that slides in after an ultimate, a clash or a K.O. */
export function OfferCard({ session, snap, shifted }: { session: CastSession; snap: Snapshot; shifted: boolean }) {
  useEffect(() => {
    const t = setTimeout(() => session.dismissOffer(), 9000);
    return () => clearTimeout(t);
  }, [session, snap]);
  return (
    <motion.div initial={{ x: 260, rotate: 10 }} animate={{ x: 0, rotate: -3 }} exit={{ x: 260, rotate: 10 }} className={`absolute bottom-40 z-30 ${shifted ? 'left-4 lg:left-auto lg:right-[424px]' : 'right-4'} w-52 bg-white p-2 pb-1 text-ink shadow-2xl`}>
      <button type="button" onClick={() => session.openOffer()} className="block w-full text-left">
        <Thumb snap={snap} />
        <span className="flex items-center justify-between py-1.5 text-sm font-bold">Keep this panel <Icon name="arrow" size={16} /></span>
      </button>
      <button type="button" onClick={() => session.dismissOffer()} aria-label="Dismiss panel" className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-ink text-white"><Icon name="close" size={14} /></button>
    </motion.div>
  );
}

function Thumb({ snap }: { snap: Snapshot }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    const h = (c.width * snap.photo.height) / snap.photo.width;
    const y = (c.height - h) / 2;
    g.filter = 'grayscale(1) contrast(1.5)';
    g.drawImage(snap.photo, 0, y, c.width, h);
    g.filter = 'none';
    g.drawImage(snap.vfx, 0, y, c.width, h);
  }, [snap]);
  return <canvas ref={ref} width={384} height={216} className="block w-full border-2 border-ink bg-ink" />;
}

export function MangaModal({ session, snap }: { session: CastSession; snap: Snapshot }) {
  const [style, setStyle] = useState<MangaStyle>('ink');
  const [aspect, setAspect] = useState<MangaAspect>('16:9');
  const [note, setNote] = useState('');
  const [url, setUrl] = useState('');
  const card = useRef<HTMLCanvasElement | null>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialog.current?.focus();
  }, []);
  useEffect(() => {
    let live = true;
    // Let the modal paint first. The filter takes a moment at full resolution.
    const id = setTimeout(async () => {
      await document.fonts.ready;
      const c = renderCard(snap, style, aspect);
      if (!live) return;
      card.current = c;
      setUrl(c.toDataURL('image/jpeg', 0.9));
    }, 30);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [snap, style, aspect]);

  const run = async (job: (c: HTMLCanvasElement) => Promise<void>, done: string) => {
    if (!card.current) return;
    try {
      await job(card.current);
      setNote(done);
    } catch (e) {
      setNote((e as Error).message || 'That did not work. Try the download instead.');
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/80 p-3 backdrop-blur-md" onClick={() => session.closePanel()}>
      <motion.div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Manga panel" initial={{ y: 80, rotate: 3, scale: 0.9 }} animate={{ y: 0, rotate: 0, scale: 1 }} exit={{ y: 60, opacity: 0 }}
        onClick={(e) => e.stopPropagation()} className="glass flex max-h-full w-full max-w-5xl flex-col gap-4 rounded-[28px] p-4 text-bone outline-none lg:flex-row">
        <div className="grid min-h-60 flex-1 place-items-center">
          {url ? <motion.img key={url.length} initial={{ scale: 0.96 }} animate={{ scale: 1 }} src={url} alt={`Manga panel of ${snap.technique}`} className="max-h-[62vh] w-auto max-w-full" /> : <span className="readout">INKING THE PAGE…</span>}
        </div>
        <div className="flex shrink-0 flex-col gap-4 lg:w-56">
          <h2 className="display text-3xl">Your panel</h2>
          <Switch label="Style" value={style} onChange={setStyle} options={[['ink', 'B&W + aura'], ['shonen', 'Shonen color']]} />
          <Switch label="Shape" value={aspect} onChange={setAspect} options={[['16:9', '16:9 panel'], ['9:16', '9:16 story']]} />
          <div className="mt-auto flex flex-col gap-2">
            <button type="button" onClick={() => void run((c) => downloadCard(c, snap.technique), 'Saved to your downloads.')} className="flex h-12 items-center justify-center gap-2 rounded-full bg-bone font-semibold text-ink"><Icon name="download" /> Download PNG</button>
            <button type="button" onClick={() => void run(copyCard, 'Copied. Paste it anywhere.')} className="flex h-12 items-center justify-center gap-2 rounded-full border border-white/30 font-semibold"><Icon name="copy" /> Copy image</button>
            <button type="button" onClick={() => session.closePanel()} className="h-10 text-ash hover:text-bone">Back to casting</button>
          </div>
          <p role="status" className="min-h-5 text-sm text-dojo">{note}</p>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Switch<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full bg-ink p-1">
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`relative flex-1 whitespace-nowrap rounded-full px-2 py-2 text-[13px] font-semibold ${value === id ? 'text-ink' : 'text-ash'}`}>
          {value === id && <motion.span layoutId={`switch-${label}`} transition={SPRING} className="absolute inset-0 rounded-full bg-dojo" />}
          <span className="relative">{text}</span>
        </button>
      ))}
    </div>
  );
}
