import { useWindowDimensions } from 'react-native';

import { spacing } from '../theme/tokens';

export const MAX_CONTENT_WIDTH = 1040;

export function useResponsive() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 700;
  const padding = isTablet ? spacing.xxl : spacing.xl;
  const contentWidth = Math.min(width, MAX_CONTENT_WIDTH) - padding * 2;
  const gap = isTablet ? spacing.xl : spacing.md;
  const columns = Math.max(2, Math.floor((contentWidth + gap) / ((isTablet ? 150 : 104) + gap)));
  return { isTablet, padding, contentWidth, gap, columns, itemWidth: (contentWidth - gap * (columns - 1)) / columns };
}
