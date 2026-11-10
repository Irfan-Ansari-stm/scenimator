'use client';

/**
 * Built-in Sound Effects Synthesizer & Web Audio Helpers
 * Generates pristine royalty-free sound effects on-demand via Web Audio API,
 * providing zero-network-dependency playback and audio data URLs.
 */

// Generate a WAV audio Data URL from synthetic audio buffer
function bufferToWave(abuffer: AudioBuffer, len: number): string {
  const numOfChan = abuffer.numberOfChannels;
  const length = len * numOfChan * 2 + 44;
  const out = new DataView(new ArrayBuffer(length));
  const channels: Float32Array[] = [];
  let sample = 0;
  let offset = 0;
  let pos = 0;

  function setUint16(data: number) {
    out.setUint16(pos, data, true);
    pos += 2;
  }
  function setUint32(data: number) {
    out.setUint32(pos, data, true);
    pos += 4;
  }

  // write WAVE header
  setUint32(0x46464952); // "RIFF"
  setUint32(length - 8); // file length - 8
  setUint32(0x45564157); // "WAVE"
  setUint32(0x20746d66); // "fmt " chunk
  setUint32(16); // length = 16
  setUint16(1); // PCM (uncompressed)
  setUint16(numOfChan);
  setUint32(abuffer.sampleRate);
  setUint32(abuffer.sampleRate * 2 * numOfChan); // byte rate
  setUint16(numOfChan * 2); // block align
  setUint16(16); // bits per sample
  setUint32(0x61746164); // "data" - chunk
  setUint32(length - pos - 4); // chunk length

  for (let i = 0; i < abuffer.numberOfChannels; i++) {
    channels.push(abuffer.getChannelData(i));
  }

  while (offset < len) {
    for (let i = 0; i < numOfChan; i++) {
      sample = Math.max(-1, Math.min(1, channels[i][offset]));
      sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0;
      out.setInt16(pos, sample, true);
      pos += 2;
    }
    offset++;
  }

  const blob = new Blob([out.buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export interface SoundPreset {
  id: string;
  name: string;
  category: 'sfx' | 'music' | 'voice';
  durationMs: number;
  generate: () => Promise<string>;
}

export const SOUND_PRESETS: SoundPreset[] = [
  {
    id: 'sfx-whoosh',
    name: 'Cinematic Whoosh',
    category: 'sfx',
    durationMs: 650,
    generate: async () => {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const length = Math.floor(ctx.sampleRate * 0.65);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const noise = Math.random() * 2 - 1;
        const env = Math.sin(t * Math.PI);
        const freq = 120 + 600 * Math.sin(t * Math.PI);
        data[i] = (noise * 0.35 + Math.sin((i / ctx.sampleRate) * freq * 2 * Math.PI) * 0.65) * env * 0.7;
      }
      return bufferToWave(buffer, length);
    },
  },
  {
    id: 'sfx-pop',
    name: 'Bubble Pop',
    category: 'sfx',
    durationMs: 250,
    generate: async () => {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const length = Math.floor(ctx.sampleRate * 0.25);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const freq = 320 + 900 * (1 - t);
        const env = Math.exp(-t * 12);
        data[i] = Math.sin((i / ctx.sampleRate) * freq * 2 * Math.PI) * env * 0.75;
      }
      return bufferToWave(buffer, length);
    },
  },
  {
    id: 'sfx-chime',
    name: 'Victory Chime',
    category: 'sfx',
    durationMs: 1200,
    generate: async () => {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const length = Math.floor(ctx.sampleRate * 1.2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      const chord = [523.25, 659.25, 783.99, 1046.5]; // C Major
      for (let i = 0; i < length; i++) {
        const t = i / length;
        let s = 0;
        chord.forEach((freq, idx) => {
          const delay = idx * 0.08;
          const timeSince = (i / ctx.sampleRate) - delay;
          if (timeSince > 0) {
            const env = Math.exp(-timeSince * 3.5);
            s += Math.sin(timeSince * freq * 2 * Math.PI) * env * 0.22;
          }
        });
        data[i] = s;
      }
      return bufferToWave(buffer, length);
    },
  },
  {
    id: 'sfx-click',
    name: 'UI Snap Click',
    category: 'sfx',
    durationMs: 120,
    generate: async () => {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const length = Math.floor(ctx.sampleRate * 0.12);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.exp(-t * 30);
        data[i] = (Math.random() * 2 - 1) * env * 0.6;
      }
      return bufferToWave(buffer, length);
    },
  },
  {
    id: 'sfx-boom',
    name: 'Sub Bass Impact',
    category: 'sfx',
    durationMs: 1500,
    generate: async () => {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const length = Math.floor(ctx.sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const freq = 110 * Math.exp(-t * 4) + 35;
        const env = Math.exp(-t * 2.8);
        data[i] = Math.sin((i / ctx.sampleRate) * freq * 2 * Math.PI) * env * 0.85;
      }
      return bufferToWave(buffer, length);
    },
  },
  {
    id: 'music-lofi',
    name: 'Chill Animation Lofi Loop',
    category: 'music',
    durationMs: 4000,
    generate: async () => {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const length = Math.floor(ctx.sampleRate * 4.0);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      const chords = [
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [220.0, 261.63, 329.63, 392.0],  // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 349.23], // G7
      ];
      for (let i = 0; i < length; i++) {
        const t = (i / ctx.sampleRate);
        const beatIdx = Math.floor(t % 4);
        const chord = chords[beatIdx];
        let val = 0;
        chord.forEach((f) => {
          val += Math.sin(t * f * 2 * Math.PI) * 0.12;
        });
        // Kick & snare simulation
        const kickEnv = Math.exp(-((t % 1) * 8));
        const kick = Math.sin(t * 60 * 2 * Math.PI) * kickEnv * 0.25;
        data[i] = (val + kick) * 0.7;
      }
      return bufferToWave(buffer, length);
    },
  },
];

// Helper to generate SVG Waveform path data for timeline visualization
export function generateWaveformPath(seed: string, width: number, height: number, points = 60): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash << 5) - hash + seed.charCodeAt(i);
  hash = Math.abs(hash);

  const mid = height / 2;
  const step = width / points;
  let d = `M 0 ${mid}`;

  for (let i = 0; i <= points; i++) {
    const pseudo = Math.sin(i * 0.45 + (hash % 10)) * 0.5 + Math.cos(i * 0.8 + (hash % 5)) * 0.3;
    const amp = Math.min(mid - 2, Math.max(2, Math.abs(pseudo) * (mid * 0.85)));
    d += ` L ${i * step} ${mid - amp}`;
  }

  for (let i = points; i >= 0; i--) {
    const pseudo = Math.sin(i * 0.45 + (hash % 10)) * 0.5 + Math.cos(i * 0.8 + (hash % 5)) * 0.3;
    const amp = Math.min(mid - 2, Math.max(2, Math.abs(pseudo) * (mid * 0.85)));
    d += ` L ${i * step} ${mid + amp}`;
  }

  return d + ' Z';
}
