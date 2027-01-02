# Public Web

![CI](https://github.com/GunarsK-portfolio/public-web/workflows/CI/badge.svg)
[![CodeRabbit](https://img.shields.io/coderabbit/prs/github/GunarsK-portfolio/public-web?label=CodeRabbit&color=2ea44f)](https://coderabbit.ai)

Public-facing portfolio website built with Vue.js.

## Features

- A game at `/`: a crypt, a castle or one of four other places, new on every
  visit, with monsters to fight and a part of the portfolio in each object
- Resume at `/resume`, with a print layout for the PDF
- Projects with detail pages, markdown and Mermaid diagrams
- Miniatures gallery organized by themes
- The game's bosses at `/bosses`, moving, beside photos of their miniatures
- Contact page with form
- Light/Dark theme toggle
- Responsive design on its own small component set
- Mock data support for development
- Error pages (404, 403)
- SEO with dynamic meta tags
- Automatic sitemap generation

## Tech Stack

- **Framework**: Vue 3 (Composition API) with TypeScript
- **Build Tool**: Vite
- **UI**: own components in `src/components/shared/`, styled from design tokens
- **Game**: Phaser 4, only the parts named in `src/game/engine.js`
- **HTTP Client**: Axios
- **Routing**: Vue Router
- **Theme Management**: Custom composable

## Prerequisites

- Node.js 26.15+
- npm 12.2+

## Project Structure

```text
public-web/
├── src/
│   ├── components/
│   │   ├── bosses/       # The stage a boss moves on
│   │   ├── game/         # The game's title card, HUD and panels
│   │   ├── portfolio/    # Resume and project parts, on pages and in panels
│   │   └── shared/       # Reusable components
│   ├── composables/      # Data loading, forms, theme, SEO, toasts, game save
│   ├── css/              # Design tokens, global styles, print layout
│   ├── game/             # The game, see below
│   ├── views/            # Page components, the error pages included
│   ├── router/           # Route definitions, each page's title included
│   ├── services/         # API service layer
│   ├── types/            # API types
│   ├── utils/            # Dates, colours, URLs, markdown, validation, focus, fields
│   ├── mock/             # Mock data
│   ├── App.vue           # Root component
│   ├── main.ts           # Application entry
│   └── site.ts           # Site URL, name, role and description
├── scripts/              # Build scripts (sitemap generation)
├── public/               # Public static files
└── index.html            # HTML template, its head filled from site.ts
```

## Quick Start

### Using Docker Compose

```bash
# From infrastructure directory
docker compose up -d public-web
```

### Local Development

1. Install dependencies:

```bash
npm install
```

1. Create `.env` file (copy from example):

```bash
cp .env.example .env
```

1. Run development server:

```bash
npm run dev
```

1. Access at: `http://localhost:8080`

## Available Commands

Using Task:

```bash
# Development
task dev:start           # Start development server
task install             # Install dependencies

# Build
task build               # Build for production
task preview             # Preview production build
task clean               # Clean build artifacts

# Code quality
task lint                # Run ESLint
task lint:fix            # Run ESLint and auto-fix issues
task lint:markdown       # Lint Markdown files
task typecheck           # Run TypeScript type checking
task format              # Format code with Prettier
task format:check        # Check code formatting

# SEO
task sitemap:generate    # Generate sitemap.xml (see Sitemap Generation)

# Security
task security:audit      # Run npm security audit (prod deps, high/critical only)

# Docker
task docker:build        # Build Docker image
task docker:run          # Run in Docker container

# Testing
task test                # Run unit tests
task test:watch          # Run tests in watch mode
task test:coverage       # Run tests with coverage

# CI/CD
task ci:all              # Run all CI checks
task ci:fix              # Auto-fix formatting and lint issues
```

## Testing

Unit tests use Vitest with Vue Test Utils. See [TESTING.md](TESTING.md) for details.

## Environment Variables

See [.env.example](.env.example) for all available configuration options.

## Development Server

The development server runs on port 8080 and supports HTTPS if
certificates are available in `../infrastructure/docker/traefik/certs/`.
It forwards the API paths to the local stack at `https://localhost`, so
the infrastructure stack must be running unless mock data is on.

## Building for Production

```bash
task build
```

Output is in the `dist/` directory.

## Deployment

The `Dockerfile` builds the app and serves it with nginx as the non-root
`nginx` user on port 8080. Browsers keep the hashed files under `/assets/` for a
year and ask for everything else again each time.

## API Integration

The app supports both mock data (for development) and real API integration.

### Mock Data Mode (Development)

Set `VITE_USE_MOCK_DATA=true` to use the typed sample data in `src/mock/data.ts`;
a build with it off leaves the mock out:

- Profile information
- Experience & certifications
- Skills with categories
- Projects with technologies
- Miniatures & themes
- Contact information

### Real API Mode (Production)

Set `VITE_USE_MOCK_DATA=false` to connect to the public-api service.

**Available Endpoints:**

- `GET /profile` - User profile
- `GET /experience` - Work experience
- `GET /certifications` - Certifications
- `GET /skills` - Skills list
- `GET /projects` - All projects
- `GET /projects/:slug` - Project details
- `GET /miniatures/themes` - Miniature themes with grouped items
- `GET /miniatures/themes/:id` - Theme details with its miniature projects
- `GET /miniatures/projects/:id` - Miniature project details

The contact form posts to messaging-api's `POST /contact`.

API service configuration is in `src/services/api.ts`.

## The Game

`views/Play.vue` paints the title card first and then loads the engine, the art
and the level. "Plain version" leads to `/resume`; the site opens there from then
on, until the visitor presses "Enter" again (`public/theme.js`, `useGameSave`).

`src/game/` stands on its own, and ESLint holds its borders:

- The app loads `index.ts` with `import()`, so no other page downloads the engine,
  and talks to the running game through its `createGame`
- Nothing in it imports Vue or the app
- `index.ts`, `scenes/` and `systems/` are the only files that import Phaser;
  `art/`, `attacks/`, `rules/` and `world/` do not, so unit tests cover them
- Each boss in `attacks/` is a chunk of its own that loads with its level: every
  attack is a script for the stage in `rules/`, which plays it

`/?seed=1` makes the same level each time, for the same number of featured
projects: each has a chest, up to three, and there are three when the API does
not answer. `&class=fighter` picks the class, and `&setting=` the place: `crypt`,
`castle`, `mines`, `forest`, `city` or `swamp`. Such a run shows its load time and
frame rate at the window's left edge and puts the scene on `window.__game`.

`/?fight=creep` skips the title card and starts at level 5 in front of that boss,
one of `BOSS_KINDS` in `world/bosses.ts`, in a place that has it:
`&setting=` picks one of those, else it is rolled, or with `&seed=` the first.

The sprite sheets in `src/game/art/sheets/` are baked in the `sprite-tools` repo.

## SEO

The application includes SEO optimizations:

### Dynamic Meta Tags

Each page uses `useSeoMeta` composable to set:

- Page title with site name suffix: the item's name, else the route's title
- Meta description
- Open Graph tags (title, description, image, URL)
- Twitter Card tags
- Canonical URLs, from the route's own path

`src/site.ts` holds the site's URL, name, role and description. A Vite plugin
fills `index.html`'s `%site.<field>%` placeholders from it, and the sitemap
script reads its URL.

### Sitemap Generation

The Docker build writes `public/sitemap.xml`, which is gitignored. It always
lists the fixed pages, `FIXED_PAGES` in `scripts/sitemap.ts`.

With the absolute `SITEMAP_API_URL` build arg it adds each project, miniature
theme and miniature the public API lists, with its last change as `lastmod`.
The release build reads the prod API; CI and Compose builds leave the arg
unset. When the API fails, the file keeps the fixed pages and the build log
says so.

To write it outside Docker:

```bash
SITEMAP_API_URL=http://localhost:8082/api/v1 task sitemap:generate
```

## Theme System

The application supports light and dark themes with automatic persistence:

- **Theme Toggle**: Available in the header
- **Persistence**: Theme preference saved to localStorage
- **System Default**: Respects OS dark mode preference
- **No Flash**: Theme applied before page render
- **The Game**: Always dark
- **Composable**: `useTheme.ts` for theme management

Each colour is a CSS custom property in `src/css/tokens.css` that picks its
light or dark value with `light-dark()`.

## Styling

The application uses:

- **Design tokens** in `src/css/tokens.css`: colours, fonts, sizes, borders, layers
- **Global styles** in `src/css/app.css`: element styles, shared classes and
  every media query but print's and hover's
- **Print layout** in `src/css/print.css`
- **Scoped styles** in components for component-specific styling

## Component Architecture

### Shared Components

Reusable components in `src/components/shared/`: the header, page header,
buttons, external links, panels, fields, field lists, choices, tags, cards,
dialogs, tooltips, toasts, site and profile links, the photo gallery, markdown,
the loading state and the back-to-top button.

### Data Loading and Errors

- `useApiData` loads one API read, retries an unreachable API, and shows a
  failure in place with a retry
- A missing item opens the 404 page at the same URL; a 403 opens the
  forbidden page, except in the game, which shows it in place
- `usePortfolioContent` fetches each part of the profile content once for
  every page

## License

[MIT](LICENSE)
