/**
 * A person of the story laid on the board with a picture that is there and OpenFilm's own template for a character (who they are, a
 * portrait, front, side and back): the same face to draw every scene with. Nothing is drawn and nothing costs anything until a person
 * presses it there.
 */
import { by, tongue } from './tongue.ts';
/** Everybody of the stories among OpenFilm's subjects (plugins/story/subjects.mjs): their page and the @ of a picture read one list. */
const STORY = 'story.';
export const ofStory = (id: string) => id.startsWith(STORY);
export async function withStories<T extends { name: string }>(theirs: T[]): Promise<T[]> {
  const project = /\/projects\/([^/?]+)/.exec(location.pathname)?.[1] ?? '';
  const said = await fetch(`/api/plugins/story/subjects?project=${project}&language=${tongue()}`)
    .then((res) => res.json())
    .catch(() => null);
  return [...((said?.subjects ?? []) as T[]), ...theirs];
}
export async function fromStory<T>(project: string, id: string): Promise<T> {
  const res = await fetch(`/api/plugins/story/projects/${encodeURIComponent(project)}/subject`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  const said = await res.json();
  if (said.refused) throw new Error(said.refused.message);
  return said;
}
interface Doc {
  nodes: any[];
  edges: any[];
}
export function characterOf(template: Doc | undefined, name: string, path: string, wide: boolean): Doc | null {
  if (!template) return null;
  const [group, who, look] = ['g', 'who', 'look'].map((id) => template.nodes.find((one) => one.id === id));
  if (!group || !who || !look) return null;
  const w = Math.round(who.h * (wide ? 16 / 9 : 9 / 16));
  const room = w + 60; // the picture stands before the words, as high as they are
  return {
    nodes: [
      ...template.nodes.map((one) =>
        one.id === 'g'
          ? { ...one, group: name, w: one.w + room }
          : one.id === 'who'
          ? {
              ...one,
              x: one.x + room,
              text: by({
                zh: `${name}：和这张图里是同一个人。脸、头发、年纪、衣服都一样。`,
                en: `${name}: the same person as in this picture. The same face, hair, age and clothes.`,
                ja: `${name}：この画像と同じ人。顔、髪、年齢、服もすべて同じ。`,
                ko: `${name}: 이 그림과 같은 사람. 얼굴, 머리, 나이, 옷이 모두 같음.`,
                es: `${name}: la misma persona que en esta imagen. La misma cara, pelo, edad y ropa.`,
              }),
            }
          : { ...one, x: one.x + room },
      ),
      {
        id: 'seen',
        x: who.x,
        y: who.y,
        w,
        path,
        title: by({ zh: `现在的${name}`, en: `${name} now`, ja: `いまの${name}`, ko: `지금의 ${name}`, es: `${name} ahora` }),
        parent: group.id,
      },
    ],
    edges: [...template.edges, { id: 'e0', from: 'seen', to: look.id, order: 1 }],
  };
}
