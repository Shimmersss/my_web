<template>
  <div ref="root" class="depth-layers" :class="{ ready, reversed, still: reducedMotion, paused: !inView }"
    :style="geometry" :data-depth="ready ? variantId : undefined" :data-quality="original ? 'original' : 'webp'" aria-hidden="true">
    <template v-if="images">
      <img class="plane distance" :src="images.background" alt="" decoding="async">
      <div class="plane subject">
        <img :src="images.subject" alt="" decoding="async">
        <span class="engraving" :style="{ '--alpha': `url('${images.subject}')` }">
          <img :src="images.lineart" alt="" decoding="async">
        </span>
      </div>
      <img class="plane accents" :src="images.effects" alt="" decoding="async">
      <!-- The print layer carries the original gilded frame, including its corner ornaments. -->
      <img class="print" :src="images.text" alt="" decoding="async">
    </template>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useMoonMotion } from "@/composables/useMoonMotion";
import { openPlanes } from "./planes";

const props = defineProps({
  variantId: { type: String, required: true },
  original: Boolean,
  automatic: Boolean,
  reversed: Boolean,
});
const emit = defineEmits(["ready", "error"]);
const { reducedMotion } = useMoonMotion();
const root = ref(null), ready = ref(false), inView = ref(false);
const images = shallowRef(null), geometry = shallowRef(null);
let current, observer, timer, retire;
let intersecting = false, failed = false;

function release() {
  clearTimeout(timer);
  clearTimeout(retire);
  current?.dispose();
  current = null;
  ready.value = false;
  images.value = geometry.value = null;
}

async function prepare() {
  const selection = openPlanes(props.variantId, props.original);
  current = selection;
  try {
    const result = await selection.load();
    if (current !== selection) return;
    geometry.value = result.geometry;
    images.value = result.images;
    await nextTick();
    if (current !== selection) return;
    const planes = Array.from(root.value.querySelectorAll("img"));
    await Promise.all(planes.map(image => image.decode()));
    if (current !== selection) return;
    if (planes.length !== 5 || planes.some(img => {
      const width = props.original || img.src === images.value.lineart ? 1024 : 864;
      return img.naturalWidth !== width || img.naturalHeight !== width * 1.5;
    })) {
      throw new Error("原画图层尺寸不匹配");
    }
    ready.value = true;
    emit("ready", props.variantId);
  } catch {
    if (current !== selection) return;
    failed = true;
    release();
    emit("error", props.variantId);
  }
}

function updateVisibility() {
  if (!observer) return;
  clearTimeout(retire);
  inView.value = intersecting && !document.hidden;
  // Keep a quick scroll reversible, but release the five decoded planes and
  // their object URLs when the automatic feature has been out of view for a while.
  if (ready.value && props.automatic && !inView.value) retire = setTimeout(release, 20000);
  if (ready.value || failed) return;
  if (!inView.value) release();
  else if (!current) {
    // A quick slide through the collection should not start a multi-megabyte download.
    clearTimeout(timer);
    timer = setTimeout(prepare, props.automatic ? 550 : 140);
  }
}

watch(() => props.variantId, () => {
  release();
  failed = false;
  updateVisibility();
});
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting;
    updateVisibility();
  });
  observer.observe(root.value);
  document.addEventListener("visibilitychange", updateVisibility);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
  document.removeEventListener("visibilitychange", updateVisibility);
  release();
});
</script>

<style scoped>
.depth-layers {
  --light-x: var(--pointer-x,50%);
  --light-y: var(--pointer-y,50%);
  position: absolute;
  inset: 0;
  z-index: 0;
  isolation: isolate;
  overflow: hidden;
  contain: layout paint;
  pointer-events: none;
  user-select: none;
  opacity: 0;
}
.depth-layers.ready { opacity: 1; transition: opacity .46s ease; }
.depth-layers.reversed {
  --light-x: calc(100% - var(--pointer-x,50%));
  --light-y: calc(100% - var(--pointer-y,50%));
  transform: rotate(180deg);
}
.depth-layers :is(.plane,.engraving,img) {
  position: absolute; inset: 0; display: block; width: 100%; height: 100%; max-width: none;
}
.depth-layers img { object-fit: fill; }
/* Overscan and clamped displacement keep the distant sky underneath the entire aperture. */
.plane {
  --x: clamp(-1.22%, calc(var(--art-offset-x,0px) * var(--gain)), 1.22%);
  --y: clamp(-.89%, calc(var(--art-offset-y,0px) * var(--gain)), .89%);
  transform: translate3d(var(--x),var(--y),0) scale(var(--zoom));
  transition: transform .25s cubic-bezier(.22,.72,.28,1);
  animation: breathe var(--period) ease-in-out infinite alternate both;
}
.distance { --gain: var(--far); --zoom: 1.042; --period: 8.9s; }
.subject { --gain: var(--near); --zoom: var(--subject-size); --period: 8.9s; }
.accents { --gain: var(--fleck); --zoom: 1.046; --period: 6.3s; }
@keyframes breathe {
  from { translate: calc(.19% * var(--gain)) calc(-.09% * var(--gain)); }
  to { translate: calc(-.19% * var(--gain)) calc(.16% * var(--gain)); }
}
/* Match the ink to the alpha of the character. A narrow moving reflection only
   catches the actual strokes, leaving the parent's foil and particles intact. */
.engraving {
  mask: var(--alpha) center / 100% 100% no-repeat;
  mix-blend-mode: screen;
  opacity: .18;
}
.engraving img {
  filter: invert(1);
  mask-image: radial-gradient(ellipse 35% 28% at var(--light-x) var(--light-y), #fff, transparent 92%);
}
.paused .plane { animation-play-state: paused; }
.depth-layers.still { transition: none; }
.still .plane { transform: scale(var(--zoom)); animation: none; transition: none; }
.still .engraving { opacity: 0; }
</style>
