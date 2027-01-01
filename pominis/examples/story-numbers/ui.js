// A plugin that builds on a story, written as a stranger would: this folder and no build. pominis/PLUGINS.md says what it uses.
// core.mjs is the one of the story-kit, copied beside it as it is: the rules of the format are not written a second time here.
import * as React from 'react';
import { blocks, open, pluginApi, projectEvents, provideParts } from 'openfilm/studio';
import { enumerateRoutes, linesOf, pickText, readingSeconds } from './core.mjs';

const chinese = () => document.documentElement.lang.startsWith('zh');
const say = (en, zh) => (chinese() ? zh : en);

/* ── the story: read, listened to, changed ── */
const at = (id) => `projects/${encodeURIComponent(id)}/story`;
const read = (id) => pluginApi('story', { project: id }).get(at(id)); // { revision, story }: the story as its file has it, in the open format
/** Checked as every edit of the Studio is: refused when the story was changed meanwhile, or would not be a story any more. */
const change = (id, revision, operations) =>
  pluginApi('story', { project: id }).post(`${at(id)}/apply`, { expectedRevision: revision, operations });
const onChange = (id, listener) =>
  projectEvents(id, (event) => {
    if (event.type === 'files') listener();
  });

/* ── the numbers: which paths there are and how long one takes says the core, because conditions decide it; only the words are counted here ── */
const textOf = (story, value) => pickText(value, story.languages.default);
/** Words in English, signs in Chinese. */
const wordsIn = (text) =>
  (text.match(/[\u4e00-\u9fff]/g)?.length ?? 0) + (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[\p{L}\p{N}’'-]+/gu)?.length ?? 0);
const secondsOf = (text) => linesOf(text).reduce((sum, line) => sum + readingSeconds(line.whole), 0);

/* ── a tab of its own ── */
export default class StoryNumbers extends HTMLElement {
  connectedCallback() {
    const owner = this.getAttribute('plugin');
    this.id_ = this.getAttribute('project-id');
    this.box = Object.assign(document.createElement('div'), { className: 'story-numbers' });
    blocks.slot(owner, 'main').replaceChildren(this.box);
    this.stops = [blocks.draw(owner, 'main'), onChange(this.id_, () => this.load())];
    this.language = new MutationObserver(() => this.draw());
    this.language.observe(document.documentElement, { attributeFilter: ['lang'] });
    this.load();
  }
  disconnectedCallback() {
    for (const stop of this.stops ?? []) stop();
    this.language?.disconnect();
  }
  async load() {
    try {
      this.now = await read(this.id_);
      this.wrong = '';
    } catch (error) {
      this.wrong = error.message;
    }
    this.draw();
  }
  async rename(scene, title) {
    const said = await change(this.id_, this.now.revision, [{ op: 'setField', node: scene, field: 'title', value: title }]).catch(
      (error) => ({ refused: error }),
    );
    this.wrong = said.refused
      ? say('Not changed: the story was changed elsewhere. Try again.', '没有改成：故事在别处变了，再试一次。')
      : '';
    await this.load();
  }
  draw() {
    if (this.box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // somebody types
    const story = this.now?.story;
    const put = (tag, props = {}, ...children) => {
      const made = Object.assign(document.createElement(tag), props);
      made.append(...children);
      return made;
    };
    const style = put('style', {
      textContent:
        '.story-numbers{height:100%;overflow:auto;padding:28px 32px;font-size:14px;color:var(--text)}.story-numbers h2{margin:0 0 10px;font-size:18px;font-weight:600}.story-numbers table{margin:0 0 30px;border-collapse:collapse}.story-numbers :is(th,td){padding:7px 28px 7px 0;border-bottom:1px solid var(--border);text-align:left;font-variant-numeric:tabular-nums}.story-numbers th{color:var(--text-muted);font-weight:500}.story-numbers input{width:220px;padding:3px 6px;border:1px solid transparent;border-radius:6px;background:none;color:inherit}.story-numbers input:is(:hover,:focus){border-color:var(--border-strong)}.story-numbers a{color:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px}',
    });
    if (!story) {
      this.box.replaceChildren(
        style,
        put('p', { textContent: this.wrong || say('There is no story in this project yet.', '这个项目里还没有故事。') }),
      );
      return;
    }
    const minutes = (seconds) => (seconds === null ? '–' : seconds < 6 ? '<0.1' : (seconds / 60).toFixed(1));
    const name = (id) => textOf(story, story.nodes[id].title) || id.toUpperCase();
    const table = (heads, rows) =>
      put(
        'table',
        {},
        put('thead', {}, put('tr', {}, ...heads.map((text) => put('th', { textContent: text })))),
        put('tbody', {}, ...rows.map((cells) => put('tr', {}, ...cells.map((cell) => put('td', {}, cell))))),
      );
    const scenes = Object.entries(story.nodes)
      .filter(([, node]) => node.kind === 'scene')
      .map(([id, node]) => {
        const text = textOf(story, node.text);
        const input = put('input', { value: name(id), ariaLabel: say('Name of the scene', '场景名') });
        input.onchange = () => {
          input.blur();
          void this.rename(id, input.value);
        };
        return [
          input,
          String(wordsIn(text)),
          minutes(secondsOf(text)),
          put('a', { textContent: say('Show', '看这一场'), onclick: () => open(`story/story.json#scene=${id}`) }),
        ];
      });
    const { routes, capped, loops } = enumerateRoutes(story, {}); // `key`: what was picked, "a-b"; a story one can go round in has paths without end, and then it is one to each ending
    const paths = routes.map(({ key, nodes, endingId, seconds }, n) => [
      String(n + 1),
      name(endingId),
      String(key === '_' ? 0 : key.split('-').length),
      String(
        nodes.filter((id) => story.nodes[id].kind === 'scene').reduce((sum, id) => sum + wordsIn(textOf(story, story.nodes[id].text)), 0),
      ),
      minutes(seconds),
    ]);
    const title = loops
      ? say('One path to each ending', '到每个结局的一条路线')
      : capped
      ? say(`The first ${paths.length} paths`, `前 ${paths.length} 条路线`)
      : say('Every path', '每条路线');
    this.box.replaceChildren(
      style,
      ...(this.wrong ? [put('p', { role: 'alert', textContent: this.wrong })] : []),
      put('h2', { textContent: title }),
      table([say('Path', '路线'), say('Ends at', '结局'), say('Choices', '选择'), say('Words', '字数'), say('Minutes', '分钟')], paths),
      put('h2', { textContent: say('Every scene', '每一场') }),
      table([say('Scene', '场景'), say('Words', '字数'), say('Minutes', '分钟'), ''], scenes),
    );
  }
}

/* ── a row at the scene that is chosen on the board ── */
export function activate({ plugin }) {
  provideParts(plugin, {
    'story.scene': ({ story, scene }) => {
      const text = textOf(story, story.nodes[scene].text);
      const [words, minutes] = [wordsIn(text), (secondsOf(text) / 60).toFixed(1)];
      return React.createElement('span', null, say(`${words} words · ${minutes} min`, `${words} 字 · 约 ${minutes} 分钟`));
    },
  });
}
