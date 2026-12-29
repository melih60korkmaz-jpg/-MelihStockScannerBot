import { Platform, Text as NativeText, type TextProps } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });

const VARIANTS = {
  largeTitle: { fontFamily: serif, fontSize: 30, lineHeight: 38, fontWeight: '700' },
  title: { fontFamily: serif, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21 },
  caption: { fontSize: 13, lineHeight: 18 },
  small: { fontSize: 11, lineHeight: 15 },
} as const;

type Props = TextProps & {
  variant?: keyof typeof VARIANTS;
  tone?: 'primary' | 'secondary' | 'accent' | 'danger' | 'onAccent';
};

export function Text({ variant = 'body', tone = 'primary', style, ...props }: Props) {
  const { colors } = useTheme();
  const color = {
    primary: colors.text,
    secondary: colors.textSecondary,
    accent: colors.accent,
    danger: colors.danger,
    onAccent: colors.onAccent,
  }[tone];
  return <NativeText {...props} style={[VARIANTS[variant], { color }, style]} />;
}
