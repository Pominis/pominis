import type { CSSProperties } from "react";

const AREA = /#area=([\d.]+),([\d.]+),([\d.]+)$/;

/** The address of a part of a picture. A package has a file for each part; in the Studio the part is only told, so that one file serves them all. */
export function withArea(url: string, area?: readonly number[]): string {
  return area ? `${url}#area=${area.join(",")}` : url;
}

/** Shows only the part the address names (Chromium does; elsewhere the whole picture stands there). */
export function partOf(url: string): CSSProperties | undefined {
  const [left, top, width] =
    AREA.exec(url)
      ?.slice(1)
      .map((share) => Number(share) * 100) ?? [];
  const share = (value: number) => `${Math.round(value * 100) / 100}%`;
  return width
    ? ({ objectViewBox: `inset(${share(top)} ${share(100 - left - width)} ${share(100 - top - width)} ${share(left)})` } as CSSProperties)
    : undefined;
}
