/**
 * Demo-only plate illustration. It is an obviously synthetic drawing, labelled "Demo" in the UI,
 * so fixture results never look like a real analysis of a user's photo.
 */
export const ILLUSTRATION_WIDTH = 1200;
export const ILLUSTRATION_HEIGHT = 900;

export const SHAPES = {
  chicken: { cx: 300, cy: 430, rx: 170, ry: 110, fill: "#b8733a" },
  rice: { cx: 680, cy: 500, rx: 210, ry: 170, fill: "#f3ead2" },
  dal: { cx: 980, cy: 330, rx: 130, ry: 110, fill: "#e0a526" },
  satay: { cx: 560, cy: 230, rx: 120, ry: 80, fill: "#8a5a2b" },
} as const;

export type ShapeName = keyof typeof SHAPES;

/** Polygon points normalised 0..1 against the illustration, matching the drawn shape. */
export function ellipsePolygon(
  shape: ShapeName,
  segments = 16,
): [number, number][] {
  const { cx, cy, rx, ry } = SHAPES[shape];
  const points: [number, number][] = [];
  for (let i = 0; i < segments; i += 1) {
    const angle = (2 * Math.PI * i) / segments;
    points.push([
      round((cx + rx * Math.cos(angle)) / ILLUSTRATION_WIDTH),
      round((cy + ry * Math.sin(angle)) / ILLUSTRATION_HEIGHT),
    ]);
  }
  return points;
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function illustrationDataUrl(): string {
  const shapes = (Object.keys(SHAPES) as ShapeName[])
    .map((name) => {
      const s = SHAPES[name];
      return `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" fill="${s.fill}"/>`;
    })
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ILLUSTRATION_WIDTH}" height="${ILLUSTRATION_HEIGHT}" viewBox="0 0 ${ILLUSTRATION_WIDTH} ${ILLUSTRATION_HEIGHT}">
<rect width="100%" height="100%" fill="#e9e4da"/>
<ellipse cx="600" cy="450" rx="560" ry="400" fill="#fbfaf7"/>
${shapes}
<text x="30" y="870" font-family="sans-serif" font-size="30" fill="#5c5548">DEMO ILLUSTRATION - not your photo</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
