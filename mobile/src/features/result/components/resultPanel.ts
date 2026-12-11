import type { ThemeColors } from '../../../shared/theme/tokens';

/**
 * Panels on the result screen. On the dark page the usual surface and line colours are almost the page itself, so the
 * companions card and the secondary links get a lighter fill and a visible edge there. Light mode is unchanged.
 */
export function resultPanel(colors: ThemeColors, dark: boolean) {
  const border = dark ? colors.lineStrong : colors.line;
  return {
    border,
    card: dark ? { backgroundColor: colors.soft, borderColor: border } : { borderColor: border },
    chip: dark ? colors.softRaised : colors.soft,
    button: dark ? colors.soft : colors.surface,
  };
}
