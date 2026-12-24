/** Relative luminance, 0 (black) to 1 (white). Unreadable values count as black. */
function luminance(hex: string): number {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? [...clean].map((c) => c + c).join("") : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return 0;
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const DARK_INK = "#17201b";

/** Whichever of white and near-black is easier to read on `hex`. */
export function inkOn(hex: string): string {
  const l = luminance(hex);
  return 1.05 / (l + 0.05) >= (l + 0.05) / (luminance(DARK_INK) + 0.05) ? "#ffffff" : DARK_INK;
}

/** The club's colour for large areas. White clubs use their second colour, so the area still shows. */
export function clubColors(colors?: { primary: string; secondary: string }): { bg: string; ink: string } {
  const primary = colors?.primary ?? DARK_INK;
  const secondary = colors?.secondary ?? DARK_INK;
  const bg = luminance(primary) > 0.8 ? (luminance(secondary) > 0.8 ? DARK_INK : secondary) : primary;
  return { bg, ink: inkOn(bg) };
}

/** A club colour for bars and small marks: tinted towards the text colour, so black or white clubs never vanish on a panel. */
export function chartColor(hex: string): string {
  return `color-mix(in srgb, ${hex} 72%, var(--foreground))`;
}
