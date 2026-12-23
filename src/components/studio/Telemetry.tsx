/** Corner readouts, in monospace, over the stage. */
import type { View } from '../../engine/castSession';

export function Telemetry({ view }: { view: View }) {
  const chain = view.seals[0];
  const versus = view.mode === 'versus';
  // The lesson card takes the left corner in training.
  const left = view.mode !== 'training';
  return (
    <>
      {left && <dl className={`readout pointer-events-none absolute left-3 z-10 grid rounded-lg bg-ink/60 px-2.5 py-1.5 grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-white/70 ${versus ? 'bottom-3 hidden xl:grid' : 'top-3'}`}>
        <Row k="FPS" v={String(view.fps)} />
        <Row k="CONF" v={view.conf ? `${view.conf}%` : '--'} />
        <Row k="SIGN" v={view.sign ? view.sign.toUpperCase() : 'NONE'} hot={!!view.sign} />
        <Row k="CHAIN" v={`${chain.chain.length}/${chain.target}`} />
      </dl>}
      {!versus && !view.dummy && (
        <dl className="readout pointer-events-none absolute right-3 top-3 z-10 grid rounded-lg bg-ink/60 px-2.5 py-1.5 grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-right text-white/70">
          <Row k="PACK" v={view.filter} />
          <Row k="HANDS" v={view.hands ? `${view.hands} @ ${view.coords}` : '0'} />
          <Row k="COMBO" v={`×${view.combo}`} hot={view.combo > 1} />
          <Row k="POWER" v={view.score.toLocaleString('en-US')} />
          {view.overdrive && <Row k="STATE" v="OVERDRIVE" hot />}
        </dl>
      )}
    </>
  );
}

const Row = ({ k, v, hot }: { k: string; v: string; hot?: boolean }) => (
  <>
    <dt className="text-left text-white/60">{k}</dt>
    <dd className={hot ? 'font-semibold text-dojo' : 'text-white'}>{v}</dd>
  </>
);
