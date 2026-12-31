/**
 * Vintage Cam — Zero-asset synthesized Web Audio feedback.
 * Produces tactile mechanical shutter clicks, dial ticks, and timer beeps.
 */

class CameraAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.noiseBuffer = null;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _getNoiseBuffer() {
    if (!this.ctx) return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.14);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  playShutter() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const noiseBuf = this._getNoiseBuffer();

    // First curtain snap
    if (noiseBuf) {
      const src1 = this.ctx.createBufferSource();
      src1.buffer = noiseBuf;
      const bp1 = this.ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.setValueAtTime(1900, now);
      bp1.Q.value = 1.4;
      const gain1 = this.ctx.createGain();
      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.linearRampToValueAtTime(0.28, now + 0.004);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
      src1.connect(bp1).connect(gain1).connect(this.ctx.destination);
      src1.start(now);
      src1.stop(now + 0.05);

      // Second curtain release
      const src2 = this.ctx.createBufferSource();
      src2.buffer = noiseBuf;
      const bp2 = this.ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.setValueAtTime(1150, now + 0.048);
      bp2.Q.value = 1.2;
      const gain2 = this.ctx.createGain();
      gain2.gain.setValueAtTime(0.001, now + 0.048);
      gain2.gain.linearRampToValueAtTime(0.18, now + 0.052);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      src2.connect(bp2).connect(gain2).connect(this.ctx.destination);
      src2.start(now + 0.048);
      src2.stop(now + 0.12);
    }

    // Mechanical body thump
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.055);
    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.22, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(oscGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playBeep(finalBeep = false) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(finalBeep ? 1320 : 880, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (finalBeep ? 0.16 : 0.09));
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (finalBeep ? 0.18 : 0.11));
  }

  playDialClick() {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.018);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.022);
  }
}

export const cameraAudio = new CameraAudio();
