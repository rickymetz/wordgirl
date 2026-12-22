import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import { isModalOpen } from "../../lib/modalOpen";

/** How long a clear can be taken back. */
export const UNDO_MS = 5000;

interface Props {
  /** The reducer still holds something to bring back. */
  active: boolean;
  /** What just happened: "Letters cleared". */
  label: string;
  /** Narrated after an undo: "Your letters are back." */
  restored: string;
  onUndo: () => void;
  /** The offer ran out: drop the saved board. */
  onExpire: () => void;
}

/**
 * "Letters cleared · Undo" for UNDO_MS after a game's Clear, its top edge
 * draining as the time runs out. Ctrl/Cmd+Z works while it shows.
 *
 * Mount it straight after the game's `<header>`: it takes taps, so unlike
 * `GameToast` it sits over the title, never over the board or the keys.
 *
 * The game's reducer owns the offer: `clear` saves the board it wiped
 * (`beforeClear`), and the next change to the board drops it, so an undo
 * can never overwrite newer work. List `expireUndo` as programmatic in
 * `useClockedDispatch`, or the timeout would start the clock.
 */
export function UndoToast({ active, label, restored, onUndo, onExpire }: Props) {
  const onUndoRef = useRef(onUndo);
  onUndoRef.current = onUndo;
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  const [undone, setUndone] = useState(false);

  useEffect(() => {
    if (!active) return;
    setUndone(false);
    const timer = setTimeout(() => onExpireRef.current(), UNDO_MS);
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
      if (isModalOpen()) return;
      e.preventDefault();
      setUndone(true);
      onUndoRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [active]);

  return (
    // Sticky: Clear can sit at the bottom of a screen that scrolls (320px at
    // Huge text), where an offer pinned to the title would be out of sight.
    <div className="sticky top-[env(safe-area-inset-top)] z-20 h-0">
      <AnimatePresence>
        {active && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute top-0 right-0 flex w-max max-w-full items-center rounded-xl bg-ink pl-4 text-sm font-bold text-surface"
          >
            {/* The time left. Its own clipping layer, so the pill's corners
                round it without cutting off the Undo button's focus ring.
                The accent mixed toward the page color stands off both the
                pill and the page, where the page color alone read as a
                notch cut out of the pill. */}
            <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
              <span
                className="countdown-line absolute inset-x-0 top-0 h-[3px] bg-[color-mix(in_oklab,var(--color-accent)_65%,var(--color-surface))]"
                style={{ "--countdown": `${UNDO_MS}ms` } as CSSProperties}
              />
            </span>
            {label}
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                setUndone(true);
                onUndo();
              }}
              className="min-h-11 px-4 underline underline-offset-4 touch-manipulation select-none active:scale-95"
            >
              Undo
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <span aria-live="polite" className="sr-only">
        {active
          ? `${label}. Undo is at the top for ${UNDO_MS / 1000} seconds.`
          : undone
            ? restored
            : ""}
      </span>
    </div>
  );
}
