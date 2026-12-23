import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdModalOpen } from "../../lib/modalOpen";
import { UNDO_MS, UndoToast } from "./UndoToast";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onUndo = vi.fn();
const onExpire = vi.fn();
const render = (active: boolean) =>
  act(() =>
    root.render(
      // Fresh callbacks each render, as the games pass them.
      createElement(UndoToast, {
        active,
        label: "Letters cleared",
        restored: "Back.",
        onUndo: () => onUndo(),
        onExpire: () => onExpire(),
      }),
    ),
  );
const ctrlZ = () =>
  act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true })));

beforeEach(() => {
  vi.useFakeTimers();
  onUndo.mockClear();
  onExpire.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("UndoToast", () => {
  it("expires once, on time, however often the game re-renders", () => {
    render(true);
    act(() => void vi.advanceTimersByTime(UNDO_MS - 1000));
    render(true);
    expect(onExpire).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1000));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it("never expires an offer that was withdrawn", () => {
    render(true);
    render(false);
    act(() => void vi.advanceTimersByTime(UNDO_MS * 2));
    expect(onExpire).not.toHaveBeenCalled();
  });

  it("undoes on the button and on Ctrl+Z, but only while offered", () => {
    render(false);
    ctrlZ();
    expect(onUndo).not.toHaveBeenCalled();
    render(true);
    act(() => host.querySelector("button")!.click());
    ctrlZ();
    expect(onUndo).toHaveBeenCalledTimes(2);
  });

  it("leaves Ctrl+Z alone while a dialog is open", () => {
    render(true);
    const release = holdModalOpen();
    ctrlZ();
    release();
    expect(onUndo).not.toHaveBeenCalled();
  });
});
