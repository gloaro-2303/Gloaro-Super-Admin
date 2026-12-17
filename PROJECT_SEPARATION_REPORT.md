# Gloaro Super Admin separation

15 December 2026 · Copy and verification phase

**The original console is retained. Do not remove it until all acceptance checks pass and the owner separately approves the exact list.** This copy uses the working files from the maintenance window, including untracked and ignored files.

## Locations and scope

| Item | Location |
| --- | --- |
| Git root | `\\192.168.1.2\Documents\School\School_erp\School_erp` |
| Original console | `\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console` |
| Independent frontend | `\\192.168.1.2\Documents\Gloaro-Super-Admin` |
| Shared backend | `erp\backend` under the Git root |
| School frontend | `erp\frontend` under the Git root |

The destination contains `index.html`, `src/{main.jsx,App.jsx,LoginPage.jsx,Shell.jsx,nav.js}`, `src/erp/` for local dependencies, `public/`, Vite, PostCSS, Tailwind, Vitest, environment and npm files. The installed dependencies and output are generated locally in `node_modules/` and `dist/`. No backend, database, mobile app, Git repository, private uploads or historical backups were copied into this project.

[Dependency inventory](DEPENDENCY_INVENTORY.csv) records source and destination, purpose, direct consumers, treatment, size and checksums. Sensitive environment hashes are kept inside the backup. [Route inventory](ROUTE_INVENTORY.md) records all 50 route declarations, including redirects, guards' entry paths and wildcards, and 213 distinct literal API call references. A reference is not a successful runtime test.

- The backup covered 186 input files totaling 3,610,462 bytes. The 13 console inputs include its ignored `.env` and 12 untracked files. The 173 School frontend inputs comprise 90 platform files including 12 tests, 74 supporting source files, four public assets and five tooling inputs. The School package manifest supplied test tooling to the console manifest. The destination has 185 derived files plus a new `.gitignore` before inventories, this report and generated output.
- Console JS and JSX files keep their original logic. Imports that reached `../../frontend/src/` now use `./erp/`. Supporting source and platform files are byte copies. No changes were made to the routes, permissions, authentication flows, visual components or APIs.
- Vite uses the project's own public directory, local packages and `@erp` alias. It no longer searches a sibling frontend. The active drive letter is preserved to avoid Vite canonicalizing to a different temporary drive that can disappear during the build. This setting creates no links. Tailwind scans the local tree using `tailwind.theme.js`. The copied Vitest configuration uses the console origin, a local setup file and strict filesystem access.
- The original platform project had no lock, local installation or test script. The runtime dependency ranges matched School exactly. School supplied the compatible test toolchain and lock. All 346 non-root lock entries match, including optional packages. No version upgrades. School's postinstall rewrite of installed Rollup files was left out. Native Rollup is installed by npm for this Windows host.
- All School-side files remain in use or are retained for safety. School's registry eagerly discovers `modules/*/index.jsx`. The console has its own explicit routes and its local registry sees the platform module. The School shell, reports, support desk, subscription usage and organization tests import platform code. Do not delete `frontend/src/modules/platform`, the shared UI kit, authentication, store, settings, pages, assets or test setup. Future changes to these local copies must be compared and synchronized deliberately using the CSV. The dependency scan found no unresolved literal imports or School frontend source imports of the old console.

## Connection and startup

The copied API client uses `VITE_API_URL` or the original default `http://localhost:5000` with `/api/v1`. Both development clients target the same local backend by default in this checkout. Localhost refers to the computer running the browser. A developer using another host should use the existing authorized backend origin via the established environment, with CORS allowed by that backend. Do not substitute School's production configuration. The original console environment is preserved, including its storage namespace. `VITE_AUTH_REFRESH_MODE` and the session and refresh behavior are unchanged. The browser entry guard still admits only `super-admin`. Backend enforcement remains authoritative.

Each developer should use one consistent mapping on their machine. Reuse an existing Documents mapping if available. With multiple letters for one share, School can resolve the wrong path. From a local PowerShell directory, run `cmd.exe /d`, then run the following in that Command Prompt. `pushd` temporarily maps the share. Keep it open until the servers have stopped. If the share is already mapped, use `cd /d` with the existing mapped root instead of `pushd`. The senior developer can instead start at the real local directory corresponding to the Documents share. No drive letter on that system is assumed.

~~~bat
pushd \\192.168.1.2\Documents
set "DOCS=%CD%"
cd /d "%DOCS%\Gloaro-Super-Admin"
npm ci
npm run build
npm test -- --poolOptions.threads.singleThread
npm run dev -- --strictPort
~~~

Use `npm ci` only for a clean install with that project's servers stopped. The initial installation used `npm ci --offline --no-audit --no-fund --no-progress` because this laptop's cache contained every required Windows tarball. A different computer may need normal registry access. The independent port is 5174. The existing polling interval is 1000 ms. Network cold starts can take several minutes. Use `Ctrl+C` to stop only your own foreground process. For concurrent consoles, use another Command Prompt with the same mapped drive letter shown by `echo %DOCS%`, set `DOCS` to that drive root and use the blocks below. Avoid simultaneous package installation by both developers.

~~~bat
cd /d "%DOCS%\School\School_erp\School_erp\erp\frontend"
npm run build
npm test -- --maxWorkers=2 --minWorkers=1 --no-cache
npm run dev -- --strictPort
~~~

School listens on 5173. Use an isolated output directory with `npm run build -- --outDir "%TEMP%\school-check-unique"` for verification. The existing backend normally uses port 5000. If already running, reuse it. For an approved development environment with a free port and isolated data, the entry point is:

~~~bat
cd /d "%DOCS%\School\School_erp\School_erp\erp\backend"
node src/server.js
~~~

The existing backend npm start and dev scripts first run a port-clearing helper. They were not invoked. The normal server also starts workers. Verification used the existing Express app without the worker bootstrap. No backend settings, CORS rules or MFA options were changed. If `pushd` was used, run `popd` in the original mapping window when all sessions using the temporary drive have closed.

## Evidence and limitations

| Check | Original or baseline | Independent copy or regression |
| --- | --- | --- |
| Console production build | Failed before copying. Local Vite missing, no console lock or test script. | Passed. 115 output files, 3,772,268 bytes. |
| Console platform tests | 98 passed across 12 files in School frontend | 98 passed across the same 12 files, 0 failed or skipped |
| School login and organization tests | Included in the School suite | 10 passed in the focused run, for 108 total with the platform tests |
| School production build | Passed | Passed. All 227 output filenames and file contents matched byte for byte. |
| School full tests | 828 passed, 6 failed in 4 of 69 files, 0 skipped | 830 passed, 4 failed. Repeat 829 passed, 5 failed. 69 files, 0 skipped. |
| Backend unit tests | 57 passed across 14 suites | 57 passed across 14 suites, 0 failed or skipped |
| Browser | School login rendered on the original production build | Rebuilt School login rendered. Console production and dev smoke tests passed using simulated responses. |
| API | No service listening at localhost port 5000. The ordinary database target was nonlocal. | Loopback test-mode app on an ephemeral port, verified read-only local test database. See below. |

The two-worker School run started first and finished last after 4,505.50 seconds on the network share. It reported six failures across four files. The observed failures included payroll, class promotion, the missing Sports & Athletics link and a notification-center route assertion in the integration suite. The terminal abbreviated parts of the output, so individual failures cannot all be matched one-to-one across runs.

The first full regression passed 830 of 834, with 4 failures across 3 files. The console truncated the full error listing. A second run recording JSON passed 829 of 834, with 5 failures across 4 files. A focused repeat of those four files passed 192 of 197. No tests were skipped in these runs. Failure details for the JSON runs follow.

- `src/modules/__tests__/integration.test.jsx` found a School module route collision. Both dashboard-reports and school-organization register `dashboard`.
- `src/modules/payroll/__tests__/payroll.test.jsx` found an out-of-scope `autoRun` in `Reports.jsx` and could not find the payroll summary.
- `src/modules/progress-tracking/__tests__/progressTracking.test.jsx` could not locate the expected Sports & Athletics link.
- `src/modules/students-admission/__tests__/lifecycle.test.jsx` matched multiple class options. The full JSON run failed on Class 10 and the focused run on Class 9.

The failures are in the unmodified School tree. Results varied, so these tests remain unresolved. No unrelated fixes were made.

The full School regression used `npm test -- --no-cache --isolate --poolOptions.threads.singleThread`. The original School suite began before copying. Due to slow network reads, the new folder was prepared while those checks were still running. The focused comparison used the unchanged original files after copying. The original source hashes and status were rechecked. No original isolation by renaming or removal took place.

- Both builds used `npm run build` with separate temporary output paths for School. Initial console development and build attempts exposed Vite resolving a different mapped drive. The new project's `resolve.preserveSymlinks` fixes that issue. Production verification then passed. A second, in-memory build denied the Node process reads of both original package manifests and source trees, and checked 2,234 Rollup modules for paths outside the new project. The Node restriction applies to the parent process, not a machine-wide sandbox for native tools. Earlier verification attempts restricted drive-root metadata and PostCSS's lowercase drive spelling, so the watcher was tested separately and both letter cases of the new directory were permitted in the isolated build. No filesystem links were found. All 298 installed packages matched the locked versions and integrity metadata. No old source path was found in built JavaScript.
- Focused test command in School was `npm test -- src/modules/platform/ src/modules/school-organization/ src/login/ --no-cache --isolate --poolOptions.threads.singleThread`. Standalone ran `npm test -- --no-cache --isolate --poolOptions.threads.singleThread`. A diagnostic run disabling file isolation produced mock and network failures, 94 passed and 14 failed in School versus 87 passed and 11 failed in the console. With normal isolation restored, all passed without changing app code or tests.
- Headless Chromium rendered the standalone login and protected-route redirect. Simulated school admin and school super admin responses were rejected. A simulated platform sign-in opened the shell, Help and sign-out worked, and all 42 visible navigation links in a full-menu fixture opened with stubbed data or error responses without uncaught browser exceptions. This exercises routing and role handling only. It does not verify successful authorized data loads, payments or writes. Console development startup on 5174, the logo, main module, SPA fallback and a polling add event were verified. School's Vite server initially rewrote the main module to another mapped drive, causing a browser timeout. Running from the single canonical mapping for the share served the main module, root, SPA fallback and logo with HTTP 200. Chromium rendered the School login on 5173 without exceptions. Both test servers were closed. Synthetic School logins reached `/app` for School Admin and `/app/organization` for School Super Admin. The organization screen rejected the School Admin. The first assertion expected an exact label without its final period. Matching the rendered text confirmed the guard without any code change.
- The backend checks ran `node --test --test-concurrency=2 tests/unit/refreshCookie.test.js tests/unit/securityWave1.test.js tests/unit/platform-smtp-env.test.js tests/unit/planModules.test.js tests/unit/foundation.test.js` with test-only settings, unreachable database and Redis addresses, and temporary keys. This covers permissions, security, sessions, plans and platform helpers.
- The API probe used the existing test harness and Express app with a local database ending in `_test`. It required PostgreSQL to confirm read-only mode before HTTP checks. For both localhost origins on 5173 and 5174, CORS matched, health returned 200, anonymous profile and platform organization requests returned 401. A first probe had a Node shutdown assertion after the responses. Repeating with graceful shutdown exited cleanly. An existing active School Admin fixture using the harness got 200 for its own profile and 403 for platform profile, platform organizations and organization school requests. No ordinary credentials were used.
- Blocked checks include live login, logout, MFA and refresh, production-like user sessions, authenticated platform monitoring, organization management, school context switching, cross-tenant and cross-school isolation, approvals, transfers, reports and write workflows. The read-only database had no active super-admin or school-super-admin fixtures. No accounts were created. The standard backend integration command applies migrations, and its test reset truncates tables. Those suites were not run. The database was held read-only during the API probe. No real payments or notifications were initiated. Complete these checks with an approved isolated environment and suitable fixtures before cutover.

## Backup, disk space and Git

The encrypted backup is `\\192.168.1.2\Documents\Gloaro-Separation-20261215-984a.dpapi`. Windows DPAPI restricts decryption to the originating Windows user profile on the backup computer. Preserve access to that profile. This is not a portable plaintext ZIP. No network ACLs were changed.

- Archive size 2,617,238 bytes. SHA-256 `c138d03da9526b75283c668b4e239a7afa84a93493b4b9103449535650e4cd8d`. Reopened from the share, decrypted and verified all 186 source entries by hash and aggregate length, plus the encrypted snapshot metadata containing the original tree paths, Git status and checksums. No shared project files were overwritten.
- Available before backup 7,034,765,312 bytes. Existing dependency footprint 200,302,518 bytes. Estimated under 500 MiB for the new install, build and working files with extra space for allocation overhead. The 185 derived files occupied 3,606,907 bytes. Installed dependencies measured 182,087,487 bytes at inspection. Free space at the final check was 7,076,790,272 bytes. Other users and caches can also affect free space.
- Git `main` at `7ca52aff0a1a4fcc38a340e64d64a8bb5c2962b0`. Baseline 497 modified, 15 staged deletions, 21 unstaged deletions and 2,143 untracked files. Git status matched the original 2,676 entries exactly. Rechecked all 186 input hashes, 185 destination hashes and the encrypted archive hash. All temporary drive mappings used by the checks had closed at the final inspection. No GitHub writes, commits, branch changes, remote changes, deployments or database migrations.

## Original files retained pending separate approval

These 13 files are candidates only for the standalone console directory. There are zero proposed removals under `erp/frontend`. The following 13 paths are the entire candidate set. No deletion is authorized by this report. Twelve files are untracked and `.env` is ignored. Removing this directory would not delete tracked files at the recorded snapshot. Recheck for edits, new files and users of the original launch path immediately before any future removal.

~~~text
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\.env
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\.env.example
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\README.md
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\index.html
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\package.json
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\postcss.config.js
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\src\App.jsx
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\src\LoginPage.jsx
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\src\Shell.jsx
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\src\main.jsx
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\src\nav.js
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\tailwind.config.js
\\192.168.1.2\Documents\School\School_erp\School_erp\erp\platform-console\vite.config.js
~~~

## Rollback

The original implementation is still in place. Stop only the new frontend you started, then resume the previous launch arrangement with its original configuration and dependencies. The original console's baseline build limitation still applies. No Git operation is required. Retain the independent project for review.

If an original file is later missing, use the originating Windows profile and review this file-level recovery example in PowerShell. Set `$entryName` to the required relative archive entry from the inventory. Restore only within the original ERP root. The procedure checks the archive and selected file, creates a missing parent if necessary and refuses to overwrite a file. Compare conflicting edits manually. Never extract the whole archive over the working tree.

~~~powershell
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
Add-Type -AssemblyName System.IO.Compression
$archive = '\\192.168.1.2\Documents\Gloaro-Separation-20261215-984a.dpapi'
$root = '\\192.168.1.2\Documents\School\School_erp\School_erp\erp'
$entryName = 'platform-console/src/App.jsx'
$sha = [Security.Cryptography.SHA256]::Create()
function Get-ArchiveDigest([byte[]]$data) {
  [BitConverter]::ToString($sha.ComputeHash($data)).Replace('-', '').ToLowerInvariant()
}
$cipher = [IO.File]::ReadAllBytes($archive)
if ((Get-ArchiveDigest $cipher) -ne 'c138d03da9526b75283c668b4e239a7afa84a93493b4b9103449535650e4cd8d') { throw 'Archive mismatch' }
$raw = [Security.Cryptography.ProtectedData]::Unprotect($cipher, $null, 'CurrentUser')
$zip = [IO.Compression.ZipArchive]::new([IO.MemoryStream]::new($raw), 'Read')
try {
  $reader = [IO.StreamReader]::new($zip.GetEntry('snapshot.json').Open())
  $meta = $reader.ReadToEnd() | ConvertFrom-Json
  $reader.Dispose()
  $file = $meta.files | Where-Object f -CEQ $entryName
  if (!$file -or $entryName.Contains('..') -or $entryName -notmatch '^(platform-console|frontend)/') { throw 'Invalid file' }
  $target = Join-Path $root $entryName
  $stream = $zip.GetEntry($entryName).Open()
  $bytes = [IO.MemoryStream]::new()
  $stream.CopyTo($bytes)
  $stream.Dispose()
  if ((Get-ArchiveDigest $bytes.ToArray()) -ne $file.sha256) { throw 'Entry mismatch' }
  [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
  $output = [IO.File]::Open($target, 'CreateNew', 'Write', 'None')
  try { $bytes.WriteTo($output) } finally { $output.Dispose() }
  if ((Get-FileHash -LiteralPath $target).Hash -ne $file.sha256) { throw 'Restore mismatch' }
} finally { $zip.Dispose() }
~~~
