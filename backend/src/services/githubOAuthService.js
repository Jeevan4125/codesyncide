import crypto from "crypto";
import { GitHubConnectionModel } from "../models/GitHubConnection.js";
import { decryptGitHubToken, encryptGitHubToken } from "../utils/githubTokenEncryption.js";

const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_API_URL = "https://api.github.com";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const pendingAuthorizations = new Map();

export class GitHubIntegrationError extends Error {
  constructor(message, status = 502, code = "GITHUB_ERROR") {
    super(message);
    this.name = "GitHubIntegrationError";
    this.status = status;
    this.code = code;
  }
}

const base64Url = (value) => value.toString("base64url");

const requireClientId = (value) => {
  if (typeof value !== "string" || !/^[A-Za-z0-9._-]{8,128}$/.test(value.trim())) {
    throw new GitHubIntegrationError("GitHub OAuth client ID is not configured.", 503, "GITHUB_NOT_CONFIGURED");
  }
  return value.trim();
};

const getRedirectUri = () => {
  const redirectUri = process.env.GITHUB_REDIRECT_URI?.trim();
  if (!redirectUri) {
    throw new GitHubIntegrationError("GitHub OAuth callback URL is not configured on the backend.", 503, "GITHUB_NOT_CONFIGURED");
  }
  let parsed;
  try {
    parsed = new URL(redirectUri);
  } catch {
    throw new GitHubIntegrationError("GitHub OAuth callback URL is invalid.", 500, "GITHUB_OAUTH_CONFIG_INVALID");
  }
  if (
    (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && parsed.hostname === "127.0.0.1")) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new GitHubIntegrationError(
      "GitHub OAuth callback URL must use HTTPS, except for 127.0.0.1 during local development.",
      500,
      "GITHUB_OAUTH_CONFIG_INVALID",
    );
  }
  return redirectUri;
};

const getAllowedFrontendOrigins = () => {
  const configured = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
      try { return new URL(origin).origin; } catch { return null; }
    })
    .filter(Boolean);
  return new Set([
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    ...configured,
  ]);
};

const validateReturnOrigin = (value) => {
  let origin;
  try { origin = new URL(value).origin; } catch { origin = ""; }
  if (!origin || !getAllowedFrontendOrigins().has(origin)) {
    throw new GitHubIntegrationError("The C2X return origin is not allowed.", 400, "GITHUB_RETURN_ORIGIN_INVALID");
  }
  return origin;
};

const makeReturnUrl = (origin, status, reason, isDesktop = false) => {
  if (isDesktop) {
    const deepLink = new URL("codesync://github");
    deepLink.searchParams.set("status", status);
    if (reason) deepLink.searchParams.set("reason", reason);
    return deepLink.toString();
  }
  const result = new URL("/app", origin);
  result.searchParams.set("github", status);
  if (reason) result.searchParams.set("reason", reason);
  return result.toString();
};

const cleanExpiredAuthorizations = () => {
  const now = Date.now();
  for (const [state, authorization] of pendingAuthorizations) {
    if (authorization.expiresAt <= now) pendingAuthorizations.delete(state);
  }
};

export const createGitHubAuthorization = ({ c2xUserId, returnOrigin, isDesktop }) => {
  cleanExpiredAuthorizations();
  const safeClientId = requireClientId(process.env.GITHUB_CLIENT_ID);
  const isDesktopFlow = isDesktop === true;
  const safeReturnOrigin = isDesktopFlow ? null : validateReturnOrigin(returnOrigin);
  const state = base64Url(crypto.randomBytes(32));
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash("sha256").update(verifier).digest());
  const redirectUri = getRedirectUri();
  const expiresAt = Date.now() + OAUTH_STATE_TTL_MS;

  pendingAuthorizations.set(state, {
    c2xUserId,
    clientId: safeClientId,
    verifier,
    redirectUri,
    returnOrigin: safeReturnOrigin,
    isDesktop: isDesktopFlow,
    expiresAt,
  });

  const authorizationUrl = new URL(GITHUB_AUTHORIZE_URL);
  authorizationUrl.searchParams.set("client_id", safeClientId);
  authorizationUrl.searchParams.set("redirect_uri", redirectUri);
  authorizationUrl.searchParams.set("scope", "repo read:user user:email");
  authorizationUrl.searchParams.set("state", state);
  authorizationUrl.searchParams.set("code_challenge", challenge);
  authorizationUrl.searchParams.set("code_challenge_method", "S256");

  return { authorizationUrl: authorizationUrl.toString(), expiresAt };
};

const makeGitHubRequest = async (url, token) => {
  let response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "C2X",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new GitHubIntegrationError("Could not reach GitHub. Check your network and try again.", 503, "GITHUB_NETWORK_ERROR");
  }

  if (response.status === 401) {
    throw new GitHubIntegrationError("GitHub authorization expired or was revoked. Reconnect GitHub.", 409, "GITHUB_REAUTH_REQUIRED");
  }
  if (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0") {
    const resetAt = Number(response.headers.get("x-ratelimit-reset")) * 1000;
    const retryAt = Number.isFinite(resetAt) ? new Date(resetAt).toISOString() : undefined;
    throw new GitHubIntegrationError(
      `GitHub API rate limit reached${retryAt ? `; try again after ${retryAt}` : "."}`,
      429,
      "GITHUB_RATE_LIMITED",
    );
  }
  if (response.status === 403) {
    throw new GitHubIntegrationError("GitHub denied this request. Reconnect with repository access enabled.", 403, "GITHUB_INSUFFICIENT_PERMISSION");
  }
  if (!response.ok) {
    throw new GitHubIntegrationError("GitHub returned an unexpected response. Try again.", 502, "GITHUB_API_ERROR");
  }

  return response;
};

const exchangeAuthorizationCode = async (authorization, code) => {
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientSecret) {
    throw new GitHubIntegrationError("GitHub OAuth client secret is not configured on the backend.", 503, "GITHUB_NOT_CONFIGURED");
  }
  const body = new URLSearchParams({
    client_id: authorization.clientId,
    client_secret: clientSecret,
    code,
    code_verifier: authorization.verifier,
    redirect_uri: authorization.redirectUri,
  });
  let response;
  try {
    response = await fetch(GITHUB_TOKEN_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  } catch {
    throw new GitHubIntegrationError("Could not reach GitHub to finish authorization.", 503, "GITHUB_NETWORK_ERROR");
  }
  const tokenResult = await response.json().catch(() => ({}));
  if (!response.ok || tokenResult.error || !tokenResult.access_token) {
    const code = tokenResult.error === "access_denied" ? "GITHUB_CANCELLED" : "GITHUB_TOKEN_EXCHANGE_FAILED";
    throw new GitHubIntegrationError(
      tokenResult.error === "access_denied" ? "GitHub authorization was cancelled." : "GitHub authorization failed. Please try again.",
      tokenResult.error === "access_denied" ? 400 : 502,
      code,
    );
  }
  return tokenResult;
};

export const completeGitHubAuthorization = async ({ state, code, error: oauthError }) => {
  const authorization = typeof state === "string" ? pendingAuthorizations.get(state) : null;
  if (authorization) pendingAuthorizations.delete(state);
  if (!authorization || authorization.expiresAt <= Date.now()) {
    throw new GitHubIntegrationError("GitHub sign-in state is invalid or expired. Start again from C2X.", 400, "GITHUB_INVALID_STATE");
  }
  if (oauthError) return makeReturnUrl(authorization.returnOrigin, "error", oauthError === "access_denied" ? "cancelled" : "oauth_error", authorization.isDesktop);

  try {
    if (typeof code !== "string" || !code) throw new GitHubIntegrationError("GitHub did not return an authorization code.", 400, "GITHUB_CODE_MISSING");
    const tokens = await exchangeAuthorizationCode(authorization, code);
    const userResponse = await makeGitHubRequest(`${GITHUB_API_URL}/user`, tokens.access_token);
    const profile = await userResponse.json();
    if (!Number.isSafeInteger(profile.id) || typeof profile.login !== "string") {
      throw new GitHubIntegrationError("GitHub returned an invalid account profile.", 502, "GITHUB_PROFILE_INVALID");
    }

    const expiresAt = Number.isFinite(Number(tokens.expires_in))
      ? new Date(Date.now() + Number(tokens.expires_in) * 1000)
      : null;
    await GitHubConnectionModel.save({
      c2xUserId: authorization.c2xUserId,
      githubUserId: profile.id,
      githubUsername: profile.login,
      githubAvatarUrl: typeof profile.avatar_url === "string" ? profile.avatar_url : null,
      oauthClientId: authorization.clientId,
      encryptedAccessToken: encryptGitHubToken(tokens.access_token),
      encryptedRefreshToken: tokens.refresh_token ? encryptGitHubToken(tokens.refresh_token) : null,
      tokenExpiresAt: expiresAt,
      tokenScope: typeof tokens.scope === "string" ? tokens.scope : "",
    });
    return makeReturnUrl(authorization.returnOrigin, "connected", undefined, authorization.isDesktop);
  } catch (error) {
    const reason = error instanceof GitHubIntegrationError
      ? error.code.toLowerCase()
      : "connection_failed";
    return makeReturnUrl(authorization.returnOrigin, "error", reason, authorization.isDesktop);
  }
};

export const getGitHubConnectionStatus = async (c2xUserId) => {
  const connection = await GitHubConnectionModel.findByC2xUserId(c2xUserId);
  if (!connection) return { connected: false };
  return {
    connected: true,
    githubUserId: connection.github_user_id,
    username: connection.github_username,
    avatarUrl: connection.github_avatar_url,
    tokenExpiresAt: connection.token_expires_at,
    scopes: connection.token_scope?.split(/\s+/).filter(Boolean) || [],
    connectedAt: connection.created_at,
  };
};

const refreshAccessToken = async (connection) => {
  if (!connection.refresh_token_encrypted) {
    throw new GitHubIntegrationError("GitHub authorization expired. Reconnect GitHub.", 409, "GITHUB_REAUTH_REQUIRED");
  }
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientSecret) {
    throw new GitHubIntegrationError("GitHub authorization expired. Reconnect GitHub.", 409, "GITHUB_REAUTH_REQUIRED");
  }
  const body = new URLSearchParams({
    client_id: connection.oauth_client_id,
    client_secret: clientSecret,
    grant_type: "refresh_token",
    refresh_token: decryptGitHubToken(connection.refresh_token_encrypted),
  });
  let response;
  try {
    response = await fetch(GITHUB_TOKEN_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  } catch {
    throw new GitHubIntegrationError("Could not refresh GitHub authorization. Check your network.", 503, "GITHUB_NETWORK_ERROR");
  }
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok || tokens.error || !tokens.access_token) {
    throw new GitHubIntegrationError("GitHub authorization expired or was revoked. Reconnect GitHub.", 409, "GITHUB_REAUTH_REQUIRED");
  }
  const tokenExpiresAt = Number.isFinite(Number(tokens.expires_in))
    ? new Date(Date.now() + Number(tokens.expires_in) * 1000)
    : null;
  const updated = await GitHubConnectionModel.updateTokens(connection.c2x_user_id, {
    encryptedAccessToken: encryptGitHubToken(tokens.access_token),
    encryptedRefreshToken: tokens.refresh_token ? encryptGitHubToken(tokens.refresh_token) : null,
    tokenExpiresAt,
    tokenScope: typeof tokens.scope === "string" ? tokens.scope : connection.token_scope,
  });
  return decryptGitHubToken(updated.access_token_encrypted);
};

export const getGitHubAccessToken = async (c2xUserId) => {
  const connection = await GitHubConnectionModel.findByC2xUserId(c2xUserId);
  if (!connection) throw new GitHubIntegrationError("Connect GitHub to continue.", 409, "GITHUB_NOT_CONNECTED");
  if (connection.token_expires_at && new Date(connection.token_expires_at).getTime() <= Date.now() + 60_000) {
    return refreshAccessToken(connection);
  }
  try {
    return decryptGitHubToken(connection.access_token_encrypted);
  } catch {
    throw new GitHubIntegrationError("Stored GitHub authorization is unavailable. Reconnect GitHub.", 409, "GITHUB_REAUTH_REQUIRED");
  }
};

export const fetchGitHubRepositories = async (c2xUserId) => {
  const accessToken = await getGitHubAccessToken(c2xUserId);
  const repositories = [];
  for (let page = 1; page <= 10; page += 1) {
    const response = await makeGitHubRequest(
      `${GITHUB_API_URL}/user/repos?per_page=100&sort=updated&affiliation=owner%2Ccollaborator%2Corganization_member&page=${page}`,
      accessToken,
    );
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new GitHubIntegrationError("GitHub returned an invalid repository list.", 502, "GITHUB_API_ERROR");
    repositories.push(...batch.map((repository) => ({
      id: repository.id,
      name: repository.name,
      fullName: repository.full_name,
      owner: repository.owner?.login || "",
      private: Boolean(repository.private),
      description: repository.description,
      defaultBranch: repository.default_branch,
      updatedAt: repository.updated_at,
      url: repository.html_url,
      cloneUrl: repository.clone_url,
    })));
    if (batch.length < 100) break;
  }
  return repositories;
};

export const createGitHubRepository = async (c2xUserId, { name, description, isPrivate }) => {
  if (typeof name !== "string" || !/^[A-Za-z0-9_.-]{1,100}$/.test(name.trim())) {
    throw new GitHubIntegrationError("Enter a valid GitHub repository name.", 400, "GITHUB_REPOSITORY_NAME_INVALID");
  }
  const accessToken = await getGitHubAccessToken(c2xUserId);
  let response;
  try {
    response = await fetch(`${GITHUB_API_URL}/user/repos`, {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "C2X",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        name: name.trim(),
        description: typeof description === "string" ? description.slice(0, 350) : "",
        private: Boolean(isPrivate),
        auto_init: false,
      }),
    });
  } catch {
    throw new GitHubIntegrationError("Could not reach GitHub. Check your network and try again.", 503, "GITHUB_NETWORK_ERROR");
  }
  if (response.status === 401) throw new GitHubIntegrationError("GitHub authorization expired or was revoked. Reconnect GitHub.", 409, "GITHUB_REAUTH_REQUIRED");
  if (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0") {
    throw new GitHubIntegrationError("GitHub API rate limit reached. Try again later.", 429, "GITHUB_RATE_LIMITED");
  }
  if (response.status === 403) throw new GitHubIntegrationError("GitHub denied repository creation. Check your account permissions.", 403, "GITHUB_INSUFFICIENT_PERMISSION");
  if (response.status === 422) throw new GitHubIntegrationError("That repository name already exists or is not available.", 409, "GITHUB_REPOSITORY_EXISTS");
  if (!response.ok) throw new GitHubIntegrationError("GitHub could not create the repository. Try again.", 502, "GITHUB_API_ERROR");
  const repository = await response.json();
  return {
    id: repository.id,
    name: repository.name,
    fullName: repository.full_name,
    owner: repository.owner?.login || "",
    private: Boolean(repository.private),
    description: repository.description,
    defaultBranch: repository.default_branch,
    updatedAt: repository.updated_at,
    url: repository.html_url,
    cloneUrl: repository.clone_url,
  };
};

export const disconnectGitHub = async (c2xUserId) => {
  const connection = await GitHubConnectionModel.findByC2xUserId(c2xUserId);
  if (!connection) return { revoked: false };

  let revoked = false;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (clientSecret) {
    try {
      const accessToken = decryptGitHubToken(connection.access_token_encrypted);
      const credentials = Buffer.from(`${connection.oauth_client_id}:${clientSecret}`).toString("base64");
      const response = await fetch(`${GITHUB_API_URL}/applications/${encodeURIComponent(connection.oauth_client_id)}/grant`, {
        method: "DELETE",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "C2X",
        },
        body: JSON.stringify({ access_token: accessToken }),
        signal: AbortSignal.timeout(10_000),
      });
      revoked = response.ok || response.status === 404;
    } catch {
      revoked = false;
    }
  }

  await GitHubConnectionModel.disconnect(c2xUserId);
  return { revoked };
};