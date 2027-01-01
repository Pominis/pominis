/**
 * The button "Models" in the message box (plugins/story/src/models.tsx puts it there): one for all models. The assistant's own menu, as OpenFilm has
 * it in that place, stands on its panel beside pictures, video, voices and music. Where no story page stands beside the chat it stays in the box.
 */
import * as React from 'react';
import { createPortal } from 'react-dom';

export const besideAll = <P extends object>(Theirs: React.ComponentType<P>) =>
  function Models(props: P) {
    const [place, setPlace] = React.useState<{ row: Element | null; button: boolean }>({ row: null, button: false });
    const own = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
      const look = () => {
        const row = document.querySelector('[data-pominis-writing]');
        const button = Boolean(own.current?.childElementCount);
        setPlace((was) => (was.row === row && was.button === button ? was : { row, button }));
      };
      look();
      window.addEventListener('pominis:models', look);
      const soon = setInterval(look, 700);
      return () => {
        window.removeEventListener('pominis:models', look);
        clearInterval(soon);
      };
    }, []);
    return (
      <>
        <div ref={own} data-pominis-models="" />
        {place.row ? (
          createPortal(<Theirs {...props} placement="top" align="start" />, place.row)
        ) : place.button ? null : (
          <Theirs {...props} />
        )}
      </>
    );
  };
