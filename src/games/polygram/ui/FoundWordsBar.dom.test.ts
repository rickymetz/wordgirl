import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Puzzle } from "../engine/types";
import { initialState, type GameState } from "../state/reducer";
import { FoundWordsBar } from "./FoundWordsBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const puzzle: Puzzle = {
  seed: "test",
  dictVersion: 1,
  letters: ["a", "b", "d", "c"],
  levels: [
    { size: 3, words: ["bad", "dab"], bonusWords: ["abb"] },
    { size: 4, words: ["abba", "baba"], bonusWords: ["daba"] },
  ],
  maxLevel: 4,
  requiredWords: 4,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(state: Partial<GameState>) {
  act(() => {
    root.render(
      createElement(FoundWordsBar, {
        state: { ...initialState(puzzle), ...state },
        open: true,
        onToggle: () => {},
        onHint: () => {},
        hintTargetWord: null,
        onSelectWord: () => {},
      }),
    );
  });
}

const section = (size: number) =>
  container.querySelector(`[data-level="${size}"]`)!;
const blanks = (el: Element) => el.querySelectorAll('[aria-label^="unsolved"]');

describe("FoundWordsBar", () => {
  it("spells out a skipped level's words while the open level stays hidden", () => {
    render({ found: ["bad", "abb"], skippedLevels: [0], levelIndex: 1 });
    expect(section(3).textContent).toContain("1 skippeddab");
    expect(blanks(section(3))).toHaveLength(0);
    expect(section(4).textContent).not.toContain("skipped");
    expect(section(4).textContent).not.toContain("abba");
    expect(blanks(section(4))).toHaveLength(2);
  });

  it("shows the last level's skipped words on a finished day, with no Hint", () => {
    render({
      found: ["bad", "dab", "abba", "daba"],
      skippedLevels: [1],
      levelIndex: 1,
      phase: "done",
    });
    expect(section(4).textContent).toContain("1 skippedbaba");
    expect(section(3).textContent).not.toContain("skipped");
    expect(container.textContent).not.toContain("Hint");
  });
});
