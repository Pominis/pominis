/**
 * The one row we add to OpenFilm's Settings, Agents: a key of OpenRouter, typed once and tried at once. With it their own assistant writes
 * (its "own key"; the roster tries the model with one small question), and their service for OpenRouter draws, speaks and makes music. With
 * theirs alone one types the same key twice, in two places, with an address and the name of a model. Both keep it where OpenFilm keeps such
 * keys. Which model writes and what that costs: ../money/writer.mjs.
 */
import * as React from 'react';
import { KeyRound } from 'lucide-react';
import {
  SettingsButton,
  SettingsField,
  SettingsItem,
  SettingsStatus,
  settingsError,
  settingsLink,
} from '../../packages/openfilm/studio/ui/src/components/settings/ui.tsx';
import { agents, useAssistant } from './useAssistant.ts';
import { told } from './tongue.ts';

interface Known {
  address: string;
  keys: string;
  model: string;
  name: string;
  context: number;
  story: [number, number];
}
const WORDS = {
  zh: {
    title: '一个密钥，全部可用',
    how: ({ name, story: [from, to] }: Known) =>
      `一个 OpenRouter 密钥可用于写作、图片、配音和音乐。${name} 负责写作，每个故事约 $${from}–${to}（按公布价格估算）；图片和配音在生成前显示价格。`,
    field: 'OpenRouter 密钥',
    get: '获取密钥',
    go: '连接',
    going: '正在验证…',
    on: '已连接',
    enter: '输入密钥…',
    other: '更换…',
    wrong: {
      refused: 'OpenRouter 未接受此密钥，请检查是否复制完整。',
      credit: '密钥有效，但账户余额不足。请在 OpenRouter 充值后重试。',
      away: '无法连接 OpenRouter，请检查网络后重试。',
      other: (said: string) => `连接失败。OpenRouter 返回：${said}`,
    },
  },
  en: {
    title: 'One key for everything',
    how: ({ name, story: [from, to] }: Known) =>
      `One OpenRouter key covers writing, pictures, voices and music. ${name} writes, about $${from} to $${to} a story, estimated from the published price. Pictures and voices show their price before you start.`,
    field: 'OpenRouter key',
    get: 'Get a key',
    go: 'Connect',
    going: 'Checking…',
    on: 'Connected',
    enter: 'Enter a key…',
    other: 'Change…',
    wrong: {
      refused: 'OpenRouter does not accept this key. Check that it was copied in full.',
      credit: 'The key is valid, but the account has no credit. Add some at OpenRouter and try again.',
      away: 'OpenRouter cannot be reached. Check the connection and try again.',
      other: (said: string) => `Connection failed. OpenRouter says: ${said}`,
    },
  },
};
export type Key = (typeof WORDS)['zh'];
const why = ({ code, error = '' }: { code?: string; error?: string }, wrong: Key['wrong']) =>
  code === 'key-refused'
    ? wrong.refused
    : code === 'unreachable'
    ? wrong.away
    : /credit|402|insufficient|balance/i.test(error)
    ? wrong.credit
    : wrong.other(error.slice(0, 160));

/** `onDone`: who came here while nobody could write goes back as soon as somebody can, whoever it is. */
export function OneKey({ onDone }: { zh?: boolean; onDone(): void }) {
  const say: Key = told('key', WORDS);
  const { ready, list } = useAssistant();
  const [known, setKnown] = React.useState<Known | null>(null);
  const [key, setKey] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [wrong, setWrong] = React.useState('');
  const nobody = React.useRef(false);
  React.useEffect(() => {
    void fetch('/api/pominis/key')
      .then((res) => (res.ok ? res.json() : null))
      .then(setKnown, () => {});
  }, []);
  React.useEffect(() => {
    if (ready === false) nobody.current = true;
    else if (ready && nobody.current && !busy) onDone();
  }, [ready, busy]);
  if (!known || !agents()?.saveOwnModel) return null;
  const had = list.find((one) => one.id === 'byok')?.byok?.models.find((one) => one.baseUrl === known.address && one.model === known.model);
  const connect = async (event: React.FormEvent) => {
    event.preventDefault();
    const typed = key.trim();
    if (!typed || busy) return;
    setBusy(true);
    setWrong('');
    try {
      // the writer first: a wrong key is found with the first small question, and then nothing is kept
      const said = await agents()!.saveOwnModel!({
        ...(had ? { id: had.id } : {}),
        name: known.name,
        format: 'chat',
        baseUrl: known.address,
        model: known.model,
        key: typed,
        context: known.context,
        levels: ['auto', 'low', 'medium', 'high'],
        effort: 'auto',
      });
      if (!said.ok) setWrong(why(said, say.wrong));
      else {
        const kept = await fetch('/api/providers/openrouter/key', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ key: typed }),
        });
        if (!kept.ok) throw new Error((await kept.json().catch(() => null))?.error ?? String(kept.status));
        setKey('');
        setOpen(false);
        window.dispatchEvent(new Event('pominis:making'));
      }
    } catch (error) {
      setWrong(say.wrong.other(error instanceof Error ? error.message : String(error)));
    }
    setBusy(false);
  };
  const field = open || ready === false;
  return (
    <div className="mb-8 border-b border-[var(--border)]" data-testid="one-key">
      <SettingsItem
        mark={<KeyRound size={16} />}
        title={say.title}
        badge={had ? <SettingsStatus>{say.on}</SettingsStatus> : null}
        description={say.how(known)}
        control={field ? null : <SettingsButton onClick={() => setOpen(true)}>{had ? say.other : say.enter}</SettingsButton>}
      >
        {field ? (
          <form className="flex flex-col gap-2 pl-[52px]" onSubmit={(event) => void connect(event)}>
            <div className="flex gap-2">
              <SettingsField
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={key}
                disabled={busy}
                aria-label={say.field}
                placeholder="sk-or-…"
                data-testid="one-key-field"
                onChange={(event) => {
                  setKey(event.target.value);
                  setWrong('');
                }}
              />
              <SettingsButton type="submit" variant="primary" className="h-10" disabled={busy || !key.trim()} data-testid="one-key-go">
                {busy ? say.going : say.go}
              </SettingsButton>
            </div>
            {wrong ? (
              <p role="alert" className={settingsError}>
                {wrong}
              </p>
            ) : null}
            <a href={known.keys} target="_blank" rel="noreferrer" className={`${settingsLink} self-start text-[13.5px]`}>
              {say.get} ↗
            </a>
          </form>
        ) : null}
      </SettingsItem>
    </div>
  );
}
