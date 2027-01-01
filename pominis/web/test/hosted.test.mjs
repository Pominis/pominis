/** A film exported online is drawn by OpenFilm's own `FilmPage`, given only a part of what it has at home: when a newer OpenFilm reads more of itself, that is said here and not by an export that fails. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FilmPage } from '../../../plugins/film/lib/host.mjs';
import { asHosted } from '../draw/hosted.mjs';

test('a moment of a film is asked for in the maker’s tab with what is there', async () => {
  let asked = 0;
  const page = asHosted(FilmPage, {
    evaluate: async () => {
      asked += 1;
    },
    url: () => 'http://localhost/film',
  });
  const how = { sample: 0, samples: 1, surface: { supplies: () => false, canPaint: () => true, paint: async () => {} } };
  await page.seek(0, how).catch((error) => assert.doesNotMatch(error.message, /Cannot read properties|is not a function/));
  assert.ok(asked > 0);
});
