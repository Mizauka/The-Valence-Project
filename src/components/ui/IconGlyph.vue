<script setup lang="ts">
export type IconName =
  | 'curve'
  | 'clock'
  | 'flask'
  | 'calendar'
  | 'biotech'
  | 'sliders'
  | 'settings'
  | 'search'
  | 'plus'
  | 'pill'
  | 'edit'
  | 'trash'
  | 'play'
  | 'check'
  | 'close'
  | 'refresh'
  | 'reset'
  | 'download'
  | 'upload'
  | 'folder'
  | 'folder-open'
  | 'chevron-right'
  | 'chevron-down'
  | 'panel-left'
  | 'panel-right'
  | 'expand'
  | 'collapse'
  | 'arrow-left'
  | 'arrow-right'
  | 'sun'
  | 'moon'
  | 'bell'

withDefaults(
  defineProps<{
    name: IconName
    size?: number
  }>(),
  {
    size: 16,
  },
)
</script>

<template>
  <svg
    class="icon-glyph"
    :width="size"
    :height="size"
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- PK Curve -->
    <template v-if="name === 'curve'">
      <path d="M2 13.5H14" stroke="currentColor" stroke-width="1.35" />
      <path d="M2 13.5V2.5" stroke="currentColor" stroke-width="1.35" />
      <path d="M2.5 12C4.2 12 5.2 4 7.2 4C9.2 4 10.6 9.8 14 10.8" stroke="currentColor" stroke-width="1.5" />
      <circle cx="7.2" cy="4" r="1.4" fill="currentColor" />
    </template>

    <!-- Clock / Dose History -->
    <template v-else-if="name === 'clock'">
      <circle cx="8" cy="8" r="5.6" stroke="currentColor" stroke-width="1.4" />
      <path d="M8 4.6V8.2L10.6 9.8" stroke="currentColor" stroke-width="1.4" />
    </template>

    <!-- Flask / Drug Library -->
    <template v-else-if="name === 'flask'">
      <path d="M6 2H10M6.8 2V5.8L3 13.2H13L9.2 5.8V2" stroke="currentColor" stroke-width="1.35" />
      <line x1="4.8" y1="10.2" x2="11.2" y2="10.2" stroke="currentColor" stroke-width="1.25" />
    </template>

    <!-- Calendar / Medication Plan -->
    <template v-else-if="name === 'calendar'">
      <rect x="2" y="3.2" width="12" height="10.6" stroke="currentColor" stroke-width="1.35" />
      <line x1="2" y1="6.4" x2="14" y2="6.4" stroke="currentColor" stroke-width="1.35" />
      <line x1="5.2" y1="1.8" x2="5.2" y2="4.4" stroke="currentColor" stroke-width="1.4" />
      <line x1="10.8" y1="1.8" x2="10.8" y2="4.4" stroke="currentColor" stroke-width="1.4" />
      <rect x="4.8" y="8.6" width="2.2" height="2.2" fill="currentColor" />
      <rect x="9" y="8.6" width="2.2" height="2.2" fill="currentColor" />
    </template>

    <!-- Biotech / Lab Calibration -->
    <template v-else-if="name === 'biotech'">
      <circle cx="8" cy="4.2" r="2.2" stroke="currentColor" stroke-width="1.35" />
      <path d="M8 6.4V11.2" stroke="currentColor" stroke-width="1.35" />
      <path d="M4.2 13.5H11.8" stroke="currentColor" stroke-width="1.45" />
      <path d="M5.5 9.2H10.5" stroke="currentColor" stroke-width="1.35" />
    </template>

    <!-- Sliders / Inspector -->
    <template v-else-if="name === 'sliders'">
      <line x1="2" y1="4.5" x2="14" y2="4.5" stroke="currentColor" stroke-width="1.35" />
      <circle cx="6" cy="4.5" r="1.7" fill="var(--bg-surface)" stroke="currentColor" stroke-width="1.35" />
      <line x1="2" y1="11.5" x2="14" y2="11.5" stroke="currentColor" stroke-width="1.35" />
      <circle cx="10.2" cy="11.5" r="1.7" fill="var(--bg-surface)" stroke="currentColor" stroke-width="1.35" />
    </template>

    <!-- Settings -->
    <template v-else-if="name === 'settings'">
      <circle cx="8" cy="8" r="2.4" stroke="currentColor" stroke-width="1.4" />
      <circle cx="8" cy="8" r="5.1" stroke="currentColor" stroke-width="1.35" stroke-dasharray="2.4 1.6" />
    </template>

    <!-- Search -->
    <template v-else-if="name === 'search'">
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.5" />
      <line x1="10.4" y1="10.4" x2="14" y2="14" stroke="currentColor" stroke-width="1.6" />
    </template>

    <!-- Plus -->
    <template v-else-if="name === 'plus'">
      <line x1="8" y1="3" x2="8" y2="13" stroke="currentColor" stroke-width="1.6" />
      <line x1="3" y1="8" x2="13" y2="8" stroke="currentColor" stroke-width="1.6" />
    </template>

    <!-- Pill / Dose -->
    <template v-else-if="name === 'pill'">
      <rect x="2.2" y="5" width="11.6" height="6" rx="3" stroke="currentColor" stroke-width="1.35" />
      <line x1="8" y1="5" x2="8" y2="11" stroke="currentColor" stroke-width="1.35" />
    </template>

    <!-- Edit -->
    <template v-else-if="name === 'edit'">
      <path d="M2.5 13.5H5.5L13 6L10 3L2.5 10.5V13.5Z" stroke="currentColor" stroke-width="1.35" />
    </template>

    <!-- Trash -->
    <template v-else-if="name === 'trash'">
      <line x1="2.5" y1="4.2" x2="13.5" y2="4.2" stroke="currentColor" stroke-width="1.35" />
      <path d="M5.6 4.2V2.4H10.4V4.2" stroke="currentColor" stroke-width="1.35" />
      <path d="M4.2 4.2L4.8 13.5H11.2L11.8 4.2" stroke="currentColor" stroke-width="1.35" />
    </template>

    <!-- Play / Apply -->
    <template v-else-if="name === 'play'">
      <path d="M4.5 3L13 8L4.5 13V3Z" stroke="currentColor" stroke-width="1.35" fill="currentColor" fill-opacity="0.2" />
    </template>

    <!-- Check -->
    <template v-else-if="name === 'check'">
      <path d="M3 8.2L6.5 11.7L13 4.5" stroke="currentColor" stroke-width="1.6" />
    </template>

    <!-- Close -->
    <template v-else-if="name === 'close'">
      <line x1="4" y1="4" x2="12" y2="12" stroke="currentColor" stroke-width="1.5" />
      <line x1="12" y1="4" x2="4" y2="12" stroke="currentColor" stroke-width="1.5" />
    </template>

    <!-- Refresh / Reset -->
    <template v-else-if="name === 'refresh' || name === 'reset'">
      <path d="M12.5 8A4.5 4.5 0 1 1 11.2 4.8" stroke="currentColor" stroke-width="1.4" />
      <path d="M11.5 2V5.2H8.3" stroke="currentColor" stroke-width="1.4" />
    </template>

    <!-- Download -->
    <template v-else-if="name === 'download'">
      <line x1="8" y1="2.5" x2="8" y2="10.5" stroke="currentColor" stroke-width="1.45" />
      <path d="M4.8 7.5L8 10.7L11.2 7.5" stroke="currentColor" stroke-width="1.45" />
      <line x1="2.5" y1="13.5" x2="13.5" y2="13.5" stroke="currentColor" stroke-width="1.45" />
    </template>

    <!-- Upload -->
    <template v-else-if="name === 'upload'">
      <line x1="8" y1="10.5" x2="8" y2="2.5" stroke="currentColor" stroke-width="1.45" />
      <path d="M4.8 5.7L8 2.5L11.2 5.7" stroke="currentColor" stroke-width="1.45" />
      <line x1="2.5" y1="13.5" x2="13.5" y2="13.5" stroke="currentColor" stroke-width="1.45" />
    </template>

    <!-- Folder Closed -->
    <template v-else-if="name === 'folder'">
      <path d="M1.5 3H6.2L7.7 4.8H14.5V13H1.5V3Z" stroke="currentColor" stroke-width="1.35" />
    </template>

    <!-- Folder Open -->
    <template v-else-if="name === 'folder-open'">
      <path d="M1.5 3H6.2L7.7 4.8H13.5V7H3.2L1.5 13V3Z" stroke="currentColor" stroke-width="1.35" />
      <path d="M1.5 13L3.2 7H14.8L13.1 13H1.5Z" stroke="currentColor" stroke-width="1.35" />
    </template>

    <!-- Chevron Right -->
    <template v-else-if="name === 'chevron-right'">
      <path d="M6 3.5L10.5 8L6 12.5" stroke="currentColor" stroke-width="1.45" />
    </template>

    <!-- Chevron Down -->
    <template v-else-if="name === 'chevron-down'">
      <path d="M3.5 6L8 10.5L12.5 6" stroke="currentColor" stroke-width="1.45" />
    </template>

    <!-- Left Panel Toggle -->
    <template v-else-if="name === 'panel-left'">
      <rect x="1.5" y="2.5" width="13" height="11" stroke="currentColor" stroke-width="1.35" />
      <line x1="5.8" y1="2.5" x2="5.8" y2="13.5" stroke="currentColor" stroke-width="1.35" />
      <rect x="2.2" y="3.2" width="3" height="9.6" fill="currentColor" fill-opacity="0.4" />
    </template>

    <!-- Right Panel Toggle -->
    <template v-else-if="name === 'panel-right'">
      <rect x="1.5" y="2.5" width="13" height="11" stroke="currentColor" stroke-width="1.35" />
      <line x1="10.2" y1="2.5" x2="10.2" y2="13.5" stroke="currentColor" stroke-width="1.35" />
      <rect x="10.8" y="3.2" width="3" height="9.6" fill="currentColor" fill-opacity="0.4" />
    </template>

    <!-- Expand / Collapse -->
    <template v-else-if="name === 'expand'">
      <path d="M4 6L8 2.5L12 6" stroke="currentColor" stroke-width="1.4" />
      <path d="M4 10L8 13.5L12 10" stroke="currentColor" stroke-width="1.4" />
    </template>

    <template v-else-if="name === 'collapse'">
      <path d="M4 3L8 6.5L12 3" stroke="currentColor" stroke-width="1.4" />
      <path d="M4 13L8 9.5L12 13" stroke="currentColor" stroke-width="1.4" />
    </template>

    <!-- Arrows -->
    <template v-else-if="name === 'arrow-left'">
      <line x1="13" y1="8" x2="3.5" y2="8" stroke="currentColor" stroke-width="1.45" />
      <path d="M7.5 4L3.5 8L7.5 12" stroke="currentColor" stroke-width="1.45" />
    </template>

    <template v-else-if="name === 'arrow-right'">
      <line x1="3" y1="8" x2="12.5" y2="8" stroke="currentColor" stroke-width="1.45" />
      <path d="M8.5 4L12.5 8L8.5 12" stroke="currentColor" stroke-width="1.45" />
    </template>

    <!-- Sun / Moon -->
    <template v-else-if="name === 'sun'">
      <circle cx="8" cy="8" r="3" stroke="currentColor" stroke-width="1.45" />
      <line x1="8" y1="1.2" x2="8" y2="3" stroke="currentColor" stroke-width="1.45" />
      <line x1="8" y1="13" x2="8" y2="14.8" stroke="currentColor" stroke-width="1.45" />
      <line x1="1.2" y1="8" x2="3" y2="8" stroke="currentColor" stroke-width="1.45" />
      <line x1="13" y1="8" x2="14.8" y2="8" stroke="currentColor" stroke-width="1.45" />
    </template>

    <template v-else-if="name === 'moon'">
      <path
        d="M12.6 9.8A5.2 5.2 0 0 1 6.2 3.4A5.5 5.5 0 1 0 12.6 9.8Z"
        stroke="currentColor"
        stroke-width="1.45"
      />
    </template>

    <!-- Bell / Reminder Notification -->
    <template v-else-if="name === 'bell'">
      <path d="M4.2 10.5V7.2A3.8 3.8 0 0 1 11.8 7.2V10.5L13.2 12H2.8L4.2 10.5Z" stroke="currentColor" stroke-width="1.35" />
      <path d="M6.5 13.5A1.5 1.5 0 0 0 9.5 13.5" stroke="currentColor" stroke-width="1.35" />
    </template>
  </svg>
</template>

<style scoped>
.icon-glyph {
  display: inline-block;
  flex-shrink: 0;
  vertical-align: middle;
}
</style>
