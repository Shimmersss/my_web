<template>
  <n-icon aria-hidden="true" :size="size"><component :is="symbols[name] || AppsOutline" /></n-icon>
</template>
<script setup>
import { NIcon } from 'naive-ui'
import {
  AppsOutline, BookOutline, LanguageOutline, EaselOutline, ColorPaletteOutline, TrainOutline,
  CutOutline, LayersOutline, AlbumsOutline, MoonOutline, ChatbubblesOutline, LogoGithub,
  FilmOutline, SettingsOutline, DownloadOutline, FileTrayFullOutline
} from '@vicons/ionicons5'
defineProps({ name: String, size: { type: Number, default: 20 } })
const symbols = {
  Publications: BookOutline, Translate: LanguageOutline, Contact: EaselOutline, ImageGenerate: ColorPaletteOutline,
  Media: FilmOutline, Excerpt: CutOutline, Focus: TrainOutline, Matchmaking: MoonOutline, MoonlitCollection: AlbumsOutline,
  MoonlitDraw: LayersOutline, News: LogoGithub, Guestbook: ChatbubblesOutline,
  Admin: SettingsOutline, DownloadApp: DownloadOutline, Tasks: FileTrayFullOutline
}
</script>
