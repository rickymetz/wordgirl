# WordGirl — house rules

Mobile-first, offline-capable PWA game hub. One Vite app; each game is
a folder under `src/games/<id>/` plus one entry in
`src/games/registry.ts`. Engines are pure TS (`engine/`), state hooks
in `state/`, React in `ui/`. See README for architecture.

## Game kit — check here BEFORE building anything

Shared primitives live in `src/components/` (+ `src/components/game/`)
and `src/lib/`. The rule: before writing any UI piece or state helper
for a game, check this list; if you catch yourself copying code from a
sibling game a SECOND time, extract it into the kit instead of pasting.

**Board & feedback** (`src/components/game/`)
- `Tile` / `tileClasses(tone, mini?)` — THE letter tile, four tones:
  `tile` (resting), `surface` (punch-out on tinted panels), `accent`,
  `ghost` (translucent reading). Motion-wrapped tiles (layoutId, drag)
  take `tileClasses(...)` as their className; `mini` is bento-card
  sizing. `TileSocket` is the dashed empty home (subdued on tint).
- `ProgressBar` (+ `everyStep(total)`) — the accent rail with checkpoint
  dots and the bare `found/total` count (a `label` adds sr-only words).
  Typeset uses it with one checkpoint per set; Crosshatch still has its
  own original copy in `crosshatch/ui` (to be moved onto the kit).
- `GameToast` + `useToast()` — the floating feedback pill over a
  board (`mode="wait"`, positioned via className) and its state/timer.
  Mirror `toast?.text` into an `aria-live` region for narration.
- `UndoToast` — "Letters cleared · Undo" for 5 seconds after a game's
  Clear, in place of a confirmation: Clear acts at once. Mount it right
  after `<header>` (it takes taps, so it stays off the board and the keys).
  The reducer owns the offer: the clear saves what it wiped in
  `beforeClear`, ANY later change to the board nulls it, and `undoClear` /
  `expireUndo` spend it. List `expireUndo` as programmatic in
  `useClockedDispatch`. Doublet, Serpentine, Crosshatch and Sixfold use it.
  Serpentine has its own Undo button, which takes back a clear with no time
  limit: there only the toast expires, not `beforeClear`.

**Results & sharing**
- `ShareButton` (`components/`) + `useShare()` (`lib/share.ts`) — the
  accent share pill: native sheet, clipboard fallback, "Copied!"
  flash. Cards render `<ShareButton text={buildShareText(...)} />`;
  only the game's share STRING is local. `SHARE_URL` and
  `formatShareDate()` (`lib/date.ts`) build it.

**Hub & archive**
- `GameStatus` — the hub-card date + play-state line; games pass
  `loadState`/`loadStreak` loaders (~15 lines per game). The DATE is
  fitted, not fixed: `dateKeyFormats` is a longest-first ladder
  (`Tuesday, August 25` → `Tuesday, Aug 25` → `Tue, Aug 25` → `Aug 25`)
  and `firstFitting` + `measurerFor` (`lib/textFit.ts`) pick the longest
  rung that fits the measured column, so it never wraps to two lines. Both
  the Text-size AND Font settings change how wide a name renders — the
  accessible face is wider at the same size — so it re-measures via
  `useRemeasure`. Measure like this anywhere a single string has to hold
  across both settings.
- `useRemeasure(ref, measure)` (`lib/`) — THE way to re-run a text
  measurement, because no one trigger covers the others: the box resizing
  (rotation, breakpoint, Text size), `document.fonts.ready` (first paint
  measures FALLBACK metrics), and the `<html>` settings attributes flipping
  (Settings applies the Font swap by mutating the document, and the
  accessible face is a different width at the same size, so nothing
  resizes). A layout effect, so the first measured value is the first
  painted.
- Title/art collision (`lib/artClearance.ts` + `GameCard`) — hub titles are
  long words in a wide display face, so above the default Text size they
  outgrow their column and run sideways THROUGH the preview art. The CARD
  measures its own boxes (a Range over the heading gives where the text
  really ends, not its column) and drops the art by the overlap; where the
  card has no room left under the art, `extraPad` grows the CARD rather
  than capping the shift — bottom padding sits OUTSIDE the content box, so
  the card gets taller without moving the text and re-opening the collision
  it just fixed. Two rules worth keeping: back the applied shift out of each
  measurement by reading it OFF THE ELEMENT (an observer can fire before
  React hands you current state, and measuring against a stale shift
  silently undoes the correction), and return the SAME state object when
  nothing moved (the padding resizes the card, which re-triggers the
  measure). No game carries a per-game constant — previews stay dumb.
- `DailyRoundup` + `useDailyRoundup`/`useRoundupShareText` — the
  cross-game "every puzzle done" banner: a rainbow border (every game's
  accent via `--roundup-rainbow`, the one place the whole palette shows
  at once) around a neutral card of each game's result plus a Share.
  Each game supplies `GameDefinition.roundupEntry(today)` returning
  `{ emoji, name, unit, value | levels[], elapsedMs, hints }` (or null unless the WHOLE
  game is done — mirror `solvedToday`, aggregating multi-board days) and
  `solvedOn(dateKey)` (a cheap version-insensitive record lookup, for the
  all-games streak: the banner walks back from today and stops at the first
  day some game answers false). The banner shows only once
  EVERY game returns an entry, so a game that omits `roundupEntry` keeps
  it hidden (safe-by-omission, like `solvedToday`). Emoji ride the SHARE
  string only; the card renders `name · value unit · time` — no emoji in UI
  chrome. HINTS are a whole-DAY decision (`roundupTotalHints(entries) > 0`,
  passed to the detail/share helpers as `showHints`): on a hint-free day the
  rows and share lines stay bare and only the subtitle/summary total carries
  it; once ANY game used a hint, every game row and every share line trails
  its own count — a clean game shown as `0 hints` (UI) / a bare `😎` (share)
  so it reads apart. A MULTI-LEVEL game supplies `levels[]` in place of
  `value`: the banner shows a name header with the game's COMBINED
  total (`sum unit · total time[ · N hints]`), then one smaller indented,
  ITALIC sub-row per level (`label │ value · time[ · N]`, never wraps — the
  unit and the "hint" word live on the header row, so sub-rows stay a tight
  bare count · time · hint column), while the share keeps ONE inline line per
  game. The SHARE lines are built to a message bubble's ~30-34 columns —
  `emoji name values · time[ hint]`, values slash-joined for a multi-level
  game (`🧺 Crosshatch 11/14 · 1:06:15 🫣3`, a bare `😎` for a clean game).
  Unit words, level names and the per-line stopwatch are all dropped: they
  repeat down the block, and a line over the bubble width wraps and orphans
  its tail. Entries therefore carry `unit` + a NUMBER (`value`, or a
  `value` per level), never a ready "42 words" string — the banner spells it
  out, the share can only afford the digits. Mounted on the hub above the cards (self-hides) and, as a
  one-pill share, in `DailyOutro`'s all-done branch. Pure share/format
  and streak helpers live in `lib/roundup.ts`. The border animates
  (`.roundup-rainbow-border` + a blurred glow); `prefers-reduced-motion`
  freezes BOTH by name (an infinite animation is NOT stopped by the global
  0.01ms duration), and constrained devices freeze just the glow's blur —
  `prefers-reduced-data` plus `html[data-low-power]`, the boot-time JS
  guess in `lib/lowPower.ts` (there is no CSS media query for device
  power). A `ConfettiOverlay` fires EVERY time the banner is shown —
  each hub visit replays it, a victory lap — until a "×" dismisses the
  banner for the day (a per-date flag in `lib/roundupCelebration.ts`, a
  `roundup:` store, not a game). The banner waits for `document.hidden`
  to clear before celebrating (rAF doesn't tick in a hidden tab, so the
  run would play to no one), unmounts the overlay on its `onDone` (the
  run's REAL end, which a hidden stretch pushes back — never a wall-clock
  timer, which cut the grand sequence short on a phone locked mid-run),
  and only celebrates a roundup whose `dateKey` still matches `today` —
  a midnight rollover re-renders with the new day before the old entries
  clear. Only hints cost the perfect day: a Crosshatch board ended by hold
  with words missing still counts (a decided rule).
- `ConfettiOverlay` (`components/`) — TWO tiers, off the SAME whole-day
  hint decision as the roundup rows: `burst` (the everyday single pop,
  what every solve screen shows) and `grand` (gold, four staggered
  bursts with stars) on a hint-free day, so a perfect day is the only way
  to see it. Mounters read `CONFETTI_DURATION[variant]` rather than a
  literal (`useSolveTransition` does), and `resolveConfettiVariant` gates
  the expensive tier the way the roundup's glow is gated —
  `prefers-reduced-data` / `html[data-low-power]` get `burst` instead.
  It is deliberately roundup-ONLY: per-game confetti is sequenced against
  the results reveal, and "the whole day, hint-free" is the only unit
  where perfection means anything. Two rules worth keeping: colors are
  `--confetti-*` / `--confetti-gold-*` tokens read once at mount through a
  probe element (canvas can't resolve `var()`, and `getComputedStyle` on a
  custom property hands back the literal `light-dark(...)` text), because
  a flat unoutlined fill DISAPPEARS on a page it isn't tuned for — the
  dark gold ramp sits at 1.07-2.15:1 on white, so light mode inverts the
  ramp to bronze rather than lightening it; and particle position is a
  closed-form function of the particle's own age, never an accumulator
  advanced per frame, or the arc doubles on a 120Hz screen and a
  backgrounded tab can skip a staggered burst's whole window.
  `prefers-reduced-motion` renders nothing, so confetti can never be the
  ONLY thing marking an achievement.
- `GameArchive` — the whole archive page from a config (see the
  Archive section below). Preview art is per-game, composed from
  `Tile mini` (see `PierglassPreview` for the idiom).
- `GamePager` + `GamePagerNav` — the archive/stats carousel: LIVE
  drag left/right (touch/pen only — a mouse drag is selection) or the
  ‹ Name › chevrons to reach the SAME page of the next game, cycling
  in registry order. GamePager is the page's outer shell (it owns
  data-level, the drag, `touch-pan-y` so vertical scroll stays the
  browser's, and the settle animation); both live inside
  GameArchive/GameTrends, so games get it for free. The peek under a
  drag is the neighbor's REAL page (inert, aria-hidden), so anything a
  pager page mounts must be mount-safe: loads idempotent, no analytics
  on mount, no autofocus. A committed swipe REMOUNTS the destination —
  GameArchive/GameTrends serve their last loaded data from a module
  cache so the commit doesn't flash empty, and chart taps pick on
  pointerUP with a <10px slop so a swipe that starts on a chart never
  also changes it. The GESTURE rules are pure and tuned against a
  measured sweep, not by feel (`dragIntent`/`commitDirection`, unit
  tested): a thumb PIVOTS, so an intentional side-swipe arcs downward
  and the vertical stand-down needs a ratio well past 45° or it drops
  real swipes before they start; and a release turns the page on a
  FLICK (velocity) or a far-enough DRAG (projected landing), because a
  distance-only rule leaves ordinary mid-speed swipes in a gap and
  reads as "it only works at one speed". Judge any retune on measured
  dx/velocity from real touch events — a scripted swipe takes ~2x its
  requested duration, so nominal timings lie. GamePager.test.ts pins
  that every game exposes both routes — the cycle must never 404.
- `GameTrends` — the stats-over-time page from a config: per-metric
  single-series Tufte SPARKLINES in the game's accent (validated: the
  four accents FAIL as a categorical set, so never chart games against
  each other), tap-a-day for its value. Route it at `stats` with a
  "Stats" secondary action; metrics read from the archive day saves
  (new metrics need new save fields and accrue from ship day; days
  saved before a metric shipped chart as GAPS via `null`, never fake
  zeros).

**Tutorials** (`components/game/`, `lib/tutorial/`)
- `TutorialBanner` + `TUTORIAL_BANNER_H` — the step instruction above a
  board ("Step 2 of 4", headline, one-liner), narrated via `aria-live`.
  It owns the gap under itself (`mb-3`) and renders NOTHING once the
  script is finished, so the finish card gets the whole band back — do
  not wrap it in a spacer div, which would leave the gap behind. A board
  whose height budget actually binds must add `TUTORIAL_BANNER_H` to its
  `CHROME_H` via the `reservedH` prop, or the tutorial overflows at the
  Huge text setting — `PolygonBoard`, `GridBoard`, `MirrorBoard` and
  doublet's `Board` all do. Watch for a `min-h-*` FLOOR on the board too:
  it outranks the budget, and on Pierglass it — not `CHROME_H` — was what
  pushed the rack off a 375×667 screen at Huge, so `MirrorBoard` drops to
  `min-h-40` in tutorial mode. Re-measure rather than assume: the check is
  every viewport × Huge text, and the budget is what tells you which group
  a board is in. Keep step bodies to TWO lines at default text — the
  constant is sized for that. (Known gap: at 320×568 with Huge text the
  DAILY screens scroll too — an app-wide budget limit, not a tutorial one.)
  `SnakeGrid` is the exception that needs none of this: it MEASURES the box
  the flex column leaves it (see below), so a banner is just chrome that
  leaves less room. Prefer that where a screen's chrome is variable.
- `TutorialDone` — the finish card that stands in for a game's results
  block: no time, no score, no share, a link to the daily. It takes focus
  on mount and announces itself: `data-autofocus` is only read by
  `useModalFocus`, and a results block is not a dialog, so the card
  focuses itself explicitly.
- `TutorialPrompt` (`components/`) — the once-per-game first-visit offer,
  mounted on the DAILY only (`enabled={mode.kind === "daily"}`). It owns
  its own `tutorialSeen` load/mark. **The coach sheet no longer
  auto-opens** — it is the "?" button only, and takes a `tutorialTo` prop
  that adds a "Play the tutorial" link.
- Three ways in, in order of how most players will meet it: the first-visit
  prompt, the hub bento's `Tutorial` tile (LAST in `secondaryActions`,
  after Stats), and the coach sheet's link. At EVERY width `GameCard`'s
  secondary actions sit UNDER the card as one horizontal scroller: each
  button is a fixed `w-[37%]`, so two show full and the third is clipped at
  the right edge — the peek is the "scroll for more" cue, so a fourth tile
  (Tutorial) is never stranded off-screen the way a naive scroller once left
  it. `.card-action-scroller` (index.css) hides the scrollbar and feathers
  only the edges that still have content past them (theme-agnostic
  `mask-image` keyed on `data-fade`, set from the scroll position via
  `lib/scrollFade.ts`'s pure `edgeFade` — right feather at the start, left
  once scrolled, so the last button isn't dimmed at the end); `snap-x
  snap-mandatory` + `snap-start` keep a button from resting half-clipped.
  `min-h-11` holds the 44px touch floor. Labels are `whitespace-nowrap` —
  the fixed width is wide enough for all four even at Huge text.
- `TutorialStep` (`lib/tutorial/types.ts`) + `useTutorialProgress` (a
  monotonic clamp, so a step never flaps backwards when the player
  undoes). Each game owns `engine/tutorial.ts` (the hand-picked puzzle
  and a pure `tutorialStepIndex`, no React) and `ui/tutorialSteps.tsx`
  (the JSX copy + `TUTORIAL_RECAP`).
- A tutorial is a fourth `GameMode` arm, `{ kind: "tutorial" }`, and is
  NOT persisted: every hook derives `persisted` from an
  `isPersisted(mode)` allowlist (`daily` or `archive`), never
  `!== "practice"`. `tutorialSeen` lives OUTSIDE the `daily:` prefix so
  it can't reach the archive calendar or the trends charts.
- Tutorial puzzles are hand-picked and bypass the generators, whose
  bands are tuned for a day's play. Put them in their own module — never
  append to `SHAPES`/`THEME_POOLS`, which daily seeds index by position.
  Each has an `engine/tutorial.test.ts` asserting the puzzle against the
  REAL dictionary (word lists exhaustive, decomposition unique, board
  solvable) so a dictionary change can't silently make it teach a lie.
- Hints and day-scale progress chrome are hidden in tutorial mode (a
  rank of "Beginner" out of a five-word toy measures nothing).

**Dialogs & chrome**
- `BottomSheet`, `CoachSheet` (+ `Key`), `ModalDialog`,
  `useModalFocus` (mark initial focus `data-autofocus`), `HomeLink`,
  `SettingsDialog`.
- `DictionaryLink` — the game-header book link to `/dictionary`,
  rendered in DAILY and ARCHIVE modes ONLY: practice mints a fresh
  seed per mount and the tutorial restarts, so a one-tap exit there
  silently loses the run. The hub keeps its own corner variant on
  purpose. Its negative margin is vertical-only plus `mr-2` — two
  adjacent icon buttons that BOTH collapse the header's gap end up
  with hit areas 28px apart and the later one click-steals the first
  (the touch audit catches exactly this).
- `pressHandlers(action)` (`lib/pressHandlers.ts`) — for keys and cells
  that must never swallow a tap: the action runs on `pointerdown` (a thumb
  that drifts a few px, or a tap that sets off iOS's rubber-band, gets its
  `click` CANCELLED; measured 0/10 at 24px drift), and `click` handles only
  keyboard activation (`detail === 0`). Pair with `touch-none` on the key
  row. Sixfold's keypad and grid use it; Crosshatch's keyboard is the next
  candidate ("keys sometimes need two or three presses" is this bug).
- `HoldButton` — press-and-hold (default 1s) for one-way actions a
  stray thumb must not trigger (Polygram's level skip). The house
  alternative to a confirmation dialog when the action is small enough
  that a modal would be heavier than the mistake. Owns the gesture,
  the sweep, and a 44px `::after` touch floor; sizing and color come
  from `className`. Label it with the gesture ("Hold to skip level").
  Pass `onTapFallback` (a confirmation dialog) wherever the action
  matters: Voice Control, Switch Access and a screen reader's double-tap
  send a bare click and can't hold, so without it the control is
  unreachable to them. The sweep keeps its real duration under reduced
  motion (it is progress, not decoration).
  Its sweep is `--color-press-fill`, which moves AWAY from the surface
  color so an on-accent label GAINS contrast as the fill passes under
  it — never re-tint it toward `surface`, which sinks the label to
  ~2.6:1.

**State & engine** (`src/lib/`)
- `createGameStore(gameId)` — namespaced storage.
- `useToday()` — live local dateKey (midnight rollover, PWA resume).
- `useViewport()` — `{vw, vh, rem}` for board budgets (vh excludes
  safe-area; rem is the Text-size setting — scale px constants by
  `rem/16`).
- `demoHistory.ts` — the ?demo-history seeder behind archive/stats
  screenshots and deploy-preview review (dev + preview builds only;
  production tree-shakes it). Every seeded save carries puzzleKey
  "demo-history" so it can list but never hydrate; it refuses to touch
  real progress without `=replace` plus a confirm.
- `seededRandom(seed)`, `shuffle` (`lib/random.ts`); date helpers
  (`localDateKey`, `previousDateKey`, `dateKeyRange`, `formatDateKey`,
  `formatShareDate`, `formatDuration`); the shared dictionary
  (`lib/words`: `parseDictionary`, `loadDictionary`, `DICT_VERSION` —
  bump it whenever puzzle derivation changes).

**Reference implementations** (game-specific, copy the pattern)
- Drag: `pierglass/ui/dragPoint.ts` (`dragPoint`, `dragCancelled`,
  `overBoard`) + the LetterBank/MirrorBoard wiring — pointer-fallback,
  cancel-aborts, tap-vs-drag guard, live-ghost via direct DOM writes
  (never setState per drag frame).
- Daily persistence: `lib/daily/persistence.ts` —
  `createDailyPersistence()` owns the store, save guards
  (version-ordering, solved-final, per-game unsolved veto), stats
  lock/defaults-merge, coachSeen, plus `streakAdvance`/`countsAsToday`/
  `displayStreak`. `lib/daily/useDailyClock.ts` owns active-time
  (pause on hide, flush, freeze-at-solve). Every game uses both.
  The clock is FAIR: it starts at the player's first input, pauses
  while any `useModalFocus` dialog/sheet is open (`lib/modalOpen.ts`),
  and freezes at the winning input's stamp, not at the effect that
  notices the solve. So a game hands the UI
  `useClockedDispatch(dispatch, clock.input, programmatic)`, never the
  raw dispatch, and lists any action it dispatches itself (hydrate,
  timers like Polygram's `advanceLevel`) as programmatic.
- Dominoes/two-cell pieces: `doublet/ui/DominoTray.tsx`; polygon
  morphing: `polygram/ui/`.

## Style rules (apply to every new game)

**Color**
- Every color is a `light-dark()` token in `src/index.css`. Never
  hardcode a hex in a component — read tokens (`--level-N`,
  `--color-*`) via Tailwind utilities or `var()`.
- Each game owns ONE palette key, set as `GameDefinition.accentLevel`
  (a Polygram level number or the game's own key, e.g. `"crosshatch"`).
  Scope every game surface — game screen, archive, practice — with
  `data-level={accentLevel}` so `bg-accent`/`text-accent` resolve to
  the game's color. The root accent is neutral black/white — the hub
  and settings are monochrome; no surface wears a purple accent.
  The one documented exception: Typeset's three CARD INKS
  (`--typeset-ink-N`), because color is one of the attributes a set is
  judged on. They are graphics (3:1 on the card, never text), each owns a
  lightness rung in the same order in both themes, and
  `validate_palette.js` checks all of it. Its chrome accent is still one
  key (`typeset`, aubergine, the hue farthest from the sibling accents),
  and the inks are a violet/gold/teal triad on it, so a selected card is
  marked in neutral ink, never the accent. See `typeset/DESIGN.md` before
  touching them.
- Light-mode accents are ~700-weight shades: accent text on surface
  AND surface text on accent must clear WCAG AA (4.5:1).
- Tinted panels use `bg-surface-tint` (6% accent light / 13% dark).
  Elements ON a tinted panel punch out with `bg-surface` — never
  `bg-tile`, which is a warm grey tuned for plain surfaces and reads
  as a stain on tint.

**Charts (every new chart, no exceptions)**
- Invoke the bundled `dataviz` skill BEFORE designing any new chart
  and follow its procedure (form first, color last, run
  `scripts/validate_palette.js` — never eyeball CVD/contrast).
- The house chart style is Tufte: maximize data-ink — sparkline-scale
  marks, a range-frame spanning only the played days as the sole
  scaffold, direct labels on the extremes instead of axes, gaps (not
  zeros) for missing days, values on tap. `GameTrends` is the
  reference implementation; extend it rather than hand-rolling.
- One accent hue per chart. Cross-game comparison charts are banned
  (the four game accents fail as a categorical set — validated).

**Copy & iconography**
- Neutral, descriptive labels. No flavor text, no bylines, no jargon
  ("banked"). Rank/coach headlines are plain ("Clear the level", not
  "Grow the flock").
- lucide-react icons only in UI chrome — emoji are allowed ONLY inside
  share strings. Share strings end with `SHARE_URL` (`src/lib/share.ts`),
  and no blank line before it — the whole result is three tight lines.
- A game's title glyph comes AFTER the title, never before
  ("Serpentine ⟆", not "⟆ Serpentine") — in game headers and anywhere
  else the pairing appears (docs, marketing). Share strings are the one
  exception: they LEAD with the game's emoji, so the first character in
  a pasted result identifies the game (🐍 Serpentine, 👯‍♂️ Doublet,
  🔻 Polygram, 🪞 Pierglass, 🧺 Crosshatch, 🔠 Sixfold, 🖋️ Typeset).
- Blanks are monospaced `?` in `font-game` (Rubik Mono One) wherever a
  hidden letter appears — chips, word lists, typed-word tray — so
  nothing reflows as letters fill in. That holds only in the DEFAULT
  face: Settings offers an `accessible` font that swaps both house faces
  for Lexend, which is proportional. So every span whose content swaps
  between a letter and a `?` must carry `data-glyph` — one attribute,
  which pins a fixed advance in that face (`html[data-font]` in
  `index.css`). Put it on the swapping spans only, never on punctuation,
  which is given from the outset and never changes width. A run rendered
  as one string can't be pinned; split it per glyph (see
  crosshatch's `SlotChips`).
- The two font tokens are `--font-display` and `--font-game`, and the
  Font setting overrides both. Read them via `font-display`/`font-game`
  utilities, never a hardcoded family — a literal font-family is invisible
  to the setting. The `-house`/`-access` tokens exist so Settings can
  preview each option in its own face; nothing else should read them.
- A game RULE must never depend on letterforms, because the face is now a
  setting. Pierglass' ✦ ("a real mirror would render this") is the one
  that does, and it does not survive the swap — Lexend's Y is not
  symmetric. It stays keyed to the default face because `glyphRows` is a
  banked lifetime stat, and a per-face rule would make one solve count two
  ways; see the KNOWN GAP note in `pierglass/engine/lexicon.ts` before
  touching it. Don't add another: if a new rule leans on a glyph's shape,
  it has to hold in BOTH faces or not be a rule.
  Typeset's faces board is NOT another: its cards are baked SVG outlines
  (`typeset/glyphs.json`), art the Font setting never reaches, so the
  same card looks the same in both settings and the rule holds.

**Layout & interaction**
- No game screen may have a page scroll when content fits. `#root` is
  exactly 100dvh with safe-area padding inside it; pages use `grow`,
  never `min-h-dvh`. Board height budgets must scale with the root
  font-size — use `src/lib/useViewport.ts` (`vh` excludes safe-area
  insets; `rem` is the Text-size setting).
- Two ways to budget a board's height. A `CHROME_H` constant subtracted
  from `vh` (four of the five boards) is fine where the chrome around it
  is FIXED. Where it is not — Serpentine's poem credit wraps to one, two
  or three lines and its readout follows the phrase's length — a constant
  tuned on one puzzle is wrong for the next, so `SnakeGrid` measures
  instead: the board container is `flex min-h-0 flex-1`, the board's
  wrapper is `flex-1 min-h-0` inside it, and the board itself is absolute,
  contributing no height of its own. That last part is what keeps it a
  measurement and not a feedback loop. Note `h-full` does NOT work for the
  wrapper — an absolute child leaves no content height for a percentage to
  resolve against, and it silently measures 0.
- The touch floor OUTRANKS the no-scroll rule. A board gives way to its
  height budget only down to a tappable cell (`MIN_CELL`); past that it
  stops shrinking and the page scrolls, because a board too small to hit
  is a broken game and a scroll is only an ugly one. Width still binds
  absolutely — a board wider than the screen cannot be tapped at all.
  When the floor wins, put a `minHeight` on the board's wrapper so the
  column grows and the page scrolls; without it an absolutely positioned
  board simply sits on top of the controls.
- A board that can be squeezed must scale its TYPE with its cells, not
  just its geometry (`LETTER_MAX_RATIO` in `SnakeGrid`). A rem-sized
  letter in a shrunken cell overflows it, and where the letters sit on a
  drawn overlay they visibly part company with it. Make it a CAP, not a
  ratio: the letter keeps its rem size — which is what the Text-size
  setting is for — and gives that up only on a cell too small to hold it.
- Cell sizes floor to whole pixels. A fractional cell makes a board a
  fraction taller than the box it was measured against, which is a page
  scroll of a pixel or two and nothing else.
- Fixed paddings need a `[@media(max-height:720px)]` variant wherever they
  stack up: 50px of `pt-10` at Huge text is the difference between a board
  that fits and one that scrolls on a 667px screen.
- Touch targets ≥ ~44px (invisible `::after` expansion or negative-
  margin padding is fine). `touch-manipulation` + `select-none` on
  game surfaces; `onPointerDown={(e) => e.preventDefault()}` on
  game-surface buttons so taps never steal focus from the grid.
  This one DRIFTS, because nothing about a class list says how many
  pixels it is: `py-2.5` is 44px next to `text-sm` and 40px next to
  `text-xs`, and three games had an `after:-inset-1` on the "?" that two
  had quietly lost. Run `node scripts/audit-touch-targets.mjs` against a
  preview build rather than reading class names — it hit-tests every
  control on every screen, which is also the only way to catch an
  `::after` that is the right size but CLIPPED by a scrolling ancestor
  (the dictionary's bookmark button was exactly that). Two standing
  exceptions: Crosshatch's keyboard keys are ~30px wide because ten of
  them cannot be 44px on a 390px screen (Sixfold's seven letter keys
  likewise dip to ~39px, at 320px only), and a control behind an open
  sheet fails the hit test by design. Blind spot: the audit never
  SOLVES a board, so post-solve results controls (Pierglass' par
  toggle) are outside its reach — measure those by hand.
- Accepted scroll: Pierglass' post-solve par reveal may scroll the
  page a few px while OPEN (optional, user-invoked, post-play; the
  solved board is content-sized, so the height budget cannot make
  room). It scrolls itself into view, so the no-scroll check's next
  red on that screen is this, not a regression.
- Sheets (settings, how-to-play) use `components/BottomSheet` /
  `CoachSheet` inside `<AnimatePresence>`. Centered confirmations use
  `components/ModalDialog`. All dialogs get focus containment via
  `useModalFocus`; mark the intended initial focus with
  `data-autofocus` (the container itself for results cards).
- Any puzzle input closes an open words panel; window-level Enter/Space
  handlers must defer to a focused control (`target.closest("button…")`).

**Archive pages (auto-generated)**
- NEVER hand-roll an archive page. Render
  `components/GameArchive.tsx` with a `GameArchiveConfig`: gameId,
  accent (= accentLevel), epoch, the two loaders, `hasPlayed`, six
  `statTiles` (or eight — Crosshatch's — two across on a phone and four
  on wider screens; the callback also gets the loaded days, for a tile
  derived from history), `isDone`, `rowStatus`, and optionally
  `hasProgress` where a game's finds aren't all in `foundWords`. The shared component owns
  ALL archive layout/colors (stats grid + calendar mosaic on tinted
  panels, neutral not-played cells, scoreboard rows). ~30 lines of
  config per game — see either game's `ui/ArchivePage.tsx`.
- Persistence follows the same shape both games use: day saves keyed
  `daily:<dateKey>` with `dictVersion`, stats blob with defaults-merge
  on load, `displayStreak()` for anything that DISPLAYS a streak,
  `statsRecorded` replay marker, and the multi-tab guard in
  `saveDailyProgress`.

**State-integrity patterns (copy from an existing game hook)**
- Freeze the clock at the finish; re-stamp per post-finish word if the
  game allows play past its solve threshold. Active-time only
  (pause on `visibilitychange`), flush saves on hide/pagehide/unmount,
  `abandonSession()` before replay resets.
- Daily puzzles derive from the LOCAL date; dateKey is frozen per
  mount. Streak writes use the midnight grace day ONLY in daily mode
  (`allowGrace=false` for archive plays).
- On hydration, if `loadDailyProgress` returns null, check
  `loadStaleDailyProgress` before calling `recordStarted()`. A
  stale save means the day was already counted — set
  `statsRecorded` from it and skip the played increment.

## New game checklist

1. `src/games/<id>/` with `engine/`, `state/`, `ui/` subdirs
2. Entry in `src/games/registry.ts` with `accentLevel`
   and in `src/lib/seo.ts` (title, description, how-to for crawlers;
   `seo.test.ts` pins the two lists together), plus its id in
   `OG_GAMES` (`vite.config.ts`) so the build writes its page shell
3. Color token `[data-level="<id>"]` in `src/index.css`
4. Persistence via `createDailyPersistence` + `loadStaleDailyProgress`
5. Clock via `useDailyClock` (never inline)
6. `ArchivePage` using `GameArchive` component (~30 lines config)
7. `TrendsPage` using `GameTrends` with `solvedHour` metric
8. Hub card via `GameStatus`; `roundupEntry` + `solvedOn` in the
   registry so the game joins the cross-game `DailyRoundup` (aggregate
   multi-board days; `roundupEntry` null until the whole game is done)
9. Bento preview component using `Tile mini`
10. Coach sheet via `CoachSheet` (opened by "?" only — never auto)
11. Share string ending with `SHARE_URL`
12. Replay confirmation dialog via `ModalDialog`
13. Tutorial: `engine/tutorial.ts` + `ui/tutorialSteps.tsx` +
    `ui/TutorialPage.tsx`, a `tutorial` entry in BOTH `extraRoutes` and
    `secondaryActions` (last, after Stats), and
    `TutorialPrompt`/`TutorialBanner`/`TutorialDone` in the GameScreen
14. `engine/*.test.ts` + `state/reducer.test.ts` + `state/persistence.dom.test.ts`
15. Run `scripts/validate_palette.js` after adding accent color

## Pre-merge review checklist

Before merging any game feature, verify:
- Hydration sets `hydrated.current` INSIDE the async callback
- Clock `resetKey` includes all relevant keys (difficulty, dateKey)
- `updateStats` chains AFTER `saveDailyProgress` completes
- `loadStaleDailyProgress` fallback prevents played double-count
- `preserveAspectRatio="xMidYMid meet"` on SVG overlays
- Board dimensions scale by `rem/16` via `useViewport`
- `e.preventDefault()` on game-surface pointer handlers
- ShareButton gated on `dateKey` (no practice- or tutorial-mode shares)
- `roundupEntry` returns null unless the game is FULLY solved for the day
  (mirrors `solvedToday`); a multi-level game gives `unit` + `levels[]`
  (each level carries its own `hints`; banner sub-row per level, share one
  inline line), while the game's time and hint total stay summed on the
  entry, and emoji stay out of the UI (rows carry no emoji — they carry the
  hint count under the whole-day `showHints` gate; only the share string
  carries emoji); `solvedOn(dateKey)` answers the record-based per-date
  "fully finished?" the all-games streak walks back through
- `persisted` is an `isPersisted(mode)` allowlist, not `!== "practice"`
- Tutorial mode: no save, no stats, no streak, no hints, no share
- Tutorial fits with no page scroll at Huge text, at 375px wide and up —
  `reservedH` added to the board's budget wherever that budget binds, and
  any `min-h-*` board floor lowered to match
- Every control a tutorial step NAMES actually exists on screen. A step
  that says "tap X" when X is a hidden gesture is a dead end, not a
  wording nit — the tutorial is the one screen with no hints to fall back
  on. Play each tutorial following only its own instructions
- Replay shows a confirmation dialog
- Archive separators use `·` not `.`
- No emoji in UI chrome (share strings only)
- All three test files exist (engine, reducer, persistence DOM)

## Verification

`npx vitest run` and `npm run build` must pass before any commit.
For UI changes, drive the real build: `npm run preview` (:4173) +
playwright-core scripts in the session scratchpad (import from
`node_modules/playwright-core/index.mjs`, executablePath
`/opt/pw-browsers/chromium`). House checks cover: no-scroll (default,
Huge text, simulated notch insets), a11y focus paths, settings, the
update flow, and per-game smokes. Screenshot both themes at 390x844
for anything visual.
