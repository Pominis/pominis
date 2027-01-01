/**
 * The window of the library (Library.tsx) from the message box inside a project: a row at the end of OpenFilm's own "@" there. What is picked is copied into
 * this project when the window closes and stands in the message as OpenFilm's own mark of a file; how something is to look stands there in words.
 */
import * as React from 'react';
import { LibraryBig } from 'lucide-react';
import {
  fileReferenceId,
  type MentionItem,
  type MentionProvider,
  type PromptEditorHandle,
  type PromptReference,
} from '../../../apps/desktop/chat/src/components/prompt-editor/index.ts';
import { guest, there } from '../online.ts';
import { by } from '../tongue.ts';
import { Library } from './Library.tsx';
import { SAY, copied, mark, ownPictures, subjectOf, thingOf } from './things.ts';

const LIBRARY = { zh: '资产', en: 'Assets', ja: 'アセット', ko: '에셋', es: 'Recursos' };
const ROW = {
  zh: '从资产添加…',
  en: 'Add from the library…',
  ja: 'ライブラリから追加…',
  ko: '라이브러리에서 추가…',
  es: 'Añadir de la biblioteca…',
};
export function useLibrary(
  project: string,
  box: React.RefObject<PromptEditorHandle | null>,
  add: (files: PromptReference[]) => void,
): { row: MentionProvider; window: React.ReactNode } {
  const [marks, setMarks] = React.useState<PromptReference[] | null>(null);
  const close = async () => {
    const picked = marks ?? [];
    setMarks(null);
    const files: PromptReference[] = [];
    const looks: string[] = [];
    for (const one of picked) {
      const [subject, thing] = [subjectOf(one), thingOf(one)];
      if (thing?.use === 'style') looks.push(`${by(SAY.one.style)}: ${thing.name} (${thing.words})`);
      else if (subject && !subject.pictures.length) looks.push(`${subject.name}: ${subject.about ?? ''}`);
      else
        for (const path of await (subject ? ownPictures(project, subject) : copied(project, thing!).then((at) => [at])).catch(() => []))
          files.push({ id: fileReferenceId(path), kind: 'file', label: one.label });
    }
    add(files);
    if (files.length) box.current?.insertReferences(files);
    if (looks.length) box.current?.insertText(looks.join('; '));
    box.current?.focus();
  };
  return {
    row: {
      ...{ id: 'library', groupLabel: by(LIBRARY) },
      items: [
        {
          ...{ id: 'library', kind: 'thing', label: by(ROW), keywords: ['library', 'assets', '素材'], action: true, sign: LibraryBig },
          select: () => (guest() ? there().signIn?.() : setMarks([]), null),
        } as MentionItem,
      ],
    },
    window: marks ? (
      <Library
        typed={false}
        marks={marks}
        guest={false}
        onPick={(one) => setMarks((was) => [...(was ?? []).filter(({ id }) => id !== mark(one).id), mark(one)])}
        onRemove={(id) => setMarks((was) => (was ?? []).filter((one) => one.id !== id))}
        onClose={() => void close()}
        onGuest={() => {}}
      />
    ) : null,
  };
}
