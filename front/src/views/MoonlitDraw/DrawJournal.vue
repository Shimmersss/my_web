<template>
  <dialog ref="panel" class="journal" aria-labelledby="records-title" @cancel.prevent="$emit('close')">
    <header>
      <div><h2 id="records-title">遇见的牌</h2><p>最近 50 张，含今日牌</p></div>
      <button type="button" autofocus class="moon-round" aria-label="关闭记录" @click="$emit('close')"><MoonGlyph name="exit"/></button>
    </header>
    <p v-if="loading" role="status">正在读取记录…</p>
    <p v-else-if="error" class="moon-issue" role="alert">{{ error }} <button @click="$emit('refresh')">重试</button></p>
    <p v-else-if="!items.length">还没有获得主题卡。</p>
    <ol v-else>
      <li v-for="item in items" :key="item.drawId">
        <RouterLink :to="{ path:'/moonlit-collection', query:{ card:item.card.id } }">
          <span class="moon-cover"><img :src="item.card.image" loading="lazy" alt="" /></span>
          <span>
            <strong>{{ moonlitCardGroups[item.card.sourceId].name }} · {{ shortTitle(item.card) }}</strong>
            <time :datetime="new Date(item.at).toISOString()">{{ date.format(new Date(item.at)) }} · {{ item.method === 'daily' ? '今日牌' : '积分抽取' }}</time>
          </span>
          <small>{{ item.resultType === 'first' ? '初遇' : '第 ' + item.count + ' 张' }}</small>
          <MoonGlyph name="next" />
        </RouterLink>
      </li>
    </ol>
  </dialog>
</template>
<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { moonlitCardGroups, shortTitle } from '@/data/moonlitDeck'
import MoonGlyph from '@/components/moon/MoonGlyph.vue'
defineProps({ items:{type:Array,required:true}, loading:Boolean, error:String })
defineEmits(['close','refresh'])
const date = new Intl.DateTimeFormat('zh-CN', {
  timeZone:'Asia/Shanghai', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false
})
const panel = ref(null)
onMounted(() => panel.value.showModal())
onBeforeUnmount(() => panel.value.close())
</script>
<style scoped>
.journal { width:490px; max-height:75dvh; padding:0 24px 18px; text-align:left; }
.journal header, .journal a { display:flex; align-items:center; justify-content:space-between; gap:14px; }
header { position:sticky; top:0; z-index:1; background:#071926; padding:24px 0 16px; }
h2 { font-size:24px; }
p { color:var(--cool); font-size:13px; margin-top:5px; }
ol { list-style:none; padding:0; margin:0; }
li { border-top:1px solid #f2c78321; }
a { padding:12px 0; }
a:hover { color:var(--honey); }
.moon-cover { width:44px; flex:none; border-radius:5px; }
a span:nth-child(2) { flex:1; min-width:0; }
strong { font:500 16px/1.6 var(--type); }
time { display:block; color:var(--cool); font-size:12px; }
small { font-size:13px; color:var(--honey); }
.journal a svg { width:14px; }
@media(max-width:480px) {
  .journal { padding-inline:14px; }
  .journal a { gap:10px; }
  .journal a svg { display:none; }
  strong { font-size:14px; }
  .moon-cover { width:36px; }
}
</style>
