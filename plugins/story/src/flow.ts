/**
 * @xyflow/react as OpenFilm's canvas has it: our cards, lines and bars stand on its board and must be drawn with its copy, not with a
 * second one of ours. It is there as soon as the canvas is drawn (pominis/page/board.ts), and before that nothing of ours is.
 */
import { createElement, type ComponentType } from "react";
import type * as Flow from "../../canvas/node_modules/@xyflow/react";
type Lib = typeof Flow;
const lib = () => (window as { pominisBoard?: { lib: Lib } }).pominisBoard!.lib;
const part = <K extends "Handle" | "NodeToolbar" | "BaseEdge" | "ViewportPortal" | "EdgeLabelRenderer">(name: K) => {
  const Part = (props: object) => createElement(lib()[name] as ComponentType<object>, props);
  Part.displayName = name;
  return Part as unknown as Lib[K]; // the same component, asked for when it is drawn
};
export const Handle = part("Handle");
export const NodeToolbar = part("NodeToolbar");
export const BaseEdge = part("BaseEdge");
export const ViewportPortal = part("ViewportPortal");
export const EdgeLabelRenderer = part("EdgeLabelRenderer");
const call = <K extends "useReactFlow" | "useStore" | "useStoreApi" | "applyNodeChanges" | "getBezierPath" | "getSmoothStepPath">(
  name: K,
) => ((...given: unknown[]) => (lib()[name] as (...given: unknown[]) => unknown)(...given)) as unknown as Lib[K];
export const useReactFlow = call("useReactFlow");
export const useStore = call("useStore");
export const useStoreApi = call("useStoreApi");
export const applyNodeChanges = call("applyNodeChanges");
export const getBezierPath = call("getBezierPath");
export const getSmoothStepPath = call("getSmoothStepPath");
/** Their enum, by its values: it is asked for before the canvas is there. */
export const Position = { Left: "left", Top: "top", Right: "right", Bottom: "bottom" } as unknown as typeof Flow.Position;
export type {
  Connection,
  Edge,
  EdgeChange,
  EdgeProps,
  FinalConnectionState,
  Node,
  NodeChange,
  NodeProps,
} from "../../canvas/node_modules/@xyflow/react";
