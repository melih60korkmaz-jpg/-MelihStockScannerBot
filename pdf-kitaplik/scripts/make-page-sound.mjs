// Özgün sayfa hışırtısı: süzülmüş gürültüden üretilir, hazır kayıt kullanılmaz.
import { writeFile } from 'node:fs/promises';

const RATE = 22050;
const length = Math.round(RATE * 0.42);
const samples = new Int16Array(length);
let seed = 11;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const bump = (t, at, width) => Math.exp(-(((t - at) / width) ** 2));
let low = 0;
let previous = 0;
let grain = 1;
for (let i = 0; i < length; i++) {
  const t = i / RATE;
  const noise = random();
  // Yüksek geçiren + yumuşatma: kâğıt sürtünmesine benzer bir ton.
  low += 0.45 * (noise - low);
  const paper = low - previous * 0.85;
  previous = low;
  // Kâğıdın düzensiz çıtırtısı.
  if (i % 70 === 0) grain = 0.55 + Math.abs(random()) * 0.6;
  // Kalkış, savrulma ve yerine oturma.
  const envelope = 0.45 * bump(t, 0.06, 0.035) + 0.9 * bump(t, 0.19, 0.07) + 0.55 * bump(t, 0.31, 0.022);
  samples[i] = Math.max(-1, Math.min(1, paper * envelope * grain * 0.75)) * 32767;
}

const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + samples.byteLength, 4);
header.write('WAVEfmt ', 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(samples.byteLength, 40);
await writeFile('assets/sounds/page-turn.wav', Buffer.concat([header, Buffer.from(samples.buffer)]));
console.log(`assets/sounds/page-turn.wav: ${(samples.byteLength / 1024).toFixed(0)} KB, tepe ${Math.max(...samples.map(Math.abs))}`);
