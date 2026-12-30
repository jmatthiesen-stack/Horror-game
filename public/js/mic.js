// Mikrofon-Pegel messen. Daraus ergibt sich, wie laut der Spieler gerade ist.
export class Mic {
  constructor() {
    this.enabled = false;
    this.level = 0;      // 0..1, geglättet
    this.error = '';
    this.analyser = null;
    this.buf = null;
  }

  async enable() {
    if (this.enabled) return true;
    try {
      // Echo-/Rauschunterdrückung aus, sonst wird Sprechen abgeschwächt.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      await ctx.resume();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      const source = ctx.createMediaStreamSource(stream);
      // Stumm an den Ausgang hängen, damit der Analyser sicher Daten bekommt.
      const mute = ctx.createGain();
      mute.gain.value = 0;
      source.connect(analyser);
      analyser.connect(mute);
      mute.connect(ctx.destination);
      this.analyser = analyser;
      this.buf = new Float32Array(analyser.fftSize);
      this.enabled = true;
      return true;
    } catch (e) {
      this.error = e?.message || 'Zugriff verweigert';
      return false;
    }
  }

  update() {
    if (!this.enabled) {
      this.level = 0;
      return 0;
    }
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);
    const db = 20 * Math.log10(rms + 1e-6);
    const target = Math.min(1, Math.max(0, (db + 60) / 50)); // -60 dB = still, -10 dB = sehr laut
    // Schnell lauter werden, langsam leiser werden.
    this.level = target > this.level ? target : this.level + (target - this.level) * 0.08;
    return this.level;
  }
}
