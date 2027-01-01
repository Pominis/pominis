/**
 * Entry of the web player bundle. Reads ?s=<storyId> and
 * ?lang=<language> from the address, on a page that tells a film in the film's own language
 * ?words=<language> as well, for what the player says itself, and the root element's data-packages
 * attribute (where packages live; default "../p/" next to the player).
 * In an offline package the episode is there already (viewer.ts PackedEpisode). A page that
 * holds the player may put it in before it has the story, and gives the promise of one: the
 * script is read meanwhile, and nothing is shown until the story comes.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { pickedLanguage } from "./captions.ts";
import { keptLanguage } from "./place.ts";
import { NOTHING_PACKED, browserStorage, packedStoryId, type PackedEpisode } from "./viewer.ts";
import { readyToSound, soundMayBegin, untouched } from "../studio/features/story/player/voice.ts";
import { isLanguageTag } from "../studio/features/story/core/index.ts";
import "./player.css";

const root = document.getElementById("root");
const given = (window as { pominisEpisode?: PackedEpisode | PromiseLike<PackedEpisode> }).pominisEpisode;
const comes = given !== undefined && "then" in given;
if (root && (comes || given?.host) && untouched()) void soundMayBegin(); // the page around begins it by itself: ready while the story is still on its way
if (root && (comes || given?.host)) readyToSound();
if (root && comes) void given.then((packed) => show(root, packed));
else if (root) show(root, given as PackedEpisode | undefined);

function show(root: HTMLElement, given: PackedEpisode | undefined): void {
  const query = new URLSearchParams(window.location.search);
  // the page of an offline package says so itself: without its script something is missing, not the link
  const packed = given ?? (root.hasAttribute("data-offline") ? NOTHING_PACKED : null);
  const storyId = packed ? packedStoryId(packed) : query.get("s");
  const asked = query.get("lang");
  const own = query.get("words");
  /** What this viewer reads, the best first: what the address asks for (and before that, where the page speaks another language than the film, the one they have picked for captions), else what this story was left in, else what the browser says. */
  const reads = isLanguageTag(asked)
    ? [isLanguageTag(own) ? pickedLanguage(browserStorage()) : null, asked].filter(isLanguageTag)
    : [keptLanguage(browserStorage(), storyId), ...(navigator.languages ?? [navigator.language])].filter(isLanguageTag);
  createRoot(root).render(
    <StrictMode>
      <App
        storyId={storyId}
        reads={reads}
        says={isLanguageTag(own) ? [own] : reads}
        packagesBase={root.getAttribute("data-packages")}
        pageUrl={window.location.href}
        packed={packed}
      />
    </StrictMode>,
  );
}
