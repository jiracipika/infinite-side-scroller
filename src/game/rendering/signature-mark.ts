import { signatureFor } from '../data/signatures';

export function drawMark(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, scale: number, direction = 1) {
  const { mark, color } = signatureFor(id);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(direction * scale, scale);
  ctx.beginPath();
  ctx.moveTo(mark[0], mark[1]);
  for (let i = 2; i < mark.length; i += 2) ctx.lineTo(mark[i], mark[i+1]);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#130f28';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}
