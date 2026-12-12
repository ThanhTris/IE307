export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const typography = {
  titleLarge: { fontFamily: 'InterBold', fontSize: 28, lineHeight: 34, fontWeight: 'normal' as const },
  titleMedium: { fontFamily: 'InterBold', fontSize: 20, lineHeight: 26, fontWeight: 'normal' as const },
  body: { fontFamily: 'InterRegular', fontSize: 15, lineHeight: 21, fontWeight: 'normal' as const },
  bodyBold: { fontFamily: 'InterSemiBold', fontSize: 15, lineHeight: 21, fontWeight: 'normal' as const },
  caption: { fontFamily: 'InterMedium', fontSize: 12, lineHeight: 17, fontWeight: 'normal' as const },
  roomCode: { fontFamily: 'InterBold', fontSize: 28, lineHeight: 34, fontWeight: 'normal' as const, letterSpacing: 5 },
} as const;

/** The veil behind a dialog or sheet, so the panel stands out from the page (a little deeper on the dark theme). */
export const overlayColors = { light: 'rgba(0,0,0,0.5)', dark: 'rgba(0,0,0,0.65)' } as const;

// The light theme's main green. A disabled button there is this colour faded (AppButton tells the two themes apart by it).
const LIGHT_PRIMARY = '#238633';

export const lightColors = {
  bg: '#FFFCF3',
  surface: '#FFFCF3',
  soft: '#F0F4E9',
  warm: '#ECF8EB',
  primary: LIGHT_PRIMARY,
  primaryPressed: '#1B6B29',
  onPrimary: '#FFFFFF',
  text: '#043B22',
  muted: '#53745E',
  line: '#B9CB9B',
  green: '#46C34F',
  danger: '#EF4444',
  warning: '#D97706',
  /** Tappable words on the page background. */
  link: '#238633',
  /** Edges that must stay visible on a panel (the dark page nearly swallows `line`). */
  lineStrong: '#B9CB9B',
  /** A raised fill one step above `soft`: chips and pedestals on the dark page. */
  softRaised: '#F0F4E9',
  /** A red deep enough for a white label in both themes. */
  dangerStrong: '#DC2626',
  /** The welcome and guest-name screens' coloured top: white words sit on it in both themes. */
  hero: '#46C34F',
  onHero: '#FFFFFF',
  /** The knob of a switch: white on and off, since `onPrimary` is dark green on the dark theme. */
  switchThumb: '#FFFFFF',
  /** The fill and edge of a secondary button ("Đóng", "Hủy"). */
  secondaryFill: '#FFFCF3',
  secondaryLine: '#B9CB9B',
  /** A button that cannot be pressed yet. Light keeps the faded main colour; dark swaps to a grey that stays readable. */
  disabledFill: LIGHT_PRIMARY,
  onDisabled: '#FFFFFF',
} as const;

export const darkColors = {
  bg: '#13161B',
  surface: '#1C212B',
  soft: '#252C38',
  warm: '#1F4029',
  // A bright green so buttons and ticks stand out on the dark page (7.9:1); the words on it are dark green (6.7:1).
  primary: '#46C34F',
  primaryPressed: '#3AAE44',
  onPrimary: '#062B12',
  text: '#F0F4F8',
  muted: '#94A3B8',
  // Bright enough to be seen as an edge on a `surface` panel (#2D3748 melted into it).
  line: '#3F4B60',
  green: '#46C34F',
  danger: '#F87171',
  warning: '#FBBF24',
  // primary is a button fill here; as words on the dark background it is only 3.9:1.
  link: '#46C34F',
  lineStrong: '#6B7C95',
  softRaised: '#364152',
  dangerStrong: '#DC2626',
  // Keeps the deeper green the welcome screens always had, so their white headline stays readable.
  hero: '#238633',
  onHero: '#FFFFFF',
  switchThumb: '#FFFFFF',
  // Lighter than the panel it sits on, with a clear edge, so "Đóng" reads as a button.
  secondaryFill: '#323C4E',
  secondaryLine: '#7C8CA6',
  disabledFill: '#2F3849',
  onDisabled: '#A9B6C9',
} as const;

export type ThemeColors = Record<keyof typeof lightColors, string>;
export type ThemeMode = 'light' | 'dark';

export function getThemeColors(mode: ThemeMode): ThemeColors {
  return mode === 'dark' ? darkColors : lightColors;
}

export const designTokens = { spacing, radii, typography, lightColors, darkColors } as const;
