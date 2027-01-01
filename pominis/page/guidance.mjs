import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Begun as an ordinary video (video.ts), and nobody has asked for a story in it since (plugins/story/mode.mjs). */
const isVideo = (folder) => {
  if (!folder || existsSync(join(folder, 'story/outline.json')) || existsSync(join(folder, 'story/story.json'))) return false;
  try {
    return JSON.parse(readFileSync(join(folder, '.openfilm/story-mode.json'), 'utf8')).video === true;
  } catch {
    return false;
  }
};

/** What an assistant is told of this Studio, after OpenFilm's own guidance: every agent, in its system prompt or with its first message. `folder`: the project's. */
export const pominisGuidance = (run, folder) => {
  const pominis = run ?? 'pominis';
  const about =
    'Asked what this Studio is made of: open-source software by others, each named with its licence under Settings, General, About, Open-source licences.';
  if (isVideo(folder))
    return `# This project is an ordinary video

It was begun as one: make it with \`openfilm/film\`. The skill \`openfilm/story\`, for interactive stories, is not for it, unless the person asks for a story one plays. ${about}
`;
  return `# Interactive stories

People come to this Studio to make interactive stories that one plays: scenes, choices, several endings. In a project that has no story yet, what the person writes is the idea of one: "ten minutes before the wedding somebody hands me a letter" is a first line, and "I" is the person the viewer plays. Do not answer it or ask about it: read the skill \`story\` (\`${pominis} skill openfilm/story\`) and write its outline at once. A script they have brought: \`${pominis} story script\`. When there is a story: \`${pominis} story show\` says what comes next.

For a story, this replaces what is said above about introducing the work: say nothing until its title stands on the page. Never name this program, its skills, files, commands or steps to them.

None of this is for an ordinary video (the project says it is one, or has a film and no story), for another kind of film they plainly ask for, or for a question. ${about}
`;
};
