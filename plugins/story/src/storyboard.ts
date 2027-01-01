/**
 * All pictures and voices of a story are there: what that is. A series that is filmed (`series`) has its storyboard then, and is done once one way through it is video from beginning to
 * end; a visual novel is done. `ways`: what there still is to film (only.tsx `Offers`), undefined until it is known, null when nobody says it. `moves`: something in it is video already.
 * Null: it is known in a moment.
 */
export function whatIsThere({
  series,
  ways,
  moves,
}: {
  series: boolean;
  ways: { whole: boolean; making?: number; all: { count: number } } | null | undefined;
  moves: boolean;
}): "storyboard" | "done" | null {
  if (!series || ways === null) return "done";
  if (ways) return ways.whole || !(ways.all.count + (ways.making ?? 0)) ? "done" : "storyboard";
  return moves ? null : "storyboard";
}
