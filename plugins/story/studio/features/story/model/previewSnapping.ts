/**
 * Lines a dragged option snaps to: the middle, a margin at the sides, the safe bands of a phone, and the edges and middles of the
 * other options. All numbers are shares of the picture.
 *
 * From OpenFMV (https://github.com/Comedian1926/OpenFMV), app/_core/rules/previewSnapping.ts, shortened: without resizing, and with
 * our own bands. MIT License, Copyright (c) 2026 OpenFMV contributors; the text of the licence: LICENSES/MIT.txt. Another project than the
 * OpenFMV the rules began with (pominis/NOTICE.md).
 */
import { SAFE_BOTTOM, SAFE_TOP } from "../player/layout.ts";

export interface OverlayRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PreviewSnapLineOrientation = "vertical" | "horizontal";

export interface PreviewSnapLine {
  orientation: PreviewSnapLineOrientation;
  position: number;
}

export interface PreviewSnapTarget {
  orientation: PreviewSnapLineOrientation;
  position: number;
}

export interface OverlaySnapResult {
  rect: OverlayRect;
  lines: PreviewSnapLine[];
}

const DEFAULT_PREVIEW_SNAP_THRESHOLD = 0.015;
const DEFAULT_PREVIEW_SNAP_TARGETS: PreviewSnapTarget[] = [
  { orientation: "vertical", position: 0 },
  { orientation: "vertical", position: 0.07 },
  { orientation: "vertical", position: 0.5 },
  { orientation: "vertical", position: 0.93 },
  { orientation: "vertical", position: 1 },
  { orientation: "horizontal", position: 0 },
  { orientation: "horizontal", position: SAFE_TOP },
  { orientation: "horizontal", position: 0.5 },
  { orientation: "horizontal", position: 1 - SAFE_BOTTOM },
  { orientation: "horizontal", position: 1 },
];

const clampRect = (rect: OverlayRect): OverlayRect => {
  const width = Math.max(0.04, Math.min(1, Number(rect.width) || 0.2));
  const height = Math.max(0.04, Math.min(1, Number(rect.height) || 0.12));
  return {
    x: Math.max(0, Math.min(1 - width, Number(rect.x) || 0)),
    y: Math.max(0, Math.min(1 - height, Number(rect.y) || 0)),
    width,
    height,
  };
};

const uniqueTargets = (targets: PreviewSnapTarget[]) => {
  const seen = new Set<string>();
  const result: PreviewSnapTarget[] = [];

  for (const target of targets) {
    const normalizedTarget = {
      ...target,
      position: Number(target.position.toFixed(3)),
    };
    const key = `${normalizedTarget.orientation}:${normalizedTarget.position.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalizedTarget);
  }

  return result;
};

const getBestSnap = (values: number[], targets: PreviewSnapTarget[], orientation: PreviewSnapLineOrientation, threshold: number) => {
  let best: { delta: number; position: number; distance: number } | null = null;

  for (const value of values) {
    for (const target of targets) {
      if (target.orientation !== orientation) continue;
      const delta = target.position - value;
      const distance = Math.abs(delta);
      if (distance > threshold) continue;
      if (!best || distance < best.distance) best = { delta, position: target.position, distance };
    }
  }

  return best;
};

export const buildPreviewSnapTargets = (rects: OverlayRect[] = []): PreviewSnapTarget[] => {
  const rectTargets = rects.flatMap((rect) => {
    const safeRect = clampRect(rect);
    return [
      { orientation: "vertical" as const, position: safeRect.x },
      { orientation: "vertical" as const, position: safeRect.x + safeRect.width / 2 },
      { orientation: "vertical" as const, position: safeRect.x + safeRect.width },
      { orientation: "horizontal" as const, position: safeRect.y },
      { orientation: "horizontal" as const, position: safeRect.y + safeRect.height / 2 },
      { orientation: "horizontal" as const, position: safeRect.y + safeRect.height },
    ];
  });

  return uniqueTargets([...DEFAULT_PREVIEW_SNAP_TARGETS, ...rectTargets]);
};

export const snapOverlayRect = ({
  rect,
  targets = buildPreviewSnapTargets(),
  threshold = DEFAULT_PREVIEW_SNAP_THRESHOLD,
}: {
  rect: OverlayRect;
  targets?: PreviewSnapTarget[];
  threshold?: number;
}): OverlaySnapResult => {
  const lines: PreviewSnapLine[] = [];
  let nextRect = clampRect(rect);

  const verticalValues = [nextRect.x, nextRect.x + nextRect.width / 2, nextRect.x + nextRect.width];
  const verticalSnap = getBestSnap(verticalValues, targets, "vertical", threshold);
  if (verticalSnap) {
    nextRect = clampRect({ ...nextRect, x: nextRect.x + verticalSnap.delta });
    lines.push({ orientation: "vertical", position: verticalSnap.position });
  }

  const horizontalValues = [nextRect.y, nextRect.y + nextRect.height / 2, nextRect.y + nextRect.height];
  const horizontalSnap = getBestSnap(horizontalValues, targets, "horizontal", threshold);
  if (horizontalSnap) {
    nextRect = clampRect({ ...nextRect, y: nextRect.y + horizontalSnap.delta });
    lines.push({ orientation: "horizontal", position: horizontalSnap.position });
  }

  return { rect: nextRect, lines };
};
