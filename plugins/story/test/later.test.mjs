/** What is made while somebody plays the story appears there, and what cannot be read is not asked for without end.   pominis/dev/sandbox.sh run node --test plugins/story/test/later.test.mjs */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MusicPlayer, addressesOf, indexProject, openStory, playtestMedia, resolveSceneClips } from './parts.mjs';

const PICTURE = 'assets/image/s1-p1-0a1b2c3d.png';
const VOICE = 'assets/audio/vo/line-0a1b2c3d4e.m4a';
const SOUND = 'assets/audio/sfx/sfx-door-0a1b2c3d.m4a';
const MUSIC = 'assets/audio/music/music-hall-0a1b2c3d.m4a';
const { story } = openStory({
  format: 'pominis.story',
  formatVersion: 3,
  storyId: 'abcdefghij',
  episode: { title: 'x', aspect: '9:16' },
  languages: { default: 'en' },
  start: 's1',
  nodes: { s1: { kind: 'scene', title: 'One', text: 'Rosa: Forty.', next: 'e1', music: 'hall' }, e1: { kind: 'ending', title: 'End' } },
  studio: {
    layout: {},
    playtest: { routes: {} },
    music: { hall: { item: MUSIC } },
    clips: {
      s1: { pictures: [{ item: PICTURE }], voices: { en: { 'Rosa: Forty.': VOICE } }, sounds: [{ item: SOUND }] },
    },
  },
});
/** The project's files as the page lists them: path → when each was written last. */
const listed = (files) =>
  indexProject({
    project: { id: 'p' },
    eventCursor: 0,
    canvasItems: Object.keys(files).map((path) => ({
      id: path,
      kind: path.includes('/image/') ? 'image' : 'audio',
      title: '',
      asset: path,
    })),
    assets: Object.entries(files).map(([path, version]) => ({
      id: path,
      kind: path.includes('/image/') ? 'image' : 'audio',
      name: '',
      metadata: { durationSeconds: 4, width: 9, height: 16 },
      version,
    })),
  });
const plays = (files) => {
  const index = listed(files);
  const { scenes, media } = resolveSceneClips(index.snapshot, story, index);
  const opened = { base: 'http://f/', known: new Set(Object.keys(files)), missing: new Set() };
  const { pictures, voices, sounds, music } = playtestMedia(story, scenes, media, addressesOf(opened, index), 'gone');
  return [pictures.s1[0].url, voices.s1.en[0], sounds.s1[0].url, music.hall.url];
};

test('a file that was asked for while it was still being written has another address once it is whole; one that has not changed keeps its own', () => {
  const half = plays({ [PICTURE]: 1000, [VOICE]: 1000, [SOUND]: 1000, [MUSIC]: 1000 });
  const whole = plays({ [PICTURE]: 1900, [VOICE]: 1900, [SOUND]: 1900, [MUSIC]: 1900 });
  half.forEach((address, n) => assert.notEqual(address, whole[n], address));
  assert.deepEqual(plays({ [PICTURE]: 1900, [VOICE]: 1900, [SOUND]: 1900, [MUSIC]: 1900 }), whole);
  assert.deepEqual(
    whole.map((address) => new URL(address).pathname.slice(1)),
    [PICTURE, VOICE, SOUND, MUSIC],
  );
});

test('a sound that cannot be read is asked for three times, each time after a longer while, and then no more until it is another one', async (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const asked = [];
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    resume: async () => {},
    suspend: async () => {},
    close: async () => {},
    createGain: () => ({ gain: { value: 0, cancelScheduledValues() {}, setTargetAtTime() {} }, connect() {} }),
    decodeAudioData: async () => ({ duration: 1 }),
  };
  const music = new MusicPlayer(
    async (url) => {
      asked.push(url);
      if (url.startsWith('lost')) throw new TypeError('Failed to fetch');
      return new ArrayBuffer(8);
    },
    () => context,
  );
  music.unlock();
  // every line and every picture says anew which sounds may be heard soon: 43 times in 100 seconds, as it was met
  for (let n = 0; n < 43; n += 1) {
    now = n * 2300;
    music.expect(['lost', 'there']);
    await new Promise((done) => setImmediate(done));
  }
  assert.deepEqual([asked.filter((url) => url === 'lost').length, asked.filter((url) => url === 'there').length], [3, 1], asked.join(' '));
  now += 10;
  music.expect(['lost?v=2']);
  assert.equal(asked.at(-1), 'lost?v=2');
  music.destroy();
});
