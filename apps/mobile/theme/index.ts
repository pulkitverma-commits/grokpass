// Design tokens for the OnePeek app. The mobile product is intentionally light-only: pure white
// canvas, Questrial UI type and quiet pastel surfaces keep secrets readable without a dark-mode
// treatment. Geist Mono carries codes, safety numbers, timers and section labels.
// Per-weight entry points: the package index requires every weight, which would ship 18 Geist Mono
// files (~1.9 MB) in the bundle for the two the app uses.
import { GeistMono_400Regular } from '@expo-google-fonts/geist-mono/400Regular';
import { GeistMono_500Medium } from '@expo-google-fonts/geist-mono/500Medium';
import { Questrial_400Regular } from '@expo-google-fonts/questrial/400Regular';

export const colors = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  raised: '#FBFAFF',
  fill: '#F7F6FC',
  segOn: '#EFEAFF',
  text: '#282433',
  heading: '#17131F',
  muted: '#6C6876',
  faint: '#A39EAE',
  line: '#E6E2EF',
  ghostBorder: '#C9C2DB',
  accent: '#4B2DB8',
  accentText: '#2D1B72',
  accentSoft: '#F1EEFF',
  primaryText: '#FFFFFF',
  mineText: '#20283A',
  theirs: '#F3F6FA',
  secure: '#2E8B6C',
  secureSoft: '#EAF7F0',
  danger: '#AA1F3B',
  onDanger: '#FFFFFF',
  dangerSoft: '#FFF0F2',
  focus: '#8E75E8',
  white: '#FFFFFF',
  backdrop: 'rgba(21, 34, 56, 0.24)',
} as const;

/** A barely-there pastel wash for message surfaces; no dark or saturated gradient treatment. */
export const mineGradient = {
  colors: ['#FFF1F6', '#F0FAF5', '#F1F6FF'] as const,
  locations: [0, 0.52, 1] as const,
  angle: 135,
};

export const radii = { lg: 16, md: 12, sm: 8, pill: 999, sheet: 22, bubble: 19 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 26, gutter: 16 } as const;

export const fonts = {
  ui: 'Questrial_400Regular',
  mono: 'GeistMono_400Regular',
  monoMedium: 'GeistMono_500Medium',
} as const;

/** Passed to expo-font's useFonts in the root layout. */
export const fontAssets = {
  Questrial_400Regular,
  GeistMono_400Regular,
  GeistMono_500Medium,
};

/** Type scale (points). Matches chat.css: body 15/16, meta 13, label 12.5, h1 ~34, h2 20. */
export const type = {
  display: { fontSize: 34, lineHeight: 40, letterSpacing: -0.6 },
  h1: { fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  h2: { fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  title: { fontSize: 17, lineHeight: 22 },
  body: { fontSize: 16, lineHeight: 22 },
  sub: { fontSize: 15, lineHeight: 21 },
  meta: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 12.5, lineHeight: 16, letterSpacing: 0.8 },
  mono: { fontSize: 14, lineHeight: 18, letterSpacing: 0.4 },
} as const;

/** Dynamic type: text scales with the OS setting, capped so layouts stay usable. */
export const maxFontSizeMultiplier = 1.6;

/** Minimum touch target (points) for every interactive element. */
export const touchTarget = 44;
/** Minimum list row height. */
export const rowHeight = 56;

export const theme = { colors, mineGradient, radii, spacing, fonts, type, maxFontSizeMultiplier, touchTarget, rowHeight };
export type Theme = typeof theme;
