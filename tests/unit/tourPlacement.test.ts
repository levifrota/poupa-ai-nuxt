import { describe, it, expect } from "vitest";
import { placeCard, scrollDeltaToReveal, type Rect } from "~/lib/tourPlacement";

const rect = (left: number, top: number, width: number, height: number): Rect => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe("placeCard", () => {
  const card = { width: 384, height: 300 };
  const viewport = { width: 1280, height: 800 };

  it("uses the preferred side when it fits", () => {
    const target = rect(100, 300, 120, 40);
    const position = placeCard(target, card, viewport, "right");
    expect(position.left).toBe(target.right + 16);
  });

  it("falls back to the opposite side when the preferred one overflows", () => {
    const target = rect(1100, 300, 120, 40);
    const position = placeCard(target, card, viewport, "right");
    expect(position.left + card.width).toBeLessThanOrEqual(target.left - 16);
  });

  it("never covers the target and stays inside the viewport at tablet width", () => {
    const tablet = { width: 768, height: 600 };
    const target = rect(40, 40, 200, 60);
    for (const side of ["top", "bottom", "left", "right"] as const) {
      const position = placeCard(target, card, tablet, side);
      const placed = rect(position.left, position.top, card.width, card.height);
      expect(overlaps(placed, target)).toBe(false);
      expect(placed.left).toBeGreaterThanOrEqual(0);
      expect(placed.right).toBeLessThanOrEqual(tablet.width);
      expect(placed.top).toBeGreaterThanOrEqual(0);
      expect(placed.bottom).toBeLessThanOrEqual(tablet.height);
    }
  });

  it("centers the card when nothing fits (huge target)", () => {
    const position = placeCard(rect(0, 0, 1280, 800), card, viewport, "bottom");
    expect(position).toEqual({ top: 250, left: 448 });
  });
});

describe("scrollDeltaToReveal", () => {
  it("returns 0 when the element is already visible", () => {
    expect(scrollDeltaToReveal(rect(0, 100, 50, 50), 0, 500)).toBe(0);
  });

  it("scrolls down for elements below the visible band", () => {
    expect(scrollDeltaToReveal(rect(0, 600, 50, 50), 0, 500)).toBe(166);
  });

  it("scrolls up for elements above the band", () => {
    expect(scrollDeltaToReveal(rect(0, -200, 50, 50), 0, 500)).toBe(-216);
  });

  it("aligns the top edge when the element is taller than the band", () => {
    expect(scrollDeltaToReveal(rect(0, 300, 50, 900), 0, 500)).toBe(284);
  });
});
