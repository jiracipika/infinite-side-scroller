import { signatureFor } from '../data/signatures';
import { drawMark } from './signature-mark';
import type { CharacterDef } from '../data/characters';
import { drawCharacterArt, resolveSpringScale, resolveTumbleRotation, type CharacterArtPose } from './character-art';
import { preferredArtStyle } from './sprite-sheet';

// A small, high-contrast counterpart to the detailed selection portraits.
const crests: Record<string, string> = {
  knight: 'plume', ninja: 'ears', mage: 'hat', tank: 'horns',
  ranger: 'plume', cyborg: 'antenna', spirit: 'halo', healer: 'cross',
  cherry: 'ears', velvet: 'horns', ember: 'plume', rosalia: 'halo',
  marionette: 'antenna', dorian: 'hat', onyx: 'ears', mortimer: 'hat', grimshaw: 'horns',
};

const scarf: Record<string, string> = {
  cherry: '#ff8bab', velvet: '#dbadff', ember: '#ffd557', rosalia: '#ffb1b5',
  marionette: '#ffe7ac', dorian: '#a8daff', onyx: '#e1eeff', mortimer: '#aeffbe', grimshaw: '#ff794a',
};

export function drawRunner(ctx: CanvasRenderingContext2D, hero: CharacterDef, w: number, h: number, pose: CharacterArtPose, reduced = false) {
  const style = signatureFor(hero.id);
  const flying = pose.airborne && !pose.dashing;
  if (flying && !reduced) {
    drawMark(ctx, hero.id, -4, h * .86, .77);
    drawMark(ctx, hero.id, -11, h * .96, .43);
  }
  if (preferredArtStyle(hero.id) !== 'fullart') {
    drawCharacterArt(ctx, hero, w, h, pose);
    return;
  }
  const ink = '#100f25', trim = scarf[hero.id] ?? hero.specialColor, coat = hero.id === 'onyx' ? '#46446b' : hero.bodyColor;
  const ascent = Math.max(-1, Math.min(1, -(pose.verticalVelocity ?? 0) / 320));
  const stride = flying ? style.lift * (.8 + ascent * .18) : pose.dashing ? -2 : pose.stride ?? 0;
  // Fast fighters extend early. Heavy fighters follow through later.
  const phase = pose.melee || pose.ranged || 0;
  const swing = Math.sin(Math.PI * Math.pow(phase, 1.35 - style.reach * .075));
  const lean = reduced ? 0 : (flying ? style.lean * (.65 + .35 * ascent) : 0)
    + swing * (pose.melee ? .1 + style.reach * .014 : -.012 * style.reach);
  const spring = resolveSpringScale(pose);
  ctx.save();
  ctx.translate(w / 2, h);
  ctx.scale(w / 28 * spring.scaleX, h / 36 * spring.scaleY);
  ctx.translate(0, -17);
  ctx.rotate(resolveTumbleRotation(1, pose.tumble ?? 0) + (pose.dashing ? .32 : lean));
  ctx.translate(0, -19);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = ink;
  const shape = (fill: string, points: number[]) => {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i+1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  const oval = (x: number, y: number, rx: number, ry: number, fill: string) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  const tail = pose.dashing ? -32 : -21;
  shape(trim, [-3,17, tail,14+stride, tail+4,19+stride, tail-1,23+stride, -4,22]);
  for (const side of [-1,1]) {
    oval(side*(5+stride*1.6), 32-Math.max(0,side*stride), 4,3, side===1 ? coat : ink);
  }
  shape(coat, [-6,17, 6,17, 9,29, -9,29]);
  oval(-8-stride,24,3,3,coat);
  oval(9 + (swing ? swing * style.reach : stride), 23 - swing * style.lift, 3, 3, swing ? style.color : trim);
  oval(0,19,9,2.5,trim);
  oval(0,11,12,10,coat);
  switch (crests[hero.id]) {
    case 'ears': case 'horns':
      for (const s of [-1,1]) shape(trim,[s*11,8,s*(crests[hero.id]==='ears'?10:15),-2,s*4,4]);
      break;
    case 'hat': shape(coat,[-14,8,-3,-5,-6,-9,12,6]); break;
    case 'halo': oval(0,-2,8,2,trim); break;
    case 'cross': oval(0,3,5,5,trim); ctx.fillStyle=ink; ctx.fillRect(-3,2,6,2); ctx.fillRect(-1,0,2,6); break;
    case 'antenna': shape(ink,[-6,5,-9,-3,-4,4]); oval(-9,-3,3,3,trim); break;
    default: shape(trim,[-5,5,-14,-3,-3,-2,3,2]);
  }
  oval(3,12,9,4.5,ink);
  ctx.fillStyle = '#fffbea';
  ctx.fillRect(0,10,2.5,5);
  ctx.fillRect(7,10,2.5,5);
  ctx.restore();
}
