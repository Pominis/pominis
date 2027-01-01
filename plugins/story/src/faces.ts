/** What a person brings to a story that is open: a script, and their own picture for somebody of the story, wherever it is let go: also before anybody has said how the story looks (../hand.mjs). */
import { project as filmProject } from "openfilm/studio";
import { api } from "./host.ts";
import { useProgress } from "./outline.tsx";
import { sayInChat } from "./turns.ts";
import { activeLocale, tNow } from "./i18n.ts";

const NONE: Record<string, string> = {};
export const useBrought = (id: string | null): Record<string, string> => useProgress(id ?? "")?.brought ?? NONE;
/** `given`: a file from this computer, or the path of a picture that is in the project. `described`: they stand in looks.json. */
export async function ownFace(id: string, name: string, given: File | string, described: boolean): Promise<void> {
  const path = typeof given === "string" ? given : (await filmProject(id).importFiles([given], { into: "assets/images" }))[0];
  if (!path) throw new Error(typeof given === "string" ? given : given.name);
  if (described) {
    const said = await fetch(`/api/pominis/making/${encodeURIComponent(id)}/face`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, path }),
    });
    if (!said.ok) throw new Error((await said.json().catch(() => null))?.error ?? String(said.status));
    dispatchEvent(new Event("pominis:making"));
    return;
  }
  const said = (await api(id).post(`projects/${encodeURIComponent(id)}/story/face`, { name, path })) as { refused?: { message: string } };
  if (said?.refused) throw new Error(said.refused.message);
  dispatchEvent(new Event("pominis:progress"));
}
/** A script let go on a board without a story (../script.mjs): kept whole in the project, and the assistant is told of it at once. */
export async function bringScript(id: string, file: File): Promise<void> {
  const res = await fetch(
    `/api/plugins/story/projects/${encodeURIComponent(id)}/story/script?name=${encodeURIComponent(file.name)}&lang=${activeLocale()}`,
    { method: "POST", headers: { "content-type": "application/octet-stream" }, body: file },
  );
  const said = await res.json().catch(() => ({}));
  if (!said.say) throw new Error(said.refused ? tNow("story.script.wrong") : String(res.status));
  void sayInChat(said.say);
}
