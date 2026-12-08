import { Platform } from 'react-native';
/** Lora (gömülü, @expo-google-fonts/lora) yüklenene kadar sistem serif'i kullanılır. Yükleme kök düzende yapılır. */
export let fontsReady = false;
export const markFontsReady = () => { fontsReady = true; };
export const SERIF = 'Lora_400Regular';
export const SERIF_ITALIC = 'Lora_400Regular_Italic';
export const SERIF_BOLD = 'Lora_600SemiBold';
export const SYSTEM_SERIF = Platform.select({ ios: 'Georgia', default: 'serif' }) as string;
