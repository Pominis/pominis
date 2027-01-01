import { useState } from "react";
import { openServices, useT } from "./host.ts";
import { spokenFor, waitingFor, withReserve, type SceneRest as Price } from "./model/make.ts";
import type { LineRow } from "./model/media.ts";
import { usePriceWords } from "./SceneRest.tsx";
import { speakLine } from "./storyClient.ts";
import type { MakeState } from "./useMake.ts";

const ABOUT = {
  f: "story.speak.f",
  m: "story.speak.m",
  young: "story.speak.young",
  middle: "story.speak.middle",
  old: "story.speak.old",
} as const;

/**
 * One line said again: which voice, and the button with its price (a service that has published none is called so). The old voice is
 * heard until the new one is there. Whoever says it keeps the voice that was chosen for them last.
 */
export function SpeakLine({ id, row, make, readOnly }: { id: string; row: LineRow; make: MakeState; readOnly: boolean }) {
  const t = useT();
  const words = usePriceWords();
  const { making } = make;
  const [picked, setPicked] = useState("");
  if (readOnly || !making || !row.whole) return null;
  const service = making.services.voice.find((entry) => entry.id === making.choice.voice);
  if (!service)
    return (
      <p className="ps-hint">
        {t("story.speak.lacks")}{" "}
        <button type="button" className="ps-text-button" onClick={openServices}>
          {t("story.redraw.connect")}
        </button>
      </p>
    );
  const entry = waitingFor(making.lines, id, row.whole)?.[1];
  if (entry?.state === "making")
    return (
      <p className="ps-hint ps-move" role="status" data-testid="line-speak-now">
        <span className="ps-spinner" aria-hidden="true" /> {t("story.speak.making")}
      </p>
    );
  const voice = picked || (making.said?.[row.name] ?? "");
  const about = (what: string) =>
    what
      .split(" · ")
      .flatMap((one) => (one in ABOUT ? [t(ABOUT[one as keyof typeof ABOUT])] : []))
      .join("，");
  const each = service.own ? 0 : spokenFor(service, row.words);
  const price = (amount: number | null) =>
    words({
      free: amount === 0,
      amount: amount && withReserve(amount, service.price?.currency),
      currency: service.price?.currency ?? "USD",
    } as Price);
  const go = (with_: string) => with_ && void make.run(async (project) => (await speakLine(project, id, row.line, with_)).state);
  return (
    <div className="ps-pop-ask" data-testid="line-speak">
      {entry?.open && (
        <p className="ps-hint is-warning" role="alert">
          {entry.failed ? `${t("story.speak.failed")} ${entry.said ?? ""} ` : `${t("story.speak.waits")} `}
          <button type="button" className="ps-text-button" disabled={make.busy} onClick={() => go(voice)}>
            {t("story.redraw.retry", { price: price(entry.open.amount) })}
          </button>
        </p>
      )}
      <div>
        <select
          className="ps-input"
          value={voice}
          aria-label={t("story.speak.voice")}
          data-testid="line-speak-voice"
          onChange={(event) => setPicked(event.target.value)}
        >
          {!voice && <option value="">{t("story.speak.pick")}</option>}
          {(["f", "m", ""] as const).map((sex) => {
            const some = making.voices.filter((one) => (/^[fm]/i.exec(one.gender ?? "")?.[0].toLowerCase() ?? "") === sex);
            const rows = some.map((one) => (
              <option key={one.id} value={one.id}>
                {[about(one.about), one.name].filter(Boolean).join(" · ")}
              </option>
            ));
            return sex && rows.length ? (
              <optgroup key={sex} label={t(ABOUT[sex])}>
                {rows}
              </optgroup>
            ) : (
              rows
            );
          })}
        </select>
        <button
          type="button"
          className="ps-small-button is-filled"
          disabled={make.busy || !voice}
          data-testid="line-speak-go"
          onClick={() => go(voice)}
        >
          {t("story.speak.go", { price: price(each) })}
        </button>
      </div>
      <p className="ps-hint">{t("story.speak.hint", { name: service.name })}</p>
      {make.error && (
        <p className="ps-hint is-warning" role="alert">
          {make.error}
        </p>
      )}
    </div>
  );
}
