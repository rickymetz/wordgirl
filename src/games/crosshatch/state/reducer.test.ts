import { describe, expect, it } from "vitest";
import type { CrosshatchPuzzle } from "../engine/types";
import {
  canFinish,
  gameReducer,
  hintLetterIndex,
  hintTarget,
  initialState,
  letterAt,
  progressCount,
  slotWord,
  type GameAction,
  type GameState,
} from "./reducer";

/**
 * Fixture: the test cross from the generator tests — across3 at (1,0),
 * down3 at (0,1) — with the across word's first letter given as 'b'.
 * Combos (across|down): bad|dab, bud|dud.
 */
const puzzle: CrosshatchPuzzle = {
  seed: "test",
  dictVersion: 2,
  level: "normal",
  shape: {
    id: "test-cross",
    slots: [
      { dir: "across", row: 1, col: 0, len: 3 },
      { dir: "down", row: 0, col: 1, len: 3 },
    ],
  },
  rows: 3,
  cols: 3,
  givens: { "1,0": "b" },
  combos: [
    ["bad", "dab"],
    ["bud", "dud"],
  ],
};

function play(state: GameState, ...actions: GameAction[]): GameState {
  return actions.reduce(gameReducer, state);
}

function type(word: string): GameAction[] {
  return [...word].map((letter) => ({ type: "typeLetter", letter }));
}

describe("cursor and typing", () => {
  it("starts on the first editable cell of the first slot", () => {
    const s = initialState(puzzle);
    // (1,0) is a given, so the across slot's first editable cell is (1,1).
    expect(s.cursor).toEqual({ row: 1, col: 1, dir: "across" });
  });

  it("typing fills along the slot, skipping givens", () => {
    const s = play(initialState(puzzle), ...type("ad"));
    expect(letterAt(s, 1, 1)).toBe("a");
    expect(letterAt(s, 1, 2)).toBe("d");
    expect(slotWord(s, puzzle.shape.slots[0])).toEqual({
      word: "bad",
      complete: true,
    });
  });

  it("re-tapping the focused crossing cell flips direction", () => {
    // Move focus elsewhere first — the initial cursor already sits on
    // (1,1), and tapping the focused cell is what flips direction.
    let s = play(
      initialState(puzzle),
      { type: "focusCell", row: 1, col: 2 },
      { type: "focusCell", row: 1, col: 1 },
    );
    expect(s.cursor?.dir).toBe("across");
    s = gameReducer(s, { type: "focusCell", row: 1, col: 1 });
    expect(s.cursor?.dir).toBe("down");
    // A letter typed downward lands in the down slot's next cell.
    s = gameReducer(s, { type: "typeLetter", letter: "a" });
    expect(letterAt(s, 1, 1)).toBe("a");
    expect(s.cursor).toEqual({ row: 2, col: 1, dir: "down" });
  });

  it("backspace clears the cell, then walks backward over givens", () => {
    let s = play(initialState(puzzle), ...type("ad"));
    // Cursor sits at the last cell, which holds 'd'.
    s = gameReducer(s, { type: "backspace" });
    expect(letterAt(s, 1, 2)).toBeUndefined();
    s = gameReducer(s, { type: "backspace" });
    // Now empty: steps back to (1,1) and clears it; never touches the given.
    expect(letterAt(s, 1, 1)).toBeUndefined();
    expect(letterAt(s, 1, 0)).toBe("b");
  });

  it("clearEntry wipes typed letters but not givens", () => {
    const s = play(initialState(puzzle), ...type("ad"), { type: "clearEntry" });
    expect(s.grid).toEqual({});
    expect(letterAt(s, 1, 0)).toBe("b");
  });

  it("undoClear brings the letters and cursor back, once", () => {
    const typed = play(initialState(puzzle), ...type("ad"));
    // A second clear, of an empty grid, must not lose the first one's offer.
    const s = play(typed, { type: "clearEntry" }, { type: "clearEntry" }, { type: "undoClear" });
    expect(s.grid).toEqual(typed.grid);
    expect(s.cursor).toEqual(typed.cursor);
    expect(play(s, { type: "undoClear" })).toBe(s);
  });

  it("the next letter or the timeout withdraws the undo; a hint doesn't", () => {
    const cleared = play(initialState(puzzle), ...type("ad"), { type: "clearEntry" });
    expect(play(cleared, { type: "revealHint", letterIndex: 0 }).beforeClear).not.toBeNull();
    for (const s of [play(cleared, ...type("b")), play(cleared, { type: "expireUndo" })]) {
      expect(s.beforeClear).toBeNull();
      expect(play(s, { type: "undoClear" })).toBe(s);
    }
  });
});

describe("submit", () => {
  // Fill the whole cross: across = b(given)+"ad", down needs (0,1) and (2,1).
  const fillBadDab = (s: GameState) =>
    play(
      s,
      ...type("ad"), // across -> "bad"
      { type: "focusCell", row: 0, col: 1 },
      ...type("dab"), // down: (0,1)=d, (1,1) already 'a' -> overwritten 'a', (2,1)=b
    );

  it("banks every new word in a valid grid and keeps it for iteration", () => {
    let s = fillBadDab(initialState(puzzle));
    s = gameReducer(s, { type: "submit" });
    expect(s.lastResult).toMatchObject({
      type: "correct",
      newWords: ["bad", "dab"],
    });
    expect(s.found).toEqual(["bad", "dab"]);
    expect(letterAt(s, 1, 1)).toBe("a"); // grid untouched
  });

  it("rejects incomplete grids and all-banked resubmits", () => {
    let s = play(initialState(puzzle), ...type("ad"), { type: "submit" });
    expect(s.lastResult?.type).toBe("incomplete");
    s = fillBadDab(initialState(puzzle));
    s = play(s, { type: "submit" }, { type: "submit" });
    expect(s.lastResult?.type).toBe("nothingNew");
    expect(s.found).toHaveLength(2);
  });

  it("flags fillings outside the combo set with the offending word", () => {
    let s = play(
      initialState(puzzle),
      ...type("ax"), // across -> "bax"
      { type: "focusCell", row: 0, col: 1 },
      ...type("dax"),
    );
    s = gameReducer(s, { type: "submit" });
    expect(s.lastResult?.type).toBe("noFit");
    expect(s.lastResult?.word).toBe("bax");
  });

  it("marks solved only when all words are found and keeps it sticky", () => {
    let s = fillBadDab(initialState(puzzle));
    s = gameReducer(s, { type: "submit" });
    // 2 of 4 words found — not solved yet.
    expect(s.found).toHaveLength(2);
    expect(s.solved).toBe(false);
    s = play(
      s,
      { type: "focusCell", row: 1, col: 1 },
      ...type("ud"), // across -> "bud"
      { type: "focusCell", row: 0, col: 1 },
      ...type("dud"),
      { type: "submit" },
    );
    expect(s.lastResult).toMatchObject({
      type: "correct",
      newWords: ["bud", "dud"],
    });
    expect(s.found).toHaveLength(4);
    expect(s.solved).toBe(true);
  });

  // "cab" stands in for a bonus fill (HAZY beside EASY): it completes a
  // combo, so its partner "bab" is listed and banks, but "cab" itself is
  // off the list — a BONUS word.
  const withBonus: CrosshatchPuzzle = {
    ...puzzle,
    combos: [...puzzle.combos, ["bab", "cab"]],
    targets: ["bab", "bad", "bud", "dab", "dud"],
  };
  const fillBabCab = (s: GameState) =>
    play(s, ...type("ab"), { type: "focusCell", row: 0, col: 1 }, ...type("cab"));

  it("banks a valid grid's off-list word as a bonus word, once", () => {
    let s = play(fillBabCab(initialState(withBonus)), { type: "submit" });
    expect(s.lastResult).toMatchObject({
      type: "correct",
      newWords: ["bab"],
      newBonus: ["cab"],
    });
    expect(s.found).toEqual(["bab"]);
    expect(s.bonus).toEqual(["cab"]);
    expect(progressCount(s)).toBe(2);
    // Resubmitting earns nothing: a bonus word banks once.
    s = gameReducer(s, { type: "submit" });
    expect(s.lastResult?.type).toBe("nothingNew");
    expect(s.bonus).toEqual(["cab"]);
    // Hints still aim at the list, never at bonus words.
    expect(hintTarget(s)).toBe("bad");
  });

  it("a grid whose only new word is a bonus word is a find, not nothingNew", () => {
    let s = play(fillBabCab(initialState(withBonus)), { type: "submit" });
    // Bank "bab" through the list first, then a grid new only in "cab".
    s = { ...s, bonus: [] };
    s = gameReducer(s, { type: "submit" });
    expect(s.lastResult).toMatchObject({ type: "correct", newWords: [], newBonus: ["cab"] });
  });

  it("opens hold-to-finish once list + bonus finds cover the list, and never solves on its own", () => {
    const small: CrosshatchPuzzle = { ...withBonus, targets: ["bab", "bad"] };
    let s = play(fillBabCab(initialState(small)), { type: "submit" });
    // 1 listed + 1 bonus = 2 of 2: the gate is open, the board isn't solved.
    expect(progressCount(s)).toBe(2);
    expect(s.solved).toBe(false);
    expect(canFinish(s)).toBe(true);
    s = gameReducer(s, { type: "finish" });
    expect(s.solved).toBe(true);
    expect(canFinish(s)).toBe(false);
  });

  it("refuses to finish before the bonus finds cover the list", () => {
    let s = play(fillBabCab(initialState(withBonus)), { type: "submit" });
    expect(canFinish(s)).toBe(false); // 2 of 5
    s = gameReducer(s, { type: "finish" });
    expect(s.solved).toBe(false);
    // Nor without any bonus word at all.
    expect(canFinish({ ...s, bonus: [] })).toBe(false);
  });

  it("a finished board is over: no typing, submitting, hints or second finish", () => {
    const small: CrosshatchPuzzle = { ...withBonus, targets: ["bab", "bad"] };
    let s = play(fillBabCab(initialState(small)), { type: "submit" }, { type: "finish" });
    expect(s.solved).toBe(true);
    const done = s;
    // "bad" is still unfound: a late Enter on a physical keyboard must not
    // bank it (it would move the saved time and the "missed" count).
    s = play(
      s,
      { type: "focusCell", row: 1, col: 1 },
      ...type("ad"),
      { type: "submit" },
      { type: "revealHint", letterIndex: 0 },
      { type: "clearEntry" },
      { type: "finish" },
    );
    expect(s.found).toEqual(done.found);
    expect(s.bonus).toEqual(done.bonus);
    expect(s.grid).toEqual(done.grid);
    expect(s.revealed).toEqual(done.revealed);
  });

  it("caps progress at the list size however many bonus words are found", () => {
    const s = { ...initialState(withBonus), found: ["bab", "bad"], bonus: ["cab", "x", "y", "z"] };
    expect(progressCount(s)).toBe(5);
  });

  it("hints reveal letters of the target word and bank it when full", () => {
    // Default target: first unfound in list order (bad).
    let s = gameReducer(initialState(puzzle), {
      type: "revealHint",
      letterIndex: 1,
    });
    expect(hintTarget(initialState(puzzle))).toBe("bad");
    expect(s.revealed).toEqual({ bad: [1] });
    // Re-revealing the same position is a no-op.
    expect(
      gameReducer(s, { type: "revealHint", letterIndex: 1 }).revealed,
    ).toEqual({ bad: [1] });
    // An explicit aim at another unfound word wins.
    s = gameReducer(s, { type: "revealHint", word: "dud", letterIndex: 0 });
    expect(s.revealed).toEqual({ bad: [1], dud: [0] });
    // Revealing the last letters banks the word without typing.
    s = gameReducer(s, { type: "revealHint", word: "dud", letterIndex: 1 });
    s = gameReducer(s, { type: "revealHint", word: "dud", letterIndex: 2 });
    expect(s.found).toEqual(["dud"]);
    expect(s.lastResult).toMatchObject({
      type: "correct",
      newWords: ["dud"],
    });
    // A found word can't be aimed at — falls back to the default.
    s = gameReducer(s, { type: "revealHint", word: "dud", letterIndex: 0 });
    expect(s.revealed.bad).toEqual([1, 0]);
  });

  it("hints work from the left, skipping letters the board already shows", () => {
    // 'dab' sits on the down slot, which has no givens: straight prefix.
    let s = initialState(puzzle);
    const takeHint = (word: string) => {
      const letterIndex = hintLetterIndex(s, word);
      expect(letterIndex).not.toBeNull();
      s = gameReducer(s, { type: "revealHint", word, letterIndex: letterIndex! });
      return letterIndex;
    };
    expect(takeHint("dab")).toBe(0);
    expect(takeHint("dab")).toBe(1);
    expect(takeHint("dab")).toBe(2);
    // 'bad' starts on the given 'b' at (1,0) — a letter already on the
    // board, so the hints start at position 1 and only fall back to 0
    // when nothing else is hidden.
    s = initialState(puzzle);
    expect(takeHint("bad")).toBe(1);
    expect(takeHint("bad")).toBe(2);
    expect(takeHint("bad")).toBe(0);
    // Fully revealed: nothing left to spend a hint on.
    expect(hintLetterIndex(s, "bad")).toBeNull();
  });

  it("counts word-level rejections for trends, not incomplete grids", () => {
    // Incomplete grid: not a wrong word, no count.
    let s = play(initialState(puzzle), ...type("ad"), { type: "submit" });
    expect(s.invalids).toBe(0);
    // noFit counts.
    s = play(
      initialState(puzzle),
      ...type("ax"),
      { type: "focusCell", row: 0, col: 1 },
      ...type("dax"),
      { type: "submit" },
    );
    expect(s.invalids).toBe(1);
    // repeat counts (the same word in both slots).
    s = play(
      initialState(puzzle),
      ...type("ad"),
      { type: "focusCell", row: 0, col: 1 },
      ...type("bad"),
      { type: "submit" },
    );
    expect(s.lastResult?.type).toBe("repeat");
    expect(s.invalids).toBe(1);
    // A correct grid then an all-banked resubmit: no count either.
    s = fillBadDab(initialState(puzzle));
    s = play(s, { type: "submit" }, { type: "submit" });
    expect(s.lastResult?.type).toBe("nothingNew");
    expect(s.invalids).toBe(0);
  });

  it("hydrate restores the invalids counter, defaulting legacy to 0", () => {
    const s = gameReducer(initialState(puzzle), {
      type: "hydrate",
      found: [],
      grid: {},
      revealed: {},
      solved: false,
      invalids: 5,
    });
    expect(s.invalids).toBe(5);
    const legacy = gameReducer(initialState(puzzle), {
      type: "hydrate",
      found: [],
      grid: {},
      revealed: {},
      solved: false,
    });
    expect(legacy.invalids).toBe(0);
  });

  it("hydrates found words, grid, and solved flag", () => {
    const s = gameReducer(initialState(puzzle), {
      type: "hydrate",
      found: ["bad"],
      grid: { "1,1": "a" },
      revealed: {},
      solved: false,
    });
    expect(s.found).toHaveLength(1);
    expect(letterAt(s, 1, 1)).toBe("a");
    expect(s.solved).toBe(false);
    // Hydration recomputes: all four words needed to solve.
    const partial = gameReducer(initialState(puzzle), {
      type: "hydrate",
      found: ["bad", "dab"],
      grid: {},
      revealed: {},
      solved: false,
    });
    expect(partial.solved).toBe(false);
    const solved = gameReducer(initialState(puzzle), {
      type: "hydrate",
      found: ["bad", "bud", "dab", "dud"],
      grid: {},
      revealed: {},
      solved: false,
    });
    expect(solved.solved).toBe(true);
  });

  it("hydrates bonus words, an empty list for saves from before them, and a held finish", () => {
    const legacy = gameReducer(initialState(puzzle), {
      type: "hydrate",
      found: ["bad"],
      grid: {},
      revealed: {},
      solved: false,
    });
    expect(legacy.bonus).toEqual([]);
    // Solved by hold: 1 listed + 3 bonus of 4, saved solved — stays solved.
    const held = gameReducer(initialState(puzzle), {
      type: "hydrate",
      found: ["bad"],
      bonus: ["cab", "cob", "cub"],
      grid: {},
      revealed: {},
      solved: true,
    });
    expect(held.bonus).toEqual(["cab", "cob", "cub"]);
    expect(held.solved).toBe(true);
  });
});
