/** Everything making says to a person: why something was not made, and what that means for the purse. In Chinese and English here, in the others the Studio speaks in more.mjs. */
import { MORE } from './more.mjs';

export const both = (zh, en) => ({ zh, en, ...Object.fromEntries(['ja', 'ko', 'es'].map((one) => [one, MORE[en]?.[one] ?? en])) });
const NOTHING = both('本次未产生费用。', 'Nothing was charged.');
const WHY = {
  key: both('服务未接受此密钥，请在设置中检查。', 'The service does not accept the key. Check it in the settings.'),
  balance: both('余额不足。', 'There is not enough credit left.'),
  limit: both('此密钥已达到支出上限。', 'The key has reached its own spending limit.'),
  busy: both('服务繁忙，请稍后再试。', 'The service is busy. Try again later.'),
  refused: both('服务未接受此要求，请修改描述后重试。', 'The service did not accept this request. Try other words.'),
  shut: both(
    '服务拒绝了所有图片，此密钥可能没有使用该模型的权限。请在服务商处查看，或更换模型。',
    'The service rejects every picture. The key may have no permission for this model. Check with the service, or choose another model.',
  ),
  away: both('无法连接服务，请求未发送。', 'The service could not be reached; nothing was sent.'),
  plan: both('此声音需要服务商的付费套餐，请更换声音。', 'This voice needs a paid plan at the service. Choose another voice.'),
  maker: both('此模型的服务商出现故障，生成失败。请稍后再试。', 'The provider of this model has a problem right now. Try again later.'),
  before: both('已在发送前停止。', 'Stopped before anything was sent to the service.'),
  service: both('未连接支持此功能的服务，请在设置中选择。', 'No service that can do this is connected. Choose one in the settings.'),
  picture: both('原图片已不存在。', 'The source picture is gone.'),
};
/** Why something was not made, and what that means for the purse. */
export function reason(why) {
  if (why === 'unsure')
    return both(
      '服务未响应，生成与扣费状态未知。请先查看服务商账单；重试将再次计费。',
      'The service did not respond, so it may or may not have been made and charged. Check the bill of the service first. A retry is charged again.',
    );
  if (why === 'silent') return both('生成结果没有声音，可能已扣费。', 'The result has no sound. It may have been charged.');
  if (why === 'lost')
    return both(
      '已生成并扣费，但未能保存到此电脑。重试将再次计费。',
      'It was made and charged, but could not be saved on this computer. A retry is charged again.',
    );
  const one = WHY[why] ?? both('生成失败。', 'Generation failed.');
  return Object.fromEntries(
    Object.entries(one).map(([tongue, said]) => [tongue, `${said}${/^(zh|ja)$/.test(tongue) ? '' : ' '}${NOTHING[tongue]}`]),
  );
}
/** To an assistant that orders what nobody was told the price of: the person hears it first (till.mjs). */
export const priceFirst = (credits) =>
  `Not made: this takes about ${credits} credits, more than the person was told for this. Say in one sentence what you would make and that it takes about ${credits} credits, and stop. When they say yes, do it again.`;
/** What a request that is refused says. */
export const REFUSED = {
  scene_unknown: both('此场景不存在。', 'This scene does not exist.'),
  picture_unknown: both('本场没有此图片。', 'This scene has no such picture.'),
  redraw_moves: both('此内容为视频，仅图片支持重新生成。', 'This is a video. Only pictures can be redrawn.'),
  picture_gone: both('此图片的文件已不存在。', 'The file of this picture is gone.'),
  no_image: both(
    '未连接支持参考图生成的服务，请先在设置中选择。',
    'No service that can work from a picture is connected. Choose one in the settings first.',
  ),
  again_most: both(
    '这一次已经重画了全部图片的六分之一，先停在这里。还有哪里不对，告诉对方，问要不要接着重画。',
    'A sixth of the pictures has been drawn again by now, and that is as much as the person was told of. Stop here: say what is still wrong and ask whether to go on.',
  ),
  busy: both('正在生成，请完成后再修改。', 'This is being made. Wait until it is done.'),
  line_unknown: both('本场没有此句，或此句没有台词。', 'This scene has no such line, or nothing in it is said.'),
  voice_unknown: both('当前配音服务不提供此声音。', 'The voice service does not have this voice.'),
  no_tts: both('未连接配音服务，请先在设置中选择。', 'No voice service is connected. Choose one in the settings first.'),
  story_missing: both('此项目中暂无故事。', 'There is no story in this project yet.'),
  nothing_open: both('暂无待生成内容。', 'Nothing to make right now.'),
  looks_open: both('请先检查并确认人物，再生成故事图片。', 'Confirm the characters first, then the story is drawn.'),
  plans_open: both('部分场景尚未规划画面。', 'Some scenes have no plan for their pictures yet.'),
  library_none: both(
    '免费素材库中没有匹配结果，请更换关键词，或使用自己的文件。',
    'Nothing in the free library fits. Search in other words, or use a file of your own.',
  ),
  library_away: both('无法连接免费素材库，请稍后再试。', 'The free library cannot be reached right now. Try again later.'),
  person_only: both('此操作需由用户在页面上完成。', 'Only a person can do this, on the page.'),
};
