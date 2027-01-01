/**
 * What OpenFilm says of where a key is and what runs where is true on somebody's own computer ("stays in this computer's keychain"). Online the online Studio's server keeps it
 *: there these sentences are others. By their names in OpenFilm's texts; only a text that speaks of a computer is changed (rules.mjs `named`).
 */
export const ONLINE = {
  connectorAddNote: {
    en: "Any service's MCP server, by its https address. Sign in to it once in your browser, or enter the key the service gives you.",
    'zh-CN': '输入服务的 MCP 服务器地址（https）。在浏览器中登录一次；如服务提供密钥，请填在下方。',
    ja: 'サービスの MCP サーバーのアドレス（https）を入れます。ブラウザで一度サインインするか、サービスが発行するキーを入れます。',
    ko: '서비스의 MCP 서버 주소(https)를 넣으세요. 브라우저에서 한 번 로그인하거나 서비스가 발급한 키를 넣습니다.',
    es: 'El servidor MCP de cualquier servicio, por su dirección https. Inicia sesión una vez en el navegador o pon la clave que te da el servicio.',
  },
  connectorKeyNote: {
    en: '{name} connects with a key it gives you, not a sign-in in your browser. The key is stored encrypted and is sent to {name} alone.',
    'zh-CN': '{name} 使用其提供的密钥连接，无需在浏览器中登录。密钥加密保存，仅发送给 {name}。',
    ja: '{name} はブラウザでのサインインではなく、{name} が発行するキーで接続します。キーは暗号化して保存され、{name} にだけ送られます。',
    ko: '{name}은(는) 브라우저 로그인 대신 {name}이(가) 발급하는 키로 연결합니다. 키는 암호화되어 저장되고 {name}에만 전송됩니다.',
    es: '{name} se conecta con una clave que te da, no con un inicio de sesión en el navegador. La clave se guarda cifrada y solo se envía a {name}.',
  },
  connectorKeyStep1: {
    en: 'Connect and paste the key {name} gives you. It is stored encrypted and goes to {name} alone.',
    'zh-CN': '点击「连接」，粘贴 {name} 提供的密钥。密钥加密保存，仅发送给 {name}。',
    ja: '「接続」を押して {name} のキーを貼り付けます。キーは暗号化して保存され、{name} にだけ送られます。',
    ko: '「연결」을 누르고 {name}의 키를 붙여 넣습니다. 키는 암호화되어 저장되고 {name}에만 전송됩니다.',
    es: 'Pulsa Conectar y pega la clave que te da {name}. Se guarda cifrada y solo va a {name}.',
  },
  pluginRuns: {
    en: 'Allow it to run',
    'zh-CN': '允许运行',
    ja: '実行を許可',
    ko: '실행 허용',
    es: 'Permitir que se ejecute',
  },
  where: {
    en: 'Every turn is kept with its project, whether or not this is on.',
    'zh-CN': '无论是否开启，每一轮都会随项目保存。',
    ja: 'この設定に関係なく、すべてのターンはプロジェクトに保存されます。',
    ko: '이 설정과 관계없이 모든 턴은 프로젝트에 보관됩니다.',
    es: 'Cada turno se guarda con su proyecto, esté o no activado.',
  },
};
const HERE = /computer|电脑|本机|コンピュ|컴퓨터|ordenador|equipo/i;
/** `text`: a file of their texts; every one of these sentences becomes two, and the page says the one that is true where it stands. */
export function whereItStands(text, language) {
  let found = 0;
  const out = text.replace(/\b(\w+): (["'])((?:\\.|(?!\2).)*)\2/g, (all, key, _, inside) => {
    const words = Object.hasOwn(ONLINE, key) && HERE.test(inside) && ONLINE[key][language];
    if (!words) return all;
    found += 1;
    return `${key}: (ONLINE ? ${JSON.stringify(words)} : ${all.slice(key.length + 2)})`;
  });
  return { out, found };
}
