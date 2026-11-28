/**
 * Lázaro design tokens. THE single source of truth for every visual constant: no hex, spacing,
 * radius, size or font size is written anywhere else (ESLint enforces the colours).
 *
 * Identity: "night bench". A robot that teaches itself to stand is a lab instrument, so the app
 * reads like one: deep graphite grounds, IBM Plex for type (Mono for every number on the wire),
 * the twin drawn as a pale technical drawing, and two signals only —
 *   - periwinkle `accent` for what the PERSON does (buttons, selections);
 *   - sea-glass `live` for what the ROBOT says (twin, chart, live numbers).
 * Green / amber / coral are reserved for status. Dark first; the light scheme is drafting paper.
 *
 * Shape rule: panels 16, controls 12, chips pill. Motion is short and damped, never bouncy.
 */

export const palette = {
  // Graphite grounds (dark scheme)
  void: '#06080A',
  graphite: '#0A0D10',
  slab: '#11161B',
  slab2: '#171E25',
  slab3: '#1E2730',
  seam: '#232C35',
  seam2: '#34414C',
  frost: '#E6ECEF',
  frost2: '#A2AFB8',
  frost3: '#7F8C96',

  // Drafting paper (light scheme)
  paper: '#FFFFFF',
  paper2: '#F6F8F9',
  vellum: '#EDF1F3',
  vellum2: '#E1E7EB',
  rule: '#D5DCE1',
  rule2: '#BDC6CD',
  ink: '#0E1418',
  ink2: '#43515B',
  ink3: '#66737D',

  // Periwinkle: the person's actions
  peri: '#A3B4FF',
  periDeep: '#3245C4',
  periNightSoft: '#1A2142',
  periSoft: '#E4E9FF',
  periInkNight: '#CCD6FF',
  periInk: '#1D2A8A',
  periOn: '#0B1235',

  // Sea glass: the robot's voice (twin, chart, live numbers)
  glass: '#5FE3C4',
  glassDeep: '#00705E',
  glassNightSoft: '#0E2924',
  glassSoft: '#DCF3EE',

  // Status
  good: '#23733A',
  goodNight: '#8EE29A',
  goodSoft: '#E2F3E5',
  goodNightSoft: '#132817',
  warn: '#8A4A00',
  warnNight: '#FFB45E',
  warnSoft: '#FBEBD7',
  warnNightSoft: '#33220D',
  bad: '#B3261E',
  badNight: '#FF8277',
  badSoft: '#FCE4E1',
  badNightSoft: '#3A1714',
  stop: '#C8343A',
  stopPressed: '#9F2429',
  white: '#FFFFFF',
  black: '#000000',
} as const;

export type Scheme = 'dark' | 'light';

function makeColors(scheme: Scheme) {
  const shared = {
    stop: palette.stop,
    stopPressed: palette.stopPressed,
    stopInk: palette.white,
    transparent: 'transparent',
  } as const;
  if (scheme === 'light') {
    return {
      ...shared,
      bg: palette.vellum,
      surface: palette.paper,
      surfaceAlt: palette.paper2,
      surfacePressed: palette.vellum2,
      border: palette.rule,
      borderStrong: palette.rule2,
      text: palette.ink,
      textMuted: palette.ink2,
      textFaint: palette.ink3,
      textInverse: palette.paper,
      accent: palette.periDeep,
      accentSoft: palette.periSoft,
      accentInk: palette.white,
      accentText: palette.periInk,
      live: palette.glassDeep,
      liveSoft: palette.glassSoft,
      good: palette.good,
      goodSoft: palette.goodSoft,
      warn: palette.warn,
      warnSoft: palette.warnSoft,
      bad: palette.bad,
      badSoft: palette.badSoft,
      scrim: 'rgba(14, 20, 24, 0.40)',
      hairline: 'rgba(14, 20, 24, 0.08)',
      // The twin: a technical drawing.
      twinBody: palette.ink2,
      twinBodyFill: palette.paper2,
      twinArm: palette.periDeep,
      twinArmFill: palette.periSoft,
      twinJoint: palette.glassDeep,
      twinGround: palette.rule2,
      twinGrid: palette.vellum2,
    } as const;
  }
  return {
    ...shared,
    bg: palette.graphite,
    surface: palette.slab,
    surfaceAlt: palette.slab2,
    surfacePressed: palette.slab3,
    border: palette.seam,
    borderStrong: palette.seam2,
    text: palette.frost,
    textMuted: palette.frost2,
    textFaint: palette.frost3,
    textInverse: palette.graphite,
    accent: palette.peri,
    accentSoft: palette.periNightSoft,
    accentInk: palette.periOn,
    accentText: palette.periInkNight,
    live: palette.glass,
    liveSoft: palette.glassNightSoft,
    good: palette.goodNight,
    goodSoft: palette.goodNightSoft,
    warn: palette.warnNight,
    warnSoft: palette.warnNightSoft,
    bad: palette.badNight,
    badSoft: palette.badNightSoft,
    scrim: 'rgba(6, 8, 10, 0.70)',
    hairline: 'rgba(230, 236, 239, 0.06)',
    twinBody: palette.frost2,
    twinBodyFill: palette.slab2,
    twinArm: palette.peri,
    twinArmFill: palette.periNightSoft,
    twinJoint: palette.glass,
    twinGround: palette.seam2,
    twinGrid: palette.slab2,
  } as const;
}

export const spacing = { none: 0, xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export type SpacingToken = keyof typeof spacing;

export const radii = { chip: 6, control: 12, panel: 16, pill: 999 } as const;

export const sizes = {
  iconSm: 14,
  icon: 18,
  iconLg: 22,
  iconXl: 30,
  tap: 44,
  tapLg: 54,
  line: 1,
  lineStrong: 1.5,
  dot: 8,
  thumb: 24,
  track: 4,
  toggleW: 46,
  toggleH: 28,
  toggleKnob: 22,
  stepper: 40,
  /** Twin drawing: line widths in px, joint radius in mm. */
  twinStroke: 1.5,
  twinJointMm: 3.2,
  chartHeight: 96,
  chartStroke: 1.75,
  wideBreakpoint: 720,
  contentMax: 1040,
  formMax: 520,
} as const;

/** Registered by `useAppFonts()` in `src/ui/fonts.ts`. */
export const fonts = {
  display: 'IBMPlexSans_600SemiBold',
  displayBold: 'IBMPlexSans_700Bold',
  body: 'IBMPlexSans_500Medium',
  bodyRegular: 'IBMPlexSans_400Regular',
  mono: 'IBMPlexMono_500Medium',
  monoRegular: 'IBMPlexMono_400Regular',
} as const;

export const typography = {
  hero: { fontFamily: fonts.displayBold, fontSize: 32, lineHeight: 36, letterSpacing: -0.8 },
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  heading: { fontFamily: fonts.display, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.bodyRegular, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  bodyStrong: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  bodySmall: { fontFamily: fonts.bodyRegular, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  label: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16, letterSpacing: 0.1 },
  eyebrow: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 14, letterSpacing: 1.4 },
  numeral: { fontFamily: fonts.mono, fontSize: 20, lineHeight: 24, letterSpacing: -0.3 },
  stopwatch: { fontFamily: fonts.mono, fontSize: 44, lineHeight: 50, letterSpacing: -1.5 },
  mono: { fontFamily: fonts.monoRegular, fontSize: 12, lineHeight: 16, letterSpacing: 0 },
  button: { fontFamily: fonts.display, fontSize: 16, lineHeight: 20, letterSpacing: 0 },
  input: { fontFamily: fonts.monoRegular, fontSize: 16, lineHeight: 20, letterSpacing: 0 },
} as const;

function makeShadows(scheme: Scheme) {
  return {
    float: {
      shadowColor: palette.black,
      shadowOpacity: scheme === 'light' ? 0.14 : 0.6,
      shadowRadius: 22,
      shadowOffset: { width: 0, height: 10 },
      elevation: 8,
    },
  } as const;
}

export const motion = {
  fast: 110,
  base: 200,
  slow: 380,
  pulseMs: 800,
  toastMs: 3600,
  pressScale: 0.97,
  /** UI refresh for the live twin: state arrives at 20 Hz; drawing every frame is wasted. */
  liveFrameMs: 50,
} as const;

/** Opacity steps, so "greyed" means the same thing everywhere. */
export const opacity = { disabled: 0.4, stale: 0.45, pulse: 0.55 } as const;

export function makeTheme(scheme: Scheme) {
  return {
    scheme,
    colors: makeColors(scheme),
    palette,
    spacing,
    radii,
    sizes,
    fonts,
    typography,
    shadows: makeShadows(scheme),
    motion,
    opacity,
  } as const;
}

export type Theme = ReturnType<typeof makeTheme>;
export type ColorToken = keyof Theme['colors'];
export const darkTheme = makeTheme('dark');
export const lightTheme = makeTheme('light');
