/** Small parts of OpenFilm's page with the names our page calls them by. */
import type { ButtonHTMLAttributes } from "react";
import { Tooltip } from "openfilm/studio/ui";

/** A button that is only a sign: its name shows when one points at it. */
export function TooltipButton({
  label,
  tooltipSide,
  ...button
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tooltipSide?: "top" | "bottom" }) {
  return (
    <Tooltip label={label} side={tooltipSide}>
      <button aria-label={label} {...button} />
    </Tooltip>
  );
}
