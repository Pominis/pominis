// node pominis/dev/try-pages.mjs "<path>/Pominis Studio.app"   the unseen browser that draws an export starts out of the finished app and ends when it is told to (OpenFilm's own last check, which no sandbox lets through)
import { join } from 'node:path';
import { launchPages } from '../../packages/openfilm/src/macos-pages.mjs';

const program = join(process.argv[2], 'Contents/MacOS/OpenFilm Pages');
let began = Date.now();
// macOS looks a new program through before it starts for the first time, which can take longer than they wait
const pages = await launchPages(program).catch(() => ((began = Date.now()), launchPages(program)));
await pages.close();
console.log(`the export's browser started and ended (${Date.now() - began} ms)`);
process.exit(0);
