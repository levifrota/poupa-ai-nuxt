export interface Rect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export type Side = "top" | "bottom" | "left" | "right";

const OPPOSITE: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };
const CROSS: Record<Side, Side[]> = {
  top: ["left", "right"],
  bottom: ["left", "right"],
  left: ["top", "bottom"],
  right: ["top", "bottom"],
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

function candidate(side: Side, target: Rect, card: Size, viewport: Size, gap: number, margin: number) {
  const centeredLeft = target.left + target.width / 2 - card.width / 2;
  const centeredTop = target.top + target.height / 2 - card.height / 2;
  const maxLeft = viewport.width - card.width - margin;
  const maxTop = viewport.height - card.height - margin;

  switch (side) {
    case "top":
      return { top: target.top - gap - card.height, left: clamp(centeredLeft, margin, maxLeft) };
    case "bottom":
      return { top: target.bottom + gap, left: clamp(centeredLeft, margin, maxLeft) };
    case "left":
      return { top: clamp(centeredTop, margin, maxTop), left: target.left - gap - card.width };
    case "right":
      return { top: clamp(centeredTop, margin, maxTop), left: target.right + gap };
  }
}

function fits(position: { top: number; left: number }, card: Size, viewport: Size, margin: number) {
  return (
    position.top >= margin &&
    position.left >= margin &&
    position.top + card.height <= viewport.height - margin &&
    position.left + card.width <= viewport.width - margin
  );
}

/**
 * Places a card next to a target without covering it. Tries the preferred side, then the
 * opposite and the cross sides; if nothing fits, centers the card inside the viewport.
 */
export function placeCard(
  target: Rect,
  card: Size,
  viewport: Size,
  preferred: Side,
  gap = 16,
  margin = 16
): { top: number; left: number } {
  const order: Side[] = [preferred, OPPOSITE[preferred], ...CROSS[preferred]];

  for (const side of order) {
    const position = candidate(side, target, card, viewport, gap, margin);
    if (fits(position, card, viewport, margin)) return position;
  }

  return {
    top: clamp((viewport.height - card.height) / 2, margin, Math.max(margin, viewport.height - card.height - margin)),
    left: clamp((viewport.width - card.width) / 2, margin, Math.max(margin, viewport.width - card.width - margin)),
  };
}

/**
 * Vertical scroll delta needed to bring `rect` into the visible band [visibleTop, visibleBottom].
 * Positive scrolls down. Returns 0 when it is already visible; aligns the top edge when the
 * element is taller than the band.
 */
export function scrollDeltaToReveal(
  rect: Pick<Rect, "top" | "bottom" | "height">,
  visibleTop: number,
  visibleBottom: number,
  margin = 16
): number {
  const bandHeight = visibleBottom - visibleTop - margin * 2;

  if (rect.height > bandHeight) return rect.top - visibleTop - margin;
  if (rect.top < visibleTop + margin) return rect.top - visibleTop - margin;
  if (rect.bottom > visibleBottom - margin) return rect.bottom - visibleBottom + margin;
  return 0;
}
