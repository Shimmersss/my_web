// Entry point for 月下占卜 requests. `VITE_TAROT_MOCK=1 npm run dev` swaps in an in-browser
// mock of the agreed contract so the page can be built before the backend lands; production
// builds always use the live API (import.meta.env.DEV is statically false there).
import * as live from "@/api";

const useMock = import.meta.env.DEV && import.meta.env.VITE_TAROT_MOCK === "1";
let mockModule = null;

async function api() {
  if (!useMock) return live;
  mockModule ||= await import("./tarotReadingMock.js");
  return mockModule;
}

export const tarotApiMode = useMock ? "mock" : "live";

// Bind all reads, writes and retries to the account that opened this workspace.
// Preserve distinct cancellation signals for polling and transient card selections.
export function readingSession(viewer) {
  const controller = new AbortController();
  const owner = viewer ?? 0;
  return {
    owner,
    signal: controller.signal,
    options: (signal = controller.signal) => ({ owner, signal }),
    abort: () => controller.abort(),
  };
}

export const getMatchmakingStatus = async options => (await api()).getMatchmakingStatus(options);
export const getMatchmakingTasks = async options => (await api()).getMatchmakingTasks(options);
export const getMatchmakingTask = async (taskId, options) => (await api()).getMatchmakingTask(taskId, options);
export const getMatchmakingReportArchive = async (page, pageSize, owner, options) => (await api()).getMatchmakingReportArchive(page, pageSize, owner, options);
export const getMatchmakingReport = async (reportId, options) => (await api()).getMatchmakingReport(reportId, options);
export const deleteMatchmakingReport = async (reportId, options) => (await api()).deleteMatchmakingReport(reportId, options);
export const deleteMatchmakingData = async options => (await api()).deleteMatchmakingData(options);
export const createTarotDraw = async (payload, options) => (await api()).createTarotDraw(payload, options);
export const pickTarotCards = async (drawId, positions, options) => (await api()).pickTarotCards(drawId, positions, options);
export const getCurrentMatchmakingTarot = async options => (await api()).getCurrentMatchmakingTarot(options);
export const createTarotReadingReport = async (drawId, options) => (await api()).createTarotReadingReport(drawId, options);

// Keep server validation messages. Browser network errors and proxy status strings need actionable copy.
export function readingError(error, fallback) {
  const clientError = error?.status >= 400 && error.status < 500;
  if (clientError && error.message && !error.message.startsWith("HTTP error!")) return error.message;
  if (error?.status === 401 || error?.status === 403) return "访问已失效，请重新登录或兑换内测码。";
  return fallback;
}
