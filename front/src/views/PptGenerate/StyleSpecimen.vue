<template>
  <div class="specimen" :style="swatch">
    <template v-if="html">
      <button v-if="failed && !thumb" class="retry" @click="failed = false" type="button">样张加载失败，点此重试</button>
      <span v-else-if="failed">样张不可用</span>
      <img v-else :src="url" :alt="thumb ? '' : item.name + '样张第 ' + (index + 1) + ' 页'" :loading="thumb ? 'lazy' : 'eager'" @error="failed = true" />
    </template>
    <svg v-else viewBox="0 0 800 450" :role="thumb ? undefined : 'img'" :aria-hidden="thumb"
      :aria-label="thumb ? undefined : title + '，' + specimenLabels[index] + '风格示意'">
      <rect width="800" height="450" fill="var(--paper)" />
      <g class="legend" fill="var(--secondary)">
        <rect x="46" y="36" width="18" height="18" rx="4" />
        <text x="76" y="51">{{ item.family || '演示' }} · {{ specimenLabels[index] }}</text>
        <text text-anchor="end" x="754" y="51">0{{ index + 1 }} / 05</text>
      </g>
      <g v-if="index % 2 === 0">
        <g v-if="item.family === '创意'" transform="translate(595 237) rotate(-12)">
          <rect x="-125" y="-133" width="232" height="263" fill="var(--accent)" rx="8" />
          <circle cx="75" cy="54" r="94" fill="var(--highlight)"/>
          <path d="M-170 -50 L-48 -97 0 33 -127 65Z" fill="var(--paper)" opacity=".86" />
        </g>
        <g v-else-if="item.family === '学术'" transform="translate(480 115)">
          <path v-for="i in 5" :key="i" :transform="'translate(' + i * 10 + ' ' + i * 8 + ')'"
            d="M0 0H197L227 30V224H0Z" fill="var(--paper)" stroke="var(--accent)" stroke-width="4" />
          <path d="M75 80H227M75 102H227M75 124H182" stroke="var(--highlight)" stroke-width="7"/>
          <path d="M72 207H250" stroke="var(--accent)" stroke-width="40" />
        </g>
        <g v-else-if="item.family === '商务' || item.family === '分析'">
          <rect v-for="n in 6" :key="n" :x="405 + n*49" :y="357-n*37" width="37" :height="n*37"
            :fill="n===6 ? 'var(--highlight)' : 'var(--accent)'" :opacity=".36+n*.1" />
          <path d="M444 241L500 203L562 210L697 104M648 101H701V151" stroke="var(--ink)" stroke-width="6" fill="none"/>
        </g>
        <g v-else fill="none" transform="translate(606 235) rotate(-26)">
          <ellipse v-for="i in 20" :key="i" :rx="i*6 + 13" :ry="167 - i*1.1" :transform="'rotate(' + i*9 + ')'" stroke-width="2.2"
             :stroke="i % 5 === 0 ? 'var(--highlight)' : 'var(--accent)'" />
          <circle r="30" fill="var(--highlight)" />
        </g>
        <g fill="var(--ink)">
          <text x="46" y="220" font-size="61" font-weight="700">{{ index === 0 ? title : index === 2 ? '01  核心观点' : '谢谢观看' }}</text>
          <text x="48" y="272" font-size="22">{{ index === 0 ? item.name : title }}</text>
          <rect x="48" y="321" width="94" height="8" fill="var(--accent)" />
        </g>
      </g>
      <g v-else-if="index === 1">
        <text x="46" y="205" font-size="54" font-weight="650" fill="var(--ink)">内容提要</text>
        <g v-for="(section, i) in ['背景与问题','方法与思路','发现与讨论','下一步行动']" :key="section" :transform="'translate(365 ' + (133+i*67) + ')'">
          <text fill="var(--secondary)" font-size="24">0{{ i+1 }}</text>
          <text x="80" fill="var(--ink)" font-size="29">{{ section }}</text>
          <path d="M0 21H380" stroke="var(--ink)" opacity=".23"/>
        </g>
      </g>
      <g v-else fill="var(--ink)">
        <text x="46" y="141" font-size="42" font-weight="650">用一句话说明主要发现</text>
        <g v-for="(label,i) in ['现象','依据','结论']" :key="label" :transform="'translate(' + (48+i*239) + ' 208)'">
          <rect width="220" height="164" rx="8" fill="var(--ink)" opacity=".055" />
          <rect width="220" height="7" rx="3" :fill="i === 2 ? 'var(--highlight)' : 'var(--accent)'" />
          <text x="19" y="62" font-weight="650" font-size="28">{{ label }}</text>
          <path d="M20 97H196M20 119H171" stroke="var(--ink)" opacity=".25" stroke-width="8"/>
        </g>
      </g>
    </svg>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { specimenLabels, specimenInk } from './styleLibrary.js'

const props = defineProps({
  item: { type: Object, required: true },
  index: { type: Number, default: 0 },
  thumb: Boolean
})
const failed = ref(false)
const html = computed(() => props.item.category === 'html')
const url = computed(() => '/html-template-previews/' + encodeURIComponent(props.item.key) + '/slide-' + (props.index + 1) + '.png')
watch(url, () => { failed.value = false })
const title = computed(() => props.item.displayName || '主题标题')
const swatch = computed(() => {
  const { background, ink, accent, highlight, secondary } = specimenInk(props.item, props.index)
  return { '--paper': background, '--ink': ink, '--accent': accent, '--highlight': highlight, '--secondary': secondary }
})
</script>
<style scoped>
.specimen { display: grid; width: 100%; aspect-ratio: 16/9; align-items: center; overflow: clip; border-radius: inherit; background: var(--desk-soft); }
.specimen :is(svg,img) { width: 100%; height: 100%; display: block; object-fit: contain; }
text { font-family: 'PingFang SC','Microsoft YaHei',sans-serif; }
.legend { font-weight: 550; font-size: 19px; letter-spacing: 1px; }
.retry, span { background: transparent; border: none; color: var(--desk-accent); text-align: center; font-size: 13px; }
.retry { cursor: pointer; min-height: 44px; }
</style>
