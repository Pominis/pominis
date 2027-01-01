/** One's own projects on the home, the last ones, in the cards of the films below them; all of them have OpenFilm's page of projects. */
import * as React from 'react';
import { api } from '../../../packages/openfilm/studio/ui/src/api.ts';
import styles from '../../../packages/openfilm/studio/ui/src/components/chat-home/Inspiration.module.css';
import { onProjectCoverChange } from '../../../packages/openfilm/studio/ui/src/lib/projects-page.ts';
import { sideHistory } from '../../../packages/openfilm/studio/ui/src/lib/side-history.ts';
import { by } from '../tongue.ts';
import { Mark } from './Mark.tsx';

type Project = Awaited<ReturnType<typeof api.projects>>[number] & { example?: boolean };
const SAY = {
  mine: { zh: '我的项目', en: 'My projects', ja: '自分のプロジェクト', ko: '내 프로젝트', es: 'Mis proyectos' },
  all: { zh: '全部', en: 'All', ja: 'すべて', ko: '전체', es: 'Todos' },
};
const ROW = 4;

export function Mine({ open }: { open(project: string): void }) {
  const [projects, setProjects] = React.useState<readonly Project[]>([]);
  React.useEffect(() => {
    let last = 0;
    const read = () => {
      const turn = ++last;
      void api.projects().then(
        (all) => turn === last && setProjects(all.filter((one: Project) => !one.missing && !one.example)),
        () => {},
      );
    };
    read();
    const stop = onProjectCoverChange(read);
    return () => {
      last = 0;
      stop();
    };
  }, []);
  if (!projects.length) return null;
  return (
    <section className={styles.feed} data-testid="home-mine" aria-label={by(SAY.mine)}>
      <div className={styles.heading}>
        <h2>{by(SAY.mine)}</h2>
        {/* also with one project: there they are deleted, put into folders and brought back */}
        <button type="button" className="pmh-all" onClick={() => sideHistory.open({ page: 'projects', folder: null, bin: false })}>
          {by(SAY.all)}
        </button>
      </div>
      <div className={styles.grid}>
        {projects.slice(0, ROW).map(({ id, name }) => (
          <article key={id} className={styles.tile}>
            <button type="button" className={styles.open} onClick={() => open(id)}>
              <span className={`${styles.cover} pmh-mine`}>
                <Mark size={30} />
                <img
                  src={`/api/pominis/cover/${encodeURIComponent(id)}`}
                  alt=""
                  loading="lazy"
                  onError={(event) => (event.currentTarget.hidden = true)}
                />
              </span>
              <span className={styles.caption}>
                <span className={styles.byline}>
                  <strong>{name}</strong>
                </span>
              </span>
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
