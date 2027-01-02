/**
 * `/api/pominis/…` of the Studio's server (one line of theirs leads here, server.mjs). `caller` is theirs: the page and the person's own
 * terminal are the person, everything an assistant starts comes with a key of its own.
 *
 *   (<project>: its id; from a command `at`, with the project's `folder` in the body)
 *   GET  making/<project>            how it stands
 *   GET  making/<project>/estimate?pictures=&voices=&said=&looks=    about what so much would cost with the services chosen now; no offer, and not for an assistant
 *   POST making/<project>/redraw     { scene, picture, how?, anew?, everywhere?, via?, model? }     drawn at once, from itself with what is to change (`how`), or from the words of its scene (nothing said, or `anew`); an assistant is answered when it is there
 *   POST making/<project>/speak      { scene, line, voice }                    the same for one line's voice
 *   POST making/<project>/redrawn    { node }                                  the page has put it in its place
 *
 *   All pictures of the story (story.mjs):
 *   GET  making/<project>/pictures   who is agreed, what is made, what a press would make and cost, how far the making is
 *   POST making/<project>/draw       { what, keys?, names?, scene?, how?, agree? }     draws them; an assistant names nothing, or a scene: the next lot, and is answered when it is done; { scenes }: those of a new way, at once (whatif.mjs); { ahead }: the faces alone, begun beside the writing where everything was handed over
 *   GET  making/<project>/turns      { outline, begin, fine, quick, plans, scene, wish, …, currency }   the most each press takes that has words written (turns.mjs); null without the account; <project> `any`: before there is one
 *   POST making/<project>/turn       { most, media?, text, hand?, again?, id?, goal? }    a press says this in the chat, and stood there with this price: the turn takes no more (till.mjs). Never an assistant
 *   GET  making/<project>/ahead      { likely, most, currency }                with the account: until the first scene can be played; <project> `any`: from one sentence on
 *   GET  making/<project>/left       what is still to be made, with its price, for the button that hands it over; <project> `any`: a first story as they usually are. POST the same for an assistant
 *   POST making/<project>/sum        what the story has cost so far;  own { name, path }: a picture the person has brought for somebody
 *   POST making/<project>/arrange    {}                                        what the plans say now about scenes that are drawn is seen: other views cost nothing
 *   POST making/<project>/faces      { names? }                                yes to these faces; never an assistant
 *   POST making/<project>/former     { name, kind: face | a language }         back to the face or voice before, or forth again (former.mjs); never an assistant
 *   POST making/<project>/face       { name, path }                            their own picture for somebody, or an earlier one; never an assistant
 *   POST making/<project>/voice      { name, id?, language? }                  another voice for somebody, heard in one line of theirs; for an assistant the same
 *   GET  making/<project>/voices?name=&language=        the voices that fit somebody, the best first
 *   POST making/<project>/piece      { id, path }                              their own file for a piece of music or a sound; never an assistant
 *   POST making/<project>/sounds     { id?, kind?, take? }                     music, beds and sounds of the plan, looked for in the free library first; `take`: next, a number, none
 *   POST making/<project>/unlike     { name, pictures }                        these pictures do not show them well; orders nothing
 *   POST making/<project>/still      { scene, picture }                        this picture stands still again; its film stays to be had at it
 *   POST making/<project>/film       { scene, lay?, picture?, how? }            how many shots a scene still has as a film, how long and for how much; `lay`: they lie on the canvas then, and nothing is made (film.mjs); `picture`: that one alone, and `how` it is to move
 *                                    { ways, scene }: this scene, one whole way through the story and all of it, each with its sum; { scenes }: the shots of these lie on the canvas then
 *   POST making/<project>/cost       { runs }                                  what these runs of the canvas would come to: the sum in a card's arrow and on "Make all"
 *   POST making/<project>/waiting    {}                                        the cards of the canvas whose order was left behind: { cards: [{ node, created }] }; `bring`: it comes onto them, and nothing is paid again (../web/collected.mjs); never an assistant
 *   POST making/<project>/land       { path }                                  this clip goes to its line: another version of it was chosen on its node (shots.mjs)
 *   POST making/<project>/fits       { scene, picture }                        this picture, or how it moves, is right for its line although that was changed; never an assistant
 *   POST making/<project>/stop, go   { run }                                   never an assistant
 *   GET  making/<project>/models     what each kind of thing is made with now and what that costs; POST the same for an assistant, without prices
 *
 * GET back/<project>/<turn>   what becomes of the story when this answer is taken back (../web/back.mjs); POST: about to be, and a story that goes whole is saved as a version first. Never an assistant
 * GET cover/<project>   the picture on its card on the shelf: the story's, else what OpenFilm draws of a film
 * GET credits           { credits, balance, plan }: what the person's account has (account.mjs), null without one. Never an assistant
 * work/… player/… publish/… stories front poster/…   the community, once there is one (../community/routes.mjs)
 * GET key               one key for everything (writer.mjs): where it belongs, who writes with it and what that costs; POST { key }: whether OpenRouter takes it. Never an assistant
 */
import { HttpError, json, readJson } from '../../packages/openfilm/studio/server/http.mjs';
import { openProject, projectById } from '../../packages/openfilm/studio/server/projects.mjs';
import { estimate, make, modelsNow, pickUp, pricesOf, redraw, speak, state, storyOf, taken } from './orders.mjs';
import {
  agreed,
  ahead,
  anewFrom,
  anotherSound,
  backTo,
  draw,
  drawAhead,
  drawNext,
  drawWay,
  pieces,
  face,
  fits,
  follow,
  goOn,
  left,
  look,
  pictures,
  still,
  stop,
  unlike,
  useFace,
  usePiece,
  voice,
  voicesFor,
} from './story.mjs';
import { arrive, filmFor, filmWays, filming, land, layScenes, sumOfRuns } from './shots.mjs';
import { progress } from '../../plugins/story/plan.mjs';
import { asPerson } from '../../plugins/story/hands.mjs';
import { storyBack, toAsk, turnKept } from '../web/back.mjs';
import { saveVersion } from '../../packages/openfilm/studio/server/history.mjs';
import { REFUSED, reason } from './words.mjs';
import { oneKey } from './writer.mjs';
import { ACCOUNT, purse } from './account.mjs';
import { beginNow, isHere, lineOf } from './queue.mjs';
import { allow } from './till.mjs';
import { turnsNow } from './turns.mjs';
import { BRAND } from '../brand.mjs';
import { communityRoute } from '../community/routes.mjs';
import { storyCover } from '../web/story-name.mjs';
import { readCatalog } from '../../packages/openfilm/studio/server/skill-catalog.mjs';
import '../web/versions.mjs';
import { tongueOf } from '../../plugins/story/speak.mjs';

const COMMUNITY = new Set(['work', 'player', 'publish', 'stories', 'front', 'poster', 'clip']);
const PERSONS = new Set(['waiting', 'bring', 'now', 'redrawn', 'faces', 'former', 'face', 'stop', 'go', 'piece', 'fits', 'turn']);
const texts = (value, most = 400) => (Array.isArray(value) ? value.filter((one) => typeof one === 'string').slice(0, most) : []);
/** What the program looks at by itself, although the page asks for it. */
const BY_ITSELF = new Set(['arrange']);
/** The credits of the account are not enough: OpenFilm's own notice says so, with the way to more; once for all that stops at the same moment. */
const told = new Map();
function poor(studio, root) {
  if (Date.now() - (told.get(root) ?? 0) < 10_000) return;
  told.set(root, Date.now());
  studio.asks?.tell(root, { kind: 'balance', providerId: ACCOUNT, provider: BRAND.maker });
}
export const pominisRoute = (req, res, parts, url, studio) => {
  arrive(studio);
  const answer = () => answered(req, res, parts, url, studio);
  return studio.caller === 'person' && req.method === 'POST' && !BY_ITSELF.has(parts[2]) ? asPerson(answer) : answer();
};
/** `studio`: { caller, asks, tell(root, data), made(root) } of the server. */
async function answered(req, res, parts, url, studio) {
  const [area, id, what] = parts;
  if (area === 'cover' && id && parts.length === 2 && req.method === 'GET') {
    const project = await projectById(id);
    const at = `/api/projects/${encodeURIComponent(project.id)}`;
    const picture = storyCover(project.path);
    res.writeHead(302, {
      location: picture
        ? `${at}/media?what=frame&path=${encodeURIComponent(picture)}&ms=0&w=640`
        : `${at}/poster?v=${encodeURIComponent(url.searchParams.get('v') ?? '0')}`,
      'cache-control': 'no-store',
    });
    return res.end();
  }
  if (BRAND.community && COMMUNITY.has(area)) return communityRoute(req, res, parts, url, studio);
  if (area === 'credits' && parts.length === 1 && req.method === 'GET') {
    if (studio.caller !== 'person') throw new HttpError(403, 'what somebody has is their own business');
    isHere();
    return json(res, 200, { credits: null, ...(await purse()) });
  }
  if (area === 'key' && parts.length === 1 && req.method === 'GET') return json(res, 200, oneKey());
  /* what people have published that runs code of its own: a Studio online shows it and says that it is for one's own computer (../page/desktop.ts) */
  if (area === 'desktop' && parts.length === 1 && req.method === 'GET') {
    const all = (readCatalog()?.listed ?? []).filter((one) => one.desktop && one.owner);
    return json(
      res,
      200,
      all.map(({ owner, name }) => `${owner}/${name}`),
    );
  }
  if (area === 'back' && id && what && parts.length === 3) {
    if (studio.caller !== 'person') throw new HttpError(403, 'the person takes back what an assistant has done');
    const { path } = await projectById(id);
    const kept = await turnKept(path, what);
    const asked = kept && (await toAsk(path, kept));
    if (req.method !== 'POST') return json(res, 200, asked);
    if (asked?.kind === 'gone') await saveVersion(path, { message: '' }).catch(() => {}); // it stands behind the clock
    return json(res, 200, asked && (await storyBack(path, kept)));
  }
  if (area !== 'making' || !id || parts.length > 3) throw new HttpError(404, 'no such API');
  const lang = tongueOf(url.searchParams.get('lang'));
  const no = (code, status) => json(res, status, { error: REFUSED[code][lang], code });
  const body = req.method === 'POST' ? (await readJson(req, 64 << 10)) ?? {} : {};
  const sums = { left, ahead, turns: turnsNow };
  if (id === 'any' && req.method === 'GET' && Object.hasOwn(sums, what))
    return studio.caller !== 'person' ? no('person_only', 403) : json(res, 200, await sums[what](null)); // before there is a project: a first story as they usually are
  if (id === 'any' && req.method === 'GET' && what === 'models')
    return studio.caller !== 'person'
      ? no('person_only', 403)
      : json(
          res,
          200,
          url.searchParams.has('kind')
            ? { prices: await pricesOf(String(url.searchParams.get('kind'))) }
            : { models: await modelsNow(url.searchParams.has('story')) },
        ); // the same for every project: the small list of the first page
  const project = id === 'at' ? await openProject(String(body.folder ?? ''), { create: false }) : await projectById(id);
  const at = {
    project: project.id,
    root: project.path,
    shown: () => studio.shown(project.path),
    made: studio.made,
    own: studio.own,
    changed: () => studio.tell(project.path, { making: true }),
    poor: () => poor(studio, project.path),
  };
  if (req.method === 'GET' && !what) return json(res, 200, await state(at, lang));
  if (req.method === 'GET' && what === 'pictures') {
    if (studio.caller !== 'person') return no('person_only', 403);
    await pickUp(at);
    return json(res, 200, await pictures(at, lang));
  }
  if (req.method === 'GET' && what === 'models')
    return studio.caller !== 'person'
      ? no('person_only', 403)
      : json(
          res,
          200,
          url.searchParams.has('kind') ? { prices: await pricesOf(String(url.searchParams.get('kind'))) } : { models: await modelsNow() },
        );
  if (req.method === 'GET' && what === 'voices')
    return json(res, 200, {
      voices: await voicesFor(at, String(url.searchParams.get('name') ?? ''), url.searchParams.get('language') ?? undefined),
    });
  if (req.method === 'GET' && what === 'left') return studio.caller !== 'person' ? no('person_only', 403) : json(res, 200, await left(at));
  if (req.method === 'GET' && what === 'line') {
    if (studio.caller !== 'person') return no('person_only', 403);
    isHere();
    return json(res, 200, { line: lineOf(at.root) });
  }
  if (req.method === 'GET' && ['ahead', 'turns'].includes(what))
    return studio.caller !== 'person' ? no('person_only', 403) : json(res, 200, await sums[what](at));
  const many = (name) => Math.min(5000, Math.max(0, Math.round(Number(url.searchParams.get(name)) || 0)));
  if (req.method === 'GET' && what === 'estimate')
    return studio.caller !== 'person'
      ? no('person_only', 403)
      : json(res, 200, {
          ...(await estimate({
            pictures: many('pictures'),
            voices: many('voices'),
            ...(url.searchParams.has('looks') ? { looks: many('looks') } : {}),
          })),
          film: await filmFor(many('said'), many('shots')),
        });
  if (req.method !== 'POST' || !what) throw new HttpError(404, 'no such API');
  if (studio.caller !== 'person' && PERSONS.has(what)) return no('person_only', 403);
  const by = studio.caller === 'person' ? 'person' : 'assistant';
  const wish = {
    scene: String(body.scene ?? ''),
    picture: Number(body.picture),
    how: typeof body.how === 'string' ? body.how : '',
    everywhere: body.everywhere === true,
    pick: by === 'person' && typeof body.via === 'string' && typeof body.model === 'string' ? { via: body.via, model: body.model } : null,
  };
  try {
    if (what === 'turn') {
      const most = Math.round(Number(body.most));
      allow(at.root, {
        most,
        media: Math.max(0, Math.round(Number(body.media)) || 0),
        text: body.text,
        hand: ['begin', 'on'].includes(body.hand) ? body.hand : null,
        again: body.again === true,
        id: /^[\w-]{8,64}$/.test(body.id ?? '') ? body.id : null,
        goal: /^\w+(?::\w+)?$/.test(body.goal ?? '') ? body.goal : null,
      });
      return json(res, 200, {});
    }
    if (what === 'redraw' || what === 'speak') {
      const order = await (what === 'speak'
        ? speak(at, { scene: wish.scene, line: Number(body.line), voice: String(body.voice ?? '') }, by)
        : redraw(at, { ...wish, words: wish.how && body.anew !== true ? null : await anewFrom(at, wish) }, by));
      const making = make(at, order.id);
      if (by === 'person') return json(res, 200, { node: order.id, state: await state(at, lang) });
      const done = await making;
      return json(res, 200, {
        number: order.number,
        scene: order.scene,
        made: done?.state === 'made',
        cost: done?.real ?? null,
        currency: done?.currency ?? 'USD',
        said: done && done.state !== 'made' ? reason(done.why)[lang] : '',
        shown: done?.taken === true,
      });
    }
    if (what === 'models')
      return json(res, 200, {
        models: (await modelsNow(Boolean(await storyOf(at.root).catch(() => null)))).map(({ kind, name, by: service }) => ({
          kind,
          name,
          service,
        })),
      });
    if (what === 'draw' && Array.isArray(body.scenes)) return json(res, 200, await drawWay(at, texts(body.scenes, 6)));
    if (what === 'draw' && body.ahead === true) return json(res, 200, { ahead: await drawAhead(at) });
    if (what === 'draw' && by === 'assistant')
      return json(res, 200, await drawNext(at, { agree: body.agree === true, scene: String(body.scene ?? ''), auto: body.auto === true }));
    if (what === 'left') return json(res, 200, await left(at));
    if (what === 'sum') {
      const { paid } = await pictures(at, lang);
      return json(res, 200, { paid });
    }
    if (what === 'own') {
      await useFace(at, String(body.name ?? ''), String(body.path ?? ''));
      return json(res, 200, {});
    }
    if (what === 'still') {
      await still(at, wish.scene, wish.picture);
      return json(res, 200, {});
    }
    if (what === 'fits') {
      await fits(at, wish.scene, wish.picture);
      return json(res, 200, await pictures(at, lang));
    }
    if (what === 'film') {
      const one = () => filming(at, wish.scene, body.lay === true, body.picture ? { picture: wish.picture, how: wish.how } : null);
      const many = body.ways ? filmWays(at, wish.scene, texts(body.waits)) : body.scenes ? layScenes(at, texts(body.scenes)) : null;
      return json(res, 200, await (many ?? one()));
    }
    /* on a computer of one's own OpenFilm's way holds alone: pressed again, it comes */
    if (what === 'waiting')
      return json(res, 200, { cards: (await globalThis.pominisLeft?.waiting({ id: parts[1], path: at.root })) ?? [] });
    if (what === 'bring') return json(res, 200, { came: (await globalThis.pominisLeft?.bring({ id: parts[1], path: at.root })) ?? 0 });
    if (what === 'cost') return json(res, 200, await sumOfRuns(Array.isArray(body.runs) ? body.runs.slice(0, 400) : [], at.root));
    if (what === 'now') {
      const said = await beginNow(at.root);
      if (said.why === 'poor') poor(studio, at.root);
      return json(res, 200, said);
    }
    if (what === 'land') return json(res, 200, { landed: await land(at, String(body.path ?? ''), body.spoken === true) });
    if (what === 'arrange') {
      const seen = await look(at);
      return json(res, 200, { changed: (await follow(at, await progress(at.root))) || seen });
    }
    if (what === 'look') {
      const done = await face(at, String(body.name ?? ''), wish.how);
      return json(res, 200, {
        made: done?.state === 'made',
        cost: done?.real ?? null,
        currency: done?.currency ?? 'USD',
        said: done && done.state !== 'made' ? reason(done.why)[lang] : '',
      });
    }
    if (what === 'voices') return json(res, 200, { voices: await voicesFor(at, String(body.name ?? ''), body.language) });
    if (what === 'voice') {
      const given = await voice(at, String(body.name ?? ''), {
        id: typeof body.id === 'string' ? body.id : null,
        language: typeof body.language === 'string' ? body.language : undefined,
        by,
      });
      if (by === 'person') return json(res, 200, await pictures(at, lang));
      await given.going;
      const now = (await pictures(at, lang)).sound.speakers.find((one) => one.name === body.name);
      return json(res, 200, {
        voice: given.voice,
        state: now?.voices[0]?.state,
        twin: now?.twin ?? null,
        said: now?.voices[0]?.said ?? '',
      });
    }
    if (what === 'piece') {
      await usePiece(at, String(body.id ?? ''), String(body.path ?? ''));
      return json(res, 200, await pictures(at, lang));
    }
    if (what === 'sounds') {
      if (body.take !== undefined)
        await anotherSound(at, {
          id: String(body.id ?? ''),
          kind: typeof body.kind === 'string' ? body.kind : null,
          take: String(body.take),
        });
      return json(
        res,
        200,
        by === 'person' && id !== 'at' ? await pictures(at, lang) : await pieces(at, { wait: true }),
      ); /* a command, also in the person's own terminal */
    }
    if (what === 'unlike') {
      const known = await unlike(at, String(body.name ?? ''), texts(body.pictures));
      return json(res, 200, { pictures: known });
    }
    if (['draw', 'faces', 'former', 'face', 'stop', 'go'].includes(what)) {
      if (what === 'draw')
        await draw(at, {
          what: String(body.what ?? ''),
          keys: texts(body.keys),
          names: texts(body.names),
          scene: String(body.scene ?? ''),
          how: typeof body.how === 'string' ? body.how : '',
          agree: body.agree === true,
        });
      else if (what === 'faces') {
        const deeds = await agreed(at, body.names === undefined ? null : texts(body.names));
        return json(res, 200, { ...(await pictures(at, lang)), deeds });
      } else if (what === 'former') await backTo(at, { name: String(body.name ?? ''), what: String(body.kind ?? '') });
      else if (what === 'face') await useFace(at, String(body.name ?? ''), String(body.path ?? ''));
      else if (what === 'stop') await stop(at);
      else await goOn(at, String(body.run ?? ''));
      return json(res, 200, await pictures(at, lang));
    }
    if (what === 'redrawn') await taken(at, String(body.node ?? ''));
    else throw new HttpError(404, 'no such API');
    return json(res, 200, await state(at, lang));
  } catch (error) {
    if (error.refused === 'price_first') return json(res, 409, { error: error.message, code: error.refused });
    if (error.refused) return no(error.refused, error.status);
    throw error;
  }
}
