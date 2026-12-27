import type { CSSProperties } from 'react';

/**
 * Slider size and spacing from the admin (Settings → Slider). Stored as site.slider_* settings and applied with
 * CSS variables on the hero slider (see the .hero-* rules in globals.css). Empty settings keep the built-in look:
 * full width on desktop with a height of 220..400 px, the peeking card on phones.
 */

export type SliderStyle = {
  height: number; // px, desktop slide height; 0 = automatic (clamp 220..400 px)
  heightMobile: number; // px, phone slide height; 0 = automatic (16:9)
  maxWidth: number; // px, desktop max width; 0 = full screen width
  sideGap: number; // px, space at the left and right edge on desktop
  radius: number | null; // px, slide corner radius; null = built-in (16 px on phone, 0 on desktop)
  marginTop: number; // px
  marginBottom: number; // px
  contentPadding: number | null; // px, space between the text and the slide edge; null = built-in (16 / 32 px)
};

const num = (v: string | null | undefined, fallback: number, min: number, max: number) => {
  const n = Number(v);
  return v != null && v !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const optNum = (v: string | null | undefined, min: number, max: number): number | null => {
  const n = Number(v);
  return v != null && v !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};

export function parseSliderStyle(settings: Record<string, string | null> | null | undefined): SliderStyle {
  const s = settings ?? {};
  return {
    height: num(s['site.slider_height'], 0, 0, 900),
    heightMobile: num(s['site.slider_height_mobile'], 0, 0, 600),
    maxWidth: num(s['site.slider_max_width'], 0, 0, 2400),
    sideGap: num(s['site.slider_side_gap'], 0, 0, 200),
    radius: optNum(s['site.slider_radius'], 0, 64),
    marginTop: num(s['site.slider_margin_top'], 0, 0, 160),
    marginBottom: num(s['site.slider_margin_bottom'], 0, 0, 160),
    contentPadding: optNum(s['site.slider_content_padding'], 0, 100),
  };
}

/** CSS variables read by the .hero-full / .hero-slide rules in globals.css. Absent vars keep the defaults. */
export function sliderVars(s: SliderStyle): CSSProperties {
  const vars: Record<string, string> = {};
  if (s.height > 0) vars['--hero-h'] = `${s.height}px`;
  if (s.heightMobile > 0) vars['--hero-h-m'] = `${s.heightMobile}px`;
  if (s.maxWidth > 0) vars['--hero-maxw'] = `${s.maxWidth}px`;
  if (s.sideGap > 0) vars['--hero-side'] = `${s.sideGap}px`;
  if (s.radius != null) {
    vars['--hero-radius'] = `${s.radius}px`;
    vars['--hero-radius-m'] = `${s.radius}px`;
  }
  if (s.marginTop > 0) vars['--hero-mt'] = `${s.marginTop}px`;
  if (s.marginBottom > 0) vars['--hero-mb'] = `${s.marginBottom}px`;
  if (s.contentPadding != null) vars['--hero-pad'] = `${s.contentPadding}px`;
  return vars as CSSProperties;
}
