# Development

How to work on Aquila itself. Running and using Aquila is covered by the [documentation](https://vela-tools.github.io/aquila/).

## Requirements

- Node `^22.22.2 || ^24.15.0 || >=26`. `.node-version` sets the version for development and CI; the image build pins its own in the `Dockerfile`.
- npm 11.20 or newer, as `packageManager` in `package.json` states. Older npm versions ignore the install-script policy below.
- Docker with Compose, for the local broker.

## First run

```bash
npm ci
cd docker && docker compose up -d && cd ..
npm run dev
```

`docker compose up -d` starts Scorpio at http://localhost:9090/ngsi-ld/v1, with its Postgres database, and a notification receiver at http://localhost:8099. Scorpio takes about a minute to start. `npm run dev` serves Aquila at http://localhost:2361 and opens it.

Without a `/config.json`, Aquila selects `Local broker` at `http://localhost:9090/ngsi-ld/v1`, the default in `src/config.ts`. To start from another broker, create `public/config.json` with `brokerName` and `brokerUrl`. It is git-ignored. In the image, the server serves the same file from `AQUILA_BROKER_NAME` and `AQUILA_BROKER_URL`.

## The local stack

`docker/docker-compose.yaml` runs the services Aquila talks to. With `--profile app` it also builds Aquila's image from this repository and serves it at http://localhost:2362:

```bash
cd docker
docker compose --profile app up -d --build
```

| Variable | Default | Purpose |
|---|---|---|
| `SCORPIO_PORT` | `9090` | Port Scorpio is published on |
| `RECEIVER_PORT` | `8099` | Port the receiver is published on |
| `RECEIVER_KEEP` | `5000` | Number of notifications the receiver keeps |
| `CORS_ORIGINS` | `http://localhost:2361,http://localhost:2362` | Origins Scorpio accepts; must include the one Aquila is opened from |
| `AQUILA_PORT` | `2362` | Port of Aquila in the `app` profile |
| `AQUILA_BROKER_URL`, `AQUILA_BROKER_NAME` | unset, `Local Scorpio` | Broker Aquila selects on first load in the `app` profile |

Scorpio calls notification URIs from inside the Compose network, so a subscription that should reach the receiver uses `http://receiver:8099/notify/<tag>`, not `localhost`. `?status=500` makes the receiver answer with an error and `?delay=2000` makes it answer late, to test failing and slow deliveries. The receiver's page lists what it received; `GET /notifications` returns the same list as JSON, filtered with `?tag=`, `?tagPrefix=` or `?subscriptionId=`.

`npm run seed` puts demo entities and subscriptions on the local Scorpio and changes the entities, so Aquila lists delivered, paused, failing and expiring subscriptions. Running it again replaces the demo subscriptions.

`npm run smoke` checks the whole path on the running stack with the `app` profile: it saves a broker on the server, creates a station and a subscription through Aquila, checks that Scorpio holds Aquila's notify address while Aquila shows the URI chosen, triggers a notification and finds it in the history and at the receiver, records a failed delivery, and deletes the subscription. It takes `SCORPIO_PORT`, `AQUILA_PORT` and `RECEIVER_PORT` like the stack.

PostGIS publishes amd64 images only, so ARM machines run the database emulated. `docker compose down -v` removes the stack and its data.

## The Aquila server

`server/` is Aquila's server, a Node.js service that runs its TypeScript sources directly, with no build step. It needs Node 24.15 or later. In the image it serves the built app from `AQUILA_STATIC_DIR`, with `/config.json`, the security headers, caching and compression. It keeps the brokers of the broker config, passes the subscriptions on to the brokers and relays their notifications, and keeps the notification history.

In development, Vite serves the app and passes `/api` to the server at http://localhost:2370, or at `AQUILA_SERVER_URL`. Without a server, Aquila talks to the brokers directly and keeps the brokers in the browser only.

    npm ci --prefix server
    npm run dev --prefix server

To try the server with the built app, run `npm run build` and start the server with `AQUILA_STATIC_DIR=../dist`.

### Data

The server keeps its data in a SQLite database, `aquila.db` in `AQUILA_DATA_DIR`, through Node's built-in `node:sqlite`, so it needs no database server and no native packages. To back it up, copy `aquila.db` while the server is stopped. The schema is `server/src/db/schema.ts`, through Drizzle ORM, and the server applies the migrations in `server/drizzle/` when it starts. After changing the schema, run `npm run db:generate --prefix server` and commit the new migration.

### Relaying

A subscription created through the server with an http(s) notification URI is relayed: the broker gets `<AQUILA_PUBLIC_URL>/api/notify/<id>` instead, the server keeps the user's URI and puts it back in every subscription the broker returns. Each notification the broker sends there is forwarded to the user's URI, recorded in the history, and answered with 204 when the URI took it or 502 when it did not, so the broker's own delivery status stays true.

The brokers call the server from their network, and the server calls the brokers and the notification URIs from its own. `AQUILA_PUBLIC_URL` and `AQUILA_BROKER_URL_MAP` are for where those addresses differ from the browsers', as in the Compose stack. `AQUILA_ALLOWED_BROKER_URLS` and `AQUILA_ALLOWED_ENDPOINT_URLS` limit what the server calls.

### Settings

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `2370`, `2361` in the image | Port the server listens on |
| `AQUILA_DATA_DIR` | `./data`, `/data` in the image | Directory of `aquila.db` |
| `AQUILA_STATIC_DIR` | unset, `/app/public` in the image | Directory of the built app; without it the server only answers `/api` |
| `AQUILA_BROKER_NAME`, `AQUILA_BROKER_URL` | empty | Broker the app selects on first load, served as `/config.json` |
| `AQUILA_PUBLIC_URL` | the address of the request | Address the brokers reach Aquila at, written into the subscriptions Aquila relays |
| `AQUILA_BROKER_URL_MAP` | empty | Comma-separated `from=to` URL prefixes, for brokers the server reaches at another address than the browsers do |
| `AQUILA_ALLOWED_BROKER_URLS` | empty, every http(s) URL | Comma-separated URL prefixes the brokers may start with |
| `AQUILA_ALLOWED_ENDPOINT_URLS` | empty, every http(s) URL | Comma-separated URL prefixes the notification URIs of relayed subscriptions may start with |
| `AQUILA_NOTIFICATION_RETENTION_DAYS` | `30` | Days the server keeps the notifications it forwarded; `0` keeps them for good. It removes older ones at start and every hour |

The server logs a warning at start while either allow-list is unset: it then calls any http(s) URL from its own network, so set both where that network holds services the users should not reach.

### Routes

| Route | What it does |
|---|---|
| `GET /api/health` | Checks that the database answers |
| `GET /api/brokers` | The brokers of the broker config, by name |
| `PUT /api/brokers/:id` | Saves a broker: `name`, `url` and optionally `contextUrl` |
| `DELETE /api/brokers/:id` | Removes a broker |
| `/api/brokers/:id/ngsi-ld/v1/subscriptions[/:subscriptionId]` | `GET`, `POST`, `PATCH` and `DELETE`, passed to the broker and relayed as above |
| `POST /api/notify/:relayId` | Where the brokers send the notifications of relayed subscriptions |
| `GET /api/brokers/:id/notifications?subscriptionId=&limit=` | The notification history, newest first; `limit` is 1 to 1000, 100 by default |

The `app` profile of the Compose stack runs the image with the server's data in the `aquila-data` volume. It sets `AQUILA_PUBLIC_URL` to `http://aquila:2361`, where Scorpio reaches Aquila, and maps `http://localhost:<SCORPIO_PORT>/` to `http://scorpio:9090/`, where the server reaches Scorpio.

## Source layout

| Path | Contents |
|---|---|
| `src/main.tsx` | Entry point: loads `/config.json`, then renders the app |
| `src/AquilaProviders.tsx`, `src/brokers.ts`, `src/config.ts` | Providers, the brokers stored in the browser, and the runtime configuration |
| `src/routes/` | TanStack Router file routes. `src/routeTree.gen.ts` is generated from them by the router plugin; do not edit it |
| `src/components/` | Aquila's own components. The subscription list, editor and entity explorer come from `@vela-tools/ui` and `@vela-tools/ngsi` |
| `test/` | Vitest tests, mirroring `src/` |
| `server/` | The Aquila server, with its own `package.json` and tests |
| `Dockerfile` | Builds the app and packages it with the server in one image |
| `src/server.ts`, `src/ServerBrokerSync.tsx` | The client of the Aquila server, and the component that keeps the broker config in step with it |
| `docker/` | The Compose stack and the notification receiver |

## Checks

Every check CI runs is an npm script:

| Script | What it does | Workflow |
|---|---|---|
| `npm run format:check` | Prettier, with `.prettierrc.json`; `npm run format` rewrites the files | `format` |
| `npm run lint` | ESLint with no warnings allowed, including `eslint-plugin-compat` against the supported browsers | `lint` |
| `npm run knip` | Unused files, exports and dependencies | `lint` |
| `npm run typecheck` | TypeScript for `src` and `test` | `typecheck` |
| `npm run build` | Type build and production bundle in `dist/` | `test` |
| `npm test` | Vitest in jsdom, against the mock adapter from `@vela-tools/ngsi/testing`, so no broker is needed | `test` |
| `npm run audit:sources` | lockfile-lint and `npm audit signatures`, for Aquila and the server: every package comes from registry.npmjs.org with a valid signature | `dependencies` |
| `npm run typecheck --prefix server`, `npm test --prefix server` | TypeScript and Vitest for the server | `typecheck`, `test` |

The `test` workflow also builds and tests on Node 22.22.2, the oldest supported version. The `dependencies` workflow runs osv-scanner for advisories and licences as well, with the policy in `osv-scanner.toml` and the allowed licences in `.github/workflows/dependencies.yaml`. Development-only packages are exempt from the licence check, because they never ship; their advisories are still checked. The remaining workflows check for secrets with gitleaks, lint the workflows with actionlint and zizmor, and check that the commits and the title of a pull request follow Conventional Commits, since a squash merge uses the title as the commit subject.

osv-scanner takes licences from deps.dev, which lists a new release some time after npm publishes it, often a day or more. Until then the licence check reports the release as `UNKNOWN` and fails, typically on a Dependabot pull request. Re-run the check once deps.dev lists the version, or add a `[[PackageOverrides]]` entry for that exact version to `osv-scanner.toml` with the licence its `package.json` and licence file state, as for `@tanstack/react-query` 5.108.4. An entry for one version stops applying with the next update; delete it then.

One file or test: `npx vitest run test/config.test.ts`, or `npx vitest` to watch.

## Dependencies

`.npmrc` pins the npm registry and sets `strict-allow-scripts`: a dependency with an install script fails the install until it is listed under `allowScripts` in `package.json`, as allowed (`true`) or denied (`false`). CI and the image build install with `--ignore-scripts` as well.

Dependabot proposes updates every day for npm, the GitHub Actions, the `Dockerfile` and the Compose file, grouping minor and patch updates. Base images are pinned to an exact version and digest, and Dependabot updates both. Two updates are held back, each with its reason in `.github/dependabot.yaml`: TypeScript majors, until typescript-eslint supports TypeScript 7, and Scorpio, until a release after 6.0.1 is out.

The supported browsers are the `browserslist` entry in `package.json`, Baseline Widely available. The build target in `vite.config.ts` and the compat lint rule both read it.

`npm run build` writes the licences of every bundled package to `dist/licenses/third-party.md`. The image adds `LICENSE.md` and `NOTICE.md` beside it and serves the three files at `/licenses/`.

## Working on the Vela packages

To change `@vela-tools/ui`, `@vela-tools/ngsi` or `@vela-tools/ngsi-client` together with Aquila, clone [Vela Components](https://github.com/vela-tools/components) next to Aquila, build it and link the packages:

```bash
cd ../components && npm run build
cd ../aquila && npm install --no-save ../components/packages/{ui,ngsi,ngsi-client}
```

Run `npm run build` in `components` after each change there, then reload Aquila. `npm ci` goes back to the released packages.

To build the image from a `dist/` built this way:

```bash
npm run build
docker build --build-context app-dist=./dist -t aquila:test .
```

## Releasing

A release is a `vX.Y.Z` tag, or `vX.Y.Z-alpha.N`, `-beta.N` or `-rc.N` for a pre-release, on a commit on `main`. The version is written only in `package.json`, and the header shows it. `.github/scripts/release.sh` makes a release in two steps around a pull request. It needs git-cliff installed.

1. `.github/scripts/release.sh prepare <version> [--notes <file>]` sets the version in `package.json` and the lockfile, regenerates `CHANGELOG.md` with git-cliff from `cliff.toml`, and pushes both as `chore(release): v<version>` on a new branch from `main`. Open the pull request from the link the push prints, read the new section at the top of `CHANGELOG.md`, and merge it once its checks pass, with any merge method.
2. `.github/scripts/release.sh publish <version> [--notes <file>]` checks that the release commit reached `main` unchanged, then tags it and pushes the tag.

The notes file is Markdown: the highlights, breaking changes and security sections of the release. It heads the release's section of the changelog and its GitHub release, and becomes the tag's message. Pass the same file to both steps. Versions follow one another without gaps, so after `1.0.0-beta.2` comes `1.0.0-beta.3`, `1.0.0-rc.1` or `1.0.0`, and the script refuses anything else. A pre-release lists the changes since the release before it. A stable release lists everything since the stable release before it, and once it is tagged, the pre-releases before it fold into its section of the changelog. `.github/scripts/release.sh changelog --unreleased` previews the changelog without releasing anything, and `.github/scripts/release.sh help` describes every command.

The tag starts the `release` workflow, which fails unless the tag names a release commit on `main` with the tag's version. It then runs every check, builds the image for `linux/amd64` and `linux/arm64`, signs it, attests its provenance, pushes it to `ghcr.io/vela-tools/aquila`, and creates the GitHub release with notes generated by git-cliff from `cliff.toml`. Last, it dispatches the `pages` workflow, which builds the documentation site from `main` of `vela-tools/aquila-docs` and deploys it to https://vela-tools.github.io/aquila/, so the documentation for a release is merged there before the tag is pushed. `pages` can also be dispatched by hand, with a branch, tag or SHA of `aquila-docs`.
