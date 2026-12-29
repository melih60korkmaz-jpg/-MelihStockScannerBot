// Özgün sayfa sesi: süzülmüş gürültü ve çıtırtılardan üretilir, hazır kayıt kullanılmaz.
import { writeFileSync } from 'node:fs';
const RATE = 44100;
let seed;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// Bant geçiren süzgeç (RBJ); merkez frekans zamanla değişebilir.
function bandpass() {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x, f, q) => {
    const w = (2 * Math.PI * f) / RATE, a = Math.sin(w) / (2 * q);
    const y = (a * x - a * x2 + 2 * Math.cos(w) * y1 - (1 - a) * y2) / (1 + a);
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}
const smooth = (t, a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

function make(name, o) {
  seed = o.seed;
  const n = Math.round(RATE * o.duration), out = new Float64Array(n);
  const swish = bandpass(), air = bandpass(), thud = bandpass();
  let flutter = 1, target = 1;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, u = t / o.duration, noise = rnd() * 2 - 1;
    // Savrulma: yavaş yükselip yumuşakça sönen, tizi yukarı kayan hışırtı.
    const env = smooth(u, 0, 0.35) * (1 - smooth(u, 0.55, 0.92));
    if (i % 420 === 0) target = 1 - o.flutter + rnd() * o.flutter * 2;
    flutter += (target - flutter) * 0.02;
    out[i] = swish(noise, o.from + (o.to - o.from) * u, o.q) * env * flutter * o.swish + air(noise, 7000, 0.7) * env * o.air;
    // Sayfanın yerine oturuşu.
    const landing = t - o.duration * 0.8;
    if (landing > 0) out[i] += thud(noise, o.thudHz, 0.9) * Math.exp(-landing / 0.022) * smooth(landing, 0, 0.004) * o.thud;
  }
  // Kâğıdın tek tek çıtırtıları.
  for (let c = 0; c < o.crackles; c++) {
    const at = Math.round((0.08 + rnd() * 0.75) * n), len = Math.round(RATE * (0.001 + rnd() * 0.004)), f = bandpass(), hz = 2500 + rnd() * 5000, amp = rnd() ** 2 * o.crackle;
    for (let i = 0; i < len * 3 && at + i < n; i++) out[at + i] += f(i < len ? rnd() * 2 - 1 : 0, hz, 2) * Math.exp(-i / len) * amp;
  }
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const pcm = Int16Array.from(out, (v, i) => (v / peak) * o.level * smooth(n - i, 0, 600) * 32767);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.byteLength, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.byteLength, 40);
  writeFileSync(name, Buffer.concat([h, Buffer.from(pcm.buffer)]));
}
make('assets/sounds/page-turn.wav', {
  seed: 21, duration: 0.7, from: 500, to: 1600, q: 0.7, swish: 1, air: 0.06, flutter: 0.45,
  thud: 1.3, thudHz: 260, crackles: 28, crackle: 0.45, level: 0.75,
});
