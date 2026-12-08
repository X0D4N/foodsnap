import { describe, expect, it } from "vitest";
import { formatMeasure, roundValue } from "@/lib/format";
import { containFit, mapPoints, pointsToAttribute } from "@/lib/overlay";

describe("formatMeasure", () => {
  it("shows missing values as not available, never as zero", () => {
    expect(formatMeasure({ value: null, interval: null }, "kcal")).toEqual({
      primary: "Not available",
      range: null,
      available: false,
    });
    expect(formatMeasure(undefined, "g").available).toBe(false);
  });

  it("keeps a real zero as zero", () => {
    expect(formatMeasure({ value: 0, interval: null }, "g")).toEqual({
      primary: "0 g",
      range: null,
      available: true,
    });
  });

  it("prints bounds as a range and does not convert them to plus or minus", () => {
    const view = formatMeasure(
      { value: 248, interval: { kind: "bounds", low: 210, high: 290 } },
      "kcal",
    );
    expect(view.primary).toBe("248 kcal");
    expect(view.range).toBe("range 210–290 kcal");
  });

  it("prints a symmetric margin with the plus-minus sign", () => {
    const view = formatMeasure(
      { value: 520, interval: { kind: "symmetric", margin: 70 } },
      "kcal",
    );
    expect(view.primary).toBe("520 kcal");
    expect(view.range).toBe("± 70 kcal");
  });

  it("invents no range when the backend supplied none", () => {
    expect(
      formatMeasure({ value: 120, interval: null }, "kcal").range,
    ).toBeNull();
  });
});

describe("roundValue", () => {
  it("rounds kcal to whole numbers and grams to one decimal below 10", () => {
    expect(roundValue(247.6, "kcal")).toBe("248");
    expect(roundValue(4.84, "g")).toBe("4.8");
    expect(roundValue(51.4, "g")).toBe("51");
  });
});

describe("containFit", () => {
  it("letterboxes a wide image inside a tall box", () => {
    const fit = containFit(1200, 900, 300, 600);
    expect(fit.scale).toBeCloseTo(0.25);
    expect(fit.drawnWidth).toBeCloseTo(300);
    expect(fit.drawnHeight).toBeCloseTo(225);
    expect(fit.offsetX).toBeCloseTo(0);
    expect(fit.offsetY).toBeCloseTo(187.5);
  });

  it("returns an empty fit for zero-sized boxes", () => {
    expect(containFit(100, 100, 0, 50).drawnWidth).toBe(0);
  });
});

describe("mapPoints", () => {
  it("maps normalised corners to the drawn image area, not the whole box", () => {
    const mapped = mapPoints(
      [
        [0, 0],
        [1, 1],
      ],
      1200,
      900,
      300,
      600,
    );
    expect(mapped[0]).toEqual([0, 187.5]);
    expect(mapped[1]).toEqual([300, 412.5]);
  });

  it("clamps points outside the image", () => {
    const [point] = mapPoints([[1.5, -0.2]], 100, 100, 200, 200);
    expect(point).toEqual([200, 0]);
  });

  it("serialises to an SVG points attribute", () => {
    expect(
      pointsToAttribute([
        [1.234, 2.345],
        [3, 4],
      ]),
    ).toBe("1.23,2.35 3,4");
  });
});
