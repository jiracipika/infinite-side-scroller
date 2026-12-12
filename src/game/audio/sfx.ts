import { signatureFor } from '../data/signatures';
/**
 * Procedural SFX engine — zero-asset sound effects via the Web Audio API.
 *
 * All sounds are synthesised at runtime with oscillators and gain envelopes, so
 * there are no audio files to download. The engine is SSR-safe (guards every
 * access to AudioContext) and lazily creates its context on first use, which
 * satisfies browser autoplay policies when the first sound is triggered by a
 * user gesture (key press / touch).
 *
 * Volume is controlled by the existing GameSettings masterVolume + sfxVolume
 * sliders. A soft per-sound-type throttle prevents the mix from getting muddy
 * when many events fire in the same frame (e.g. burst of coin pickups).
 */

/**
 * Maps a landing particle intensity (see landingIntensityFor, 0.6–1.9) to an
 * audio gain scale (0.7–1.3): soft landings sit under, terminal-velocity
 * thumps punch over. Pure so tests can validate the curve without audio.
 */
export function landingGainScale(intensity: number): number {
  const t = Math.max(0.6, Math.min(1.9, intensity));
  const scale = Math.max(0.7, Math.min(1.3, 0.7 + ((t - 0.6) / 1.3) * 0.6));
  return Math.round(scale * 100) / 100; // avoid fp drift (1.9-0.6 !== 1.3)
}

export type SfxName =
  | "shot" | "melee" | "special"
  | "jump"
  | "land"
  | "coin"
  | "powerup"
  | "doubleJump"
  | "enemyDefeat"
  | "comboTier"
  | "damage"
  | "shieldBreak"
  | "gameOver"
  | "levelComplete"
  | "click"
  | "redeemSuccess"
  | "redeemReject"
  | "purchase";

const MIN_REPEAT_INTERVAL: Partial<Record<SfxName, number>> = {
  coin: 35, // ms — allows fast pickups but caps stacking
  shot: 65, melee: 75, special: 180,
  jump: 50,
  doubleJump: 60,
  land: 60,
  enemyDefeat: 30,
  damage: 120,
  click: 80,
  redeemSuccess: 150,
  redeemReject: 150,
  purchase: 150,
};

export class SfxEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private _masterVolume = 0.7;
  private _sfxVolume = 0.8;
  private _enabled = true;
  private lastPlayed: Partial<Record<SfxName, number>> = {};
  /** Per-call loudness multiplier (0.2–1.5), set by play() around the switch. */
  private gainScale = 1;
  /** Hard cap of simultaneously active voices to protect the audio thread. */
  private activeVoices = 0;
  private readonly MAX_VOICES = 16;

  get masterVolume(): number {
    return this._masterVolume;
  }

  get sfxVolume(): number {
    return this._sfxVolume;
  }

  get enabled(): boolean {
    return this._enabled;
  }

  setVolumes(master: number, sfx: number): void {
    this._masterVolume = clamp01(master);
    this._sfxVolume = clamp01(sfx);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this._enabled ? this._masterVolume : 0,
        this.ctx.currentTime,
        0.05,
      );
    }
  }

  /** Disable all sound output (e.g. when tab is hidden). */
  setEnabled(enabled: boolean): void {
    this._enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        enabled ? this._masterVolume : 0,
        this.ctx.currentTime,
        0.05,
      );
    }
  }

  /**
   * Attempt to (re)initialise the AudioContext. Must be called from a user
   * gesture on browsers that enforce autoplay policies. Safe to call multiple
   * times. Returns true when audio is ready to play.
   */
  resume(): boolean {
    if (!this.ensureContext()) return false;
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return true;
  }

  /** True when a usable AudioContext has been created. */
  get isReady(): boolean {
    return this.ctx !== null && this.ctx.state === "running";
  }

  play(name: SfxName, gainScale: number = 1, hero = "knight"): void {
    if (!this._enabled || this._sfxVolume <= 0) return;
    if (!this.ensureContext()) return;

    // Throttle repeats
    const now = performance.now();
    const minInterval = MIN_REPEAT_INTERVAL[name];
    if (minInterval !== undefined) {
      const last = this.lastPlayed[name];
      if (last !== undefined && now - last < minInterval) return;
    }
    this.lastPlayed[name] = now;

    if (this.activeVoices >= this.MAX_VOICES) return;
    this.activeVoices++;

    // Per-call loudness scale (e.g. weighted landings). Scoped to this
    // synchronous switch, then reset so later calls are unaffected.
    this.gainScale = Math.max(0.2, Math.min(1.5, gainScale));
    try {
      switch (name) {
      case "shot":
      case "melee":
      case "special":
      case "jump":
      case "doubleJump":
        this.voice(actionTones(hero, name));
        break;
      case "land":
        this.playLand();
        break;
      case "coin":
        this.playCoin();
        break;
      case "powerup":
        this.playPowerup();
        break;
      case "enemyDefeat":
        this.playEnemyDefeat();
        break;
      case "comboTier":
        this.playComboTier();
        break;
      case "damage":
        this.playDamage();
        break;
      case "shieldBreak":
        this.playShieldBreak();
        break;
      case "gameOver":
        this.playGameOver();
        break;
      case "levelComplete":
        this.playLevelComplete();
        break;
      case "click":
        this.playClick();
        break;
      case "redeemSuccess":
        this.playRedeemSuccess();
        break;
      case "redeemReject":
        this.playRedeemReject();
        break;
      case "purchase":
        this.playPurchase();
        break;
      }
    } finally {
      this.gainScale = 1;
    }
  }

  /** Release the AudioContext. Safe to call when already closed. */
  dispose(): void {
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        /* already closed */
      }
      this.ctx = null;
      this.masterGain = null;
    }
  }

  // ── Context management ──────────────────────────────────────

  private ensureContext(): boolean {
    if (typeof window === "undefined") return false;
    if (this.ctx) return true;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return false;
    try {
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this._enabled ? this._masterVolume : 0;
      this.masterGain.connect(this.ctx.destination);
      return true;
    } catch {
      this.ctx = null;
      this.masterGain = null;
      return false;
    }
  }

  // ── Voice helpers ───────────────────────────────────────────

  private voice(
    config: ToneConfig | ToneConfig[],
    output: GainNode | AudioNode = this.masterGain!,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const tones = Array.isArray(config) ? config : [config];
    const startAt = this.ctx.currentTime;
    const duration = Math.max(...tones.map((t) => t.duration));
    const out = output;

    for (const tone of tones) {
      const osc = this.ctx.createOscillator();
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.startFreq, startAt);
      if (tone.endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(0.01, tone.endFreq),
          startAt + tone.duration,
        );
      }
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0, startAt);
      const peak = clamp01(tone.gain * this._sfxVolume * this.gainScale);
      gain.gain.linearRampToValueAtTime(peak, startAt + tone.attack);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        startAt + tone.duration,
      );
      osc.connect(gain);
      gain.connect(out);
      osc.start(startAt);
      osc.stop(startAt + tone.duration + 0.02);
    }

    // Release the active-voice slot once everything finishes.
    const releaseMs = duration * 1000 + 30;
    window.setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, releaseMs);
  }

  private noiseBuffer(seconds: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private noiseBurst(opts: {
    duration: number;
    gain: number;
    filterFreq?: number;
    filterQ?: number;
    type?: BiquadFilterType;
  }): void {
    if (!this.ctx || !this.masterGain) return;
    const buffer = this.noiseBuffer(opts.duration);
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    const startAt = this.ctx.currentTime;
    gain.gain.setValueAtTime(0, startAt);
    gain.gain.linearRampToValueAtTime(
      clamp01(opts.gain * this._sfxVolume * this.gainScale),
      startAt + 0.005,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + opts.duration);

    let node: AudioNode = src;
    if (opts.filterFreq !== undefined) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = opts.type ?? "bandpass";
      filter.frequency.value = opts.filterFreq;
      filter.Q.value = opts.filterQ ?? 1;
      src.connect(filter);
      node = filter;
    }
    node.connect(gain);
    gain.connect(this.masterGain);
    src.start(startAt);
    src.stop(startAt + opts.duration + 0.02);

    window.setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, opts.duration * 1000 + 30);
  }

  // ── Individual SFX ──────────────────────────────────────────

  private playLand(): void {
    this.voice(
      {
        type: "sine",
        startFreq: 160,
        endFreq: 60,
        duration: 0.08,
        attack: 0.002,
        gain: 0.14,
      },
    );
    this.activeVoices++;
    this.noiseBurst({ duration: 0.06, gain: 0.08, filterFreq: 800, filterQ: 0.7, type: "lowpass" });
  }

  private playCoin(): void {
    this.voice([
      { type: "square", startFreq: 988, duration: 0.06, attack: 0.002, gain: 0.12 },
      { type: "square", startFreq: 1319, duration: 0.10, attack: 0.002, gain: 0.12 },
    ]);
  }

  private playPowerup(): void {
    this.voice([
      { type: "triangle", startFreq: 523, endFreq: 784, duration: 0.10, attack: 0.005, gain: 0.16 },
      { type: "triangle", startFreq: 784, endFreq: 1047, duration: 0.14, attack: 0.005, gain: 0.16 },
    ]);
  }

  private playEnemyDefeat(): void {
    this.voice({
      type: "sawtooth",
      startFreq: 420,
      endFreq: 90,
      duration: 0.16,
      attack: 0.003,
      gain: 0.18,
    });
    this.activeVoices++;
    this.noiseBurst({ duration: 0.10, gain: 0.12, filterFreq: 1200, filterQ: 0.6, type: "bandpass" });
  }

  private playComboTier(): void {
    // Bright rising arpeggio to celebrate the multiplier tier-up.
    this.voice([
      { type: "triangle", startFreq: 659, duration: 0.10, attack: 0.003, gain: 0.16 },
      { type: "triangle", startFreq: 880, duration: 0.12, attack: 0.003, gain: 0.16 },
      { type: "triangle", startFreq: 1175, duration: 0.18, attack: 0.003, gain: 0.18 },
    ]);
  }

  private playDamage(): void {
    this.voice({
      type: "sawtooth",
      startFreq: 220,
      endFreq: 70,
      duration: 0.22,
      attack: 0.004,
      gain: 0.22,
    });
    this.activeVoices++;
    this.noiseBurst({ duration: 0.12, gain: 0.14, filterFreq: 500, filterQ: 0.5, type: "lowpass" });
  }

  private playShieldBreak(): void {
    this.voice([
      { type: "sine", startFreq: 1047, endFreq: 1568, duration: 0.08, attack: 0.002, gain: 0.14 },
      { type: "sine", startFreq: 1568, endFreq: 2093, duration: 0.10, attack: 0.002, gain: 0.12 },
    ]);
  }

  private playGameOver(): void {
    // Descending minor scale — sombre but short.
    this.voice([
      { type: "triangle", startFreq: 392, duration: 0.18, attack: 0.01, gain: 0.18 },
      { type: "triangle", startFreq: 349, duration: 0.18, attack: 0.01, gain: 0.18 },
      { type: "triangle", startFreq: 294, duration: 0.36, attack: 0.01, gain: 0.20 },
    ]);
  }

  private playLevelComplete(): void {
    // Ascending major arpeggio — victory fanfare.
    this.voice([
      { type: "triangle", startFreq: 523, duration: 0.12, attack: 0.005, gain: 0.18 },
      { type: "triangle", startFreq: 659, duration: 0.12, attack: 0.005, gain: 0.18 },
      { type: "triangle", startFreq: 784, duration: 0.12, attack: 0.005, gain: 0.18 },
      { type: "triangle", startFreq: 1047, duration: 0.32, attack: 0.005, gain: 0.22 },
    ]);
  }

  private playClick(): void {
    this.voice({
      type: "square",
      startFreq: 660,
      endFreq: 880,
      duration: 0.04,
      attack: 0.001,
      gain: 0.08,
    });
  }

  /** Secret coin code accepted — short ascending chime (E5 → B5 → E6). */
  private playRedeemSuccess(): void {
    this.voice([
      { type: "triangle", startFreq: 659, duration: 0.08, attack: 0.003, gain: 0.14 },
      { type: "triangle", startFreq: 988, duration: 0.12, attack: 0.003, gain: 0.15 },
      { type: "triangle", startFreq: 1319, duration: 0.18, attack: 0.003, gain: 0.16 },
    ]);
  }

  /** Secret coin code rejected — short low buzz of detuned saws. */
  private playRedeemReject(): void {
    this.voice([
      { type: "sawtooth", startFreq: 150, endFreq: 110, duration: 0.10, attack: 0.003, gain: 0.14 },
      { type: "sawtooth", startFreq: 75, endFreq: 55, duration: 0.16, attack: 0.003, gain: 0.12 },
    ]);
  }

  /**
   * Shop purchase succeeded — the register rings. A bright two-hit chime:
   * a high square strike (E6) answered by a lower triangle ring (B5), the
   * ka-ching drawer drop. Deliberately distinct from redeemSuccess (a
   * three-note ascending triangle) and from coin/comboTier, so the shop's
   * biggest reward moment never sounds like a plain click or a pickup.
   */
  private playPurchase(): void {
    this.voice([
      { type: "square", startFreq: 1319, duration: 0.06, attack: 0.002, gain: 0.15 },
      { type: "triangle", startFreq: 988, duration: 0.16, attack: 0.002, gain: 0.16 },
    ]);
  }
}

interface ToneConfig {
  type: OscillatorType;
  startFreq: number;
  endFreq?: number;
  duration: number;
  /** Attack time in seconds (0 = instant). */
  attack: number;
  /** Peak gain (0..1), before sfxVolume scaling. */
  gain: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}


type Action = 'jump' | 'doubleJump' | 'shot' | 'melee' | 'special';

export function actionTones(hero: string, action: Action): ToneConfig[] {
  const { pitch, wave, lift, reach } = signatureFor(hero);
  const tone = (from: number, to: number, duration: number, type = wave, gain = .11): ToneConfig => ({
    type, startFreq: pitch * from, endFreq: pitch * to, duration,
    attack: Math.min(.012, duration / 10), gain: type === 'square' || type === 'sawtooth' ? gain * .56 : gain,
  });
  const rise = 1.56 + lift * .13;
  switch (action) {
    case 'jump': return [tone(.85, rise, .19 - lift * .016), tone(.5, .8, .074, 'sine', .06)];
    case 'doubleJump': return [tone(1.25, rise * 1.25, .11), tone(1.5, 2.5, .16, 'sine', .065)];
    case 'shot': return [tone(2.1, .72, .055 + reach * .006), tone(1, .48, .068, 'triangle', .055)];
    case 'melee': return [tone(1.3, .28, .095 + reach * .009), tone(.65, .23, .12, 'sine', .14)];
    case 'special': return [tone(.5, 1, .38), tone(1, 1.5, .44, 'triangle'), tone(1.5, 2, .56, 'sine', .08)];
  }
}
