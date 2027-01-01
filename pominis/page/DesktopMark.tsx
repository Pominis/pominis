/** What stands in the place of a button where something needs the desktop app (desktop.ts). */
import { inDesktop } from './desktop.ts';
import { toSite } from './home/Me.tsx';

/** In the place of its button, and the way to that program: its page says how to get it, or leaves an address as long as it is not out. */
export function DesktopMark() {
  return (
    <a
      data-desktop=""
      {...toSite('/download')}
      className="inline-flex h-7 items-center rounded-full bg-[var(--bg-field)] px-2.5 text-[12.5px] whitespace-nowrap text-[var(--text-muted)] no-underline hover:text-[var(--text)]"
    >
      {inDesktop()}
    </a>
  );
}
