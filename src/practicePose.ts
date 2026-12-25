import type { PracticeDemoKind } from './practiceItems';

export type FacePose = {
  mouthOpen: number;
  smile: number;
  tube: number;
  jaw: number;
  tongueOut: number;
  tongueWidth: number;
  tongueX: number;
  tongueUp: number;
  cheeks: number;
  belly: number;
  voice: number;
};

export const REST_POSE: FacePose = {
  mouthOpen: 0.12,
  smile: 0.15,
  tube: 0,
  jaw: 0.08,
  tongueOut: 0,
  tongueWidth: 0.4,
  tongueX: 0,
  tongueUp: 0,
  cheeks: 0,
  belly: 0.35,
  voice: 0,
};

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function wave(phase: number) {
  return 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
}

function mix(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

export function mixPose(from: FacePose, to: FacePose, amount: number): FacePose {
  const t = clamp01(amount);
  return {
    mouthOpen: mix(from.mouthOpen, to.mouthOpen, t),
    smile: mix(from.smile, to.smile, t),
    tube: mix(from.tube, to.tube, t),
    jaw: mix(from.jaw, to.jaw, t),
    tongueOut: mix(from.tongueOut, to.tongueOut, t),
    tongueWidth: mix(from.tongueWidth, to.tongueWidth, t),
    tongueX: mix(from.tongueX, to.tongueX, t),
    tongueUp: mix(from.tongueUp, to.tongueUp, t),
    cheeks: mix(from.cheeks, to.cheeks, t),
    belly: mix(from.belly, to.belly, t),
    voice: mix(from.voice, to.voice, t),
  };
}

function pose(partial: Partial<FacePose>): FacePose {
  return { ...REST_POSE, ...partial };
}

function talkPose(phase: number, smile = 0.2): FacePose {
  const open = 0.18 + wave(phase) * 0.45;
  return pose({ mouthOpen: open, jaw: open * 0.7, smile, voice: wave(phase) });
}

export function poseFor(demo: PracticeDemoKind, cue: string, phase: number): FacePose {
  const pulse = wave(phase);
  if (demo === 'breath') {
    if (cue === 'tube') return pose({ mouthOpen: 0.2, tube: 0.85, smile: -0.4, belly: 0.25 + pulse * 0.45 });
    if (cue === 'sss') return pose({ mouthOpen: 0.18, smile: 0.55, jaw: 0.12, belly: 0.7 - pulse * 0.45, voice: 0.35 });
    return pose({ mouthOpen: 0.1, smile: 0.1, belly: 0.2 + pulse * 0.7 });
  }
  if (demo === 'lips') {
    if (cue === 'tube') return pose({ mouthOpen: 0.16, tube: 1, smile: -0.7, jaw: 0.1 });
    if (cue === 'fence') return pose({ mouthOpen: 0.04, smile: 0.35, jaw: 0 });
    if (cue === 'window') return pose({ mouthOpen: 0.72, smile: 0.05, tube: 0.15, jaw: 0.7 });
    return pose({ mouthOpen: 0.08, smile: 1, jaw: 0.05 });
  }
  if (demo === 'tongue') {
    if (cue === 'needle') return pose({ mouthOpen: 0.35, smile: 0.2, tongueOut: 0.95, tongueWidth: 0.18, jaw: 0.3 });
    if (cue === 'cup') return pose({ mouthOpen: 0.55, smile: 0.25, tongueOut: 0.7, tongueWidth: 0.85, tongueUp: 0.45, jaw: 0.5 });
    if (cue === 'swing') {
      return pose({
        mouthOpen: 0.6,
        smile: 0.15,
        tongueOut: 0.75,
        tongueWidth: 0.55,
        tongueUp: pulse * 2 - 1,
        jaw: 0.55,
      });
    }
    if (cue === 'clock') {
      return pose({
        mouthOpen: 0.28,
        smile: 0.4,
        tongueOut: 0.8,
        tongueWidth: 0.28,
        tongueX: pulse * 2 - 1,
        jaw: 0.22,
      });
    }
    if (cue === 'horse') {
      return pose({
        mouthOpen: 0.4,
        smile: 0.2,
        tongueOut: 0.15,
        tongueWidth: 0.5,
        tongueUp: pulse > 0.55 ? 0.9 : 0.1,
        jaw: 0.35,
      });
    }
    if (cue === 'jam') {
      return pose({
        mouthOpen: 0.45,
        smile: 0.3,
        tongueOut: 0.55,
        tongueWidth: 0.7,
        tongueUp: 0.85 - pulse * 0.7,
        jaw: 0.4,
      });
    }
    return pose({ mouthOpen: 0.42, smile: 0.2, tongueOut: 0.85, tongueWidth: 0.95, jaw: 0.35 });
  }
  if (demo === 'jaw') {
    if (cue === 'chew') return pose({ mouthOpen: 0.15 + pulse * 0.35, jaw: 0.15 + pulse * 0.4, smile: 0.1 });
    return pose({ mouthOpen: 0.2 + pulse * 0.75, jaw: 0.2 + pulse * 0.75, smile: 0.05 });
  }
  if (demo === 'cheeks') {
    if (cue === 'thin') return pose({ mouthOpen: 0.08, smile: 0.1, cheeks: -0.85, jaw: 0.05 });
    return pose({ mouthOpen: 0.06, smile: 0.05, cheeks: 0.35 + pulse * 0.65, jaw: 0.04 });
  }
  if (demo === 'sounds') {
    if (cue === 'la') return talkPose(phase, 0.25);
    if (cue === 'sha') return pose({ mouthOpen: 0.35, tube: 0.45, smile: -0.1, jaw: 0.3, voice: pulse });
    if (cue === 'sa') return pose({ mouthOpen: 0.16, smile: 0.7, jaw: 0.1, voice: 0.4 + pulse * 0.3 });
    if (cue === 'ka') return pose({ mouthOpen: 0.2 + pulse * 0.25, smile: 0.1, tongueUp: 0.4, jaw: 0.2, voice: pulse });
    return talkPose(phase, 0.15);
  }
  if (demo === 'voice') {
    if (cue === 'loud') return pose({ mouthOpen: 0.45, smile: 0.2, jaw: 0.4, voice: 0.55 + pulse * 0.45, belly: 0.4 });
    if (cue === 'slide') return pose({ mouthOpen: 0.4, tube: 0.5, smile: -0.2, jaw: 0.35, voice: pulse });
    return pose({ mouthOpen: 0.28, smile: 0.25, jaw: 0.22, voice: 0.15 + pulse * 0.2 });
  }
  return talkPose(phase, demo === 'twisters' ? 0.3 : 0.2);
}

export function drawPractice(ctx: CanvasRenderingContext2D, width: number, height: number, next: FacePose) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#f3efe0';
  ctx.fillRect(0, 0, width, height);

  const cx = width * 0.5;
  const cy = height * 0.46;
  const scale = Math.min(width / 240, height / 200);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#d7ebff';
  ctx.beginPath();
  ctx.ellipse(0, 92, 34 + next.belly * 28, 16 + next.belly * 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7aa0c8';
  ctx.stroke();

  ctx.fillStyle = '#f6d2b0';
  ctx.beginPath();
  ctx.ellipse(0, 0, 62 + next.cheeks * 10, 70, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c49a74';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (next.cheeks > 0.05) {
    ctx.fillStyle = `rgba(232, 140, 130, ${0.25 + next.cheeks * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(-38, 10, 14 + next.cheeks * 8, 12 + next.cheeks * 6, 0, 0, Math.PI * 2);
    ctx.ellipse(38, 10, 14 + next.cheeks * 8, 12 + next.cheeks * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (next.cheeks < -0.05) {
    ctx.strokeStyle = '#c49a74';
    ctx.beginPath();
    ctx.ellipse(-36, 12, 10, 14, 0.2, 0, Math.PI * 2);
    ctx.ellipse(36, 12, 10, 14, -0.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#3b2a22';
  ctx.beginPath();
  ctx.ellipse(-20, -16, 5, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(20, -16, 5, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e8b894';
  ctx.beginPath();
  ctx.ellipse(0, -2, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const mouthW = 18 + next.smile * 16 - next.tube * 10;
  const mouthH = 6 + next.mouthOpen * 22 + next.jaw * 8;
  const mouthY = 24 + next.jaw * 6;

  if (next.tongueOut > 0.05) {
    const tongueW = 8 + next.tongueWidth * 16;
    const tongueH = 10 + next.tongueOut * 22;
    ctx.fillStyle = '#e36b7a';
    ctx.beginPath();
    ctx.ellipse(next.tongueX * 16, mouthY + 8 + next.tongueOut * 10 - next.tongueUp * 16, tongueW, tongueH, 0, 0, Math.PI * 2);
    ctx.fill();
    if (next.tongueWidth > 0.7 && next.tongueUp > 0.2) {
      ctx.strokeStyle = '#c45364';
      ctx.beginPath();
      ctx.moveTo(-tongueW + 2, mouthY + 6);
      ctx.quadraticCurveTo(0, mouthY - 6, tongueW - 2, mouthY + 6);
      ctx.stroke();
    }
  }

  ctx.fillStyle = next.tube > 0.4 ? '#d97878' : '#c45c66';
  ctx.beginPath();
  if (next.tube > 0.45) {
    ctx.ellipse(0, mouthY, 10 + next.tube * 4, 9 + next.tube * 3, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(0, mouthY, Math.max(12, mouthW), Math.max(5, mouthH), 0, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.fillStyle = '#6b2430';
  ctx.beginPath();
  if (next.tube > 0.45) {
    ctx.ellipse(0, mouthY, 4, 4, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(0, mouthY, Math.max(6, mouthW - 8), Math.max(2, mouthH - 5), 0, 0, Math.PI * 2);
  }
  ctx.fill();

  if (next.smile > 0.45 && next.tube < 0.3) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(-mouthW + 8, mouthY - 3, mouthW * 2 - 16, 4);
  }

  if (next.voice > 0.05) {
    ctx.strokeStyle = `rgba(36, 94, 220, ${0.35 + next.voice * 0.5})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const radius = 28 + i * 10 + next.voice * 8;
      ctx.beginPath();
      ctx.arc(42, mouthY, radius, -0.6, 0.6);
      ctx.stroke();
    }
  }

  ctx.restore();
}
