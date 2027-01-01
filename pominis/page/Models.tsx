/**
 * "Media models" in the box of the first page: what draws, films, speaks and makes music, each with what it costs, on a small list at the button. A row opens
 * OpenFilm's own menu of models; the choice is theirs, too (the same as in the settings and in a project). The settings stay behind the wheel.
 */
import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover } from '../../packages/openfilm/studio/ui/src/components/Popover.tsx';
import { ModelMenu } from '../../packages/openfilm/studio/ui/src/components/models/ModelMenu.tsx';
import { keyOf } from '../../packages/openfilm/studio/ui/src/lib/models.ts';
import { useProviders } from '../../packages/openfilm/studio/ui/src/lib/providers.ts';
import { coins } from '../../plugins/story/coins.mjs';
import { Cost } from './Cost.tsx';
import { guest, there } from './online.ts';
import { by, language } from './tongue.ts';

type Kind = 'image' | 'video' | 'tts' | 'music';
type Price = { amount: number; unit: 'picture' | 'second' | 'minute' | 'piece'; currency: string } | null;
type Used = {
  kind: Kind;
  via: string | null;
  model: string;
  name: string;
  price: Price;
  faces?: { name: string; price: Price };
  off: boolean;
};
const SECONDS = 5; // a shot, as its price is said everywhere
const say = {
  title: () => by({ zh: '媒体模型', en: 'Media models', ja: 'メディアモデル', ko: '미디어 모델', es: 'Modelos de medios' }),
  scenes: () => by({ zh: '场景', en: 'Scenes', ja: 'シーン', ko: '장면', es: 'Escenas' }),
  faces: () => by({ zh: '人物', en: 'People', ja: '人物', ko: '인물', es: 'Personajes' }),
  image: () => by({ zh: '图片', en: 'Pictures', ja: '画像', ko: '그림', es: 'Imágenes' }),
  video: () => by({ zh: '视频', en: 'Video', ja: '動画', ko: '영상', es: 'Vídeo' }),
  tts: () => by({ zh: '配音', en: 'Voices', ja: '音声', ko: '음성', es: 'Voces' }),
  music: () => by({ zh: '音乐', en: 'Music', ja: '音楽', ko: '음악', es: 'Música' }),
  off: () => by({ zh: '已关闭', en: 'Off', ja: 'オフ', ko: '꺼짐', es: 'Desactivado' }),
  none: () => by({ zh: '未连接', en: 'Not connected', ja: '未接続', ko: '연결 안 됨', es: 'Sin conectar' }),
};
const per = (unit: NonNullable<Price>['unit']) =>
  ({
    picture: () => by({ zh: '张', en: 'picture', ja: '枚', ko: '장', es: 'imagen' }),
    second: () => by({ zh: `${SECONDS} 秒`, en: `${SECONDS} s`, ja: `${SECONDS} 秒`, ko: `${SECONDS}초`, es: `${SECONDS} s` }),
    minute: () => by({ zh: '分钟', en: 'minute', ja: '分', ko: '분', es: 'minuto' }),
    piece: () => by({ zh: '段', en: 'piece', ja: '曲', ko: '곡', es: 'pieza' }),
  }[unit]());
const sumOf = ({ amount, unit }: NonNullable<Price>) => (unit === 'second' ? amount * SECONDS : amount);
const inWords = (price: NonNullable<Price>) => `${coins(sumOf(price), price.currency, language())} / ${per(price.unit)}`;

const models = '/api/pominis/making/any/models';
/** Asked for anew when something else was chosen; `story`: what a story's own scenes are made with. */
function useUsed(sign: string, story = false): Used[] | null {
  const [used, set] = React.useState<Used[] | null>(null);
  React.useEffect(() => {
    let off = false;
    void fetch(story ? `${models}?story` : models)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (said) => !off && said && set(said.models),
        () => {},
      );
    return () => {
      off = true;
    };
  }, [sign, story]);
  return used;
}
/** The price beside each name of their menu, whose lines carry their service and model. */
function Prices({ kind }: { kind: Kind }) {
  const [rows, set] = React.useState<Record<string, { price: Price }>>({});
  React.useEffect(() => {
    void fetch(`${models}?kind=${kind}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (said) => said && set(said.prices),
        () => {},
      );
  }, [kind]);
  return (
    <style>
      {Object.entries(rows)
        .map(([key, { price }]) =>
          price ? `.pmm-menu [data-model=${JSON.stringify(key)}]::after{content:${JSON.stringify(inWords(price))}}` : '',
        )
        .join('\n')}
    </style>
  );
}

const BUTTON = '[data-testid="home-models"]';
const PICKED = 'pominis.picked';
type Picked = { kind: Kind; key: string; via: string };
/** What a guest chose, or somebody whose own Studio was still waking (../web/ipc.js): it is chosen once the page is theirs. */
const pickedBefore = (): Picked | null => {
  const kept = guest() ? null : sessionStorage.getItem(PICKED);
  if (kept) sessionStorage.removeItem(PICKED);
  return kept ? JSON.parse(kept) : null;
};

/** The box is that of an interactive series: what is said here is what makes one. */
export function Models({ trigger, onSettings }: { trigger(open: boolean, press: () => void): React.ReactNode; onSettings(): void }) {
  const [open, setOpen] = React.useState(false);
  const [kind, setKind] = React.useState<Kind | null>(null);
  const services = useProviders();
  const { state } = services;
  const used = useUsed(JSON.stringify([open, state?.use, state?.model]), true);
  const chosen = (one: Kind) => {
    const now = state?.defaults?.[one];
    return Boolean(now && 'chosen' in now && now.chosen);
  };
  /* what a story uses where nothing was chosen; pictures are drawn by two, so none of them is ticked */
  const usual = kind && kind !== 'image' && !chosen(kind) ? used?.find((one) => one.kind === kind) : null;
  /* the list of models is far higher than the small one: it stands on the side of the button where more of it is seen */
  const [side, setSide] = React.useState<'auto' | 'top' | 'bottom'>('auto');
  const into = (one: Kind) => {
    const at = document.querySelector(BUTTON)?.getBoundingClientRect();
    if (at) setSide(at.top > window.innerHeight - at.bottom ? 'top' : 'bottom');
    setKind(one);
  };
  const ready = Boolean(state);
  React.useEffect(() => {
    const before = ready ? pickedBefore() : null;
    if (before) void services.chooseModel(before.kind as never, before.key, before.via);
  }, [ready]);
  /* nobody has to connect anything online: also before one is signed in, or while one's own Studio wakes, these are the models one makes with */ const theirs =
    React.useMemo(
      () =>
        state && guest()
          ? { ...state, providers: state.providers.map((one) => ({ ...one, source: one.source ?? ('file' as const) })) }
          : state,
      [state],
    );
  const back = () => {
    setKind(null);
    setSide('auto');
  };
  const show = (on: boolean) => {
    setOpen(on);
    back();
  };
  const row = (key: string, label: string, one: Used, name: string, price: Price) => (
    <button key={key} type="button" data-testid={`home-model-${key}`} onClick={() => into(one.kind)}>
      <span>{label}</span>
      <b>{one.off ? say.off() : name || say.none()}</b>
      {!one.off &&
        price &&
        (price.currency === 'credits' ? <Cost sum={sumOf(price)} tip={inWords(price)} /> : <small>{inWords(price)}</small>)}
      <ChevronRight size={14} aria-hidden />
    </button>
  );
  return (
    <Popover
      open={open}
      onOpenChange={show}
      placement={side}
      clampToViewport
      onEscapeKeyDown={() => (kind ? back() : show(false))}
      trigger={trigger(open, () => show(!open))}
    >
      <div className="of-menu pmm" role="dialog" aria-label={say.title()} data-testid="home-models-list">
        {kind ? (
          <>
            <header>
              <button type="button" onClick={back}>
                <ChevronLeft size={14} aria-hidden />
                {say[kind]()}
              </button>
            </header>
            <div className="pmm-menu" data-usual={(kind === 'image' && !chosen(kind)) || undefined}>
              <Prices kind={kind} />
              <ModelMenu
                verb={kind}
                state={theirs}
                pick={usual ? { via: usual.via ?? 'openfilm', model: usual.model } : null}
                onPick={(chosen) => {
                  back();
                  if (guest()) {
                    if (chosen)
                      sessionStorage.setItem(PICKED, JSON.stringify({ kind, key: keyOf(chosen.via, chosen.model), via: chosen.via }));
                    return there().signIn?.('/');
                  }
                  if (chosen) void services.chooseModel(kind as never, keyOf(chosen.via, chosen.model), chosen.via);
                }}
                onConnect={() => {
                  show(false);
                  if (guest()) there().signIn?.('/');
                  else onSettings();
                }}
              />
            </div>
          </>
        ) : (
          used?.flatMap((one) =>
            one.kind !== 'image'
              ? [row(one.kind, say[one.kind](), one, one.name, one.price)]
              : one.faces
              ? [row('scenes', say.scenes(), one, one.name, one.price), row('faces', say.faces(), one, one.faces.name, one.faces.price)]
              : [row('image', say.image(), one, one.name, one.price)],
          )
        )}
      </div>
    </Popover>
  );
}
