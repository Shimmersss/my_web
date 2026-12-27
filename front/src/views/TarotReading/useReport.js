import { onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { deleteMatchmakingReport, getMatchmakingReport, readingError, readingSession } from "@/api/tarotReading";
import { useAuthStore } from "@/stores/auth";
import { trialDeleteWarning } from "@/utils/matchmakingTrial";
import { TAROT_READING_VERSION } from "@/utils/tarotReading";

// Both report renderers must clear private state when the route or viewing account changes.
export function useReport({ legacy = false } = {}) {
  const route = useRoute();
  const router = useRouter();
  const auth = useAuthStore();
  const loading = ref(true), error = ref(""), report = ref(null);
  const deleting = ref(false), retryable = ref(false);
  let request;

  function active(current) {
    return current === request && !current.signal.aborted &&
      current.owner === auth.user?.id && current.id === route.params.reportId;
  }

  async function loadReport() {
    request?.abort();
    const current = { ...readingSession(auth.user?.id), id: route.params.reportId };
    request = current;
    retryable.value = deleting.value = false;
    report.value = null;
    error.value = "";
    loading.value = true;
    if (!current.id || !auth.isLoggedIn) {
      loading.value = false;
      error.value = auth.isLoggedIn ? "没有找到这份报告" : "请登录后再查看报告";
      return;
    }
    try {
      const response = await getMatchmakingReport(current.id, current.options());
      if (!active(current)) return;
      if (!response.data) throw new Error("报告内容为空");
      const oldFormat = response.data.reportVersion !== TAROT_READING_VERSION;
      if (oldFormat !== legacy) {
        const path = oldFormat ? "legacy" : "report";
        await router.replace('/tarot-reading/' + path + '/' + encodeURIComponent(current.id));
        return;
      }
      report.value = response.data;
    } catch (e) {
      if (!active(current)) return;
      error.value = readingError(e, "报告暂时无法读取，请检查网络后重试。");
      retryable.value = ![401, 403, 404, 410].includes(e.status);
    } finally {
      if (active(current)) loading.value = false;
    }
  }

  async function deleteReport() {
    const current = request;
    if (!report.value?.viewerCanDelete || deleting.value || !active(current)) return;
    if (!window.confirm(trialDeleteWarning(auth.isMatchmakingTrial)) || !active(current)) return;
    deleting.value = true;
    try {
      await deleteMatchmakingReport(current.id, current.options());
      if (active(current)) await router.push("/tarot-reading");
    } catch (e) {
      if (active(current)) error.value = readingError(e, "未能确认删除结果，请返回占卜记录核对。");
    } finally {
      if (active(current)) deleting.value = false;
    }
  }

  watch([() => route.params.reportId, () => auth.user?.id], loadReport, { immediate: true });
  onBeforeUnmount(() => request?.abort());
  return { report, error, loading, deleting, retryable, loadReport, deleteReport };
}
