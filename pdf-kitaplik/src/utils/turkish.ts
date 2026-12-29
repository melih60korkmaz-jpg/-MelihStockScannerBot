// Hermes'in Intl/yerel ayar desteğine güvenmemek için Türkçe büyük/küçük harf ve sıralama elle yapılır.

export function trLower(value: string): string {
  return value.normalize('NFC').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
}

export function trUpper(value: string): string {
  return value.normalize('NFC').replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}

/** Aramada "istanbul" ile "İstanbul", "siir" ile "şiir" eşleşsin diye aksanları sadeleştirir. */
export function searchKey(value: string): string {
  return trLower(value)
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const ALPHABET = ' 0123456789abcçdefgğhıijklmnoöpqrsştuüvwxyz';
const RANK = new Map([...ALPHABET].map((char, index) => [char, index]));

function rank(char: string): number {
  // Alfabe dışı karakterler (â, é, Kiril vb.) sade hâline indirilir, o da yoksa sona düşer.
  return RANK.get(char) ?? RANK.get(char.normalize('NFD')[0]) ?? ALPHABET.length + char.charCodeAt(0);
}

export function trCompare(a: string, b: string): number {
  const left = [...trLower(a)];
  const right = [...trLower(b)];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const diff = rank(left[i]) - rank(right[i]);
    if (diff !== 0) return diff;
  }
  return left.length - right.length;
}
