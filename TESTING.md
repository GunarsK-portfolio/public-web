# Testing Guide

## Overview

The public-web uses Vitest with Vue Test Utils and jsdom for unit testing its
components, composables, utilities, views, build scripts and the game's rules.
Tests never read `.env`, as CI has none.

## Quick Commands

```bash
task test
task test:watch
task test:coverage
```

## Test Files

55 test files, 776 tests. Every path is under `src/` except the last.

| File                                        | Tests | Covers                                                         |
| ------------------------------------------- | ----- | -------------------------------------------------------------- |
| `App.test.ts`                               | 1     | the game without a header and dark, both back after it         |
| `components/game/AbilityBar.test.ts`        | 5     | names, locks, costs, rests, cards, one use a press             |
| `components/game/GameHud.test.ts`           | 10    | globes, experience, small map, readout, taps, reduced motion   |
| `components/game/PortfolioPanel.test.ts`    | 11    | each object's part, links in a new tab, a failed load          |
| `components/game/TitleBanner.test.ts`       | 3     | how long a room's name shows, under a dialog too               |
| `components/shared/AppButton.test.ts`       | 5     | router link, external link, loading, one press, icon-only name |
| `components/shared/AppDialog.test.ts`       | 7     | modal open and close, name, click outside, focus return        |
| `components/shared/AppField.test.ts`        | 5     | label, error wiring, textarea, input                           |
| `components/shared/AppFields.test.ts`       | 2     | fields without a value left out                                |
| `components/shared/AppHeader.test.ts`       | 6     | link order, current link, menu, theme button                   |
| `components/shared/AppToasts.test.ts`       | 2     | focus return when a toast goes                                 |
| `components/shared/AppTooltip.test.ts`      | 11    | description, focus and Esc, window edges, pointer, tap         |
| `components/shared/BackToTop.test.ts`       | 6     | visibility, scrolling, focus, reduced motion, cleanup          |
| `components/shared/ChoiceGroup.test.ts`     | 2     | names, one set of radios                                       |
| `components/shared/LoadState.test.ts`       | 1     | focus kept in place on Try again                               |
| `components/shared/MarkdownContent.test.ts` | 6     | sanitising, keyboard scrolling, diagrams per theme             |
| `components/shared/PhotoGallery.test.ts`    | 3     | thumbnails, captions, dialog                                   |
| `composables/useApiData.test.ts`            | 13    | retries, joined loads, 404 and 403 pages, failures in place    |
| `composables/useForm.test.ts`               | 5     | errors on submit, focus, sending, clearing                     |
| `composables/useGameSave.test.ts`           | 11    | what is stored, other tabs, broken data, nothing stored        |
| `composables/usePortfolioContent.test.ts`   | 3     | one fetch per part, refetch after a failure, 403               |
| `composables/useTheme.test.ts`              | 16    | stored choice, system theme, toggle, `public/theme.js`         |
| `composables/useToast.test.ts`              | 5     | repeated texts, timeout, one passing text, errors kept         |
| `game/art/flames.test.ts`                   | 8     | how flames fly, slow down, stop at walls and go out            |
| `game/art/orb.test.ts`                      | 4     | a globe's shape, level and colours                             |
| `game/art/sheets.test.ts`                   | 37    | every sheet with its pages, each place's art, the frame shown  |
| `game/iso.test.ts`                          | 8     | screen to cell and back, drawing order                         |
| `game/rules/abilities.test.ts`              | 4     | one for each level, its animation in the sheet                 |
| `game/rules/combat.test.ts`                 | 8     | hits, damage, healing, the zombie that gets up                 |
| `game/rules/dice.test.ts`                   | 4     | range, average, the same for a seed                            |
| `game/rules/eye.test.ts`                    | 12    | the camera trails, turns and settles                           |
| `game/rules/fight.test.ts`                  | 113   | abilities, projectiles, monsters, bosses, death, experience    |
| `game/rules/hero.test.ts`                   | 11    | walking by click and by key, walls, where a boss fight begins  |
| `game/rules/lair.test.ts`                   | 16    | the seal, the final boss and its art, the hoard                |
| `game/rules/levels.test.ts`                 | 1     | experience and levels                                          |
| `game/rules/light.test.ts`                  | 15    | which lights leave a room, falloff, tint                       |
| `game/rules/loot.test.ts`                   | 8     | what drops, where it lands, picking it up                      |
| `game/rules/orders.test.ts`                 | 37    | walking up, waiting orders, targets                            |
| `game/rules/pace.test.ts`                   | 13    | pictures a second, moving and still                            |
| `game/rules/report.test.ts`                 | 21    | what the HUD is told, and when                                 |
| `game/rules/steering.test.ts`               | 13    | monsters find the way and never walk on the spot               |
| `game/run.test.ts`                          | 16    | a new run, one in front of a boss, rolling a place             |
| `game/sfx.test.ts`                          | 6     | sound unlocked by a press, off, asleep, missing                |
| `game/world/generate.test.ts`               | 199   | six places, 150 seeds: all in reach, lights, monsters, bosses  |
| `game/world/grid.test.ts`                   | 12    | paths, bodies, the seal, sight, a spot before a monster        |
| `mock/index.test.ts`                        | 7     | 404 and 400 like public-api, slugs, themes and miniatures      |
| `router/recovery.test.ts`                   | 4     | one reload for a page that fails to load, then a toast         |
| `utils/color.test.ts`                       | 3     | hue order, ties, invalid colours                               |
| `utils/date.test.ts`                        | 12    | formatDate, formatDateRange, yearsOfExperience                 |
| `utils/missingChunk.test.ts`                | 3     | one reload per missing file, none without a connection         |
| `utils/validation.test.ts`                  | 5     | required, email, minLength, maxLength, emoji length            |
| `views/Contact.test.ts`                     | 2     | field errors, sending with the honeypot empty                  |
| `views/Play.test.ts`                        | 30    | title card, start, menu, panels, death, new run, boss fights   |
| `views/Resume.test.ts`                      | 3     | shown once loaded, PDF button, links and fields, order         |
| `scripts/sitemap.test.ts`                   | 2     | valid XML, fixed pages always, API pages with their dates      |

## Key Testing Patterns

### Global Setup

`src/__tests__/setup.ts` mocks `localStorage`, `matchMedia`, an element's
`animate`, the dialog's `showModal` and `close`, the canvas's `getContext` and
`toDataURL`, `@unhead/vue`, and `../services` with no calls. It sets no default
stubs, so `<Transition>` runs for real; a test stubs what it needs. After each
test it unmounts whatever the test mounted.

### Components That Use the Router

`routerAt` in `src/__tests__/router.ts` gives a router with the app's routes,
each rendering nothing, already at a path:

```typescript
const router = await routerAt('/contact')
const wrapper = mount(Contact, { global: { plugins: [router] } })
await flushPromises()
```

### API Calls

A test mocks `../services` with `vi.mock` and resolves or rejects each call it
reads. `httpError` in `src/__tests__/http.ts` builds a failed call with a status.

`src/__tests__/content.ts` holds the profile content the tests share.

### Focus and Buttons

`addMain` in `src/__tests__/dom.ts` adds the page's `<main id="main">`, where
focus goes when it has nowhere else, until the test ends; `press` focuses and
clicks a button by its name.

### Time

`useFakeClock` in `src/__tests__/clock.ts` fakes the timers of a block or file.

### The Game

jsdom cannot load Phaser, so unit tests cover `src/game/` without `scenes/`,
`systems/` and `index.ts`; ESLint keeps Phaser out of the rest. `crypt` in
`src/__tests__/map.ts` draws a level from text, and `startFight` in `fight.ts`
beside it puts monsters in a hall. The E2E suite plays a fight, and its
`task bot:run` plays whole runs.

## Contributing Tests

1. Name the file `<filename>.test.ts`, next to the source file
2. Use descriptive `describe` and `it` blocks
3. Test both success and error scenarios
4. Verify with `task ci:all`
