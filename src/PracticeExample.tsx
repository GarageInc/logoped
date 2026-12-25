import { useEffect, useRef, useState } from 'react';
import { drawPractice, poseFor } from './practicePose';
import type { PracticeDemoKind } from './practiceItems';

const STEP_MS = 2800;

export function PracticeDemo({
  demo,
  cue,
  label,
  paused,
}: {
  demo: PracticeDemoKind;
  cue: string;
  label: string;
  paused: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const still = paused || reduceMotion;
    let frame = 0;
    const started = performance.now();

    const paint = (now: number) => {
      const phase = still ? 0.35 : ((now - started) % STEP_MS) / STEP_MS;
      const pose = poseFor(demo, cue, phase);
      if (ctx) {
        const width = canvas.clientWidth || 280;
        const height = canvas.clientHeight || 180;
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        drawPractice(ctx, width, height, pose);
      }
      if (!still) frame = window.requestAnimationFrame(paint);
    };

    paint(started);
    return () => window.cancelAnimationFrame(frame);
  }, [cue, demo, paused, reduceMotion]);

  return (
    <figure className="practice-demo">
      <canvas ref={canvasRef} width={280} height={180} aria-label={`Пример: ${label}`} />
      <figcaption>{label}</figcaption>
    </figure>
  );
}

export { STEP_MS };
