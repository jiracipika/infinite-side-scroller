// Local-space silhouettes are shared by airborne trails, shots and finishers.
export interface Signature {
  mark: number[];
  color: string;
  pitch: number;
  wave: OscillatorType;
  lift: number;
  lean: number;
  reach: number;
}

function motif(color: string, pitch: number, wave: OscillatorType, lift: number,
  lean: number, reach: number, mark: number[]): Signature {
  return { color, pitch, wave, lift, lean, reach, mark };
}

export const signatures: Record<string, Signature> = {
  // Shield, throwing star, heavy shell, crystal, arrow, lightning, wisp, cross.
  knight: motif('#ffe298', 220, 'triangle', 1.5, -.09, 6, [-5,-5,5,-5,4,2,0,6,-4,2]),
  ninja: motif('#67ff98', 494, 'sine', 4, .36, 8, [-6,0,-1,-2,0,-6,2,-1,6,0,1,2,0,6,-2,1]),
  tank: motif('#ff9844', 82, 'sawtooth', .6, .08, 3, [-6,-4,2,-4,6,0,2,4,-6,4]),
  mage: motif('#d8a4ff', 330, 'sine', 2, -.18, 5, [-5,0,0,-7,5,0,0,7]),
  ranger: motif('#fff06d', 370, 'triangle', 3, .22, 9, [-8,-1,1,-1,0,-4,8,0,0,4,1,1,-8,1]),
  cyborg: motif('#41edff', 147, 'square', 1, .26, 7, [-7,2,1,-5,0,-1,7,-2,-1,5,0,1]),
  spirit: motif('#f0b4ff', 554, 'sine', -.6, -.12, 4, [-7,-4,1,-3,5,-1,4,3,0,5,-4,3]),
  healer: motif('#52ffcb', 440, 'sine', 1.2, -.2, 5, [-2,-6,2,-6,2,-2,6,-2,6,2,2,2,2,6,-2,6,-2,2,-6,2,-6,-2,-2,-2]),
  // Ansley's cherry, heart, flame, rose, spool, rapier, fang, coffin, crescent.
  cherry: motif('#ff7796', 587, 'triangle', 3.4, .15, 7, [-5,-1,-2,-3,1,-3,3,-7,5,-7,2,-3,5,0,4,4,0,6,-5,3]),
  velvet: motif('#ff90ee', 277, 'sine', 2.7, -.26, 6, [-6,-2,-4,-5,0,-3,4,-5,6,-2,0,6]),
  ember: motif('#ffbd46', 185, 'sawtooth', 3.2, .29, 8, [-8,3,-4,0,-7,-4,0,-2,-1,-5,6,0,3,4]),
  rosalia: motif('#ff9fa6', 392, 'triangle', 2.2, -.15, 4, [0,-6,2,-3,6,-2,3,1,4,5,0,3,-4,5,-3,1,-6,-2,-2,-3]),
  marionette: motif('#ffe9c1', 659, 'square', 4.3, -.04, 5, [-5,-5,5,-5,2,0,5,5,-5,5,-2,0]),
  dorian: motif('#aedfff', 311, 'triangle', 2.8, .32, 10, [-8,-1,-4,-1,-4,-4,-2,-2,9,0,-2,2,-4,4,-4,1,-8,1]),
  onyx: motif('#d2c5ff', 123, 'square', 3.6, .41, 8, [-6,-5,5,-3,3,3,-3,6,0,1]),
  mortimer: motif('#abffbd', 98, 'triangle', .9, -.24, 3, [-4,-4,2,-5,6,-2,6,2,2,5,-4,4,-6,0]),
  grimshaw: motif('#ff6a59', 165, 'sawtooth', 1.7, .18, 7, [-4,-6,2,-5,6,0,2,5,-4,6,0,3,1,0,0,-3]),
};

export function signatureFor(id: string): Signature {
  return Object.prototype.hasOwnProperty.call(signatures, id) ? signatures[id] : signatures.knight;
}
