/**
 * The way back of what an answer has changed in a story. OpenFilm's line under the answer has its "Undo", and asks first; here that question says in
 * words what goes and what stays (../web/back.mjs reads it from the files), and the board learns that there is something to take back: ⌘Z there
 * (plugins/story, StoryPage.tsx) asks the same question.
 */
import * as React from 'react';
import { by, language, listed } from './tongue.ts';
import { marked } from '../../plugins/story/speak.mjs';

interface Entry {
  assetId: string;
  undoable?: boolean;
  changesUndone?: boolean;
  fileChanges?: { path: string }[];
}
interface Asked {
  kind: 'gone' | 'back' | 'stays';
  why: 'whole' | 'both' | 'mixed' | null;
  outline: boolean;
  cards: { id: string; title: string }[];
  seen: { id: string; title: string }[];
  scenes: number;
  pictures: number;
  voices: number;
}
type At = { pominisBack?: { project: string; turn: string; ask(): void } | null };

/** Tells the board about the last answer, when it has changed the story and can be taken back; `ask` puts the question. */
export function useWayBack(project: string, last: Entry | undefined, ask: ((entry: never) => void) | null) {
  const there = last?.undoable && !last.changesUndone && ask && last.fileChanges?.some((one) => one.path.startsWith('story/'));
  const now = React.useRef<() => void>(() => {});
  now.current = () => ask?.(last as never);
  const turn = there ? last!.assetId : null;
  React.useEffect(() => {
    const at = window as At;
    at.pominisBack = turn
      ? {
          project,
          turn,
          ask: () => {
            (window as { openfilmHost?: { panel?: { setOpen(open: boolean): void } } }).openfilmHost?.panel?.setOpen(true); // the question stands in the chat
            now.current();
          },
        }
      : null;
    window.dispatchEvent(new Event('pominis:back'));
    return () => {
      at.pominisBack = null;
    };
  }, [project, turn]);
}

/** By its name; its number stands only where it has none. */
const named = ({ id, title }: Asked['cards'][number]) => (title ? marked(language(), title) : id.toUpperCase());
const cardsIn = ({ cards }: Asked) => {
  if (!cards.length) return by({ zh: '故事', en: 'The story', ja: 'ストーリー', ko: '스토리', es: 'La historia' });
  const few = cards.slice(0, 3).map(named);
  const more = cards.length - few.length;
  if (more)
    return by({
      zh: `${few.join('、')}等 ${cards.length} 处`,
      en: `${few.join(', ')} and ${more} more`,
      ja: `${few.join('、')}ほか ${more} か所`,
      ko: `${few.join(', ')} 외 ${more}곳`,
      es: `${few.join(', ')} y ${more} más`,
    });
  const two = few.length === 2;
  return few.join(by({ zh: '、', en: two ? ' and ' : ', ', ja: '、', ko: ', ', es: two ? ' y ' : ', ' }));
};
const made = ({ pictures, voices }: Asked) => {
  const [p, v] = [pictures ?? 0, voices ?? 0];
  return [
    p &&
      by({
        zh: `${p} 张图片`,
        en: `${p} ${p === 1 ? 'picture' : 'pictures'}`,
        ja: `画像 ${p} 枚`,
        ko: `그림 ${p}개`,
        es: `${p} ${p === 1 ? 'imagen' : 'imágenes'}`,
      }),
    v &&
      by({
        zh: `${v} 句配音`,
        en: `${v} ${v === 1 ? 'voice line' : 'voice lines'}`,
        ja: `声 ${v} 行`,
        ko: `음성 ${v}줄`,
        es: `${v} ${v === 1 ? 'línea' : 'líneas'} de voz`,
      }),
  ]
    .filter(Boolean)
    .join(by({ zh: '、', en: ' and ', ja: '、', ko: ', ', es: ' y ' }));
};
/** What the question says. */
export function undoWords(asked: Asked): string {
  if (asked.kind === 'stays') {
    const why = {
      whole: by({
        zh: '整个故事由本次回复生成，之后你又作了修改。',
        en: 'This answer wrote the whole story, and you have worked in it since.',
        ja: 'ストーリー全体をこの回答が書き、そのあとであなたも手を入れています。',
        ko: '이 답변이 스토리 전체를 썼고, 그 뒤에 당신도 고쳤습니다.',
        es: 'Esta respuesta escribió toda la historia, y después tú has trabajado en ella.',
      }),
      both: by({
        zh: '生成期间，另一个对话也在修改此故事，无法区分各自的修改。',
        en: 'Another conversation worked on the story at the same time, and the changes cannot be told apart.',
        ja: '同じときに別の会話もこのストーリーを変えていて、どれが誰の変更か区別できません。',
        ko: '같은 때 다른 대화도 이 스토리를 고쳐서 어느 것이 누구의 변경인지 구별할 수 없습니다.',
        es: 'Otra conversación trabajaba en la historia al mismo tiempo, y no se sabe de quién es cada cambio.',
      }),
      mixed: by({
        zh: '本次回复修改的内容之后又有变动，无法分离。',
        en: 'What this answer changed was changed again later, and the two cannot be told apart.',
        ja: 'この回答が変えたところは、あとでまた変わっていて、もう分けられません。',
        ko: '이 답변이 바꾼 곳이 나중에 다시 바뀌어 이제 나눌 수 없습니다.',
        es: 'Lo que cambió esta respuesta se cambió otra vez después, y ya no se pueden separar.',
      }),
    }[asked.why ?? 'mixed'];
    return by({
      zh: `${why}因此不作撤销，内容保持不变。如需恢复更早的版本，请点击右上角的时钟图标。`,
      en: `${why} So nothing is undone. For an earlier version, click the clock at the top right.`,
      ja: `${why}そのため何も取り除かず、このまま残します。前の状態に戻すには、右上の時計を押してください。`,
      ko: `${why} 그래서 아무것도 빼지 않고 그대로 둡니다. 이전 상태로 돌아가려면 오른쪽 위의 시계를 누르세요.`,
      es: `${why} Por eso se queda como está y no se quita nada. Para volver a un estado anterior, pulsa el reloj de arriba a la derecha.`,
    });
  }
  const files = made(asked);
  const { scenes } = asked;
  if (asked.kind === 'gone')
    return [
      scenes
        ? asked.outline
          ? by({
              zh: `将移除本次回复编写的 ${scenes} 场，恢复到大纲。`,
              en: `The ${scenes} scenes this answer wrote are removed; the outline stays.`,
              ja: `この回答が書いた ${scenes} シーンがなくなり、構成に戻ります。`,
              ko: `이 답변이 쓴 장면 ${scenes}개가 없어지고 개요로 돌아갑니다.`,
              es: `Se quitan las ${scenes} escenas que escribió esta respuesta; el esquema se queda.`,
            })
          : by({
              zh: `整个故事由本次回复生成，将移除大纲、${scenes} 场和人物。`,
              en: `This answer wrote the whole story: its outline, ${scenes} scenes and people are removed.`,
              ja: `ストーリー全体をこの回答が書きました。構成、${scenes} シーン、人物がすべてなくなります。`,
              ko: `이 답변이 스토리 전체를 썼습니다. 개요, 장면 ${scenes}개, 인물이 모두 없어집니다.`,
              es: `Esta respuesta escribió toda la historia: se quitan el esquema, ${scenes} escenas y las personas.`,
            })
        : by({
            zh: '将移除本次回复编写的大纲。',
            en: 'The outline this answer wrote is removed.',
            ja: 'この回答が書いた構成がなくなります。',
            ko: '이 답변이 쓴 개요가 없어집니다.',
            es: 'Se quita el esquema que escribió esta respuesta.',
          }),
      files &&
        by({
          zh: `${files}将保留在素材中。`,
          en: `${files} stay in the library.`,
          ja: `${files}はライブラリに残ります。`,
          ko: `${files}은(는) 라이브러리에 남습니다.`,
          es: `En la biblioteca se quedan ${files}.`,
        }),
      by({
        zh: '消息将恢复到输入框。如需找回故事，请点击右上角的时钟图标。',
        en: 'Your message goes back into the box. The clock at the top right still has the story.',
        ja: 'あなたのメッセージは入力欄に戻ります。ストーリーは右上の時計から取り戻せます。',
        ko: '당신의 메시지는 입력란으로 돌아갑니다. 스토리는 오른쪽 위의 시계에서 되찾을 수 있습니다.',
        es: 'Tu mensaje vuelve al cuadro. El reloj de arriba a la derecha aún guarda la historia.',
      }),
    ]
      .filter(Boolean)
      .join(by({ zh: '', en: ' ', ja: '' }));
  const also = asked.seen.length > 3 ? '' : listed(asked.seen.map(named));
  const cards = cardsIn(asked);
  const more = asked.seen.length > 0;
  return by({
    zh: `${cards}将恢复到本次回复之前的状态${
      more ? `，包括${also || '其他场景'}的图片和配音` : ''
    }。之后的修改及已生成的图片和配音均会保留，消息将恢复到输入框。`,
    en: `${cards} ${asked.cards.length > 1 ? 'go' : 'goes'} back to how it was before this answer${
      more ? `, and so do the pictures and voices of ${also || 'other scenes'}` : ''
    }. What you have written since stays, and so do pictures and voices that were made. Your message goes back into the box.`,
    ja: `${cards}はこの回答の前の状態に戻ります${
      more ? `。${also || 'ほかのシーン'}の画像と声も戻ります` : ''
    }。そのあとにあなたが書いたものと、できた画像や声は残ります。あなたのメッセージは入力欄に戻ります。`,
    ko: `${cards}: 이 답변 이전의 상태로 돌아갑니다${
      more ? `. ${also || '다른 장면'}의 그림과 음성도 돌아갑니다` : ''
    }. 그 뒤에 당신이 쓴 것과 만든 그림, 음성은 남습니다. 당신의 메시지는 입력란으로 돌아갑니다.`,
    es: `${cards} ${asked.cards.length > 1 ? 'vuelven' : 'vuelve'} a como estaba antes de esta respuesta${
      more ? `, igual que las imágenes y voces de ${also || 'otras escenas'}` : ''
    }. Lo que has escrito después se queda, y también las imágenes y voces ya hechas. Tu mensaje vuelve al cuadro.`,
  });
}

/** The question, once it has been looked up. `words` null: it is not about a story, OpenFilm's own words hold. */
export function useAsked(project: string, turn: string | null) {
  const [said, setSaid] = React.useState<{ turn: string; asked: Asked | null } | null>(null);
  React.useEffect(() => {
    if (!turn) return setSaid(null);
    let gone = false;
    const over = (asked: Asked | null) => !gone && setSaid({ turn, asked });
    fetch(`/api/pominis/back/${encodeURIComponent(project)}/${encodeURIComponent(turn)}`)
      .then((answer) => (answer.ok ? answer.json() : null))
      .then(over, () => over(null));
    return () => {
      gone = true;
    };
  }, [project, turn]);
  const ready = said !== null && said.turn === turn;
  const asked = ready ? said.asked : null;
  return {
    ready,
    words: !ready ? ' ' : asked && undoWords(asked),
    stays: asked?.kind === 'stays',
    close: by({ zh: '知道了', en: 'Got it', ja: 'わかりました', ko: '알겠습니다', es: 'Entendido' }),
  };
}
/**
 * The story goes back first, whole (it is kept behind the clock then) or not at all; what else the turn has changed is OpenFilm's to undo. What of the story
 * stands because it was changed since; null: all of it stays, and nothing is undone.
 */
export const storyFirst = (project: string, turn: string): Promise<string[] | null> =>
  fetch(`/api/pominis/back/${encodeURIComponent(project)}/${encodeURIComponent(turn)}`, { method: 'POST' }).then(
    async (answer) => {
      if (!answer.ok) return null; // OpenFilm's Undo alone would tear the story
      const said: { stays: boolean; kept: string[] } | null = await answer.json();
      return said?.stays ? null : said?.kept ?? [];
    },
    () => null,
  );
export const stayed = () =>
  by({
    zh: '未作撤销，故事保持不变。',
    en: 'Nothing was undone. The story is unchanged.',
    ja: '何も取り消していません。ストーリーは元のままです。',
    ko: '아무것도 취소하지 않았습니다. 스토리는 그대로입니다.',
    es: 'No se deshizo nada; la historia está como estaba.',
  });
/** Files of a story in what is said after an Undo: by what they are. */
export const inWords = (files: readonly string[]) => [
  ...new Set(
    files.map((one) =>
      one.startsWith('story/') ? by({ zh: '此故事', en: 'This story', ja: 'このストーリー', ko: '이 스토리', es: 'Esta historia' }) : one,
    ),
  ),
];

interface Chat {
  changes(project: string, turn: string): Promise<{ files: { path: string }[]; undoable?: boolean } | null>;
}
/** A turn the page took up again after it was loaded anew: OpenFilm compares no files then, and what the turn has changed had no line and no way back. */
export const lateChanges = (chat: Chat, project: string, turn: string) =>
  chat.changes(project, turn).then(
    (found) => (found?.files.length ? { fileChanges: found.files, ...(found.undoable ? { undoable: true } : {}) } : null),
    () => null,
  );
/** What a turn says that the Studio was closed on: OpenFilm keeps it as one English sentence. */
export const closedWords = (said: string) =>
  /closed while the agent was working/.test(said)
    ? by({
        zh: 'Studio 在任务进行中关闭，已完成的内容均已保留。',
        en: said,
        ja: '作業の途中で Studio が閉じられました。できたものは残っています。',
        ko: '작업 도중에 Studio가 닫혔습니다. 만든 것은 모두 남아 있습니다.',
        es: 'El Studio se cerró a medio trabajo. Lo que ya estaba hecho sigue ahí.',
      })
    : said;
