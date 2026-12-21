# Testing Guide

## Overview

The public-web uses Vitest with Vue Test Utils and jsdom for unit testing its
components, composables, utilities, views and build scripts. Tests never read
`.env`, as CI has none.

## Quick Commands

```bash
task test
task test:watch
task test:coverage
```

## Test Files

23 test files, 103 tests. Every path is under `src/` except the last.

| File                                        | Tests | Covers                                                      |
| ------------------------------------------- | ----- | ----------------------------------------------------------- |
| `components/shared/AppButton.test.ts`       | 4     | router link, external link, loading, icon-only name         |
| `components/shared/AppDialog.test.ts`       | 6     | modal open and close, name, click outside, focus return     |
| `components/shared/AppField.test.ts`        | 5     | label, error wiring, textarea, input                        |
| `components/shared/AppFields.test.ts`       | 2     | fields without a value left out                             |
| `components/shared/AppHeader.test.ts`       | 5     | link order, current link, menu, theme button                |
| `components/shared/AppToasts.test.ts`       | 2     | focus return when a toast goes                              |
| `components/shared/AppTooltip.test.ts`      | 5     | description, focus and Esc, window edges, pointer           |
| `components/shared/BackToTop.test.ts`       | 6     | visibility, scrolling, focus, reduced motion, cleanup       |
| `components/shared/LoadState.test.ts`       | 1     | focus kept in place on Try again                            |
| `components/shared/MarkdownContent.test.ts` | 3     | sanitising, keyboard scrolling, diagrams per theme          |
| `components/shared/PhotoGallery.test.ts`    | 3     | thumbnails, captions, dialog                                |
| `composables/useApiData.test.ts`            | 12    | retries, joined loads, 404 and 403 pages, failures in place |
| `composables/useForm.test.ts`               | 5     | errors on submit, focus, sending, clearing                  |
| `composables/usePortfolioContent.test.ts`   | 3     | one fetch per part, refetch after a failure, 403            |
| `composables/useTheme.test.ts`              | 5     | stored choice, system theme, toggle                         |
| `composables/useToast.test.ts`              | 2     | repeated texts, success timeout                             |
| `mock/index.test.ts`                        | 7     | 404 and 400 like public-api, slugs, themes and miniatures   |
| `utils/color.test.ts`                       | 3     | hue order, ties, invalid colours                            |
| `utils/date.test.ts`                        | 12    | formatDate, formatDateRange, yearsOfExperience              |
| `utils/validation.test.ts`                  | 5     | required, email, minLength, maxLength, emoji length         |
| `views/Contact.test.ts`                     | 2     | field errors, sending with the honeypot empty               |
| `views/Resume.test.ts`                      | 3     | shown once loaded, PDF button, links and fields, order      |
| `scripts/sitemap.test.ts`                   | 2     | valid XML, fixed pages always, API pages with their dates   |

## Key Testing Patterns

### Global Setup

`src/__tests__/setup.ts` mocks `localStorage`, `matchMedia`, the dialog's
`showModal` and `close`, `@unhead/vue`, and `../services` with no calls. It sets
no default stubs, so `<Transition>` runs for real; a test stubs what it needs.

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

### Focus

`addMain` in `src/__tests__/dom.ts` adds the page's `<main id="main">`, where
focus goes when it has nowhere else.

## Contributing Tests

1. Name the file `<filename>.test.ts`, next to the source file
2. Use descriptive `describe` and `it` blocks
3. Test both success and error scenarios
4. Verify with `task ci:all`
