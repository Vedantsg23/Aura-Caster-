import { useEffect, useRef } from 'react';

/** A silent loop that only plays while it is on screen. */
export function Clip({ id, className, label }: { id: string; className?: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current!;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void v.play().catch(() => undefined);
      else v.pause();
    });
    io.observe(v);
    return () => io.disconnect();
  }, [id]);
  return <video ref={ref} key={id} src={`/media/${id}.mp4`} poster={`/media/${id}.jpg`} muted loop playsInline preload="none" aria-label={label} className={className} />;
}
