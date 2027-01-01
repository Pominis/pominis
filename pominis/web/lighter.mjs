/**
 * What is sent of a conversation without the long answers of commands from its earlier turns: whole stories and lists, out of date by now. They were nine
 * tenths of a conversation and paid for again at each step (measured: one wish for a line cost more than the pictures it was about).
 * What this turn has asked for stays whole, and so does a skill that was read: what it says holds for all of the conversation.
 *
 * Set into OpenFilm's own agent (pi-agent.mjs of the app) by a rule in ../app/names.mjs; the conversation that is kept is not touched.
 */
const LONG = 6000; // signs
const SKILL = /\bskill\b|[\\/]skills[\\/]/;

export function lighter(messages) {
  const now = messages.findLastIndex((one) => one.role === 'user');
  const read = new Set(
    messages.flatMap((one) =>
      one.role === 'assistant' && Array.isArray(one.content)
        ? one.content.filter((part) => part.type === 'toolCall' && SKILL.test(JSON.stringify(part.arguments ?? {}))).map((part) => part.id)
        : [],
    ),
  );
  let left = false;
  const all = messages.map((one, n) => {
    if (n >= now || one.role !== 'toolResult' || read.has(one.toolCallId) || !Array.isArray(one.content)) return one;
    const long = one.content.filter((part) => part.type === 'text').reduce((sum, part) => sum + part.text.length, 0);
    if (long <= LONG) return one;
    left = true;
    const text = `[${long} signs of an earlier answer are left out. Run the command again if you need it.]`;
    return { ...one, content: [{ type: 'text', text }, ...one.content.filter((part) => part.type !== 'text')] };
  });
  return left ? all : messages;
}
