export type AmbientSoundId = 'white_noise' | 'rain' | 'ocean' | 'warm_drone';

export interface AmbientSoundDef {
  id: AmbientSoundId;
  label: string;
  description: string;
}

export const AMBIENT_SOUNDS: AmbientSoundDef[] = [
  { id: 'white_noise', label: 'Tiếng ồn trắng', description: 'Mịn và đều, giúp át tạp âm' },
  { id: 'rain', label: 'Tiếng mưa nhẹ', description: 'Mưa rơi êm trên mái hiên' },
  { id: 'ocean', label: 'Sóng biển chậm', description: 'Nhịp sóng dâng rồi rút nhẹ' },
  { id: 'warm_drone', label: 'Âm trầm thư giãn', description: 'Tần số ấm dịu giúp tĩnh tâm' },
];

interface SoundNode {
  gain: GainNode;
  stop: () => void;
}

/**
 * Bộ tổng hợp âm thanh thiên nhiên & tiếng ồn trắng bằng Web Audio API ngay trên trình duyệt
 * (không cần tải tệp âm thanh lớn và hoạt động tốt kể cả khi mất mạng).
 */
export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private active = new Map<AmbientSoundId, SoundNode>();

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 3, brown = false): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.8;
      } else {
        data[i] = white * 0.4;
      }
    }
    return buffer;
  }

  public setVolume(id: AmbientSoundId, volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    if (clamped <= 0.005) {
      this.stopSound(id);
      return;
    }

    const existing = this.active.get(id);
    if (existing && this.ctx) {
      existing.gain.gain.setTargetAtTime(clamped * 0.45, this.ctx.currentTime, 0.08);
      return;
    }

    const ctx = this.ensureContext();
    const gain = ctx.createGain();
    gain.gain.value = clamped * 0.45;
    gain.connect(ctx.destination);

    if (id === 'white_noise') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 3, false);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      src.connect(filter);
      filter.connect(gain);
      src.start();
      this.active.set(id, { gain, stop: () => src.stop() });
    } else if (id === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 4, true);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 0.6;
      src.connect(filter);
      filter.connect(gain);
      src.start();
      this.active.set(id, { gain, stop: () => src.stop() });
    } else if (id === 'ocean') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 5, true);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 0.22;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      src.connect(filter);
      filter.connect(gain);
      src.start();
      lfo.start();
      this.active.set(id, {
        gain,
        stop: () => {
          src.stop();
          lfo.stop();
        },
      });
    } else {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.value = 174;
      osc2.frequency.value = 261.63;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.18;
      osc1.connect(subGain);
      osc2.connect(subGain);
      subGain.connect(gain);
      osc1.start();
      osc2.start();
      this.active.set(id, {
        gain,
        stop: () => {
          osc1.stop();
          osc2.stop();
        },
      });
    }
  }

  public stopSound(id: AmbientSoundId): void {
    const node = this.active.get(id);
    if (!node) return;
    try {
      node.stop();
      node.gain.disconnect();
    } catch {
      // Bỏ qua nếu nút đã dừng
    }
    this.active.delete(id);
  }

  public stopAll(): void {
    for (const id of Array.from(this.active.keys())) {
      this.stopSound(id);
    }
  }
}
