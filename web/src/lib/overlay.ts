/**
 * Maps mask points from normalised image coordinates (0..1 over the oriented image) to pixels
 * inside a box that displays the image with object-fit: contain (letterboxed when aspect ratios
 * differ). Pure functions so the transform can be unit tested without a browser.
 */
export interface ContainFit {
  scale: number;
  offsetX: number;
  offsetY: number;
  drawnWidth: number;
  drawnHeight: number;
}

export function containFit(
  imageWidth: number,
  imageHeight: number,
  boxWidth: number,
  boxHeight: number,
): ContainFit {
  if (imageWidth <= 0 || imageHeight <= 0 || boxWidth <= 0 || boxHeight <= 0) {
    return { scale: 0, offsetX: 0, offsetY: 0, drawnWidth: 0, drawnHeight: 0 };
  }
  const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight);
  const drawnWidth = imageWidth * scale;
  const drawnHeight = imageHeight * scale;
  return {
    scale,
    offsetX: (boxWidth - drawnWidth) / 2,
    offsetY: (boxHeight - drawnHeight) / 2,
    drawnWidth,
    drawnHeight,
  };
}

export type Point = [number, number];

/** Normalised points (0..1) to pixel points inside the box. Values outside 0..1 are clamped. */
export function mapPoints(
  points: Point[],
  imageWidth: number,
  imageHeight: number,
  boxWidth: number,
  boxHeight: number,
): Point[] {
  const fit = containFit(imageWidth, imageHeight, boxWidth, boxHeight);
  return points.map(([x, y]) => {
    const nx = Math.min(1, Math.max(0, x));
    const ny = Math.min(1, Math.max(0, y));
    return [
      fit.offsetX + nx * fit.drawnWidth,
      fit.offsetY + ny * fit.drawnHeight,
    ];
  });
}

export function pointsToAttribute(points: Point[]): string {
  return points.map(([x, y]) => `${round(x)},${round(y)}`).join(" ");
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
