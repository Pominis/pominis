/** Another face or voice for somebody: what still has the one before is counted, and one goes back to it by one press (../former.mjs). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changing, exchange, former, lastFace, lastVoice } from '../former.mjs';

const picture = (key, now, shows) => [key, { key, now, shows }];
const story = () => ({
  about: {
    pictures: new Map([
      picture('s1.1', 'a.png', ['Rosa']),
      picture('s1.2', 'b.png', ['Rosa', 'The Girl']),
      picture('s2.1', 'c.png', ['The Girl']),
    ]),
  },
  sound: {
    lines: [
      { who: 'Rosa', language: 'en', now: 'assets/story/audio/s1.m4a', out: 'l1', state: 'made' },
      { who: 'The Girl', language: 'en', now: 'assets/story/audio/s2.m4a', out: 'l2', state: 'made' },
    ],
  },
});
const before = () => ({
  people: { Rosa: { picture: 'old.png', agreed: true, brought: true, earlier: [] }, 'The Girl': { picture: 'girl.png', agreed: true } },
  voices: { en: { Rosa: { id: 'Kore', via: 'x', agreed: true } } },
});
const given = () => {
  const cast = before();
  cast.people.Rosa = { picture: 'new.png', agreed: false, words: 'w', earlier: ['old.png'], last: lastFace(cast.people.Rosa) };
  cast.voices.en.Rosa = { id: 'Zephyr', via: 'x', last: lastVoice(cast.voices.en.Rosa) };
  return cast;
};
const agree = (cast, where) => {
  const deeds = changing(cast, where, ['Rosa']);
  cast.people.Rosa.agreed = true;
  cast.voices.en.Rosa.agreed = true;
  return deeds;
};

test('before the yes nothing is out of date; after it the pictures she is in and her lines are, and nobody else’s', () => {
  const cast = given();
  const where = story();
  assert.deepEqual(former(cast, where), {});
  assert.deepEqual(agree(cast, where), [
    { name: 'Rosa', what: 'face' },
    { name: 'Rosa', what: 'en' },
  ]);
  assert.deepEqual(former(cast, where), { Rosa: { pictures: ['s1.1', 's1.2'], lines: ['l1'] } });
  assert.deepEqual(changing(cast, where, null), []); // said once
});
test('what is drawn anew has the new one', () => {
  const cast = given();
  const where = story();
  agree(cast, where);
  where.about.pictures.get('s1.1').now = 'a-again.png';
  assert.deepEqual(former(cast, where).Rosa.pictures, ['s1.2']);
});
test('taken back: the face and the voice before, agreed to as they were, and nothing is out of date; and forth again', () => {
  const cast = given();
  const where = story();
  for (const deed of agree(cast, where)) assert.equal(exchange(cast, deed), true);
  assert.equal(cast.people.Rosa.picture, 'old.png');
  assert.equal(cast.people.Rosa.agreed, true);
  assert.equal(cast.voices.en.Rosa.id, 'Kore');
  assert.deepEqual(former(cast, where), {});
  exchange(cast, { name: 'Rosa', what: 'face' });
  assert.equal(cast.people.Rosa.picture, 'new.png');
  assert.deepEqual(former(cast, where).Rosa.pictures, ['s1.1', 's1.2']);
});
