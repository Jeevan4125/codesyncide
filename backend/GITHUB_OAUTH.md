# GitHub OAuth configuration

CodeSync uses a backend callback for both browser and Electron sign-in. It does
not use the Vite origin as GitHub's callback and does not start a local callback
listener.

## Callback used by CodeSync

The Express application mounts `githubRoutes` at `/api/github`, and that router
handles `GET /oauth/callback`. The callback endpoint is therefore:

```text
<backend-origin>/api/github/oauth/callback
```

The backend requires `GITHUB_REDIRECT_URI` and uses that exact configured URI
in both the GitHub authorization request and the authorization-code exchange.
It intentionally has no localhost fallback: the URI in the GitHub OAuth App
settings must match the backend setting.

For the local backend (`PORT=5000`), configure:

```dotenv
GITHUB_REDIRECT_URI=http://127.0.0.1:5000/api/github/oauth/callback
```

Register that exact value as the local OAuth App's **Authorization callback
URL**. For production, set `GITHUB_REDIRECT_URI` to the actual public backend
callback URL, using the same `/api/github/oauth/callback` route (or the exact
external path forwarded by the deployment's reverse proxy), and register that
exact value in the production OAuth App. The repository does not specify a
production hostname, so one must not be inferred from the local configuration.

## GitHub OAuth App settings

- **Homepage URL:** Local development uses the existing Vite URL,
  `http://localhost:5174`. In production, use the actual public CodeSync
  frontend/homepage origin configured for that deployment; no production
  frontend domain is defined in this repository.
- **Authorization callback URL:** The exact value of `GITHUB_REDIRECT_URI`.
  Local development uses
  `http://127.0.0.1:5000/api/github/oauth/callback`.
- Use separate development and production OAuth Apps when their callback URLs
  differ. A GitHub OAuth App has one registered callback URL.

The homepage is not used as the callback. Browser return origins are validated
against `FRONTEND_URL` (or the existing local Vite origins). Electron returns
through the registered `codesync://github` application protocol after the
backend callback succeeds.

## Environment variables

Set these on the **backend only**, in its environment or `backend/.env`:

```dotenv
GITHUB_CLIENT_ID=<OAuth App client ID>
GITHUB_CLIENT_SECRET=<OAuth App client secret>
GITHUB_REDIRECT_URI=<exact registered callback URL>
GITHUB_TOKEN_ENCRYPTION_KEY=<private key of at least 32 characters>
```

For production browser sign-in, also set `FRONTEND_URL` to the actual frontend
origin(s), comma-separated if needed. The Electron renderer does not receive
the GitHub client secret or client ID.

Set `VITE_API_URL` in the renderer's build environment to the backend API base
URL ending in `/api`. Local development uses
`http://localhost:5000/api`; packaged builds must use the actual deployed
backend API URL.

## Flow and security behavior

1. The authenticated renderer requests `/github/oauth/start`. The backend
   creates cryptographically random, single-use state and a PKCE verifier,
   then returns the authorization URL built with its configured client ID and
   callback URI.
2. GitHub redirects to the backend callback. The backend consumes state once,
   exchanges the code with the same callback URI and PKCE verifier, retrieves
   the GitHub profile, and stores the access token encrypted on the backend.
3. Browser clients return to the validated frontend origin. Electron clients
   return through `codesync://github`; the main process queues the result until
   the renderer has subscribed.
4. Cancellation is returned as an error status. Missing, expired, or replayed
   state is rejected without redirecting to an untrusted or guessed origin.

Do not put `GITHUB_CLIENT_SECRET` or `GITHUB_TOKEN_ENCRYPTION_KEY` in renderer
environment files, source control, or a packaged frontend build.
