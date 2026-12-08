import express from "express";
import { authMiddleware } from "../middleware/auth.js";
import {
  completeGitHubAuthorization,
  createGitHubAuthorization,
  createGitHubRepository,
  disconnectGitHub,
  fetchGitHubRepositories,
  getGitHubConnectionStatus,
  GitHubIntegrationError,
} from "../services/githubOAuthService.js";

const router = express.Router();

router.get("/oauth/callback", async (req, res, next) => {
  try {
    const redirectUrl = await completeGitHubAuthorization({
      state: req.query.state,
      code: req.query.code,
      error: req.query.error,
    });
    return res.redirect(302, redirectUrl);
  } catch (error) {
    if (error instanceof GitHubIntegrationError && error.code === "GITHUB_INVALID_STATE") {
      return res.status(400).type("text/plain").send("GitHub sign-in could not be verified. Return to C2X and try again.");
    }
    return next(error);
  }
});

router.use(authMiddleware);

router.post("/oauth/start", (req, res, next) => {
  try {
    const authorization = createGitHubAuthorization({
      c2xUserId: req.user.id,
      returnOrigin: req.body?.returnOrigin,
      isDesktop: req.body?.isDesktop === true,
    });
    return res.json({ success: true, ...authorization });
  } catch (error) {
    return next(error);
  }
});

router.get("/connection", async (req, res, next) => {
  try {
    return res.json({ success: true, connection: await getGitHubConnectionStatus(req.user.id) });
  } catch (error) {
    return next(error);
  }
});

router.delete("/connection", async (req, res, next) => {
  try {
    const result = await disconnectGitHub(req.user.id);
    return res.json({ success: true, revoked: result.revoked });
  } catch (error) {
    return next(error);
  }
});

router.get("/repositories", async (req, res, next) => {
  try {
    return res.json({ success: true, repositories: await fetchGitHubRepositories(req.user.id) });
  } catch (error) {
    return next(error);
  }
});

router.post("/repositories", async (req, res, next) => {
  try {
    const repository = await createGitHubRepository(req.user.id, {
      name: req.body?.name,
      description: req.body?.description,
      isPrivate: req.body?.isPrivate,
    });
    return res.status(201).json({ success: true, repository });
  } catch (error) {
    return next(error);
  }
});

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof GitHubIntegrationError) {
    return res.status(error.status).json({ success: false, code: error.code, message: error.message });
  }
  return res.status(500).json({ success: false, code: "GITHUB_INTERNAL_ERROR", message: "GitHub integration failed." });
});

export default router;