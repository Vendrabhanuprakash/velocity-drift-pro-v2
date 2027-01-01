const AUDIO_FILES = {
  music: 'music',
  engine: 'engine',
  drift: 'drift',
  impact: 'impact',
  beep: 'beep',
} as const;

type Sound = keyof typeof AUDIO_FILES;
type Loop = { source: AudioBufferSourceNode; gain: GainNode };

export class RacingAudioEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<Sound, AudioBuffer>();
  private loops = new Map<Sound, Loop>();
  private muted = false;
  private suspended = false;
  private racing = false;

  public unlock(): void {
    if (!this.context) {
      const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return;
      const context = new Audio();
      const master = context.createGain();
      master.connect(context.destination);
      this.context = context;
      this.master = master;
      this.updateMaster();
      for (const [sound, filename] of Object.entries(AUDIO_FILES)) {
        void this.load(context, sound as Sound, filename).catch(() => {
          if (this.context === context) console.error('Could not load racing audio:', filename);
        });
      }
    }
    if (!this.suspended && this.context.state !== 'running') {
      void this.context.resume().catch(() => {});
    }
  }

  private async load(context: AudioContext, sound: Sound, filename: string): Promise<void> {
    const response = await fetch(import.meta.env.BASE_URL + 'audio/' + filename + '.mp3');
    if (!response.ok) throw new Error('Audio request failed');
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (this.context !== context || !this.master) return;
    this.buffers.set(sound, buffer);
    if (sound === 'impact' || sound === 'beep') return;

    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = sound === 'music' && this.racing ? 0.32 : 0;
    source.connect(gain).connect(this.master);
    source.start();
    this.loops.set(sound, { source, gain });
  }

  private updateMaster(): void {
    if (this.master && this.context) {
      this.master.gain.setValueAtTime(this.muted || this.suspended ? 0 : 0.65, this.context.currentTime);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.updateMaster();
  }

  public suspend(): void {
    this.suspended = true;
    this.updateMaster();
    if (this.context?.state === 'running') void this.context.suspend().catch(() => {});
  }

  public resume(): void {
    this.suspended = false;
    this.updateMaster();
    if (this.context?.state === 'suspended') void this.context.resume().catch(() => {});
  }

  public updateTelemetry(
    speed: number,
    rpm: number,
    drifting: boolean,
    boosting: boolean,
    offTrack: boolean,
    racing: boolean,
  ): void {
    this.racing = racing;
    if (!this.context) return;
    const now = this.context.currentTime;
    const engine = this.loops.get('engine');
    engine?.source.playbackRate.setTargetAtTime(0.75 + rpm * 0.85 + (boosting ? 0.2 : 0), now, 0.055);
    engine?.gain.gain.setTargetAtTime(racing ? 0.25 + 0.3 * speed : 0, now, 0.045);
    const drift = this.loops.get('drift');
    drift?.source.playbackRate.setTargetAtTime(offTrack ? 0.66 : 0.95 + speed * 0.18, now, 0.05);
    drift?.gain.gain.setTargetAtTime(racing && (drifting || (offTrack && speed > 0.08)) ? (offTrack ? 0.14 : 0.28) : 0, now, 0.045);
    this.loops.get('music')?.gain.gain.setTargetAtTime(racing ? 0.32 : 0, now, 0.08);
  }

  private play(sound: Sound, volume: number, rate = 1): void {
    const buffer = this.buffers.get(sound);
    if (!this.context || !this.master || !buffer || this.muted || this.suspended) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(this.master);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
  }

  public playImpact(): void {
    this.play('impact', 0.75);
  }

  public playBeep(highPitch: boolean): void {
    this.play('beep', 0.4, highPitch ? 1.3 : 1);
  }

  public playNearMissPing(combo = 1): void {
    this.play('beep', 0.48, Math.min(2.2, 1.35 + combo * 0.08));
  }

  public playStarChime(): void {
    this.play('beep', 0.55, 1.75);
  }

  public playRevPreview(): void {
    this.play('beep', 0.22, 0.72);
  }

  public playFinishFanfare(tier: 'victory' | 'podium' | 'finish' = 'victory'): void {
    if (!this.context || !this.master || this.muted || this.suspended) return;
    if (this.context.state !== 'running') return;
    const ctx = this.context;
    const out = this.master;
    const now = ctx.currentTime;

    // 1. Checkered-flag impact punch
    const kick = ctx.createOscillator();
    const kickGain = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(160, now);
    kick.frequency.exponentialRampToValueAtTime(48, now + 0.24);
    kickGain.gain.setValueAtTime(0.001, now);
    kickGain.gain.linearRampToValueAtTime(tier === 'victory' ? 0.34 : 0.24, now + 0.012);
    kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    kick.connect(kickGain).connect(out);
    kick.start(now);
    kick.stop(now + 0.34);
    kick.onended = () => {
      kick.disconnect();
      kickGain.disconnect();
    };

    // 2. Celebratory rising brassy arpeggio chord
    const notes =
      tier === 'victory'
        ? [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
        : tier === 'podium'
          ? [440.0, 554.37, 659.25, 880.0] // A4 C#5 E5 A5
          : [392.0, 493.88, 587.33]; // G4 B4 D5

    notes.forEach((freq, i) => {
      const t0 = now + i * 0.085;
      const isTop = i === notes.length - 1;
      const dur = isTop ? 0.95 : 0.42;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = isTop ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, t0);
      if (isTop) {
        osc.frequency.setValueAtTime(freq, t0 + 0.14);
        osc.frequency.linearRampToValueAtTime(freq * 1.006, t0 + dur);
      }

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isTop ? 3600 : 2200, t0);
      filter.frequency.exponentialRampToValueAtTime(950, t0 + dur);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(isTop ? 0.18 : 0.12, t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      osc.connect(filter).connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
      osc.onended = () => {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    });

    // 3. Soft shimmering cheer / confetti pop noise burst for victory & podium
    if (tier !== 'finish') {
      const bufLen = Math.floor(ctx.sampleRate * 1.35);
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.7;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.frequency.linearRampToValueAtTime(1650, now + 0.45);
      bp.Q.value = 0.85;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now + 0.04);
      nGain.gain.linearRampToValueAtTime(tier === 'victory' ? 0.11 : 0.06, now + 0.22);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.32);

      noise.connect(bp).connect(nGain).connect(out);
      noise.start(now + 0.04);
      noise.stop(now + 1.35);
      noise.onended = () => {
        noise.disconnect();
        bp.disconnect();
        nGain.disconnect();
      };
    }

    // 4. Sparkle finish chime for victory
    if (tier === 'victory') {
      [1567.98, 2093.0].forEach((freq, idx) => {
        const t0 = now + 0.36 + idx * 0.09;
        const chime = ctx.createOscillator();
        const cg = ctx.createGain();
        chime.type = 'sine';
        chime.frequency.setValueAtTime(freq, t0);
        cg.gain.setValueAtTime(0.001, t0);
        cg.gain.linearRampToValueAtTime(0.09, t0 + 0.01);
        cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
        chime.connect(cg).connect(out);
        chime.start(t0);
        chime.stop(t0 + 0.58);
        chime.onended = () => {
          chime.disconnect();
          cg.disconnect();
        };
      });
    }
  }

  public playBoltOnClick(): void {
    if (!this.context || !this.master || this.muted || this.suspended) return;
    if (this.context.state !== 'running') return;
    const now = this.context.currentTime;

    // 1. Crisp metallic wrench/latch transient
    const clickOsc = this.context.createOscillator();
    const clickGain = this.context.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1480, now);
    clickOsc.frequency.exponentialRampToValueAtTime(420, now + 0.036);
    clickGain.gain.setValueAtTime(0.001, now);
    clickGain.gain.linearRampToValueAtTime(0.26, now + 0.003);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    clickOsc.connect(clickGain).connect(this.master);
    clickOsc.start(now);
    clickOsc.stop(now + 0.055);

    // 2. Subtle solid bolt-seat low click (~28ms later for tactile double-snap)
    const seatOsc = this.context.createOscillator();
    const seatGain = this.context.createGain();
    seatOsc.type = 'sine';
    seatOsc.frequency.setValueAtTime(340, now + 0.024);
    seatOsc.frequency.exponentialRampToValueAtTime(110, now + 0.082);
    seatGain.gain.setValueAtTime(0.001, now + 0.024);
    seatGain.gain.linearRampToValueAtTime(0.32, now + 0.028);
    seatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    seatOsc.connect(seatGain).connect(this.master);
    seatOsc.start(now + 0.024);
    seatOsc.stop(now + 0.095);

    // 3. Soft high-frequency socket ping
    const pingOsc = this.context.createOscillator();
    const pingGain = this.context.createGain();
    pingOsc.type = 'sine';
    pingOsc.frequency.setValueAtTime(2650, now + 0.025);
    pingOsc.frequency.exponentialRampToValueAtTime(1820, now + 0.075);
    pingGain.gain.setValueAtTime(0.001, now + 0.025);
    pingGain.gain.linearRampToValueAtTime(0.08, now + 0.028);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    pingOsc.connect(pingGain).connect(this.master);
    pingOsc.start(now + 0.025);
    pingOsc.stop(now + 0.085);

    clickOsc.onended = () => {
      clickOsc.disconnect();
      clickGain.disconnect();
    };
    seatOsc.onended = () => {
      seatOsc.disconnect();
      seatGain.disconnect();
    };
    pingOsc.onended = () => {
      pingOsc.disconnect();
      pingGain.disconnect();
    };
  }

  public dispose(): void {
    if (this.context) void this.context.close().catch(() => {});
    this.context = null;
    this.master = null;
    this.loops.clear();
    this.buffers.clear();
  }
}
