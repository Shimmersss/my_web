<template>
  <div class="tarot-page">
    <CelestialBackdrop />
    <div class="tarot-shell">
      <section v-if="!report" class="report-state">
        <AstrolabeSigil />
        <h1>占卜报告</h1>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-else-if="loading" role="status">正在展开占卜报告…</p>
        <button v-if="retryable" class="tarot-button primary" type="button" @click="loadReport">重新读取报告</button>
        <router-link class="tarot-button quiet" to="/tarot-reading">返回月下占卜</router-link>
      </section>
      <p v-else-if="error" class="tarot-notice error" role="alert">{{ error }}</p>
      <TarotReadingReport v-if="report" :key="report.id" :report="report" :deleting="deleting" @delete="deleteReport" />
    </div>
  </div>
</template>

<script setup>
import { useReport } from "./useReport";
import AstrolabeSigil from "@/components/tarot/AstrolabeSigil.vue";
import CelestialBackdrop from "@/components/tarot/CelestialBackdrop.vue";
import TarotReadingReport from "./TarotReadingReport.vue";
import "@/styles/tarot-reading.scss";

const { loading, error, report, deleting, retryable, loadReport, deleteReport } = useReport();
</script>

<style scoped>
.report-state { min-height: 62svh; display: grid; justify-items: center; align-content: center; gap: 14px; text-align: center; }
.report-state .astrolabe { width: min(164px,54%); margin-bottom: 12px; }
.report-state h1 { margin: 0; font: 500 clamp(26px,4vw,36px)/1.4 var(--tarot-type); letter-spacing: .12em; }
.report-state p { margin: 0 0 12px; color: #d3e1f6; text-shadow: 0 1px 6px #041125; }
</style>
