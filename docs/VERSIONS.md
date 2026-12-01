# Dependency versions

Verified on 2026-12-02 against `node_modules` after `yarn install` (Yarn 1, `yarn.lock`). This inventory covers every direct runtime and development dependency; transitive packages are intentionally excluded.

## Runtime dependencies

| Package                              | Resolved version | Why                                                                                             |
| ------------------------------------ | ---------------- | ----------------------------------------------------------------------------------------------- |
| `@strapi/strapi`                     | 5.64.0           | The CMS: content API, admin panel, `strapi build` / `start`.                                    |
| `@strapi/plugin-users-permissions`   | 5.64.0           | Members, JWT auth, roles; the public/authenticated permissions set up in `src/index.ts`.        |
| `@strapi/plugin-documentation`       | 5.64.0           | OpenAPI documentation of the API.                                                               |
| `@strapi/provider-upload-cloudinary` | 5.64.0           | Media uploads to Cloudinary (`UPLOAD_PROVIDER`, `config/plugins.ts`).                           |
| `dejavu-fonts-ttf`                   | 2.37.3           | Font with Turkish letters for the PDF exam report (`src/deneme/pdf.ts`).                        |
| `googleapis`                         | 190.0.0          | Google OAuth sign-in for the site and the app (`src/api/auth/controllers/auth.ts`).             |
| `jsonwebtoken`                       | 9.0.3            | Verifies member JWTs in the quiz-progress migration (`src/migrate-quiz-progress.ts`).           |
| `nodemailer`                         | 10.6.2           | SMTP e-mails to the team: report requests, ön kayıt, contact messages (`src/deneme/notify.ts`). |
| `pdfkit`                             | 0.21.0           | Builds the PDF exam report.                                                                     |
| `pg`                                 | 8.23.1           | PostgreSQL driver (Supabase).                                                                   |
| `react`                              | 18.3.1           | Admin panel runtime; Strapi 5.64 requires React 18 (peer `^18.0.0`).                            |
| `react-dom`                          | 18.3.1           | Admin panel renderer; same peer range.                                                          |
| `react-router-dom`                   | 6.30.6           | Admin panel routing; Strapi 5.64 requires `^6.30.3`.                                            |
| `styled-components`                  | 6.7.0            | Admin panel styling; Strapi peer `^6.0.0`.                                                      |

## Development dependencies

| Package             | Resolved version | Why                                                                                    |
| ------------------- | ---------------- | -------------------------------------------------------------------------------------- |
| `@biomejs/biome`    | 2.6.9            | Lint and format; CI runs `biome ci .` (`.github/workflows/lint.yml`).                  |
| `@types/node`       | 26.6.11          | Node.js types, kept on the runtime's major (Docker image `node:26-alpine`, `.nvmrc`).  |
| `@types/nodemailer` | 8.0.2            | Types for nodemailer.                                                                  |
| `@types/pdfkit`     | 0.17.7           | Types for pdfkit.                                                                      |
| `@types/react`      | 18.3.32          | React 18 types for the admin extensions, matching the React version.                   |
| `@types/react-dom`  | 18.3.7           | React DOM 18 types.                                                                    |
| `typescript`        | 7.0.2            | Type checking (`tsc --noEmit`). `strapi build` compiles with its own TypeScript 5.9.3. |

## Update 2026-12-01

`ncu -u` with the held packages excluded, then `yarn install`.

| Package       | Before   | After   | Note                                                                                       |
| ------------- | -------- | ------- | ------------------------------------------------------------------------------------------ |
| `googleapis`  | 152.0.0  | 190.0.0 | Major. `google.auth.OAuth2` and `google.oauth2({ version: "v2" }).userinfo` are unchanged. |
| `typescript`  | 5.9.3    | 7.0.2   | Major. Needed the tsconfig change below.                                                   |
| `@types/node` | 20.19.43 | 22.20.7 | Major, chosen to match Node 22 in Docker instead of the offered 26.                        |
| `nodemailer`  | 10.6.1   | 10.6.2  | Patch.                                                                                     |

**Held back** (offered by `ncu`, blocked by Strapi 5.64's peer dependencies, which is also the newest Strapi):

| Package                            | Stays on | Offered |
| ---------------------------------- | -------- | ------- |
| `react`, `react-dom`               | 18.3.1   | 19.3.1  |
| `@types/react`, `@types/react-dom` | 18.3.x   | 19.3.x  |
| `react-router-dom`                 | 6.30.6   | 7.18.7  |

Take these with the Strapi release that allows them, not before.

**Fixes made for the update:**

- `tsconfig.json`: `module` and `moduleResolution` from `CommonJS` / `Node` (node10, removed in TypeScript 7) to `Node16`. The package is CommonJS, so the emitted code is unchanged (`strapi build` checked).
- `src/soru-yazari/images.ts`: the sharp type is `typeof import("sharp")` (sharp declares `export = sharp`); `.default` no longer type-checks under Node16 resolution.
- `.gitattributes` with `eol=lf`: 17 files were committed with CRLF, which Biome reports as misformatted; Biome rewrote them to LF and the attribute keeps Windows checkouts LF.

**Checks after the update:** `biome ci .` (no issues), `tsc --noEmit` with TypeScript 7 (no errors), `strapi build` (TS compile and admin panel build pass).

**Open points:** `strapi-plugin-slugify` was removed on 2026-12-02 (see below).

## Update 2026-12-02: Node 26

The runtime moved from Node 22 to Node 26 (allowed by Strapi 5.64's `engines`: `>=22.0.0 <=26.x.x`).

- `Dockerfile`: both stages on `node:26-alpine`. Node 26 images no longer bundle Yarn, so each stage installs `yarn@1.22.22` with npm.
- `.nvmrc`: `26`, for nvm/fnm and hosts that read it. nvm-windows ignores it.
- `@types/node`: 22.20.7 to 26.6.11, to stay on the runtime's major.
- `tsconfig.json`: `lib` from `ES2020` to `ES2022`. `@types/node` 26 no longer declares `Array.prototype.at`, which `src/legal/terms.ts` and `src/soru-yazari/format.ts` use. `target` stays `ES2019`, so emitted code is unchanged.

**Checks:** `tsc --noEmit` (no errors), `biome ci .` (no issues), `strapi build` (passes) on Node 26.11.0. The Docker image was not built locally.

## Update 2026-12-02: unused plugins removed

Audit (`pnpm import` of `yarn.lock` in a scratch folder, then `pnpm audit`) found 191 advisories: 5 critical, 80 high, 87 moderate, 19 low. Removed two plugins nothing in the code uses:

- `strapi-plugin-slugify` 2.3.8: a Strapi 4 plugin that pulled a second, Strapi 4 copy of `@strapi/strapi` into `node_modules`. Slugs are made in code (`src/soru-yazari/format.ts`).
- `@strapi/plugin-cloud` 5.64.0: only for hosting on Strapi Cloud; deploys use the Docker image on GHCR.

After: 70 advisories (1 critical, 33 high, 27 moderate, 9 low), all transitive through Strapi 5.64 core (`undici`, `fast-uri`, `tar`, `ws`, `zod`, `js-yaml`, `brace-expansion`, `react-router` and others). The critical one is `cross-spawn` 7.0.6 (command injection when spawning batch files on Windows), not reachable in the Linux Docker image. These wait for Strapi releases; Yarn `resolutions` could force patched versions but risk breaking Strapi.

**Checks:** `tsc --noEmit`, `biome ci .`, `strapi build` pass. Admin panel and `strapi start` not tried against a database.

## Update 2026-12-02: resolutions for transitive advisories

`resolutions` in `package.json` force patched versions of transitive packages, each within the major the dependent asks for:

| Resolution key                                                | Forced to | Was     | Pulled in by                            |
| ------------------------------------------------------------- | --------- | ------- | --------------------------------------- |
| `@babel/core`                                                 | 7.29.16   | 7.29.0  | `jscodeshift` (Strapi generators)       |
| `cross-spawn`                                                 | 7.1.2     | 7.0.6   | `execa`, `cross-env` (was the critical) |
| `fast-uri`                                                    | 3.1.9     | 3.1.0   | `ajv`                                   |
| `js-yaml`                                                     | 4.3.2     | 4.1.1   | `cosmiconfig`, `load-yaml-file`         |
| `lodash-es`                                                   | 4.18.1    | 4.17.23 | `formik`, `yup`                         |
| `postcss-selector-parser`                                     | 7.2.1     | 7.1.1   | `postcss-modules-*` (admin build)       |
| `tmp`                                                         | 0.2.7     | 0.2.5   | `jscodeshift`                           |
| `ws`                                                          | 8.23.1    | 8.21.2  | `@strapi/data-transfer` (pins 8.21.2)   |
| `**/cheerio/undici`                                           | 7.30.2    | 7.24.6  | `cheerio` (documentation plugin)        |
| `**/@strapi/cloud-cli/minimatch`                              | 11.0.10   | 11.0.1  | `@strapi/cloud-cli` (pins 11.0.1)       |
| `**/fork-ts-checker-webpack-plugin/minimatch/brace-expansion` | 1.1.22    | 1.1.13  | `minimatch@3`                           |
| `**/broadcast-channel/rimraf/glob/minimatch/brace-expansion`  | 1.1.22    | 1.1.13  | `minimatch@3`                           |

`undici`, `minimatch` and `brace-expansion` are scoped by path because other majors of them are installed (`undici` 6 and 8, `minimatch` 3 and 10, `brace-expansion` 5) and must stay. `yarn install` warns that `ws` and `minimatch` resolutions are "incompatible" with exact pins in Strapi; the resolutions still apply (see `yarn.lock`).

**Not resolved**, because the only fix is a new major that the dependent does not support: `react-router` 6.30.6 (fix in 7), `zod` 3.25.76 (fix in 4), `tar` 7.5.22 (fix in 8), `glob` 13.0.7 (fix in 14), `minimatch` 10.2.6 (fix in 11), `@hono/node-server` 1.19.19 (fix in 2). These wait for Strapi.

Audit after: 12 reported (5 high, 7 moderate). The `ws` 8.21.2 and `minimatch` 11.0.1 entries are false positives of `pnpm import`, which ignores these two resolutions; `yarn.lock` has 8.23.1 and 11.0.10.

**Checks:** `tsc --noEmit`, `biome ci .`, `strapi build` pass. `strapi start` not run (local `.env` points at Supabase).

Drop a resolution once Strapi's own range reaches the patched version, so it does not pin an old one later.

## How to update

```powershell
ncu                                        # see what is offered
ncu -u -x react,react-dom,react-router-dom,@types/react,@types/react-dom,@types/node
yarn install                               # no global yarn? npx -y yarn@1.22.22 install
yarn biome check --write .                 # then fix what is left by hand
yarn biome ci .                            # what CI runs
yarn tsc --noEmit -p .
yarn build
```

Before taking a held package, check `npm view @strapi/strapi@latest peerDependencies`. Keep `@types/node` on the Node major in the `Dockerfile` and `.nvmrc`. Update this file afterwards.
