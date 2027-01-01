/** Our own engine and checker as a program that answers fixtures/run.mjs, a question a line: `node fixtures/run.mjs node test/program.mjs`. */
import { createInterface } from 'node:readline';
import { captionOrder, checkShape, inLanguage, pickText, toldIn, unknownSpeakers, walkStory, weigh } from '../core.mjs';
import { playCase, playStory } from './clock.mjs';

const HEAD = { format: 'interactive-story', formatVersion: 1, episode: { title: 'T', aspect: '9:16' } };
const brief = (findings) => findings.map((one) => [one.code, one.place]);
const ANSWERS = {
  play: ({ story, ...rest }) => playCase(story, rest, rest),
  check({ story, published, bytes, limit, seconds = {} }) {
    const shape = checkShape(story, { published, bytes });
    if (shape.some((one) => one.level === 'error')) return { findings: brief(shape) };
    const clips = Object.fromEntries(Object.entries(seconds).map(([id, length]) => [id, { seconds: length }]));
    return {
      findings: [...brief(shape), ...(published === undefined ? brief(walkStory(story, limit).findings) : [])],
      weighs: weigh(story, clips).choices,
    };
  },
  lines({ language, text, people }) {
    const nodes = { s1: { kind: 'scene', text, next: 'e1' }, e1: { kind: 'ending', title: 'One' } };
    const story = { ...HEAD, languages: { default: language }, ...(people && { people }), start: 's1', nodes };
    const taps = Array.from({ length: text.split('\n').length }, (_, at) => ({ at: at + 1, continue: true }));
    const { shows } = playStory(story, {}, taps, { language, pictures: { s1: [{ from: 1, url: '1' }] } });
    return { lines: shows.map(([, , , who, words]) => [who, words]), unknown: unknownSpeakers(story).map((one) => one.params.name) };
  },
  'language of story': ({ languages, reads }) => ({ gets: toldIn({ ...HEAD, languages, nodes: {} }, reads) }),
  'language of text': ({ text, default: own, language }) => ({ gets: pickText(text, own, language) }),
  'language of captions'({ has, default: own, chosen }) {
    const files = Object.fromEntries(has.map((tag) => [tag, tag]));
    return { gets: inLanguage({ s1: files }, chosen, captionOrder(has, own)).s1 ?? null };
  },
};
for await (const line of createInterface({ input: process.stdin })) {
  const question = JSON.parse(line);
  console.log(JSON.stringify(ANSWERS[question.ask]?.(question) ?? {}));
}
