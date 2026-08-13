import type {
  FormatResult,
  FormatWorkerRequest,
  FormatWorkerResponse,
  PrettierOptionsConfig,
} from "../types";

const FORMAT_TIMEOUT_MS = 15_000;

/**
 * Singleton wrapper around the Prettier formatting Web Worker.
 *
 * Responsibilities:
 *  - Lazily create exactly one worker instance for the app's lifetime.
 *  - Correlate concurrent format requests via requestId (Format Document
 *    and Format Selection can, in principle, race).
 *  - Time out a stuck request rather than leaving the UI waiting forever.
 *  - Translate every failure into a FormatResult instead of a thrown error,
 *    so callers (Monaco providers, save/paste hooks) never need try/catch
 *    around formatting itself.
 */
class PrettierService {
  private worker: Worker | null = null;
  private pending = new Map<
    string,
    {
      resolve: (r: FormatResult & { cursorOffset?: number }) => void;
      timeoutId: ReturnType<typeof setTimeout>;
    }
  >();

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(
        new URL("../workers/prettier.worker.ts", import.meta.url),
        { type: "module" },
      );
      this.worker.onmessage = (event: MessageEvent<FormatWorkerResponse>) => {
        this.handleResponse(event.data);
      };
      this.worker.onerror = (event) => {
        // A worker-level error (e.g. failed plugin import) shouldn't crash
        // the renderer — reject every in-flight request cleanly.
        for (const [id, entry] of this.pending) {
          clearTimeout(entry.timeoutId);
          entry.resolve({
            success: false,
            error: "Formatting engine encountered an unexpected error.",
            errorDetail: event.message,
          });
          this.pending.delete(id);
        }
      };
    }
    return this.worker;
  }

  private handleResponse(res: FormatWorkerResponse) {
    const entry = this.pending.get(res.requestId);
    if (!entry) return;
    clearTimeout(entry.timeoutId);
    this.pending.delete(res.requestId);
    entry.resolve({
      success: res.success,
      formatted: res.formatted,
      cursorOffset: res.cursorOffset,
      error: res.error,
      errorDetail: res.errorDetail,
    });
  }

  private dispatch(
    request: Omit<FormatWorkerRequest, "requestId">,
  ): Promise<FormatResult & { cursorOffset?: number }> {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const worker = this.getWorker();

    return new Promise((resolve) => {
      const timeoutId = setTimeout(() => {
        this.pending.delete(requestId);
        resolve({
          success: false,
          error: "Formatting timed out. The file may be too large or malformed.",
        });
      }, FORMAT_TIMEOUT_MS);

      this.pending.set(requestId, { resolve, timeoutId });
      worker.postMessage({ ...request, requestId } satisfies FormatWorkerRequest);
    });
  }

  /** Format an entire document. */
  async formatCode(
    code: string,
    parser: string,
    options: PrettierOptionsConfig,
    cursorOffset?: number,
  ): Promise<FormatResult & { cursorOffset?: number }> {
    if (!code || code.trim().length === 0) {
      return { success: true, formatted: code, cursorOffset };
    }
    return this.dispatch({ code, parser, options, cursorOffset });
  }

  /** Format only a character range within a larger document. Prettier
   *  itself re-parses the whole file but only re-prints the requested
   *  range, which is the same strategy VS Code's formatter uses — it keeps
   *  correctness (no context-free formatting) while avoiding a full-file
   *  diff for a small selection. */
  async formatRange(
    code: string,
    parser: string,
    options: PrettierOptionsConfig,
    rangeStart: number,
    rangeEnd: number,
  ): Promise<FormatResult> {
    if (rangeStart >= rangeEnd) {
      return { success: true, formatted: code };
    }
    return this.dispatch({
      code,
      parser,
      options,
      range: { rangeStart, rangeEnd },
    });
  }

  /** Tear down the worker (e.g. on hot-reload in dev). Safe to call even if
   *  no worker was ever created. */
  dispose(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timeoutId);
    }
    this.pending.clear();
  }
}

/** Single shared instance used across all providers/commands. */
export const prettierService = new PrettierService();