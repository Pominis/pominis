/**
 * The first thing player/index.html runs: it fetches the story that `?story=` names and hands it to the player, which is fetched beside it.
 *   ?story=../door/             a folder with a manifest.json
 *   ?story=../door/story.json   the file itself; it may be a draft
 *   &lang=en                    a language other than the viewer's
 *   &next=../door-2/            the next episode, which the ending then leads to, in the same form as `story`; repeat it for each further episode
 * Nothing is asked for but this story, its files and words/<language>.json, what the player says in a language that is not in it; the page's Content-Security-Policy refuses every other address.
 */
import { completed } from './complete.mjs';

const query = new URLSearchParams(location.search);
const asked = query.get('story') ?? '';
const address = new URL(/\.json$/.test(asked) ? asked : `${asked.replace(/\/?$/, '/')}manifest.json`, location.href);
const folder = new URL('./', address).href;
const say = (what) => console.error(`This story: ${what}`);
const get = async (url) => {
  const answer = await fetch(url, { cache: 'no-cache' });
  if (!answer.ok) throw new Error(`${url} (${answer.status})`);
  return answer.text();
};

/** What the player says, in the viewer's language, where somebody has translated it. English and Chinese (in simplified signs) are in the player. */
async function words() {
  const reads = query.get('lang') ?? navigator.language;
  try {
    const { language, script } = new Intl.Locale(reads).maximize();
    if (language === 'en' || (language === 'zh' && script === 'Hans')) return {};
    const usual = new Intl.Locale(language).maximize().script === script; // Chinese in traditional signs is zh-Hant.json
    for (const tag of new Set([usual ? language : `${language}-${script}`, reads])) {
      const answer = await fetch(new URL(`words/${tag}.json`, location.href));
      if (answer.ok) return { [tag]: await answer.json() };
    }
  } catch (error) {
    say(`words for ${reads}: ${error.message}`);
  }
  return {};
}

/** The addresses of the episodes behind this one, by the names it calls them: this page once more, with the ones after that. */
function episodes({ episode, nodes }) {
  const after = query.getAll('next');
  const names = [
    ...new Set([episode?.next, ...Object.values(nodes ?? {}).map((node) => node?.next && node.continues && node.next)]),
  ].filter(Boolean);
  return Object.fromEntries(
    names.slice(0, after.length).map((name, n) => {
      const to = new URLSearchParams([['story', after[n]], ...(names.length > 1 ? [] : after.slice(1).map((one) => ['next', one]))]);
      if (query.get('lang')) to.set('lang', query.get('lang'));
      return [name, `?${to}`];
    }),
  );
}

const spoken = words(); // asked for beside the story, not after it
document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'script', href: PLAYER }));
try {
  if (!asked) throw new Error('the address needs ?story=, the folder of a story or its .json file');
  const story = completed(JSON.parse(await get(address)), address.href);
  window.pominisEpisode = { folder, manifest: JSON.stringify(story), texts: {}, words: await spoken, beside: episodes(story) }; // the player's own way in for a story that is there already
  document.head.append(Object.assign(document.createElement('script'), { src: PLAYER }));
} catch (error) {
  // nothing to play: said to the viewer, with the reason small below it for whoever made the page, and to the page around (section 6)
  const chinese = /^zh/.test(query.get('lang') ?? navigator.language);
  const [title, why] = ['p', 'small'].map((name) => document.createElement(name));
  title.textContent = chinese ? '这个故事现在打不开。' : 'This story cannot be opened right now.';
  why.textContent =
    address.origin === location.origin
      ? error.message
      : `${address.origin} is another site; index.html beside this page says how to allow it`;
  say(why.textContent);
  const root = document.getElementById('root');
  root.style.cssText = 'color:#ddd;font:17px/1.6 system-ui,sans-serif;padding:32vh 24px 0;text-align:center';
  why.style.cssText = 'color:#888;word-break:break-word';
  root.append(title, why);
  if (parent !== window)
    parent.postMessage({ format: 'interactive-story', formatVersion: 1, storyId: null, name: 'error', code: 'load' }, '*');
}
