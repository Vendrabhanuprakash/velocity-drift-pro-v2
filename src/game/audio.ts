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
