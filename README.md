# WICK

A focus timer for BUSY Bar with tracks, a shared focus mode and a burning fuse.

## Tracks and modes

Up to 3 tracks, each with its own name, colour and daily goal. Every track runs in one of three modes:

- **Count up**: a plain stopwatch.
- **Countdown**: one stretch of time ("Countdown, min"), then a sound and DONE.
- **Focus mode (shared)**: work and breaks with the shared Focus mode settings: work, short break, long break, a long break after every N sessions of the day, optional auto-start of the next phase.

While you work, a fuse in the track colour burns down behind the digits; the burnt part of every text turns dark grey. During a break the fuse is green and fills up like a charge. Phase changes fade through black, the digits turn white and run up to the new time.

## LED

The LED shows what the timer is doing; it changes only at these moments and stays until the next one:

- a track starts, or a pause ends: the track colour;
- pause: the track colour, dimmed;
- a focus phase ends, a phase is skipped with a long OK, or a health break starts: green;
- a break ends: the track colour;
- a daily goal is reached: amber.

## Standby

When no timer runs, the screen cycles through the track name, START?, today's time and button hints.
With Standby set to **Day in bars** it also shows today as 24 hourly bars: the height is the minutes worked in that hour,
the colour is the track worked most in it, and a white mark under the bars shows the current hour (the day starts at
the "New day starts at" time). With **Clock** it shows only the time.

## Buttons

| Button | Action |
| --- | --- |
| Start | start / pause / resume; during a break: end the break |
| Hold Start | RESET TRACK? - OK clears today's minutes and sessions of the current (or selected) track |
| OK, long | skip the current phase; when idle - statistics |
| Wheel | choose a track (Start or OK picks it) |
| Back | idle: exit; pause: stop; running: press twice to stop |

## Settings

Everything is set in the app settings on the phone or the web: tracks (mode, name, colour, countdown length, daily goal, auto start), Focus mode, timer screen length, standby (day in bars or clock), screen off after idle, health breaks, sounds (quiet at night), the time a new day starts, goal screen.

## Notes

- Uses only the built-in BUSY Bar fonts.
- All animations are small looping .anim files played by the Bar itself; the app sends only what changes.
- Data (today, history) is kept in the app's local storage on the Bar.

## Development

Needs Node.js 24 (see `.nvmrc`).

```sh
npm install
npm run typecheck      # tsc, strict
npm run build          # busy-cli build --bundle -> dist/app.nortick.wick.tgz
npm run app:install    # install on a BUSY Bar (or open the .tgz in the BUSY Bar Emulator)
```

The build bundles everything into one `scripts/main.js`, which is what the Bar runs.

### Layout

| Path | What it is |
| --- | --- |
| `src/main.ts` | Entry point: input listener, tick, settings polling, quitting. |
| `src/lib/state.ts` | App state: settings, today, the running timer, view state. |
| `src/lib/settings.ts` | Settings values → typed settings with defaults. |
| `src/lib/timer.ts` | Phases of a track, start / pause / skip / stop, health breaks, the per-second tick. |
| `src/lib/input.ts` | Buttons and the wheel. |
| `src/lib/screens.ts` | What is on screen for every view and timer state. |
| `src/lib/fuse.ts` | The fuse layers, the timer digits and burning text at the seam. |
| `src/lib/transition.ts` | The fade between phases. |
| `src/lib/display.ts` | Sends only the elements that changed to the display API. |
| `src/lib/overlays.ts` | Short messages over the screen. |
| `src/lib/days.ts` | Saving, a new day, streaks. |
| `src/lib/api.ts`, `sound.ts`, `ticker.ts`, `color.ts`, `elements.ts` | API calls, sounds, tick scheduling, colours, elements and font metrics. |
| `src/appmeta/` | Manifest, settings schema, icons. |
| `src/animations/` | The `.anim` files the app plays (generated, committed). |
| `tools/` | Python generators of the `.anim` files. |

### Animations

The `.anim` files are committed, so a normal build does not need Python. To regenerate them you need Python 3 with Pillow
and `scripts/seq2anim.py` from the BUSY Bar firmware repository (set `BUSY_FW_SCRIPTS` to that folder):

| File | Generator |
| --- | --- |
| `tk_<colour>.anim`, `tkf_<colour>.anim` (fuse background and burning front) | `genbg5.py`, then `genpz.py` and `gendust.py` for the paused sections, then `frames2anim.py` |
| `fu.anim` (burnt part) | `genfu.py`, then `frames2anim.py` |
| `cl_<RRGGBB>.anim`, `cl_blank.anim` (breathing colon) | `gencolon.py` |
| `fade.anim` (phase transition) | `genfade.py` |
| `sb.anim` (track selector gradient) | `gen_sb.py` |

Colours are true RGB (firmware 1.5.x).
