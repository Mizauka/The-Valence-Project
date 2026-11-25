<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import IconGlyph, { type IconName } from '../ui/IconGlyph.vue'
import { useWorkbench, type MobileTab } from '../../composables/useWorkbench'

interface DockItem {
  id: MobileTab
  label: string
  icon: IconName
}

const dockItems: DockItem[] = [
  { id: 'curve', label: '曲线', icon: 'curve' },
  { id: 'records', label: '记录', icon: 'clock' },
  { id: 'calibration', label: '校准', icon: 'biotech' },
]

const { mobileTab, setMobileTab } = useWorkbench()

const trackRef = ref<HTMLElement | null>(null)
const itemRefs = ref<(HTMLButtonElement | null)[]>([])
const indX = ref(0)
const indW = ref(0)
const ready = ref(false)
const animated = ref(false)

let resizeObserver: ResizeObserver | null = null

function measure(enableAnim: boolean) {
  const idx = dockItems.findIndex(item => item.id === mobileTab.value)
  const btn = itemRefs.value[idx]
  if (!btn) return
  if (enableAnim && ready.value) animated.value = true
  indX.value = btn.offsetLeft
  indW.value = btn.offsetWidth
  if (!ready.value) ready.value = true
}

function setItemRef(el: unknown, idx: number) {
  itemRefs.value[idx] = el as HTMLButtonElement | null
}

watch(mobileTab, async () => {
  await nextTick()
  measure(true)
})

onMounted(() => {
  nextTick(() => {
    measure(false)
    requestAnimationFrame(() => measure(false))
  })
  if (typeof ResizeObserver !== 'undefined' && trackRef.value) {
    resizeObserver = new ResizeObserver(() => measure(false))
    resizeObserver.observe(trackRef.value)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
})
</script>

<template>
  <nav class="floating-tab-dock" aria-label="移动端主导航">
    <div ref="trackRef" class="tab-dock-capsule shape-pill">
      <!-- Sliding Pure Pill Active Indicator -->
      <span
        v-show="ready && indW > 0"
        class="dock-indicator shape-pill"
        :class="{ animated }"
        :style="{
          width: `${indW}px`,
          transform: `translateX(${indX}px)`,
        }"
        aria-hidden="true"
      />

      <button
        v-for="(item, idx) in dockItems"
        :key="item.id"
        :ref="(el) => setItemRef(el, idx)"
        type="button"
        class="dock-tab shape-pill"
        :class="{ active: mobileTab === item.id }"
        :aria-current="mobileTab === item.id ? 'page' : undefined"
        @click="setMobileTab(item.id)"
      >
        <IconGlyph :name="item.icon" :size="16" />
        <span class="dock-label">{{ item.label }}</span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
/* Floating centered capsule with strictly constant width (never stretches full-width) */
.floating-tab-dock {
  position: absolute;
  left: 50%;
  bottom: calc(14px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  z-index: 30;
  width: 246px;
  max-width: calc(100vw - 24px);
  user-select: none;
  pointer-events: auto;
}

.tab-dock-capsule {
  position: relative;
  width: 100%;
  height: 52px;
  padding: 4px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  align-items: stretch;
  background-color: var(--bg-activity);
  border: 1px solid var(--divider-strong);
}

.dock-indicator {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 0;
  background-color: var(--accent-primary);
  pointer-events: none;
  z-index: 1;
}

.dock-indicator.animated {
  transition:
    transform 0.36s var(--ease-nonlinear),
    width 0.36s var(--ease-nonlinear);
}

.dock-tab {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  color: var(--text-secondary);
  transition: color 0.24s var(--ease-nonlinear);
}

.dock-tab:focus-visible {
  outline: none;
}

.dock-tab.active {
  color: var(--accent-primary-ink);
}

.dock-label {
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
}
</style>
