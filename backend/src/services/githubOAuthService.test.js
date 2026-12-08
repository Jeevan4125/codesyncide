import assert from "node:assert/strict";
import { createServer, get as httpGet } from "node:http";
import test from "node:test";
import express from "express";
import { GitHubConnectionModel } from "../models/GitHubConnection.js";
import githubRoutes from "../routes/githubRoutes.js";
import {
  completeGitHubAuthorization,
  createGitHubAuthorization,
} from "./githubOAuthService.js";

test("GitHub OAuth uses one configured callback, exchanges once, and rejects invalid state", async () => {
  const previousEnvironment = {
    GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET,
    GITHUB_REDIRECT_URI: process.env.GITHUB_REDIRECT_URI,
    GITHUB_TOKEN_ENCRYPTION_KEY: process.env.GITHUB_TOKEN_ENCRYPTION_KEY,
  };
  const originalFetch = globalThis.fetch;
  const originalSave = GitHubConnectionModel.save;
  const callbackUri = "http://127.0.0.1:5000/api/github/oauth/callback";
  const exchangedRequests = [];
  let savedConnection;

  Object.assign(process.env, {
    GITHUB_CLIENT_ID: "codesync-test-client",
    GITHUB_CLIENT_SECRET: "test-client-secret",
    GITHUB_REDIRECT_URI: callbackUri,
    GITHUB_TOKEN_ENCRYPTION_KEY: "test-encryption-key-that-is-at-least-32-characters",
  });
  GitHubConnectionModel.save = async (connection) => {
    savedConnection = connection;
    return connection;
  };
  globalThis.fetch = async (url, options = {}) => {
    exchangedRequests.push({ url: String(url), options });
    if (String(url) === "https://github.com/login/oauth/access_token") {
      return {
        ok: true,
        json: async () => ({ access_token: "test-access-token", expires_in: 3600, scope: "repo read:user" }),
      };
    }
    if (String(url) === "https://api.github.com/user") {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ id: 12345, login: "codesync-test-user" }),
      };
    }
    throw new Error("Unexpected OAuth test request.");
  };

  try {
    const desktopAuthorization = createGitHubAuthorization({
      c2xUserId: 7,
      returnOrigin: "file://",
      isDesktop: true,
    });
    const authorizationUrl = new URL(desktopAuthorization.authorizationUrl);
    const state = authorizationUrl.searchParams.get("state");

    assert.equal(authorizationUrl.searchParams.get("redirect_uri"), callbackUri);
    assert.equal(authorizationUrl.searchParams.get("client_id"), "codesync-test-client");
    assert.equal(authorizationUrl.searchParams.get("code_challenge_method"), "S256");
    assert.ok(state);

    const returnUrl = await completeGitHubAuthorization({ state, code: "test-code" });
    assert.equal(returnUrl, "codesync://github?status=connected");
    assert.equal(exchangedRequests.length, 2);

    const tokenRequest = exchangedRequests[0];
    assert.equal(tokenRequest.options.body.get("redirect_uri"), callbackUri);
    assert.equal(tokenRequest.options.body.get("code_verifier")?.length, 43);
    assert.equal(savedConnection.githubUsername, "codesync-test-user");
    assert.notEqual(savedConnection.encryptedAccessToken, "test-access-token");

    await assert.rejects(
      completeGitHubAuthorization({ state, code: "test-code" }),
      (error) => error.code === "GITHUB_INVALID_STATE",
    );
    assert.equal(exchangedRequests.length, 2);

    const cancellation = createGitHubAuthorization({
      c2xUserId: 7,
      returnOrigin: "file://",
      isDesktop: true,
    });
    const cancelledUrl = await completeGitHubAuthorization({
      state: new URL(cancellation.authorizationUrl).searchParams.get("state"),
      error: "access_denied",
    });
    assert.equal(cancelledUrl, "codesync://github?status=error&reason=cancelled");

    assert.throws(
      () => createGitHubAuthorization({ c2xUserId: 7, returnOrigin: "https://untrusted.example" }),
      (error) => error.code === "GITHUB_RETURN_ORIGIN_INVALID",
    );

    delete process.env.GITHUB_REDIRECT_URI;
    assert.throws(
      () => createGitHubAuthorization({ c2xUserId: 7, returnOrigin: "http://localhost:5174" }),
      (error) => error.code === "GITHUB_NOT_CONFIGURED",
    );
  } finally {
    globalThis.fetch = originalFetch;
    GitHubConnectionModel.save = originalSave;
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("mounted GitHub callback endpoint rejects a callback with invalid state", async () => {
  const app = express();
  app.use("/api/github", githubRoutes);
  const server = createServer(app);

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const response = await new Promise((resolve, reject) => {
      const request = httpGet(
        `http://127.0.0.1:${address.port}/api/github/oauth/callback?state=invalid&code=test-code`,
        resolve,
      );
      request.on("error", reject);
    });
    let responseBody = "";
    for await (const chunk of response) responseBody += chunk;

    assert.equal(response.statusCode, 400);
    assert.match(responseBody, /could not be verified/i);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
