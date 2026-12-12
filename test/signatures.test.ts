import { it } from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS } from '@/game/data/characters';
import { signatures } from '@/game/data/signatures';
import { actionTones } from '@/game/audio/sfx';

it('gives every runner a distinct silhouette and distinct playable cues', () => {
  const ids = CHARACTERS.map(c => c.id);
  assert.deepEqual(Object.keys(signatures).sort(), [...ids].sort());
  assert.equal(new Set(ids.map(id => signatures[id].mark.join(','))).size, ids.length);
  const cues = new Set<string>();
  for (const id of ids) {
    for (const action of ['shot','melee','jump','doubleJump','special'] as const) {
      const tones = actionTones(id, action);
      for (const t of tones) {
        assert.ok(t.startFreq > 0 && t.endFreq && t.endFreq < 3000);
        assert.ok(t.attack > 0 && t.duration > t.attack && t.gain <= .15);
      }
      cues.add(JSON.stringify(tones));
    }
  }
  assert.equal(cues.size, ids.length * 5);
});
