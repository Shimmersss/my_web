import { apiUrl, get, post, put, requestWithOptions, getCsrfToken } from "@/utils/request";
import { requestAndroidDownload } from "@/utils/androidBridge";

// ==================== Zotero 文献 API ====================

export function getZoteroSnapshot({ refresh, known, signal }) {
  const params = new URLSearchParams();
  if (known) params.set("known", String(known));
  if (refresh) params.set("refresh", "true");
  const path = "/zotero/snapshot" + (params.size ? "?" + params : "");
  return requestWithOptions(path, { signal, cache: "no-store", timeoutMs: 20000 });
}

export function submitZoteroAttachmentForTranslation(
  attachmentKey,
  fileName = "",
  signal,
) {
  return requestWithOptions(
    `/translate/from-zotero/${encodeURIComponent(attachmentKey)}${fileName ? `?fileName=${encodeURIComponent(fileName)}` : ""}`,
    { method: "POST", body: "{}", signal },
  );
}

// ==================== GitHub 开源项目 API ====================

export function getGithubProjects(signal) {
  return requestWithOptions("/github-projects", { signal, timeoutMs: 15000 });
}

export function getGithubRankings({ signal } = {}) {
  return requestWithOptions("/github-projects/rankings", { signal, timeoutMs: 15000 });
}
export function getHomeDailyStatus({ signal } = {}) {
  return requestWithOptions("/home/daily-status", { signal, timeoutMs: 15000 });
}

export function getWorkspaceTasks({ signal } = {}) {
  return requestWithOptions("/workspace/tasks", { signal, cache: "no-store", timeoutMs: 15000 });
}

export function loginGithubProjectsAdmin(key, signal) {
  return requestWithOptions("/github-projects/login", { method: "POST", body: JSON.stringify({ key }), signal });
}

export function saveGithubProjects(projects, adminKey, signal) {
  return requestWithOptions("/github-projects", {
    method: "PUT",
    headers: {
      "X-Admin-Key": adminKey,
    },
    body: JSON.stringify(projects),
    signal,
  });
}

// ==================== 账号与额度 API ====================

export function getCurrentUser() {
  return requestWithOptions("/auth/me", { cache: "no-store", timeoutMs: 10000 });
}

export function loginAccount(username, password) {
  return post("/auth/login", { username, password });
}

export function registerAccount(username, password, inviteCode) {
  return post("/auth/register", { username, password, inviteCode });
}

export function logoutAccount() {
  return post("/auth/logout", {});
}

export function changeOwnPassword(currentPassword, newPassword) {
  return put("/auth/password", { currentPassword, newPassword });
}

// The actor is fixed when a page or confirmation opens. A second tab can change both
// cookies and CSRF while this tab is waiting, including in a native confirmation dialog.
function moonlitOwner(owner) {
  return owner == null ? {} : { "X-Moonlit-Owner": String(owner) };
}

export function claimDailyCheckin(signal, owner) {
  return requestWithOptions("/auth/daily-checkin", {
    method: "POST", body: "{}", signal, headers: moonlitOwner(owner), timeoutMs: 15000,
  });
}

export function getDailyCheckinLeaderboard({ signal } = {}) {
  return requestWithOptions("/auth/daily-checkin/leaderboard", { signal, timeoutMs: 15000 });
}

export function getQuotaSettings(signal) {
  return requestWithOptions("/auth/quota-settings", { signal, timeoutMs: 10000 });
}

export function getSiteSettings() {
  return requestWithOptions("/auth/site-settings", { timeoutMs: 10000 });
}

export function getLatestAndroidApp() {
  return get("/app-update/latest");
}

// ==================== 月下占卜 API ====================
// 内部接口仍挂在 /matchmaking/*；请求/响应合同见 docs/plans/2026-10-13-moonlit-divination.md。
function readingRequest(url, { signal, owner } = {}, method = "GET", body) {
  return requestWithOptions(url, {
    method, signal, headers: moonlitOwner(owner), cache: "no-store", timeoutMs: method === "GET" ? 15000 : 25000,
    body: JSON.stringify(body),
  });
}

export function getMatchmakingStatus(options) {
  return readingRequest("/matchmaking/status", options);
}
export function getMatchmakingTasks(options) {
  return readingRequest("/matchmaking/tasks", options);
}
export function getMatchmakingTask(taskId, options) {
  return readingRequest(`/matchmaking/tasks/${encodeURIComponent(taskId)}`, options);
}
export function getMatchmakingReportArchive(page = 1, pageSize = 10, owner = "", options) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (owner) params.set("owner", owner);
  return readingRequest(`/matchmaking/reports/archive?${params.toString()}`, options);
}
export function getMatchmakingReport(reportId, options) {
  return readingRequest(`/matchmaking/reports/${encodeURIComponent(reportId)}`, options);
}
export function deleteMatchmakingReport(reportId, options) {
  return readingRequest(`/matchmaking/reports/${encodeURIComponent(reportId)}`, options, "DELETE");
}
export function deleteMatchmakingData(options) {
  return readingRequest("/matchmaking/data", options, "DELETE");
}
export function redeemMatchmakingTrial(code, options) {
  return readingRequest("/matchmaking/trial/redeem", options, "POST", { code });
}
/** Shuffles a fresh deck for one question; the server keeps the order hidden until picks arrive. */
export function createTarotDraw({ spreadId, topicId, question, optionA = "", optionB = "" }, options) {
  return readingRequest("/matchmaking/tarot-draws", options, "POST", { spreadId, topicId, question, optionA, optionB });
}
export function pickTarotCards(drawId, positions, options) {
  return readingRequest(`/matchmaking/tarot-draws/${encodeURIComponent(drawId)}/picks`, options, "POST", { positions });
}
export function getCurrentMatchmakingTarot(options) {
  return readingRequest("/matchmaking/tarot-draws/current", options);
}
export function createTarotReadingReport(drawId, options) {
  return readingRequest("/matchmaking/reports", options, "POST", { reportVersion: "tarot-reading-v1", drawId });
}

function moonlitRequest(path, { owner, signal, requestId, body }) {
  const headers = moonlitOwner(owner);
  if (requestId) headers["X-Moonlit-Request-Id"] = requestId;
  return requestWithOptions("/moonlit/" + path, {
    method: body ? "POST" : "GET", headers, signal, cache: "no-store", timeoutMs: 18000,
    body: body ? JSON.stringify(body) : undefined
  });
}
export function getMoonlitState(owner, signal) {
  return moonlitRequest("state", { owner, signal });
}
export function drawMoonlitCard({ owner, requestId, price, count }, signal) {
  return moonlitRequest("draw", {
    owner, requestId, signal, body: { method: "credits", count, expectedPrice: price }
  });
}
export function retrieveMoonlitReceipt({ owner, requestId }, signal) {
  return moonlitRequest("receipt?" + new URLSearchParams({ requestId }), { owner, signal });
}
export function setMoonlitDisplay(cardId, theme) { return put("/moonlit/display", { cardId, theme }); }

// ==================== 留言板与站内通知 API ====================

function guestbookRequest(path, signal, method = "GET", data) {
  return requestWithOptions(`/guestbook/${path}`, {
    method, signal, timeoutMs: 15000, cache: "no-store",
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
}

export function getGuestbookMessages(page = 1, signal) {
  return guestbookRequest(`messages?page=${encodeURIComponent(page)}`, signal);
}

export function getGuestbookReplies(messageId, page = 1, signal) {
  return guestbookRequest(
    `messages/${encodeURIComponent(messageId)}/replies?page=${encodeURIComponent(page)}`, signal,
  );
}

export function getGuestbookContext(entryId, signal) {
  return guestbookRequest(`entries/${encodeURIComponent(entryId)}/context`, signal);
}

export function createGuestbookMessage(content, signal) {
  return guestbookRequest("messages", signal, "POST", { content });
}

export function createGuestbookReply(messageId, content, signal) {
  return guestbookRequest(`messages/${encodeURIComponent(messageId)}/replies`, signal, "POST", { content });
}

export function likeGuestbookEntry(entryId, signal) {
  return guestbookRequest(`entries/${encodeURIComponent(entryId)}/like`, signal, "PUT", {});
}

export function unlikeGuestbookEntry(entryId, signal) {
  return guestbookRequest(`entries/${encodeURIComponent(entryId)}/like`, signal, "DELETE");
}

export function deleteGuestbookEntry(entryId, signal) {
  return guestbookRequest(`entries/${encodeURIComponent(entryId)}`, signal, "DELETE");
}

export function getNotifications(page = 1, signal) {
  return requestWithOptions(`/notifications?page=${encodeURIComponent(page)}`, {
    signal, timeoutMs: 10000, cache: "no-store",
  });
}

export function getUnreadNotificationCount() {
  return requestWithOptions("/notifications/unread-count", { timeoutMs: 10000 });
}

export function markNotificationRead(notificationId, signal) {
  return requestWithOptions(
    `/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: "PATCH", signal, timeoutMs: 10000 },
  );
}

export function markAllNotificationsRead(signal) {
  return requestWithOptions("/notifications/read-all", { method: "POST", body: "{}", signal, timeoutMs: 10000 });
}

export function getAdminGuestbookEntries(type = "all", page = 1, signal) {
  const query = new URLSearchParams({ type, page });
  return requestWithOptions(`/admin/guestbook/entries?${query}`, { signal, timeoutMs: 15000, cache: "no-store" });
}

function adminMutation(method, path, data, signal, timeoutMs = 20000) {
  return requestWithOptions("/admin/" + path, {
    method, body: data === undefined ? undefined : JSON.stringify(data), signal, timeoutMs,
  });
}

export function deleteAdminGuestbookEntry(entryId, signal) {
  return adminMutation("DELETE", `guestbook/entries/${encodeURIComponent(entryId)}`, undefined, signal);
}

export function getAdminAccounts(signal) {
  return requestWithOptions("/admin/accounts", { cache: "no-store", signal, timeoutMs: 20000 });
}

export function createInviteCode({ code, credits, maxUses, expiresAt = "" }, signal) {
  return adminMutation("POST", "accounts/invites", { code, credits, maxUses, expiresAt }, signal);
}

export function updateMatchmakingTrialCode(id, enabled, expiresAt = "", signal) {
  return adminMutation("PATCH", `accounts/matchmaking-trial-codes/${id}`, { enabled, expiresAt }, signal);
}

export function adjustUserCredits({ userId, amount, note }, signal) {
  return adminMutation("POST", "accounts/credits", { userId, amount, note }, signal);
}

export function updateQuotaSettings({
  translationCreditPerPage,
  pptCreditPerTask,
  matchmakingCreditPerReport,
  moonlitCreditPerDraw,
  imageLowCredits,
  imageMediumCredits,
  imageHighCredits,
  dailyCheckinEnabled,
  dailyCheckinCredits,
  dailyCheckinMinCredits,
  dailyCheckinMaxCredits,
}, signal) {
  const fallback = dailyCheckinCredits ?? 2;
  return adminMutation("PUT", "accounts/settings", {
    translationCreditPerPage,
    pptCreditPerTask,
    matchmakingCreditPerReport,
    moonlitCreditPerDraw,
    imageLowCredits,
    imageMediumCredits,
    imageHighCredits,
    dailyCheckinEnabled,
    dailyCheckinMinCredits: dailyCheckinMinCredits ?? fallback,
    dailyCheckinMaxCredits: dailyCheckinMaxCredits ?? fallback,
  }, signal);
}

// ==================== GPT 生图 API ====================

export async function createImageGenerationTask(payload, signal) {
  const form = new FormData();
  form.append("prompt", payload.prompt);
  form.append("mode", payload.mode);
  form.append("size", payload.size);
  form.append("quality", payload.quality);
  if (payload.parentTaskId) form.append("parentTaskId", payload.parentTaskId);
  for (const file of payload.referenceFiles || [])
    form.append("referenceFiles", file);
  // Keep a single-file client compatible with the old server contract.
  if (!payload.referenceFiles?.length && payload.referenceFile)
    form.append("referenceFile", payload.referenceFile);
  const csrf = getCsrfToken();
  const response = await fetch(apiUrl("/image-generate/tasks"), {
    method: "POST", signal,
    credentials: /^https?:\/\//i.test(apiUrl("")) ? "include" : "same-origin",
    headers: csrf ? { "X-CSRF-Token": csrf } : {},
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.message || `提交失败（HTTP ${response.status}）`);
  return data;
}

export function getRecentImageGenerations(signal) {
  return requestWithOptions("/image-generate/recent", {
    method: "GET", signal, timeoutMs: 15000,
    cache: "no-store",
  });
}
export function getImageGenerationStatus(taskId, { signal } = {}) {
  return requestWithOptions(`/image-generate/status/${encodeURIComponent(taskId)}`, {
    signal, timeoutMs: 15000, cache: "no-store",
  });
}
export function imageGenerationResultUrl(taskId) {
  return apiUrl(`/image-generate/result/${encodeURIComponent(taskId)}`);
}
export function imageGenerationPreviewUrl(taskId) {
  return apiUrl(`/image-generate/preview/${encodeURIComponent(taskId)}`);
}
export function imageGenerationStreamUrl(taskId) {
  return apiUrl(`/image-generate/stream/${encodeURIComponent(taskId)}`);
}
export function deleteImageGenerationTask(taskId, signal) {
  return requestWithOptions(
    `/image-generate/tasks/${encodeURIComponent(taskId)}`,
    { method: "DELETE", signal, timeoutMs: 15000 },
  );
}
export function cancelImageGenerationTask(taskId, signal) {
  return requestWithOptions(`/image-generate/tasks/${encodeURIComponent(taskId)}/cancel`, {
    method: "POST", body: "{}", signal, timeoutMs: 15000,
  });
}
export function getPresentationImageAssets(signal) {
  return requestWithOptions("/image-generate/presentation-assets", {
    signal, timeoutMs: 15000, cache: "no-store",
  });
}
export function presentationImagePreviewUrl(assetId) {
  return apiUrl(
    `/image-generate/presentation-assets/${encodeURIComponent(assetId)}/preview`,
  );
}
export function presentationImageResultUrl(assetId) {
  return apiUrl(
    `/image-generate/presentation-assets/${encodeURIComponent(assetId)}/result`,
  );
}
export function deletePresentationImageAsset(assetId, signal) {
  return requestWithOptions(
    `/image-generate/presentation-assets/${encodeURIComponent(assetId)}`,
    { method: "DELETE", signal, timeoutMs: 15000 },
  );
}

export function updateAdminApiSettings(settings, signal) {
  return adminMutation("PUT", "accounts/api-settings", settings, signal);
}

export function testAdminApiSettings(provider, config, signal) {
  return adminMutation("POST", "accounts/api-settings/test", { provider, config }, signal, 90000);
}

export function requestGithubRankingRefresh(signal) {
  return adminMutation("POST", "accounts/github-ranking/refresh", {}, signal);
}

export function updateInviteStatus(id, enabled, expiresAt = "", signal) {
  return adminMutation("PATCH", `accounts/invites/${id}`, { enabled, expiresAt }, signal);
}

export function deleteInviteCode(id, signal) {
  return adminMutation("DELETE", `accounts/invites/${id}`, undefined, signal);
}

export function updateAdminUserStatus(id, enabled, signal) {
  return adminMutation("PATCH", `accounts/users/${id}`, { enabled }, signal);
}

export function resetAdminUserPassword(id, password, signal) {
  return adminMutation("PUT", `accounts/users/${id}/password`, { password }, signal);
}

export async function getGithubProjectReadme(fullName, signal) {
  const path = fullName.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`/api/github-projects/${path}/readme`, { signal });
  if (!res.ok) throw new Error(await res.text());
  return res.text();
}

// ==================== PDF / 图片翻译 API ====================

/**
 * 上传 PDF 文件（获取页数信息，不立即翻译）
 * @param {File} file - PDF 文件
 * @returns {Promise}
 */
export async function uploadTranslationFile(file, signal) {
  const formData = new FormData();
  formData.append("file", file);
  const csrfToken = getCsrfToken();
  const res = await fetch("/api/translate/upload", {
    method: "POST", signal,
    credentials: "same-origin",
    headers: csrfToken ? { "X-CSRF-Token": csrfToken } : {},
    body: formData,
  });
  return res.json();
}

// 兼容旧调用方；新页面使用 uploadTranslationFile 支持 PDF 和常见图片。
export const uploadPdf = uploadTranslationFile;

/**
 * 开始翻译（指定页面范围）
 * @param {string} taskId
 * @param {number} startPage - 起始页码（从 1 开始）
 * @param {number} endPage - 结束页码
 * @returns {Promise}
 */
export async function startTranslation(
  taskId,
  startPage,
  endPage,
  fontFamily = "auto",
  qps = 4,
  signal,
) {
  const csrfToken = getCsrfToken();
  const res = await fetch(
    `/api/translate/start/${taskId}?startPage=${startPage}&endPage=${endPage}&fontFamily=${encodeURIComponent(fontFamily)}&qps=${qps}`,
    {
      method: "POST", signal,
      credentials: "same-origin",
      headers: csrfToken ? { "X-CSRF-Token": csrfToken } : {},
    },
  );
  return res.json();
}
export function cancelTranslation(taskId, signal) {
  return requestWithOptions(`/translate/cancel/${encodeURIComponent(taskId)}`, {
    method: "POST", body: "{}", signal, timeoutMs: 15000,
  });
}

/**
 * 获取翻译任务状态（断线重连用）
 * @param {string} taskId
 * @returns {Promise}
 */
export function getTranslationStatus(taskId, signal) {
  return requestWithOptions(`/translate/status/${encodeURIComponent(taskId)}`, { signal, timeoutMs: 15000 });
}

/**
 * 获取最近翻译任务
 * @returns {Promise}
 */
export function getRecentTranslations(signal) {
  return requestWithOptions("/translate/recent", {
    method: "GET", signal, timeoutMs: 15000,
    cache: "no-store",
  });
}

/**
 * 下载翻译结果
 * @param {string} taskId
 */
export function downloadTranslation(taskId) {
  if (
    requestAndroidDownload({
      url: `/api/translate/download/${encodeURIComponent(taskId)}`,
      filename: `翻译结果-${taskId}.txt`,
      mimeType: "text/plain",
    })
  )
    return;
  window.open(`/api/translate/download/${taskId}`);
}

/**
 * 获取翻译后的 PDF Blob（用于页面内预览）
 * @param {string} taskId
 * @returns {Promise<Blob>}
 */
export async function getTranslatedPdfBlob(taskId, mode = "translated", signal) {
  const res = await fetch(
    `/api/translate/download-pdf/${taskId}?mode=${encodeURIComponent(mode)}`,
    {
      credentials: "same-origin", signal,
    },
  );
  if (!res.ok) {
    let message = "生成翻译 PDF 失败";
    try {
      const data = await res.json();
      message = data.message || message;
    } catch {}
    throw new Error(message);
  }
  return res.blob();
}

/**
 * 获取图片翻译后的 PNG Blob（用于页面内预览）
 */
export async function getTranslatedImageBlob(taskId, mode = "translated", signal) {
  const res = await fetch(
    `/api/translate/download-image/${taskId}?mode=${encodeURIComponent(mode)}`,
    {
      credentials: "same-origin", signal,
    },
  );
  if (!res.ok) {
    let message = "生成翻译图片失败";
    try {
      const data = await res.json();
      message = data.message || message;
    } catch {}
    throw new Error(message);
  }
  return res.blob();
}

export function downloadTranslatedImage(taskId, mode = "translated") {
  if (
    requestAndroidDownload({
      url: `/api/translate/download-image/${encodeURIComponent(taskId)}?mode=${encodeURIComponent(mode)}`,
      filename: `翻译图片-${taskId}-${mode}.png`,
      mimeType: "image/png",
    })
  )
    return;
  window.open(
    `/api/translate/download-image/${taskId}?mode=${encodeURIComponent(mode)}`,
  );
}

/**
 * 下载翻译后的 PDF（译文填回原位置）
 * @param {string} taskId
 */
export function downloadTranslatedPdf(taskId, mode = "translated") {
  if (
    requestAndroidDownload({
      url: `/api/translate/download-pdf/${encodeURIComponent(taskId)}?mode=${encodeURIComponent(mode)}`,
      filename: `翻译PDF-${taskId}-${mode}.pdf`,
      mimeType: "application/pdf",
    })
  )
    return;
  window.open(
    `/api/translate/download-pdf/${taskId}?mode=${encodeURIComponent(mode)}`,
  );
}

// ==================== PPT 生成 API ====================

export async function createPptGenerationTask({
  prompt,
  templateKey,
  outputFormat = "pptx",
  researchMode = "auto",
  visualMode = "best_effort",
  motionMode = "auto",
  imageGenerationMode = "off",
  pageCount = 0,
  imageGenerationCount = 0,
  fontFamily = "Microsoft YaHei",
  templateFile,
  sourceFile,
  paperFile,
  idempotencyKey,
  signal,
}) {
  const formData = new FormData();
  if (prompt?.trim()) formData.append("prompt", prompt.trim());
  if (templateKey) formData.append("templateKey", templateKey);
  if (outputFormat) formData.append("outputFormat", outputFormat);
  formData.append("researchMode", researchMode === "off" ? "off" : "auto");
  formData.append(
    "visualMode",
    visualMode === "strict" ? "strict" : "best_effort",
  );
  formData.append(
    "motionMode",
    outputFormat === "html" &&
      ["subtle", "expressive", "off"].includes(motionMode)
      ? motionMode
      : "auto",
  );
  formData.append(
    "imageGenerationMode",
    ["supplement", "prefer"].includes(imageGenerationMode) &&
      outputFormat === "pptx"
      ? imageGenerationMode
      : "off",
  );
  if (
    Number.isInteger(Number(pageCount)) &&
    Number(pageCount) >= 3 &&
    Number(pageCount) <= 30
  )
    formData.append("pageCount", String(pageCount));
  if (
    outputFormat === "pptx" &&
    Number.isInteger(Number(imageGenerationCount)) &&
    Number(imageGenerationCount) >= 1 &&
    Number(imageGenerationCount) <= 10
  )
    formData.append("imageGenerationCount", String(imageGenerationCount));
  if (fontFamily) formData.append("fontFamily", fontFamily);
  if (templateFile) formData.append("templateFile", templateFile);
  if (sourceFile || paperFile)
    formData.append("sourceFile", sourceFile || paperFile);

  const csrfToken = getCsrfToken();
  const res = await fetch(apiUrl("/ppt-generate/tasks"), {
    method: "POST", signal,
    credentials: /^https?:\/\//i.test(apiUrl("")) ? "include" : "same-origin",
    headers: {
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      ...(idempotencyKey ? { "X-Ppt-Idempotency-Key": idempotencyKey } : {}),
    },
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `HTTP error! status: ${res.status}`);
  }
  return data;
}

export function getPptTemplates(signal) {
  return requestWithOptions("/ppt-generate/templates", { signal, timeoutMs: 15000 });
}

export function getPptPreview(taskId, accessToken, options = {}) {
  return requestWithOptions(
    `/ppt-generate/preview/${encodeURIComponent(taskId)}`,
    {
      ...options,
      method: "GET",
      headers: pptTaskHeaders(accessToken),
      cache: "no-store",
    },
  );
}

export async function getPptHtmlPreview(taskId, accessToken, options = {}) {
  const res = await fetch(
    apiUrl(`/ppt-generate/preview-html/${encodeURIComponent(taskId)}`),
    {
      ...options,
      method: "GET",
      credentials: /^https?:\/\//i.test(apiUrl("")) ? "include" : "same-origin",
      headers: pptTaskHeaders(accessToken),
      cache: "no-store",
    },
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `HTML 预览加载失败（HTTP ${res.status}）`);
  }
  return URL.createObjectURL(await res.blob());
}

export async function getPptPreviewImage(
  taskId,
  fileName,
  accessToken,
  options = {},
) {
  const res = await fetch(
    apiUrl(
      `/ppt-generate/preview/${encodeURIComponent(taskId)}/images/${encodeURIComponent(fileName)}`,
    ),
    {
      ...options,
      method: "GET",
      credentials: /^https?:\/\//i.test(apiUrl("")) ? "include" : "same-origin",
      headers: pptTaskHeaders(accessToken),
      cache: "no-store",
    },
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `预览素材加载失败（HTTP ${res.status}）`);
  }
  return URL.createObjectURL(await res.blob());
}

function pptTaskHeaders(accessToken) {
  return accessToken ? { "X-Ppt-Task-Token": accessToken } : {};
}

export function getPptGenerationStatus(taskId, accessToken, signal) {
  return requestWithOptions(`/ppt-generate/status/${encodeURIComponent(taskId)}`, {
    method: "GET", signal, timeoutMs: 15000,
    headers: pptTaskHeaders(accessToken),
  });
}

export function cancelPptGenerationTask(taskId, signal) {
  return requestWithOptions(`/ppt-generate/tasks/${encodeURIComponent(taskId)}/cancel`, {
    method: "POST", body: "{}", signal, timeoutMs: 15000,
  });
}

export async function revisePptGenerationTask(
  taskId,
  accessToken,
  { prompt = "", idempotencyKey, signal } = {},
) {
  const csrfToken = getCsrfToken();
  const res = await fetch(
    apiUrl(`/ppt-generate/tasks/${encodeURIComponent(taskId)}/revise`),
    {
      method: "POST", signal,
      credentials: /^https?:\/\//i.test(apiUrl("")) ? "include" : "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { "X-Ppt-Task-Token": accessToken } : {}),
        ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
        ...(idempotencyKey ? { "X-Ppt-Idempotency-Key": idempotencyKey } : {}),
      },
      body: JSON.stringify({ prompt: prompt.trim() }),
    },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(data.message || `二次修改提交失败（HTTP ${res.status}）`);
  return data;
}

export function getRecentPptGenerations(accessTokens = [], signal) {
  return requestWithOptions("/ppt-generate/recent", {
    method: "GET", signal, timeoutMs: 15000,
    headers: accessTokens.length
      ? { "X-Ppt-Task-Tokens": accessTokens.join(",") }
      : {},
    cache: "no-store",
  });
}

export async function downloadGeneratedPpt(
  taskId,
  accessToken,
  outputFormat = "pptx",
  artifact = "pptx",
) {
  const csrfToken = getCsrfToken();
  const headers = {
    ...(accessToken ? { "X-Ppt-Task-Token": accessToken } : {}),
    ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
  };
  const query = artifact === "pptd" ? "?artifact=pptd" : "";
  const fallbackFilename =
    artifact === "pptd"
      ? `PPTD项目-${taskId}.zip`
      : `AI生成PPT-${taskId}.${String(outputFormat).toLowerCase() === "html" ? "html" : "pptx"}`;
  const fallbackMimeType =
    artifact === "pptd"
      ? "application/zip"
      : String(outputFormat).toLowerCase() === "html"
        ? "text/html"
        : "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  if (
    requestAndroidDownload({
      url: apiUrl(
        `/ppt-generate/download/${encodeURIComponent(taskId)}${query}`,
      ),
      filename: fallbackFilename,
      mimeType: fallbackMimeType,
    })
  )
    return;
  const res = await fetch(
    apiUrl(`/ppt-generate/download/${encodeURIComponent(taskId)}${query}`),
    {
      method: "GET",
      credentials: /^https?:\/\//i.test(apiUrl("")) ? "include" : "same-origin",
      headers,
    },
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `下载失败（HTTP ${res.status}）`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const filename = encoded ? decodeURIComponent(encoded) : fallbackFilename;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
