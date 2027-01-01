/** For met.test.mjs: a Studio as pominis/web/server.mjs starts it, with a service and a community of ours (POMINIS_SERVICE, POMINIS_COMMUNITY). */
import { unasked } from '../quiet.mjs';
import { signedIn } from '../met.mjs';
import { startStudio } from '../../../packages/openfilm/studio/server/server.mjs';

await signedIn();
const studio = await unasked(() =>
  startStudio({ port: 0, advertise: true, keepKey: true, key: 'k'.repeat(48), indexMedia: false, stays: true, openBrowser: () => {} }),
);
process.send({ origin: studio.origin, key: studio.key });
