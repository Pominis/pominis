/** What the stand-in assistant writes: one small story in Chinese and one in English, an outline each and the text of every scene. */
import { readFileSync } from 'node:fs';
const fromSkill = () => JSON.parse(readFileSync(new URL('dead-a.json', import.meta.url), 'utf8'));

const ZH = {
  title: '十分钟',
  language: 'zh-CN',
  aspect: '9:16',
  length: 'normal',
  premise: '婚礼前十分钟，有人把一封信塞给新娘林夏：三年前的雨夜，开车的不是她坐牢的弟弟。她得在音乐响起以前弄清，自己要嫁的是谁。',
  truth: '开车的是新郎周叙。周母出钱让弟弟顶罪，那笔钱付了林夏母亲的手术费。周叙先是因为愧疚接近她，后来才是真的。',
  people: [
    { name: '林夏', you: true, about: '新娘。想要一个家，也想还弟弟清白。话短，越慌越客气。' },
    { name: '周叙', about: '新郎。想说，又怕一说就什么都没了。话常停在半句。' },
    { name: '林舟', about: '弟弟，上个月出狱。瞒着自己收过钱，拿玩笑挡话。' },
    { name: '何姐', about: '酒店清洁工，死者的妻子。不要钱，只要一句真话。' },
    { name: '周母', about: '新郎的母亲。什么都安排好了，只差没有人再提。笑着说话。' },
    { name: '司仪', about: '只听得见声音，把每一句话都说得喜气洋洋。' },
  ],
  variables: { card: { type: 'bool', initial: false, x: { name: '存储卡', values: { true: '在你手里', false: '还在柜子里' } } } },
  start: 's1',
  nodes: {
    s1: {
      kind: 'scene',
      title: '还有十分钟',
      what: '何姐推着布草车进化妆间，把信塞进林夏手里，信里夹着一把柜子钥匙。门外有人敲门催她。',
      next: 'c1',
    },
    c1: {
      kind: 'choice',
      title: '先去哪',
      prompt: '信在你手里，先去哪？',
      timer: 10,
      default: 'b',
      options: [
        { id: 'a', label: '从后门去开那个柜子', then: '你拿到录像，但周叙不知道你起了疑心。', to: 's2', do: [{ set: 'card', to: true }] },
        { id: 'b', label: '拿着信去问周叙', then: '你当面看见他的脸，柜子却来不及开了。', to: 's3' },
      ],
    },
    s2: {
      kind: 'scene',
      title: '十七号柜',
      what: '员工更衣室。旧平板上只有雨声、撞击声，然后是周叙的声音。林夏把卡塞进捧花。',
      next: 's4',
    },
    s3: { kind: 'scene', title: '他的领口', what: '周叙解开领口，露出安全带勒出的旧疤。他只说了半句，门外的人就进来了。', next: 's4' },
    s4: { kind: 'scene', title: '楼梯间', what: '林舟坐在台阶上，西装不合身。他承认收过钱，求姐姐别说出去。音乐响了。', next: 'c2' },
    c2: {
      kind: 'choice',
      title: '所有人都在等',
      prompt: '司仪把话筒递过来。',
      timer: 10,
      default: 'b',
      options: [
        { id: 'a', label: '把话筒递给周叙', then: '由他决定说不说。你手里有没有卡，他看得出来。', to: 'b1' },
        { id: 'b', label: '说「我愿意」', then: '婚礼保住了，何姐一直站在最后一排。', to: 's7' },
      ],
    },
    b1: { kind: 'branch', title: '卡在不在你手里', cases: [{ if: { var: 'card', is: '==', value: true }, to: 's5' }], else: 's6' },
    s5: { kind: 'scene', title: '捧花', what: '周叙看见白玫瑰里露出的一角黑色，把写好的誓词折起来放回口袋。', next: 'e1' },
    s6: { kind: 'scene', title: '半句话', what: '周叙对着话筒开了个头，看了一眼母亲，剩下半句换成了谢谢大家。', next: 'e2' },
    s7: { kind: 'scene', title: '敬酒', what: '何姐换了服务员的衣服，端着托盘停在主桌旁边，什么也不说，只看着林夏。', next: 'c3' },
    c3: {
      kind: 'choice',
      title: '那封信',
      prompt: '信还在你的手套里。',
      options: [
        { id: 'a', label: '放回托盘', on: '托盘', then: '她会知道你看过了，也知道你选了什么。', to: 's9' },
        { id: 'b', label: '站起来念', on: '那封信', then: '主桌上每一个人都会听见。', to: 's8' },
      ],
    },
    s8: { kind: 'scene', title: '第一行', what: '林夏念出信的第一行。周母的筷子停住了，周叙站起来，走到何姐面前。', next: 'e4' },
    s9: { kind: 'scene', title: '空托盘', what: '林夏把信放回托盘。何姐把杯子递给她，看着她一口一口喝完。', next: 'e3' },
    e1: { kind: 'ending', title: '他自己说了', what: '大厅里只剩雨声。林舟第一个站了起来。' },
    e2: { kind: 'ending', title: '他没有说', what: '掌声盖过了布草车的轮子声。何姐把车推出了大厅。' },
    e3: {
      kind: 'ending',
      title: '礼成',
      what: '何姐把信收进口袋，说新婚快乐。那天晚上，林夏没有睡。',
      remarks: [
        { by: '何姐', text: '她喝完了，一口也没有剩。' },
        { by: '林舟', text: '我姐知道了。她没有问我第二遍。', if: { picked: 'c1.a' } },
      ],
      message: {
        by: '何姐',
        text: '床单我换好了。那封信我没有烧。',
        replies: [
          { label: '留着吧。', answer: '嗯。' },
          { label: '烧了它。', answer: '等你自己来烧。' },
        ],
      },
    },
    e4: { kind: 'ending', title: '他还等着吃饭', what: '周叙叫了她一声何姐，然后把那天的事从头说起。饺子一口也没有人动。' },
  },
  other: ['让我演弟弟，姐姐什么都不知道', '信是新郎自己写的'],
};
const ZH_TEXT = {
  s1: '化妆间。镜子四周的灯很亮。林夏自己扣着最后一颗扣子。\n门开了一条缝，何姐推着布草车挤进来，把一封信塞进她手里。\n何姐：看完再出去。\n林夏：您是……\n何姐：三年前那个雨夜，我丈夫在路边等车。\n信封里滑出一把小钥匙，牌子上写着 17。\n林夏：我弟弟已经坐过牢了。\n何姐：所以我来问你，不问他。\n有人敲门，三下，不轻不重。',
  s2: '员工更衣室，灯管一闪一闪。林夏提着裙摆，把钥匙插进十七号柜。\n柜子里只有一台旧平板。\n雨声。急刹车。一声闷响。\n周叙：妈，他不动了。\n林夏按了暂停，又按了播放。\n周母：让小舟坐到驾驶座上去。\n她抽出存储卡，拨开捧花里的白玫瑰，塞进去。',
  s3: '休息室。周叙背对着门，在系袖扣。\n林夏把信放在他面前的桌上。\n林夏：您能解开领口吗？\n周叙：小夏，还有五分钟。\n林夏：麻烦您。\n他解开两颗扣子。锁骨上一道斜斜的旧疤。\n周叙：那天是我……\n门开了，周母笑着看了看表。',
  s4: '消防楼梯。林舟坐在台阶上，西装的袖子长出一截。\n林舟：姐，你今天像个有钱人。\n林夏：你收了多少？\n林舟：够妈做一次手术。\n楼下传来布草车的轮子声，一格一格。\n林舟：你别说出去。我都坐完了，不亏。\n大厅里，音乐响了。',
  s5: '台上的灯很热。周叙接过话筒，另一只手去牵林夏。\n捧花歪了一下。白玫瑰里露出一角黑色。\n周叙：……\n司仪：新郎太激动了，大家给点掌声！\n林夏：你慢慢说。\n周叙把誓词折起来，放回口袋。\n周叙：三年前的六月九号，下着雨。\n~那场雨下了一整夜。\n第一排，周母站了起来。',
  s6: '台上的灯很热。周叙接过话筒，手心里全是汗。\n周叙：我有一件事，一直没有……\n第一排，周母轻轻咳了一声。\n林夏：没有什么？\n周叙看着她，又看了一眼第一排。\n周叙：一直没有好好谢谢大家。\n大厅里笑了，有人吹口哨。\n最后一排，何姐弯下腰，松开了布草车的刹车。',
  s7: '主桌。周母给林夏夹了一块鱼。\n周母：以后就是一家人了。\n一只托盘停在林夏手边。端托盘的人是何姐，换了服务员的衣服。\n周叙：谢谢，放这儿就行。\n何姐没有走。\n周母：还有事吗？\n何姐：我等新娘子喝完。\n林夏的手套里，信纸硌着手心。',
  s9: '林夏把信折好，放回托盘上，压在杯子底下。\n何姐：看完了？\n林夏：看完了。\n何姐把杯子端起来，递到她手里。\n何姐：那就喝吧，新娘子。\n周叙：我替她喝。\n何姐：这一杯是给她的。\n林夏一口一口喝完，把空杯子放回去。',
  s8: '林夏站起来。椅子在地上划了一声。\n林夏：我念一行，就一行。\n林舟：姐。\n林夏：「他那天出门，说家里还等他吃饭。」\n周母的筷子停在半空。\n周母：小夏喝多了。\n周叙站起来，绕过半张桌子，走到何姐面前。\n周叙：那天您包的什么馅？',
};
const EN_TEXT = {
  s1: 'A front room, the curtains half drawn. Rosa plays her way up an old upright. One note is dead.\nShe shines a torch inside. Behind the hammer an envelope is taped to the wood, thick with banknotes.\nA floorboard creaks. A girl of ten stands in the doorway with an apple, one bite gone.\nThe Girl: He counts everything in this house.\nRosa: And this?\nThe Girl: He never learned to play.\nRosa: When is he back?\nThe girl looks at the clock and not at Rosa.\nThe Girl: He is never late.',
  s2: "Rosa presses the tape flat with her thumb and strikes the A. A wooden knock.\nThe Girl: Can you mend it?\nRosa: Not with that behind it.\nThe Girl: Then don't mend it.\nRosa: He is paying me to mend it.\nThe Girl: Say it is old.\nTyres on gravel. The girl pulls the lid down so slowly that it makes no sound, and wipes the apple off the wood with her sleeve.",
  s3: "The girl puts the apple down before she takes the envelope. She counts without touching the notes, her lips moving.\nThe Girl: Two more weeks. Then it's two tickets.\nRosa: Where to?\nThe Girl: Mum says not in the house.\nShe pushes it under her jumper and folds her arms over it.\nRosa strikes the A. It fills the room.\nThe Girl: Not so loud.\nTyres on gravel. The girl does not breathe until the note is gone.",
  s4: 'The father comes in with his coat on and lays the fee on the lid, coin by coin, squaring the edges.\nThe Father: Forty. That is what you said on the telephone.\nRosa: Forty.\nThe Father: On the telephone.\nRosa: Yes.\nHe lifts the lid. His finger comes to rest on the A. He does not press it.\nThe Father: And what was wrong with it?\nBehind him the girl looks at Rosa.',
  s5: 'The father turns round. He goes down on one knee, so that his eyes are where hers are.\nThe Father: Well?\nThe Girl: I put a coin in.\nThe Father: A coin.\nThe Girl: To hear what it does.\nThe Father: Which coin?\nThe girl opens her mouth. Rosa already has one arm in her coat.\nThe Father: There is no hurry, is there?',
  s6: 'He sits down, pulls up his cuffs and presses the A. It rings, and he lets it ring to its end.\nThe Father: There. A moth.\nRosa: A moth.\nThe girl stands with her arms folded over her jumper.\nThe Father: Are you cold?\nThe Girl: No.\nHe takes a key from his ring and holds it out to Rosa on his palm.\nThe Father: Come when nobody is in. And tell me what you find.',
  s7: "He sits down, pulls up his cuffs and presses the A. A knock on wood.\nThe Father: A moth.\nHe takes the torch out of Rosa's hand and bends over the strings. For a while one sees only his back.\nThe Girl: Can I go up?\nThe Father: No.\nTape tears. He lays the envelope beside the forty, edge to edge.\nThe Father: Whose is this?\nNobody's hands move.",
  s9: 'Rosa lays the key on the lid, beside the forty.\nThe Father: You are a careful woman.\nRosa: I tune pianos.\nHe takes a card from his pocket, writes her name on it and strikes it out.\nThe Father: My daughter will see you to the door.\nThe girl walks ahead, her arms folded over her jumper.\nThe Girl: You forgot your torch.\nRosa: Keep it. It is good for two weeks.',
  s10: "Rosa puts her hand on the envelope.\nRosa: Mine.\nThe Father: Yours. In my piano.\nRosa: In your piano.\nThe Father: How does a tuner's money come into my piano?\nThe girl opens her mouth. Rosa shakes her head.\nThe Father: I will ask it once more.\nRosa: I put it there. I wanted to see whether you look.",
  s11: "Nobody says a word. The father turns to the girl.\nThe Father: Hold out your hands.\nHe counts the notes into them, one by one.\nThe Father: Twenty. Forty. Sixty.\nThe girl looks at Rosa all the while.\nThe Father: Is that all of it?\nThe Girl: I can't count that far.\nThe Father: Then we begin again.",
  s8: 'Two weeks later. Rosa unlocks the door. Nobody answers.\nThe hall is swept. On the shoe rack one shelf is empty.\nShe goes to the piano and strikes the A. It rings through every room.\nThe telephone on the wall begins. She lets it ring four times.\nThe Father: You are there. Good.\nRosa: I am here.\nThe Father: Tell me what you see. Everything, please.\nOn the lid lies an apple, one bite gone.',
};
/** A scene that is filmed: three lines somebody says, and three one sees. */
export const brief = (text) => {
  const left = { said: 3, seen: 3 };
  return text
    .split('\n')
    .filter((line) => (left[/^[（(]/.test(line) ? 'seen' : 'said'] -= 1) >= 0)
    .join('\n');
};
/** Which of the two stories somebody asks for, also with the presses of the card: the longer one, a visual novel (`first`), or the one that is filmed; null: they say nothing of it, and a new one is filmed, as every series is. */
export const kindSaid = (words) =>
  /互动电影|interactive film|インタラクティブ映画|인터랙티브 영화|película interactiva|短片|short film/i.test(words)
    ? 'film'
    : /视觉小说|visual novel|ビジュアルノベル|비주얼 노벨|novela visual/i.test(words)
    ? 'first'
    : null;
/** `kind`: first, film, short, other. */
export function outlineFor(zh, kind = 'first') {
  const one = structuredClone(zh ? ZH : fromSkill());
  if (!zh) {
    one.nodes.e1.remarks = [
      { by: 'The Girl', text: 'She put it back where it was. Then she told him to ask me.', if: { picked: 'c1.a' } },
      { by: 'The Girl', text: 'She gave it back to me. Then she told him to ask me.', if: { picked: 'c1.b' } },
    ];
    one.nodes.e3.message = {
      by: 'The Girl',
      text: 'There is a piano at the new school. One note is dead.',
      replies: [
        { label: "Don't look behind it.", answer: 'I did. It was a moth.' },
        { label: 'Who mends it?', answer: 'Nobody. I like it dead.' },
      ],
    };
  } // the example of the skill has neither, or every story would
  if (kind === 'other') {
    one.title = zh ? '信是我写的' : 'The other side of the door';
    one.other = zh ? ['让我演弟弟，姐姐什么都不知道', '婚礼照常，信晚到一天'] : ['Play the father', "The envelope is Rosa's own"];
  }
  if (kind === 'short') {
    delete one.nodes.s4;
    if (zh) {
      delete one.nodes.c3;
      delete one.nodes.s8;
      delete one.nodes.e4;
      one.nodes.s7.next = 's9';
    } else for (const id of ['s5', 's9', 's10', 'c3', 'c4', 'e1', 'e2', 'e3']) delete one.nodes[id];
    for (const node of Object.values(one.nodes)) if (node.next === 's4') node.next = 'c2';
    if (!zh) {
      one.nodes.c2.options[1].to = 's11';
      one.nodes.s6.next = 's8';
      one.nodes.s7.next = 's11';
    }
    one.length = 'short';
  }
  if (kind === 'film') {
    // a short film: one choice less, and the scenes behind it
    if (zh) for (const id of ['c3', 's8', 'e4']) delete one.nodes[id];
    if (zh) one.nodes.s7.next = 's9';
    else for (const id of ['c4', 's10', 's11', 'e3', 'e4']) delete one.nodes[id];
    if (!zh) one.nodes.s7.next = 's9';
    one.length = 'film';
  }
  return one;
}
/** What nobody says is what one sees: a sentence each, in brackets; with a ~ it is told. */
const seen = (text, zh) =>
  text
    .split('\n')
    .flatMap((line) =>
      line.startsWith('~')
        ? [line.slice(1)]
        : /^[^，。.,]{1,12}(：|: )/.test(line)
        ? [line]
        : (zh ? line.match(/[^。]+。?/g) : line.match(/[^.]+\.?(?: |$)/g)).map((one) => (zh ? `（${one.trim()}）` : `(${one.trim()})`)),
    )
    .join('\n');
export const textOf = (zh, id) =>
  seen((zh ? ZH_TEXT : EN_TEXT)[id] ?? (zh ? '天黑了。\n林夏：走吧。\n没有人回答。' : 'It is dark.\nRosa: Come on.\nNobody answers.'), zh);

// ---------------------------------------------------------------- who and where, and the pictures of a scene

const LOOKS = {
  zh: {
    style: '电影感写实，浅景深，35 毫米胶片颗粒，颜色收着。',
    looks: [
      { name: '林夏', kind: 'person', look: '二十八岁的新娘，鹅蛋脸，黑发盘起，白色长婚纱，头纱，嘴唇抿着。' },
      { name: '周叙', kind: 'person', look: '三十一岁的新郎，黑色短发侧分，深蓝西装，酒红领带，眉头总是有一点皱。' },
      { name: '林舟', kind: 'person', look: '二十四岁的弟弟，瘦，头发乱，有胡茬，灰西装不合身，袖子长出一截。' },
      { name: '何姐', kind: 'person', look: '五十三岁的清洁工，灰白头发盘在头顶，青绿色工作服，米色围裙，眼角皱纹很深。' },
      { name: '周母', kind: 'person', look: '五十六岁的母亲，酒红色长裙，珍珠项链，短发，笑得很周到。' },
      { name: '化妆间', kind: 'place', look: '酒店化妆间，一面大镜子，四周一圈灯泡，木台面上散着口红和粉扑。' },
      { name: '更衣室', kind: 'place', look: '员工更衣室，一排青绿色铁皮柜，头顶一根日光灯管。' },
      { name: '楼梯间', kind: 'place', look: '消防楼梯，水泥台阶，红色扶手，绿色出口灯。' },
      { name: '宴会厅', kind: 'place', look: '酒店宴会厅，红地毯，拱窗，一盏大吊灯，白色长台。' },
      { name: '司仪', kind: 'voice' },
    ],
  },
  en: {
    style: 'Quiet realism, shallow depth, 35 mm grain, muted colours.',
    looks: [
      { name: 'Rosa', kind: 'person', look: 'A piano tuner of about forty, chestnut bob, mustard work coat, dry tired eyes.' },
      { name: 'The Girl', kind: 'person', look: 'Ten years old, blond pigtails, coral jumper, jeans, watches everything.' },
      { name: 'The Father', kind: 'person', look: 'About fifty, grey hair, round glasses, long slate coat, very straight back.' },
      {
        name: 'The front room',
        kind: 'place',
        look: 'A narrow parlour, an old upright piano, one window with half drawn curtains, a standing lamp.',
      },
    ],
  },
};
/** How everybody sounds. */
const VOICES = {
  zh: {
    林夏: ['f', 'young', 'soft, polite, tense under it'],
    周叙: ['m', 'young', 'low, calm, hesitating'],
    林舟: ['m', 'young', 'casual, light, a little hoarse'],
    何姐: ['f', 'old', 'low, dry, slow, tired'],
    周母: ['f', 'middle', 'smooth, friendly, cold'],
    司仪: ['m', 'middle', 'energetic, professional announcer'],
  },
  en: {
    Rosa: ['f', 'middle', 'dry, tired, short'],
    'The Girl': ['f', 'child', 'quiet, quick'],
    'The Father': ['m', 'middle', 'deep, polite, exact, slow'],
  },
};
/** What only the plan of the first scene names, in the story that is filmed: it comes when everybody was drawn already, as a real one had it. */
const THING = {
  zh: { name: '那封信', kind: 'thing', look: '一封白色的旧信，信封边角磨毛了，没有写字，背面用透明胶带封着。' },
  en: { name: 'The envelope', kind: 'thing', look: 'A thick brown envelope, old, soft at the corners, taped shut, nothing written on it.' },
};
export const looksFor = (zh, voices = true, film = false) => {
  const one = structuredClone(LOOKS[zh ? 'zh' : 'en']);
  if (film) one.looks.push(THING[zh ? 'zh' : 'en']);
  if (voices)
    for (const look of one.looks) {
      const how = VOICES[zh ? 'zh' : 'en'][look.name];
      if (how) look.voice = { sex: how[0], age: how[1], how: how[2] };
    }
  if (voices && zh) one.narrator = { sex: 'f', age: 'middle', how: 'calm storyteller, close' };
  return one;
};
/** What one hears of the whole story. */
export const soundFor = (zh, scenes) => {
  const has = (id) => scenes.includes(id);
  return {
    music: {
      letter: {
        name: zh ? '那封信' : 'What is hidden',
        find: 'slow piano',
        prompt: 'Slow solo piano, few notes, a held breath, 60 bpm',
        seconds: 40,
      },
      hall: {
        name: zh ? '大厅' : 'Counting',
        find: 'uneasy strings',
        prompt: 'Soft strings with a low pulse, polite on top and uneasy below',
        seconds: 40,
      },
    },
    sounds: {
      knock: {
        name: zh ? '敲门' : 'Tyres on gravel',
        find: zh ? 'door knock' : 'tyres gravel',
        prompt: zh ? 'Three even knocks on a wooden door, close' : 'A car rolling to a stop on gravel, outside',
        seconds: 2,
      },
      ...(has('s4')
        ? {
            cart: {
              name: zh ? '布草车' : 'Coins',
              find: zh ? 'cart wheels' : 'coins wood',
              prompt: zh ? 'Small cart wheels clicking down a stairwell, far away' : 'Coins laid on wood one after the other',
              seconds: 6,
            },
          }
        : {}),
    },
    beds: {
      room: { name: zh ? '化妆间' : 'The front room', find: 'quiet room tone' },
      ...(has('s4') ? { below: { name: zh ? '楼下' : 'The street', find: 'distant street' } } : {}),
    },
    scenes: Object.fromEntries(
      scenes
        .map((id, n) => [
          id,
          {
            music: id === 's6' ? 'silence' : n % 5 < 3 || !has('s5') ? 'letter' : 'hall',
            bed: id === 's4' ? 'below' : 'room',
            ...(id === 's1'
              ? { sounds: [{ line: 1, at: 1, play: 'knock' }] }
              : id === 's4'
              ? {
                  sounds: [
                    { line: 2, play: 'cart' },
                    { line: 1, at: 0.5, play: 'knock' },
                  ],
                }
              : {}),
          },
        ])
        .map(([id, one]) => [id, one]),
    ),
  };
};
const WHERE = { s1: '化妆间', s2: '更衣室', s3: '化妆间', s4: '楼梯间' };
/** The scenes a command has asked plans for, as it prints them: how many pictures and views, the lines, and what one taps in the last picture. */
export const wanted = (printed) =>
  [
    ...printed.matchAll(
      /^- (s\w+) "[^"]*": (a list of its shots, )?at most (\d+) pictures, (?:about (\d+) views|each)[^\n]*\n {2}(.+)(?:\n {2}(Then one taps .+))?$/gm,
    ),
  ].map(([, scene, shots, most, views, rows, taps]) => ({
    scene,
    film: Boolean(shots),
    most: Number(most),
    views: Number(views),
    lines: rows.split(' | ').map((row) => {
      const [, line, seconds, text] = /^(\d+) \(([\d.]+) s\) (.*)$/.exec(row);
      return { line: Number(line), seconds: Number(seconds), text };
    }),
    taps: (taps ?? '')
      .split(/\. (?=Then one taps )/)
      .filter(Boolean)
      .flatMap((one) =>
        one
          .replace(/^Then one taps [^:]*: /, '')
          .split(' | ')
          .map((said) => {
            const [, key, thing] = /^([\w.]+): (.*)$/.exec(said);
            return { key, thing };
          }),
      ),
  }));
/** The plan of a scene from what the command prints about it: few pictures, more views, faces that come back, one that begins from another. */
/** With the hour and the light of the scene, as every plan has them. */
export const planFor = (zh, asked) => ({
  light: zh ? '晚上九点，窗外全黑；只有屋里的灯亮着' : 'Dusk in November, black windows; only the standing lamp is on',
  ...(asked.film ? shotList(zh, asked) : laid(zh, asked)),
});
/** Of a scene that is filmed: a picture for each line somebody says, of who says it, and one for every two or three that are only seen, as long as there is room. */
function shotList(zh, { scene, most, lines, taps = [] }) {
  const say = zh ? 'zh' : 'en';
  const place = zh ? WHERE[scene] ?? '宴会厅' : 'The front room';
  const names = LOOKS[say].looks.filter((one) => one.kind === 'person').map((one) => one.name);
  const speaks = ({ text }) => names.find((one) => new RegExp(`^${one}(?: ?[(（][^)）]*[)）])?[:：]`).test(text));
  const runs = lines.reduce((all, line) => {
    const last = all.at(-1);
    if (speaks(line) || !last || last.who) all.push({ who: speaks(line), lines: [line], shots: 1 });
    else last.lines.push(line);
    return all;
  }, []);
  for (let left = most - runs.length; left > 0; left -= 1) {
    const [longest] = runs
      .filter((one) => one.lines.length > one.shots)
      .sort((a, b) => b.lines.length / b.shots - a.lines.length / a.shots);
    if (!longest) break;
    longest.shots += 1;
  }
  const pictures = [];
  const views = [];
  for (const { who, lines: some, shots } of runs)
    for (let n = 0; n < shots; n += 1) {
      const { line, text } = some[Math.floor((n * some.length) / shots)];
      const id = String(pictures.length + 1);
      const thing = scene === 's1' && !who && pictures.length ? THING[say].name : null;
      pictures.push({
        id,
        prompt: who
          ? zh
            ? `半身，脸朝着我们：@${who}，在@${place}`
            : `Chest up, turned towards us: @${who} in @${place}`
          : thing
          ? zh
            ? `从上往下：桌上的@${thing}，在@${place}，画面里没有人，${text.slice(0, 16)}`
            : `From above: @${thing} on the wood, in @${place}, nobody in it, ${text.slice(0, 40)}`
          : zh
          ? `远景：@${place}，没有人，${text.slice(0, 16)}`
          : `Wide: @${place}, nobody in it, ${text.slice(0, 40)}`,
      });
      views.push({ line, show: id });
    }
  if (!taps.length) return { pictures, views };
  /* the last shot is that of what one taps: each thing where its numbers say, which the stand-in painter draws there */
  const spots = Object.fromEntries(
    taps.map(({ key, thing }, n) => [
      key,
      { thing, at: taps.length === 1 ? [0.5, 0.4, 0.44] : [n % 2 ? 0.72 : 0.28, 0.32 + 0.2 * Math.floor(n / 2), 0.34] },
    ]),
  );
  pictures.at(-1).prompt = `${zh ? `近景：@${place}，没有人。` : `Close: @${place}, nobody in it. `}${Object.values(spots)
    .map(({ thing, at }) => `${thing} (${at.join(', ')})`)
    .join(zh ? '；' : '; ')}`;
  return { pictures, views, taps: Object.fromEntries(Object.entries(spots).map(([key, { at }]) => [key, at])) };
}
function laid(zh, { scene, most: room, views: wish, lines, taps = [] }) {
  const most = room - (taps.length ? 1 : 0);
  const place = zh ? WHERE[scene] ?? '宴会厅' : 'The front room';
  const names = LOOKS[zh ? 'zh' : 'en'].looks.filter((one) => one.kind === 'person').map((one) => one.name);
  const pictures = [];
  const views = [];
  const faces = {};
  const who = (line) => names.find((one) => line.text.startsWith(one)) ?? names.find((one) => line.text.includes(one));
  const add = (prompt, like) => {
    const id = String(pictures.length + 1);
    pictures.push({ id, prompt, ...(like ? { like } : {}) });
    return id;
  };
  const cast = [...new Set(lines.map(who).filter(Boolean))];
  const wide = add(
    zh
      ? `远景：@${place}，${cast
          .slice(0, 2)
          .map((one) => `@${one}`)
          .join('和')}都在，隔着几步远，${lines[0].text.slice(0, 16)}`
      : `Wide, far: @${place}, ${cast
          .slice(0, 2)
          .map((one) => `@${one}`)
          .join(' and ')} a few steps apart, ${lines[0].text.slice(0, 40)}`,
  );
  const face = (name, line, first) => {
    const mine = (faces[name] ??= []);
    if (pictures.length < most) {
      const like = mine.length && !first && mine.length % 2 ? mine.at(-1) : undefined;
      mine.push(
        add(
          like
            ? zh
              ? '同一个画面，眼睛低下去，光暗了一点'
              : 'The same, the eyes go down, the light a little lower'
            : zh
            ? `${mine.length % 2 ? '脸部特写' : '半身'}：@${name}，在@${place}，${line.text.slice(-14)}`
            : `${mine.length % 2 ? 'Close on the face' : 'Chest up'}: @${name} in @${place}, ${line.text.slice(-36)}`,
          like,
        ),
      );
    }
    return mine.at(-1) ?? wide;
  };
  const show = (line, at, id, close) => {
    const last = views.at(-1);
    if (last && last.show === id && (last.close ?? null) === (close ?? null)) close = close === 'middle' ? 'top' : 'middle';
    views.push({ line, ...(at ? { at } : {}), show: id, ...(close ? { close } : {}) });
  };
  const all = lines.reduce((sum, line) => sum + line.seconds, 0);
  const each = all / wish;
  for (const line of lines) {
    const speaker = who(line) ?? cast[(line.line + 1) % cast.length];
    const count = Math.max(1, Math.round(line.seconds / each));
    for (let n = 0; n < count; n += 1) {
      const at = Math.round((line.seconds * n * 10) / count) / 10;
      const due = pictures.length < Math.ceil((most * (views.length + 2)) / wish);
      if (line.line === 1 && n === 0) show(1, 0, wide);
      else if (n % 2 && !due) show(line.line, at, wide, 'middle');
      else {
        const name = n % 2 ? cast.find((one) => one !== speaker) ?? speaker : speaker;
        show(line.line, at, due || !faces[name]?.length ? face(name, line, n === 0) : faces[name].at(-1), n % 2 ? 'top' : undefined);
      }
    }
  }
  if (zh && scene === 's8') show(lines.length, Math.round(lines.at(-1).seconds * 7) / 10, 's6.1'); // a picture of another scene once more
  if (!taps.length) return { pictures, views };
  // the last line has the picture in which one taps: each thing where its numbers say, which the stand-in painter draws there
  while (views.at(-1).line === lines.length) views.pop();
  const spots = Object.fromEntries(
    taps.map(({ key, thing }, n) => [
      key,
      { thing, at: taps.length === 1 ? [0.5, 0.4, 0.44] : [n % 2 ? 0.72 : 0.28, 0.32 + 0.2 * Math.floor(n / 2), 0.34] },
    ]),
  );
  const last = add(
    `${zh ? `近景：@${place}，没有人。` : `Close: @${place}, nobody in it. `}${Object.values(spots)
      .map(({ thing, at }) => `${thing} (${at.join(', ')})`)
      .join(zh ? '；' : '; ')}`,
  );
  views.push({ line: lines.length, show: last });
  if (views.length === 1) views[0].line = 1;
  const shown = new Set(views.map((one) => one.show));
  return {
    pictures: pictures.filter((one) => shown.has(one.id) || pictures.some((other) => other.like === one.id && shown.has(other.id))),
    views,
    taps: Object.fromEntries(Object.entries(spots).map(([key, { at }]) => [key, at])),
  };
}
