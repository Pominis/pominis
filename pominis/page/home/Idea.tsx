/**
 * The words of an idea on the first page, in the box of OpenFilm's chat (its PromptEditor): "@", or the button beside the "+", opens the window of the library
 * (Library.tsx), where everything lies that a story can begin with. What is picked there stands in the words as a mark, and goes into the story when it begins
 * (things.ts).
 */
import * as React from 'react';
import { flushSync } from 'react-dom';
import {
  PromptEditor,
  matchMentionTrigger,
  promptReferenceToken,
  type PromptEditorHandle,
  type PromptReference,
} from '../../../apps/desktop/chat/src/components/prompt-editor/index.ts';
import { importIntoSaved } from '../../../packages/openfilm/studio/ui/src/lib/saved.ts';
import type { Kept } from '../kept.ts';
import { by } from '../tongue.ts';
import { Library, readAhead, uploaded, type Opening } from './Library.tsx';
import { SAY, keepWho, makeSubject, mark, said, subjectOf, thingOf, type Subject, type Thing } from './things.ts';

export { bringThem, said, whoWas } from './things.ts';
const REMOVE = { zh: '移除', en: 'Remove', ja: '外す', ko: '빼기', es: 'Quitar' };

export interface IdeaBox {
  focus(): void;
  /** What stands in the box from now on: a sentence of ours, a script, nothing. */ put(text: string): void;
  /** What was picked elsewhere, behind what stands there already: words, and things as marks (handed.ts). */ given(
    words: string,
    things: Thing[],
  ): void;
  /** What was said into the microphone, where one writes. */ insertSpoken(words: string): void;
  /** The window of the library, without an "@". */ library(): void;
  /** What a guest had given in the window before signing in: it becomes theirs, and stands in the words. */ take(
    theirs: Kept['mine'],
  ): Promise<void>;
}
/** `signIn`: nobody is signed in: the example's people and the free material are there to be picked, and what would be one's own leads to signing in first. */
export const Idea = React.forwardRef<
  IdeaBox,
  {
    text: string;
    who: PromptReference[];
    label: string;
    hint: string;
    disabled: boolean;
    signIn: ((mine: Kept['mine']) => void) | null;
    onChange(text: string, who: PromptReference[]): void;
    onSubmit(): void;
  }
>(function Idea({ text, who, label, hint, disabled, signIn, onChange, onSubmit }, ref) {
  const editor = React.useRef<PromptEditorHandle>(null);
  const field = React.useRef<HTMLDivElement>(null);
  const [opening, setOpening] = React.useState<Opening | null>(null);
  /* every mark that has stood here: one that was deleted comes back whole with "Undo" */
  const [pool, setPool] = React.useState<PromptReference[]>(who);
  const now = React.useRef({ text, pool, disabled });
  now.current = { text, pool, disabled };
  /** The box keeps its caret and does not take the keys from the window: a mark is put in while that is open. */
  const still = (on: boolean) => {
    if (field.current) field.current.inert = on;
  };
  const open = (one: Opening) => {
    still(true);
    flushSync(() => setOpening(one));
  };
  const pick = (one: Subject | Thing) => {
    const mine = mark(one);
    /* a story has one look */
    const other = 'use' in one && one.use === 'style' ? who.filter((had) => thingOf(had)?.use === 'style') : [];
    setPool((was) => [...was.filter(({ id }) => id !== mine.id), mine]);
    other.forEach(({ id }) => editor.current?.removeReference(id));
    editor.current?.insertReference(mine);
  };
  React.useImperativeHandle(ref, () => ({
    focus: () => editor.current?.focus(),
    put: (words) => editor.current?.setText(words, now.current.pool),
    insertSpoken: (words) => editor.current?.insertSpoken(words),
    given(words, things) {
      const marks = things.map(mark);
      const all = [...now.current.pool.filter(({ id }) => !marks.some((one) => one.id === id)), ...marks];
      setPool(all);
      editor.current?.setText(
        [now.current.text.trim(), words, ...marks.map(({ id }) => promptReferenceToken(id))].filter(Boolean).join(' '),
        all,
      );
    },
    library: () => open({ typed: false }),
    async take(theirs) {
      const { files = [], subject } = theirs ?? {};
      const made = subject && (await makeSubject(subject.picture, subject));
      if (made) pick(made);
      if (files.length)
        (await importIntoSaved(files, 'saved', () => {}, '').catch(() => [])).forEach((path, n) => pick(uploaded(path, files[n])));
    },
  }));
  React.useEffect(() => {
    void readAhead();
    const box = field.current?.querySelector<HTMLElement>('[data-prompt-editor]');
    if (!box) return;
    /* it is read as a field of a form is: by its name, and by what stands in it (../../web/ipc.js, dev/walk.mjs) */
    box.dataset.testid = 'first-idea';
    Object.defineProperty(box, 'value', { configurable: true, get: () => said(now.current.text, now.current.pool) });
    /* an "@" opens the window before it stands in the words, so what is typed after it is typed there from the first letter on; in an address it is a letter like another */
    const typed = (event: InputEvent) => {
      if (!/^[@＠]$/.test(event.data ?? '') || event.isComposing || now.current.disabled) return;
      const at = getSelection();
      const before = at?.anchorNode?.nodeType === Node.TEXT_NODE ? at.anchorNode.textContent!.slice(0, at.anchorOffset) : '';
      if (!matchMentionTrigger(`${before}@`)) return;
      event.preventDefault();
      event.stopPropagation();
      if (at && !at.isCollapsed) document.execCommand('delete');
      open({ typed: true });
    };
    const area = field.current!;
    area.addEventListener('beforeinput', typed, true);
    return () => area.removeEventListener('beforeinput', typed, true);
  }, []);
  const close = (left: string) => {
    setOpening(null);
    still(false);
    /* after the window has given back the keys */
    setTimeout(() => (left ? editor.current?.insertText(left) : editor.current?.focus()), 0);
  };
  return (
    <div ref={field} className="pmh-idea">
      <PromptEditor
        ref={editor}
        defaultValue={text}
        references={pool}
        ariaLabel={label}
        placeholder={hint}
        placeholderContent={hint.split(/(@)/).map((part, n) => (part === '@' ? <kbd key={n}>@</kbd> : part))}
        removeLabel={by(REMOVE)}
        minHeight={72}
        maxHeight={Math.round(innerHeight * 0.4)}
        contentClassName=""
        disabled={disabled}
        describe={(one) => {
          const [subject, thing] = [subjectOf(one as PromptReference), thingOf(one as PromptReference)];
          const about = (subject?.about ?? thing?.words)?.trim();
          return {
            title: `${one.label} · ${by(SAY.one[subject?.kind ?? thing!.use])}`,
            rows: [],
            text: about ? [about.slice(0, 240)] : [],
          };
        }}
        onChange={({ text: words, references }) => {
          onChange(words, references);
          keepWho(references);
        }}
        onSubmit={onSubmit}
      />
      {opening ? (
        <Library
          typed={opening.typed}
          marks={who}
          guest={Boolean(signIn)}
          onPick={pick}
          onRemove={(id) => editor.current?.removeReference(id)}
          onClose={close}
          onGuest={(mine) => signIn?.(mine)}
        />
      ) : null}
    </div>
  );
});
