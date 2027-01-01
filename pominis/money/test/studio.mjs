/** A Studio for the tests, in a process of its own so that it can be killed: prints where it is. The person's key comes from the test. */
import '../../web/quiet.mjs';
import { existsSync } from 'node:fs';
import { startStudio } from '../../../packages/openfilm/studio/server/server.mjs';

/* as online with no tab open, while this file is there (pominis/web/server.mjs) */
if (process.env.TEST_NOBODY) globalThis.pominisNobody = () => existsSync(process.env.TEST_NOBODY);
const studio = await startStudio({
  port: 0,
  key: process.env.TEST_KEY,
  advertise: true,
  keepKey: true,
  stays: true,
  indexMedia: false,
  openBrowser: () => {},
});
console.log(JSON.stringify({ origin: studio.origin }));
