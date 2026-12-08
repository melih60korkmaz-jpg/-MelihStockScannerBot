import { Platform } from 'react-native';
/** Yazı tipleri (gömülü, kök düzende yüklenir; yüklenene kadar sistem yazı tipi).
 *  Arayüz başlıkları ve kitap adları: Fraunces (DISPLAY). Okuyucu metni: Lora (READER_*), arayüz tipografisinden bağımsız. */
export let fontsReady = false;
export const markFontsReady = () => { fontsReady = true; };
export const DISPLAY = 'Fraunces_600SemiBold';
export const DISPLAY_ITALIC = 'Fraunces_400Regular_Italic';
export const READER = 'Lora_400Regular';
export const READER_ITALIC = 'Lora_400Regular_Italic';
export const READER_BOLD = 'Lora_600SemiBold';
// Eski adlar (alıntı/kapak vb. edebî kullanım) — Lora olarak kalır.
export const SERIF = READER;
export const SERIF_ITALIC = READER_ITALIC;
export const SERIF_BOLD = READER_BOLD;
export const SYSTEM_SERIF = Platform.select({ ios: 'Georgia', default: 'serif' }) as string;
