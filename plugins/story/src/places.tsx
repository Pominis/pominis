/**
 * What other plugins put at the scene that is chosen, under its bar (pominis/PLUGINS.md): OpenFilm's way of filling a place of a page
 * (`provideParts` of openfilm/studio), with a place of ours, `story.scene`. One that throws draws a line in its place, and the board goes on.
 */
import { Component, useReducer, useEffect, type ComponentType, type ReactNode } from "react";
import { onParts, partsAll } from "openfilm/studio";
import type { Story } from "ours:core";
import { forFile } from "../studio/features/story/core/upgrade.ts";

export interface ScenePlace {
  projectId: string;
  scene: string;
  /** For a plugin as it stands in its file: a story of the open format. */ story: Story;
}
class Apart extends Component<{ children: ReactNode }, { wrong: string }> {
  state = { wrong: "" };
  static getDerivedStateFromError(error: unknown) {
    return { wrong: String((error as Error)?.message ?? error) };
  }
  render() {
    return this.state.wrong ? <span role="alert">{this.state.wrong.slice(0, 120)}</span> : this.props.children;
  }
}
export function ScenePlaces(at: ScenePlace) {
  const [, draw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onParts(draw), []);
  const parts = partsAll("story.scene" as never) as unknown as ComponentType<ScenePlace>[];
  if (!parts.length) return null;
  const given = { ...at, story: forFile(at.story) as Story };
  return (
    <div className="pb-bar ps-scene-places" data-testid="scene-places">
      {parts.map((Part, n) => (
        <Apart key={n}>
          <Part {...given} />
        </Apart>
      ))}
    </div>
  );
}
