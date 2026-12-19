import type { CSSProperties } from 'react';

/**
 * Colours for the site sections chosen in the admin (Settings → section colours). Stored as site.color_*
 * settings and applied with CSS variables on <body>; every component falls back to its original colour
 * when a setting is empty, so saving does not change the look by itself.
 */
export type SectionColors = {
  pageBg: string;
  pageFg: string;
  sectionBg: string | null;
  sectionFg: string | null;
  cardBg: string;
  cardFg: string;
  dockBg: string;
  dockFg: string;
  dockActive: string;
  timerBg: string | null;
  timerFg: string | null;
  footerBg: string;
  footerFg: string;
};

const hex = (v: string | null | undefined, fallback: string) =>
  v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
const optHex = (v: string | null | undefined) =>
  v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : null;

export function parseSectionColors(settings: Record<string, string | null> | null | undefined): SectionColors {
  const s = settings ?? {};
  return {
    pageBg: hex(s['site.color_page_bg'], '#fefdfb'),
    pageFg: hex(s['site.color_page_fg'], '#2f2d28'),
    sectionBg: optHex(s['site.color_section_bg']),
    sectionFg: optHex(s['site.color_section_fg']),
    cardBg: hex(s['site.color_card_bg'], '#ffffff'),
    cardFg: hex(s['site.color_card_fg'], '#2f2d28'),
    dockBg: hex(s['site.color_dock_bg'], '#ffffff'),
    dockFg: hex(s['site.color_dock_fg'], '#78736a'),
    dockActive: hex(s['site.color_dock_active'], '#208a39'),
    timerBg: optHex(s['site.color_timer_bg']),
    timerFg: optHex(s['site.color_timer_fg']),
    footerBg: hex(s['site.color_footer_bg'], '#f1efea'),
    footerFg: hex(s['site.color_footer_fg'], '#5c584f'),
  };
}

/** CSS variables read by the components and globals.css. */
export function sectionVars(c: SectionColors): CSSProperties {
  const vars: Record<string, string> = {
    '--site-bg': c.pageBg,
    '--site-fg': c.pageFg,
    '--card-bg': c.cardBg,
    '--card-fg': c.cardFg,
    '--dock-bg': c.dockBg,
    '--dock-fg': c.dockFg,
    '--dock-active': c.dockActive,
    '--footer-bg': c.footerBg,
    '--footer-fg': c.footerFg,
  };
  if (c.timerBg) vars['--timer-bg'] = c.timerBg;
  if (c.timerFg) vars['--timer-fg'] = c.timerFg;
  return vars as CSSProperties;
}
