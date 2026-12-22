import { describe, expect, it } from "vitest";
import type { PuzzleDef, Cell } from "../engine/types";
import { getThemedPuzzle } from "../engine/puzzles";
import { gameReducer, initialState } from "./reducer";

const path: Cell[] = [
  { row: 0, col: 0 },
  { row: 0, col: 1 },
  { row: 1, col: 1 },
  { row: 1, col: 0 },
];

const puzzle: PuzzleDef = {
  id: "test",
  rows: 2,
  cols: 2,
  grid: [
    ["T", "E"],
    ["T", "S"],
  ],
  blocked: new Set(),
  path,
  text: "TEST",
  title: "Test Puzzle",
  author: "Test Author",
  difficulty: "haiku",
  excerpt: false,
  titleSpoils: false,
};

function init() {
  return initialState(puzzle, "haiku");
}

describe("Serpentine reducer", () => {
  it("starts with the phrase's first letter given, not solved", () => {
    const s = init();
    expect(s.cells).toEqual([path[0]]);
    expect(s.solved).toBe(false);
    expect(s.claimed.has("0,0")).toBe(true);
    expect(s.claimed.size).toBe(1);
  });

  it("tapCell extends path to adjacent cell", () => {
    let s = init();
    s = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    expect(s.cells).toHaveLength(2);
    expect(s.cells[1]).toEqual({ row: 0, col: 1 });
  });

  it("tapCell rejects non-adjacent cell", () => {
    const bigPuzzle: PuzzleDef = {
      ...puzzle,
      rows: 4,
      cols: 4,
      grid: [["A", "B", "C", "D"], ["E", "F", "G", "H"], ["I", "J", "K", "L"], ["M", "N", "O", "P"]],
      path: [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }, { row: 0, col: 3 }],
      text: "ABCD",
    };
    const before = initialState(bigPuzzle, "haiku");
    const s = gameReducer(before, { type: "tapCell", row: 2, col: 2 });
    expect(s).toBe(before);
  });

  it("tapCell on already-claimed cell truncates to that point", () => {
    let s = init();
    s = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    s = gameReducer(s, { type: "tapCell", row: 1, col: 1 });
    expect(s.cells).toHaveLength(3);
    s = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    expect(s.cells).toHaveLength(2);
    expect(s.cells[1]).toEqual({ row: 0, col: 1 });
  });

  it("tapCell on tail undoes one step", () => {
    let s = init();
    s = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    s = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    expect(s.cells).toHaveLength(1);
  });

  it("undo removes last cell", () => {
    let s = init();
    s = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    s = gameReducer(s, { type: "undo" });
    expect(s.cells).toHaveLength(1);
  });

  it("undo stops at the given first letter", () => {
    const s = init();
    const after = gameReducer(s, { type: "undo" });
    expect(after).toBe(s);
    expect(after.cells).toEqual([path[0]]);
  });

  it("tapping the given letter alone cannot remove it", () => {
    const s = init();
    const after = gameReducer(s, { type: "tapCell", row: 0, col: 0 });
    expect(after.cells).toEqual([path[0]]);
  });

  it("clearSnake returns to the given first letter", () => {
    let s = init();
    s = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    s = gameReducer(s, { type: "tapCell", row: 1, col: 1 });
    s = gameReducer(s, { type: "clearSnake" });
    expect(s.cells).toEqual([path[0]]);
    expect(s.claimed.size).toBe(1);
  });

  describe("undoing a clear", () => {
    const drawn = () =>
      [
        { row: 0, col: 1 },
        { row: 1, col: 1 },
      ].reduce((s, c) => gameReducer(s, { type: "tapCell", ...c }), init());
    const cleared = () => gameReducer(drawn(), { type: "clearSnake" });

    it.each(["undoClear", "undo"] as const)("%s brings the whole snake back", (type) => {
      const s = gameReducer(cleared(), { type });
      expect(s.cells).toEqual(drawn().cells);
      expect(s.claimed).toEqual(drawn().claimed);
      expect(s.beforeClear).toBeNull();
    });

    it("survives a second clear and a tap on the given letter", () => {
      let s = gameReducer(cleared(), { type: "clearSnake" });
      s = gameReducer(s, { type: "tapCell", row: 0, col: 0 });
      expect(s.cells).toHaveLength(1);
      expect(gameReducer(s, { type: "undoClear" }).cells).toEqual(drawn().cells);
    });

    it("is a new offer each time the same snake is cleared", () => {
      const first = cleared();
      const again = gameReducer(gameReducer(first, { type: "undo" }), { type: "clearSnake" });
      expect(again.beforeClear).toEqual(first.beforeClear);
      expect(again.beforeClear).not.toBe(first.beforeClear);
    });

    it("is withdrawn by the next step, which Undo then takes back instead", () => {
      const s = gameReducer(cleared(), { type: "tapCell", row: 0, col: 1 });
      expect(s.beforeClear).toBeNull();
      expect(gameReducer(s, { type: "undoClear" })).toBe(s);
      expect(gameReducer(s, { type: "undo" }).cells).toEqual([path[0]]);
    });
  });

  it("solves when path matches solution", () => {
    let s = init();
    for (const cell of path.slice(1)) {
      s = gameReducer(s, { type: "tapCell", row: cell.row, col: cell.col });
    }
    expect(s.solved).toBe(true);
  });

  it("does not accept moves after solved", () => {
    let s = init();
    for (const cell of path.slice(1)) {
      s = gameReducer(s, { type: "tapCell", row: cell.row, col: cell.col });
    }
    expect(s.solved).toBe(true);
    const after = gameReducer(s, { type: "tapCell", row: 0, col: 0 });
    expect(after).toBe(s);
  });

  it("hydrate restores cells and solved state", () => {
    const s = gameReducer(init(), {
      type: "hydrate",
      cells: path,
      solved: true,
    });
    expect(s.cells).toEqual(path);
    expect(s.solved).toBe(true);
    expect(s.claimed.size).toBe(4);
  });

  it("hydrate rejects false solved claim if path is wrong", () => {
    const s = gameReducer(init(), {
      type: "hydrate",
      cells: [path[0]],
      solved: true,
    });
    expect(s.solved).toBe(false);
  });

  it("hydrate of an empty save restores the given first letter", () => {
    const s = gameReducer(init(), {
      type: "hydrate",
      cells: [],
      solved: false,
    });
    expect(s.cells).toEqual([path[0]]);
    expect(s.claimed.has("0,0")).toBe(true);
  });

  it("hydrate restarts a legacy trace that began somewhere else", () => {
    // Saves predate the given letter, so cell one can be any cell. Keeping
    // it would floor undo on a cell the puzzle never gives.
    const s = gameReducer(init(), {
      type: "hydrate",
      cells: [{ row: 1, col: 1 }, { row: 1, col: 0 }],
      solved: false,
    });
    expect(s.cells).toEqual([path[0]]);
  });

  it("rejects tapCell on blocked cell", () => {
    const blockedPuzzle: PuzzleDef = {
      ...puzzle,
      blocked: new Set(["0,1"]),
    };
    const before = initialState(blockedPuzzle, "haiku");
    const s = gameReducer(before, { type: "tapCell", row: 0, col: 1 });
    expect(s).toBe(before);
  });

  it("cannot extend path beyond target length", () => {
    const shortPuzzle: PuzzleDef = {
      ...puzzle,
      path: [{ row: 0, col: 0 }, { row: 0, col: 1 }],
      text: "TE",
    };
    let s = initialState(shortPuzzle, "haiku");
    s = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    const before = s;
    s = gameReducer(s, { type: "tapCell", row: 1, col: 1 });
    expect(s).toBe(before);
  });

  it("supports diagonal adjacency", () => {
    const s = gameReducer(init(), { type: "tapCell", row: 1, col: 1 });
    expect(s.cells).toHaveLength(2);
  });

  it("refuses a diagonal that would cut through the line already drawn", () => {
    // (0,0)→(1,1) is drawn; (1,0)→(0,1) is the other arm of that X.
    let s = init();
    s = gameReducer(s, { type: "tapCell", row: 1, col: 1 });
    s = gameReducer(s, { type: "tapCell", row: 1, col: 0 });
    const before = s;
    const after = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    expect(after).toBe(before);
  });

  it("accepts every step of a real generated solution", () => {
    // The cases around this one are 2×2 toys, so nothing else here would
    // notice the crossing rule refusing a step the SOLUTION needs. These
    // are full-size boards traced end to end, which is the guarantee the
    // rule rests on: it may only ever block a move that was wrong.
    for (const salt of ["2026-07-10", "2026-12-25", "abc"]) {
      for (const difficulty of ["haiku", "poem"] as const) {
        const puzzle = getThemedPuzzle(difficulty, 7, salt);
        let s = initialState(puzzle, difficulty);
        for (const cell of puzzle.path.slice(1)) {
          s = gameReducer(s, { type: "tapCell", row: cell.row, col: cell.col });
        }
        expect(s.cells, `${salt} ${difficulty}`).toHaveLength(puzzle.path.length);
        expect(s.solved, `${salt} ${difficulty}`).toBe(true);
      }
    }
  });

  it("allows a diagonal that only touches the line, rather than cutting it", () => {
    // (0,0)→(1,0) is drawn; (1,0)→(0,1) straddles it without crossing —
    // the arm that would cross, (0,0)→(1,1), was never drawn.
    const wide: PuzzleDef = {
      ...puzzle,
      rows: 2,
      cols: 3,
      grid: [
        ["A", "B", "C"],
        ["D", "E", "F"],
      ],
      path: [
        { row: 0, col: 0 },
        { row: 1, col: 0 },
        { row: 0, col: 1 },
        { row: 1, col: 1 },
        { row: 0, col: 2 },
        { row: 1, col: 2 },
      ],
      text: "ADBECF",
    };
    let s = initialState(wide, "haiku");
    s = gameReducer(s, { type: "tapCell", row: 1, col: 0 });
    s = gameReducer(s, { type: "tapCell", row: 0, col: 1 });
    expect(s.cells).toHaveLength(3);
  });
});
