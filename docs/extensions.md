# Extensions in C2X

The Extensions editor is available from the Activity Bar, the Manage menu, the
View menu, and `Ctrl+Shift+X`. It uses the editor workspace and does not open a
separate window.

## Marketplace and package validation

C2X queries an Open VSX-compatible HTTPS registry. The default registry is
`https://open-vsx.org/api`; change **Extensions: Marketplace Registry URL** in
the existing Settings editor to use another compatible registry. Marketplace
search and detail metadata come from that registry. Installed and update lists
come from the local extension store. Workspace recommendations are read from
`.vscode/extensions.json`.
Update checks query `GET /{publisher}/{name}/latest` only for registry-installed
native extensions. Bundled samples and local-development extensions are not
registry releases and are excluded. A registry-reported missing extension,
missing endpoint, invalid response, network failure, or unavailable registry
remains an explicit error; it is not treated as an empty update list.

The manager sends category filters and registry sort orders for popular and
recently updated views. Featured entries, publisher verification, ratings,
screenshots, and package size are displayed only when the registry actually
returns those fields; missing metadata is not filled with local sample values.
The installed, enabled, disabled, built-in, updates, and workspace-recommended
views are derived from local runtime state or workspace recommendations.

The **Maximum Extension Package Size (MB)** setting defaults to 500 MB and
accepts values from 1 to 2048 MB. Downloads stream to a temporary file; the UI
reports downloaded and total bytes, transfer speed, and progress. Interrupted
downloads retry and resume with HTTP Range when the registry supports it.
Cancelled or failed downloads remove temporary files.

Before extraction C2X checks package-size limits, Content-Length against actual
bytes, available disk space, the registry SHA-256 checksum, archive entry count
and expanded-size limits, archive paths, and symbolic links. SHA-256 integrity
and signature verification are separate checks. Open VSX `.sigzip` signatures
are verified against the exact package bytes; unknown signing keys require
explicit local approval, and revoked or expired approvals are rejected. Other
registries need a signature adapter before signed packages can be installed.
Updating an installed package stages the previous version until the updated
manifest and runtime are accepted; failed updates restore the previous package
and try to restore its runtime. Existing granted permissions are retained only
when the updated manifest still requests them.

## Native C2X packages

A native package contains `extension/c2x-extension.json` and a relative `.js`
or `.mjs` entry point. Its validated manifest declares:

- `id`, `name`, `publisher`, `version`, `description`, and `main`
- `c2xApiVersion` compatible with API `1.0.0`
- `activationEvents`, native extension `dependencies`, and `permissions`
- `contributes.commands` and optional typed `contributes.extensionSettings`

Entry points export `activate(c2x)` and may export `deactivate()`. C2X supports
`onStartup`, `onStartupFinished`, `onWorkspaceOpen` (and the earlier
`workspaceFolderOpen` alias), `onFileOpen`,
`onLanguage:<language-id>`, `onView:<view-id>`, and
`onCommand:<contributed-command-id>` activation. Command activation events must
refer to commands declared in the manifest. Dependencies must be installed,
enabled, and successfully activated before dependents start; enabled
dependencies cannot be disabled or uninstalled until their dependents are
handled.

The sample source package is
[`electron/extensions/samples/c2x-hello-extension`](../electron/extensions/samples/c2x-hello-extension).
C2X seeds it into the per-user extension directory on first launch. It runs in
the same Extension Host as installed packages, registers
`c2x.hello.sayHello` in C2X's actual Command Palette, and displays a C2X toast
through `c2x.window.showInformationMessage`.

## C2X Extension API v1

The extension-author API declaration is
[`electron/extensions/c2x-api.d.ts`](../electron/extensions/c2x-api.d.ts).
`window.c2x` provides:

| API | C2X functionality |
| --- | --- |
| `commands` | Register/dispose manifest-contributed commands in the IDE Command Registry |
| `window` | Show information, warning, and error toasts in the C2X window |
| `workspace` | Get the active workspace, list files, read files, and write files |
| `editor` | Read the active unsaved Monaco document, insert text, select, and reveal lines |
| `languages` | Register/dispose Monaco language configuration |
| `diagnostics` | Publish ranged markers into Monaco's real diagnostic collection |
| `terminal` | Create, write to, observe, and dispose extension-owned terminals |
| `debug` | Write to C2X's Debug Console |
| `git` | Query status, stage files, and commit using C2X's Git service |
| `settings` | Read/write existing C2X settings and declared extension settings |
| `extensions` | Query extension status and enable/disable other extensions with permission |
| `storage` | Persist JSON values in storage scoped to that extension |
| `events` | Subscribe to workspace, editor, file-open, and view-open metadata changes |

These are adapters over C2X's existing command registry, Monaco editor,
settings store, Electron terminal/Git services, and extension state; the host
does not create parallel editor, diagnostics, terminal, or Git engines.

## Isolation, permissions, and lifecycle

Each active extension runs in its own hidden Electron `BrowserWindow` with
`sandbox: true`, `contextIsolation: true`, and `nodeIntegration: false`, using a
separate session. The `c2x-extension:` protocol serves only files inside that
extension's installation directory and allows only code/assets. Navigation,
popups, webviews, and network requests are blocked. The preload exposes only the
frozen `window.c2x` bridge, not Electron or Node APIs.

Main-process IPC verifies the calling host, the permissions declared in its
manifest, and permissions explicitly granted by the user. Available permission
names are `commands`, `window.message`, `workspace.read`, `workspace.write`,
`editor.read`, `editor.write`, `languages.configure`, `diagnostics.publish`,
`terminal.create`, `terminal.write`, `debug.output`, `git.read`, `git.write`,
`settings.read`, `settings.write`, `extensions.manage`, and `storage`.
Marketplace permissions are not silently approved; review and grant them in
the extension details view. Workspace file APIs reject path escapes and
symlink escapes. A terminal is owned by its creating extension and is stopped
when that extension is deactivated.

Enabled state and approved permissions persist in the existing local extension
store. Runtime state distinguishes inactive, active, disabled,
permission-required, failed, and crashed. C2X reports an extension as active
only after its real `activate(c2x)` call resolves. The lifecycle status exposes
discovery/validation, dependency resolution, loading, activation, running,
deactivation, and unloading stages. Per-command and activation timeouts stop
the affected renderer rather than blocking the IDE. Commands, subscriptions,
language configurations, diagnostics, and extension-owned terminals are
cleaned up on disable, uninstall, or renderer crash. Logs and activation errors
including bounded stack traces are available in the extension details view.
Runtime log history is bounded in memory and does not include API argument
values or workspace file contents. Revoked permissions are enforced by the host.
Uninstall removes the package but preserves extension settings and extension
storage so reinstalling does not silently erase user data.

In an unpackaged development build, **Load Unpacked** validates and loads a
local extension folder containing `c2x-extension.json`. The source is watched
and reloaded after edits; requested permissions still require explicit user
approval. Reload and Uninstall are available from the extension details. A
development registration persists across development restarts but is not
executed by packaged builds, and uninstalling it never deletes the source
folder.

## Sample extensions

- [`C2X Hello Extension`](../electron/extensions/samples/c2x-hello-extension):
  registers a command that displays a C2X notification.
- [`C2X File Explorer Tools`](../electron/extensions/samples/c2x-file-explorer-tools):
  reads workspace file metadata and active editor metadata through the C2X API.

To try them, run `npm run dev`, open Extensions, choose **Load Unpacked**, and
select each sample folder. Review and grant the listed permissions. Run their
commands from the Command Palette (`Ctrl+Shift+P`). The local source folders
remain intact when the development registration is uninstalled.

## Compatibility

C2X currently uses a custom React/Monaco Electron workbench and the legacy C2X
Native Extension Host. A VSIX that imports `vscode` cannot run in that host.
The requested Code OSS workbench and VS Code Extension Host are not yet
integrated; installing the desktop Microsoft VS Code app is not a substitute
and is not used as a runtime dependency.

Marketplace entries are explicitly classified from registry metadata:

- **native-c2x**: declares `c2xApiVersion`; it can run only in the legacy C2X
  host and is marked **Partially Compatible** because it requires migration
  before it can run on a VS Code Extension Host.
- **vscode-only**: declares a VS Code engine but no C2X API version. It is
  marked **Unsupported** for activation until Code OSS is integrated. Eligible
  VSIX packages can still be downloaded after checksum verification and
  explicit local trust of the registry signing key; this does not enable
  installation or execution.
- **standalone-tool**: explicitly identifies itself as a standalone tool or
  language server. It is not an extension package; it needs a separate,
  reviewed integration.
- **unsupported**: metadata does not establish one of the supported package
  types. C2X will not guess compatibility.

Open VSX search results can omit `engines.vscode` even when their package
metadata contains a VSIX download. Search classification therefore recognizes
secure `.vsix` URLs in the registry's `files.download` or platform `downloads`
fields; it does not depend on the engine range being present in a search
summary. Full VSIX validation later requires `extension/package.json` to declare
`engines.vscode` and checks it against registry metadata when the latter is
available. Runtime compatibility is not used as a download gate.

Registry approval and local signing-key trust remain enforced for packages
that the legacy C2X host can install. Neither proves compatibility with the
VS Code Extension API.

For a VS Code-only listing, **Download VSIX** is separate from Install. It is
enabled only when the registry supplies an HTTPS package URL and SHA-256
checksum, the package has a supported signature, that registry key has been
explicitly trusted on this device, and any supplied release approval is
approved. C2X verifies the bytes and signature, safely extracts to a temporary
directory to validate both VSIX identity manifests and `engines.vscode`, then
saves the original VSIX under the C2X user-data `extensions/downloads`
directory. Downloaded packages remain inert. Install and Enable are unavailable
until a Code OSS workbench and compatible Extension Host are integrated.
Platform-specific Open VSX variants are selected for the running OS/architecture
when the registry advertises them. A trusted Open VSX registry key verifies the
registry's package assertion and integrity; it is not itself a publisher
signature.

### Migration inventory (repository audit)

The repository contains two extension samples and no checked-in VSIX packages:

| Extension | Current type | VS Code Extension API status |
| --- | --- | --- |
| `c2x.hello` | Legacy C2X Native API sample | Partially compatible only with the legacy host; migrate `activate(c2x)` and `c2x.commands`/`c2x.window` calls |
| `c2x.fileexplorertools` | Legacy C2X Native API sample | Partially compatible only with the legacy host; migrate workspace/editor service calls and permission handling |
| `meta.pyrefly` (`1.4.9001`, Open VSX) | VS Code workspace extension; platform-specific VSIX bundles a language-server executable | Unsupported in this build because there is no Code OSS workbench/Extension Host; it has not been installed or executed |

The Pyrefly listing advertises VS Code engine `^1.103.0`, MIT license, and a
Windows x64 platform package. This metadata establishes package type and
availability, not runtime compatibility. It has not been downloaded,
installed, or executed in C2X and must be tested in the integrated Code OSS
runtime before receiving a fully/partially-compatible feature report.

| Capability | Status |
| --- | --- |
| Open VSX-compatible search and signed package verification | Implemented |
| Separate VSIX download with HTTPS source, checksum, explicitly trusted registry signature, safe extraction, and publisher/ID/version/engine validation | Implemented; downloads remain inert and are not installed or executed |
| Legacy C2X package validation, installation, and dependency checks | Implemented; not VS Code API compatible |
| Legacy C2X sandboxed activation, commands, and crash reporting | Implemented; not a VS Code Extension Host |
| VS Code Extension Host and Code OSS workbench integration | Not implemented |
| VS Code API commands, languages, diagnostics, providers, views, webviews, and debug adapters | Not implemented |
| VSIX install/activation inside a Code OSS runtime | Not implemented; Install and Enable remain unavailable for VS Code-only packages |
| Marketplace search, registry sorting/categories, and registry-reported metadata | Implemented for fields returned by the configured Open VSX-compatible registry |
| Extension folder, ID copy, reviewed issue report, and storage usage/reset actions | Implemented in the desktop manager |
| VS Code API compatibility claims | Not made; VS Code-only packages remain Unsupported for activation |
| C2X registry schema, search/package endpoints, publisher registration, key management, and signed publishing service | Implemented; public deployment and end-to-end publishing are not verified |
| Phase 3 standalone C2X SDK and CLI | Not present in this repository |
| Extension-provided themes/snippets and non-Open-VSX registry signature adapters | Not implemented |
| Hard per-extension memory quotas and a generic network-request API | Not implemented; external network access is blocked |

## Deploying the C2X registry

The backend registry routes are mounted under `/api`; clients must be configured
with the full registry API base URL, ending in `/api`. The service is not
deployed merely by setting these values. Production requires a reachable HTTPS
origin, a running backend, a migrated PostgreSQL database, and durable package
storage.

Set these values in the backend deployment's secret/environment manager (or in
`backend/.env` for local development). Do not put secret values in
`backend/.env.example`, source control, the IDE renderer, or extension
packages:

| Variable | Required value |
| --- | --- |
| `C2X_REGISTRY_ENABLED` | `true` |
| `DATABASE_URL` | PostgreSQL connection string for the intended Registry database |
| `C2X_REGISTRY_PUBLIC_ORIGIN` | Public HTTPS origin only, e.g. `https://extensions.example.org` (no path or `/api`) |
| `C2X_REGISTRY_STORAGE_DIR` | Durable, writable package-storage volume; back it up |
| `C2X_REGISTRY_KEY_ENCRYPTION_KEY` | Canonical base64 encoding of exactly 32 random bytes; protect and back up separately from the database |
| `C2X_REGISTRY_ADMIN_TOKEN` | At least 32 random bytes; retained only by backend operators and admin API clients |
| `C2X_REGISTRY_ADMIN_USER_IDS` | Comma-separated, unique positive C2X user IDs allowed to review publishers and releases |

Generate new encryption and admin secrets with
`npm --prefix backend run bootstrap:c2x-registry` after setting the real public
HTTPS origin. Store its output directly in the deployment secret manager; do
not paste it into chat or commit it. The key-encryption secret is required to
decrypt publisher signing keys at publish time. Losing it makes those keys
unusable; rotating it requires a planned re-encryption of stored private keys.

Before any migration, verify `DATABASE_URL` selects the intended database and
take a restorable backup. Then run
`npm --prefix backend run migrate:c2x-registry`; this applies migrations 004
and 005. Migration 005 adds publisher review metadata and release
`approval_status`, reviewer, timestamp, and rejection-reason columns. Do not
assume a migration ran because the command exists: check its output and inspect
the target schema. Do not run this command against an unconfirmed remote
database.

Terminate TLS at a trusted reverse proxy and set
`C2X_REGISTRY_PUBLIC_ORIGIN` to the origin users actually reach. Keep the
registry package volume and PostgreSQL backups durable; encrypt and access
control backups, and keep encryption-key backups separate from database
backups. Check `GET /api/-/health` through the public HTTPS origin after
deployment. The general `/health` endpoint does not validate Registry
database, storage, or signing configuration.

### Publisher and administrator workflow

Publishers use their authenticated, verified C2X account to register
`POST /api/registry/publishers`, then create a key with
`POST /api/registry/publishers/:namespace/keys`. The Registry generates an
Ed25519 pair and stores the private key encrypted on the backend; only the
public key is returned. Upload a native package using the C2X CLI/API
`PUT /api/registry/publishers/:namespace/extensions/:name/:version`. A release
is pending until an administrator reviews it.

Admin reviews require all of the following: a valid authenticated C2X account,
verified email, account ID in `C2X_REGISTRY_ADMIN_USER_IDS`, and the
`x-c2x-registry-admin-token` header. Keep the token in a server-side admin
client/secret store; never add it to renderer settings or browser requests.
Use `GET /api/registry/admin/approvals` to inspect the queue. Approve or reject
publishers at
`POST /api/registry/admin/publishers/:namespace/decision`, and releases at
`POST /api/registry/admin/extensions/:namespace/:name/:version/decision` with
`{"decision":"approve"}` or `{"decision":"reject","reason":"..."}`. Rejections
require a reason. Approval verifies the stored package size, SHA-256, native
manifest identity, and Ed25519 signature before making it searchable and
downloadable. Decisions are recorded in the Registry audit log. Approval does
not grant client-side signing-key trust; each client explicitly reviews the
published key fingerprint before its first download.

After deployment, set **Extensions: Marketplace Registry URL** in C2X to the
public origin plus `/api`, e.g. `https://extensions.example.org/api`. The
default remains Open VSX until the user changes it; no private Registry
endpoint is inferred from backend environment variables.

In the inspected workspace, `backend/.env` has a database URL but no C2X
Registry enablement, public HTTPS origin, storage directory, encryption key,
admin token, or admin ID allowlist. No reachable public Registry origin or
approved release was available for acceptance testing. The configured database
target and migration 005 status are not confirmed here. Consequently this
workspace does not demonstrate a deployed Registry or a real
registry-to-command workflow; configure the deployment and run the acceptance
flow before calling the Registry operational.

The built-in inline diagnostic display is a separate C2X feature and is not the
Error Lens extension. VS Code extensions such as `usernamehw.errorlens` do not
include a C2X-native manifest and are rejected rather than translated or
executed by the native host.
