// backend/src/routes/analyticsRoutes.js
import express from "express";
import chokidar from "chokidar";
import { analyzeProject } from "../services/codeAnalysisService.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router();

// In-memory cache; swap for Redis/DB if you need it to survive restarts.
const cache = new Map();      // projectId -> analytics payload
const watchers = new Map();   // projectId -> chokidar watcher
const debounceTimers = new Map();

let analyticsSocket = null; // injected from server.js
export function attachAnalyticsSocket(socketApi) {
  analyticsSocket = socketApi;
}

async function runAnalysis(projectId, projectPath, deep) {
  const analytics = await analyzeProject(projectPath, {
    deep,
    onProgress: (progress) => analyticsSocket?.emitProgress(projectId, progress),
  });
  cache.set(projectId, analytics);
  analyticsSocket?.emitComplete(projectId, analytics);
  return analytics;
}

function ensureWatcher(projectId, projectPath) {
  if (watchers.has(projectId)) return;
  const watcher = chokidar.watch(projectPath, {
    ignored: /node_modules|\.git|dist|build/,
    ignoreInitial: true,
    persistent: true,
  });

  const trigger = () => {
    clearTimeout(debounceTimers.get(projectId));
    debounceTimers.set(
      projectId,
      setTimeout(() => {
        runAnalysis(projectId, projectPath, false).catch((err) =>
          analyticsSocket?.emitError(projectId, err.message)
        );
      }, 1500) // debounce rapid saves
    );
  };

  watcher.on("add", trigger).on("change", trigger).on("unlink", trigger);
  watchers.set(projectId, watcher);
}

// GET cached analytics
router.get("/:projectId", authMiddleware, (req, res) => {
  const analytics = cache.get(req.params.projectId);
  if (!analytics) {
    return res.status(404).json({ success: false, message: "No analytics yet — run analyze first." });
  }
  res.json({ success: true, data: analytics });
});

// Trigger analysis (deep=true runs the same engine; hook heavier passes here later)
router.post("/:projectId/analyze", authMiddleware, async (req, res) => {
  const { projectId } = req.params;
  const { projectPath, deep = false, watch = true } = req.body;

  if (!projectPath) {
    return res.status(400).json({ success: false, message: "projectPath is required" });
  }

  // Respond immediately; result streams over the socket.
  res.status(202).json({ success: true, message: "Analysis started" });

  try {
    await runAnalysis(projectId, projectPath, deep);
    if (watch) ensureWatcher(projectId, projectPath);
  } catch (err) {
    console.error("Analytics analysis failed:", err);
    analyticsSocket?.emitError(projectId, err.message);
  }
});

// Manual refresh (shallow re-scan)
router.post("/:projectId/refresh", authMiddleware, async (req, res) => {
  const { projectId } = req.params;
  const cached = cache.get(projectId);
  const projectPath = req.body?.projectPath || cached?._projectPath;
  if (!projectPath) {
    return res.status(400).json({ success: false, message: "projectPath required (no cached path found)" });
  }
  res.status(202).json({ success: true, message: "Refresh started" });
  try {
    await runAnalysis(projectId, projectPath, false);
  } catch (err) {
    analyticsSocket?.emitError(projectId, err.message);
  }
});

// Stop the live file watcher for a project
router.delete("/:projectId/watch", authMiddleware, (req, res) => {
  const watcher = watchers.get(req.params.projectId);
  if (watcher) {
    watcher.close();
    watchers.delete(req.params.projectId);
  }
  res.json({ success: true });
});

export default router;