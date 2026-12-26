<template>
  <svg class="paper-flight" viewBox="0 0 236 122" fill="none" aria-hidden="true"
    stroke-linecap="round" stroke-linejoin="round" stroke-width="2">
    <ellipse cx="120" cy="112" rx="74" ry="5" fill="currentColor" opacity=".08"/>
    <path class="flight-path" d="M18 83c-18-23 18-31 16-12-3 18-40-9 7-19 70-15 111 35 141-17"
      stroke="currentColor" opacity=".55" stroke-width="1.5" stroke-dasharray="4 6"/>
    <g class="document">
      <g transform="rotate(-12 94 68)" stroke="#305363">
        <rect x="57" y="20" width="67" height="84" rx="7" fill="#96c1c7"/>
        <path d="M61 92V23q0-7 7-7h40l20 20v56q0 7-7 7H68q-7 0-7-7Z" fill="#f6fdff"/>
        <path d="M108 16v13q0 7 7 7h13" fill="#c7e6ed"/>
        <path d="m78 59 10-26 10 26m-16-9h13" stroke-width="3.5"/>
        <path d="M76 70h36M76 79h36M76 88h16" opacity=".45" stroke-width="2.6"/>
      </g>
    </g>
    <g class="translated">
      <g transform="rotate(9 144 75)" stroke="#224958">
        <rect x="112" y="44" width="64" height="65" rx="8" fill="#2d6374"/>
        <rect x="112" y="39" width="64" height="65" rx="8" fill="#488da4"/>
        <path d="M124 61h40M141 51l4 7m10 5q-5 19-29 28m7-24q8 16 30 24" stroke="#fff9e9" stroke-width="4"/>
      </g>
    </g>
    <g class="plane">
      <path d="M158 22 210 7l-20 38-12-13-10 4-2-10Z" fill="#fff2d6" stroke="#99402d"/>
      <path d="m168 36 2-11 40-18-32 25Z" fill="#e68054" stroke="#99402d"/>
    </g>
    <path class="spark" d="M38 15q1 10 9 11-8 1-9 11-1-10-9-11 8-1 9-11Zm156 62q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8Z"
      fill="#e6a347" stroke="#a4612c" stroke-width="1.3"/>
  </svg>
</template>

<style scoped>
.paper-flight { width: min(210px, 76%); margin-bottom: 12px; color: var(--station-teal); }
.document, .translated, .plane { transition: transform .5s var(--desk-ease); transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: no-preference) {
  .drop-zone:is(:hover, :focus-visible, .dragging) .document { transform: translate(-9px, -5px) rotate(-6deg); }
  .drop-zone:is(:hover, :focus-visible, .dragging) .translated { transform: translate(6px, -1px) rotate(4deg); }
  .drop-zone:is(:hover, :focus-visible, .dragging) .plane { transform: translate(12px,-7px) rotate(-9deg); }
  .drop-zone:is(:hover, :focus-visible, .dragging) .flight-path { animation: fly .65s linear 2; }
  .spark { animation: shine 2s ease-in-out 2; }
}
@keyframes shine { 50% { opacity: .2; } }
@keyframes fly { to { stroke-dashoffset: -30; } }
</style>
