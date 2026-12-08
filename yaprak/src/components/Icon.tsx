import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

/** Tutarlı çizgi ikon seti (24×24, 1.8 çizgi). Harici bağlantı veya yazı tipi gerektirmez. */
const P: Record<string, string[]> = {
  home: ['M3 11.5 12 4l9 7.5', 'M5.5 10v9.5h13V10', 'M10 19.5v-5h4v5'],
  search: ['M20.5 20.5 16 16'],
  pen: ['M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z', 'M14.5 6.5l3 3'],
  library: ['M5 4h4v16H5z', 'M11 4h4v16h-4z', 'M17.5 5.5l3.5 1-3.8 13-3.5-1z'],
  user: ['M4.5 20c.8-3.6 3.7-5.5 7.5-5.5s6.7 1.9 7.5 5.5'],
  bell: ['M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z', 'M10 21h4'],
  heart: ['M12 20.5S3.5 15.3 3.5 9.3A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.3c0 6-8.5 11.2-8.5 11.2z'],
  book: ['M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5C4.7 20 4 19.3 4 18.5z', 'M20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  plus: ['M12 5v14', 'M5 12h14'],
  bookmark: ['M6.5 4h11v16.5L12 16.5 6.5 20.5z'],
  message: ['M4 5.5h16v11H9.5L5 20.5v-4H4z'],
  leaf: ['M5 19C5 9 10 5 20 4c0 10-4 15-14 15', 'M5 19c3-5 6-8 10-10'],
  clock: ['M12 7.5V12l3 2'],
  moon: ['M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5 8 8 0 1 0 19.5 14.5z'],
  sparkle: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z'],
  feather: ['M20 4a7 7 0 0 0-10 0L5 9v10h10l5-5a7 7 0 0 0 0-10z', 'M5 19L15 9'],
  mask: ['M4 6c4-1 12-1 16 0v5c0 4-3.5 7-8 7s-8-3-8-7z', 'M8.5 10.5h.01', 'M15.5 10.5h.01'],
  rocket: ['M12 3c3.5 2 5 6 4 11l-4 3-4-3c-1-5 .5-9 4-11z', 'M9 18l-2 3', 'M15 18l2 3'],
  clipboard: ['M7 5h10v15H7z', 'M10 3h4v3h-4z'],
  pin: ['M12 21s6.5-5.5 6.5-11A6.5 6.5 0 0 0 5.5 10c0 5.5 6.5 11 6.5 11z'],
  swirl: ['M12 4a8 8 0 1 0 8 8', 'M12 8a4 4 0 1 0 4 4'],
  eye: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z'],
  list: ['M8 6.5h12', 'M8 12h12', 'M8 17.5h12', 'M4 6.5h.01', 'M4 12h.01', 'M4 17.5h.01'],
  scroll: ['M7 4h11v13a3 3 0 0 1-3 3H7a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3z'],
};
export type IconName = keyof typeof P | 'search';
export function Icon({ name, size = 22, color = '#202923', fill = false, stroke = 1.8 }: { name: IconName; size?: number; color?: string; fill?: boolean; stroke?: number }) {
  const paths = P[name] ?? [];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      {name === 'search' && <Circle cx={11} cy={11} r={6.5} />}
      {name === 'user' && <Circle cx={12} cy={8} r={3.8} />}
      {name === 'eye' && <Circle cx={12} cy={12} r={3} />}
      {name === 'clock' && <Circle cx={12} cy={12} r={8.5} />}
      {paths.map((d, i) => <Path key={i} d={d} fill={fill && i === 0 ? color : 'none'} />)}
    </Svg>
  );
}
