"use client";

import { useEffect, useRef, useState } from "react";
import { mapPoints, pointsToAttribute, type Point } from "@/lib/overlay";
import { cn } from "@/lib/cn";

export interface OverlayItem {
  id: string;
  label: number;
  name: string;
  mask: { points: [number, number][] } | null;
}

interface PhotoOverlayProps {
  url: string;
  width: number;
  height: number;
  alt: string;
  items: OverlayItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/**
 * Draws item masks over the photo. Coordinates are normalised to the oriented image and mapped
 * through containFit, so letterboxing is handled. Items are matched by id, never by array index.
 * Selection is also shown by a solid outline and a number, not colour alone. The overlay never
 * blocks controls: only the outlines themselves take pointer events.
 */
export function PhotoOverlay({
  url,
  width,
  height,
  alt,
  items,
  selectedId,
  onSelect,
}: PhotoOverlayProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const measure = () =>
      setBox({ w: element.clientWidth, h: element.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const drawable = items.filter(
    (item) => item.mask && item.mask.points.length >= 3,
  );

  return (
    <div
      ref={boxRef}
      className="relative w-full overflow-hidden rounded-xl border border-line bg-neutral-bg"
      style={{ aspectRatio: `${width} / ${height}` }}
      data-testid="photo-overlay"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={alt}
        className="absolute inset-0 h-full w-full object-contain"
        draggable={false}
      />
      {box.w > 0 && box.h > 0 && drawable.length > 0 ? (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          width={box.w}
          height={box.h}
          viewBox={`0 0 ${box.w} ${box.h}`}
          aria-hidden="true"
        >
          {drawable.map((item) => {
            const points = mapPoints(
              item.mask!.points,
              width,
              height,
              box.w,
              box.h,
            );
            const selected = item.id === selectedId;
            const center = centroid(points);
            return (
              <g key={item.id}>
                <polygon
                  points={pointsToAttribute(points)}
                  data-item-id={item.id}
                  className={cn(
                    "pointer-events-auto cursor-pointer",
                    selected
                      ? "fill-primary/30"
                      : "fill-transparent hover:fill-primary/15",
                  )}
                  stroke={selected ? "#201c17" : "#ffffff"}
                  strokeWidth={selected ? 4 : 2.5}
                  strokeDasharray={selected ? undefined : "6 4"}
                  onClick={() => onSelect(item.id)}
                />
                <g
                  transform={`translate(${center[0]} ${center[1]})`}
                  className="pointer-events-none"
                >
                  <circle
                    r={selected ? 15 : 13}
                    fill={selected ? "#201c17" : "#ffffff"}
                    stroke="#201c17"
                    strokeWidth={1.5}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="14"
                    fontWeight={700}
                    fill={selected ? "#ffffff" : "#201c17"}
                  >
                    {item.label}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      ) : null}
    </div>
  );
}

function centroid(points: Point[]): Point {
  const sum = points.reduce<Point>(
    (acc, [x, y]) => [acc[0] + x, acc[1] + y],
    [0, 0],
  );
  return [sum[0] / points.length, sum[1] / points.length];
}
