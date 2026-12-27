<template>
  <n-icon :size="size" aria-hidden="true"><component :is="icons[name]" /></n-icon>
</template>

<script setup>
import { NIcon } from 'naive-ui'
import {
  AddOutline, AlertCircleOutline, AlbumsOutline, ArrowDownOutline, ArrowUpOutline,
  Bookmark, BookmarkOutline, CheckmarkOutline, ChevronDownOutline, ChevronForwardOutline,
  ChevronUpOutline, CloseOutline, CloudUploadOutline, CompassOutline, ContractOutline,
  ExpandOutline, FilmOutline, FolderOpenOutline, GlobeOutline, ImageOutline, LibraryOutline,
  LinkOutline, ListOutline, LockClosedOutline, MusicalNotesOutline, OpenOutline, Pause,
  PencilOutline, Play, PlaySkipBack, PlaySkipForward, RefreshOutline, RepeatOutline, SearchOutline,
  TimeOutline, TrashOutline, VolumeHighOutline, VolumeMuteOutline
} from '@vicons/ionicons5'

defineProps({ name: { type: String, required: true }, size: { type: Number, default: 18 } })
const icons = {
  add: AddOutline, alert: AlertCircleOutline, albums: AlbumsOutline, down: ArrowDownOutline,
  up: ArrowUpOutline, saved: Bookmark, bookmark: BookmarkOutline, check: CheckmarkOutline,
  collapse: ChevronUpOutline, more: ChevronDownOutline, forward: ChevronForwardOutline,
  close: CloseOutline, upload: CloudUploadOutline, explore: CompassOutline, exit: ContractOutline,
  fullscreen: ExpandOutline, film: FilmOutline, folder: FolderOpenOutline, globe: GlobeOutline,
  image: ImageOutline, library: LibraryOutline, link: LinkOutline, list: ListOutline,
  lock: LockClosedOutline, audio: MusicalNotesOutline, external: OpenOutline, pause: Pause,
  edit: PencilOutline, play: Play, next: PlaySkipForward, previous: PlaySkipBack,
  refresh: RefreshOutline, loop: RepeatOutline, search: SearchOutline, time: TimeOutline, trash: TrashOutline,
  volume: VolumeHighOutline, muted: VolumeMuteOutline
}
</script>
