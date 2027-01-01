/** Which of lucide's signs, the set OpenFilm's whole window uses, stands for what of a story; the row of tools has the same (pominis/page/board.ts). */
import { Diamond, Flag, PanelTop, Puzzle, Split } from "lucide-react";
export const SIGNS = { scene: PanelTop, choice: Diamond, branch: Split, ending: Flag, extension: Puzzle } as const;
