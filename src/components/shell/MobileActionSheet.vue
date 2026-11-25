<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import IconGlyph from '../ui/IconGlyph.vue'
import CustomScrollArea from '../ui/CustomScrollArea.vue'
import DoseFormView from '../workspace/DoseFormView.vue'
import DoseEditView from '../workspace/DoseEditView.vue'
import LabFormView from '../workspace/LabFormView.vue'
import DrugDetailView from '../workspace/DrugDetailView.vue'
import PlanEditorView from '../workspace/PlanEditorView.vue'
import CustomDrugView from '../workspace/CustomDrugView.vue'
import { useWorkbench } from '../../composables/useWorkbench'

const { mobileSheet, closeMobileSheet } = useWorkbench()

const sheetRef = ref<HTMLElement | null>(null)
const isDragging = ref(false)
const dragOffsetY = ref(0)

let dragStartY = 0
let dragLastY = 0
let dragLastTime = 0
let dragVelocityY = 0

watch(mobileSheet, () => {
  isDragging.value = false
  dragOffsetY.value = 0
})

const sheetStyle = computed(() => {
  if (!isDragging.value || dragOffsetY.value <= 0) return {}
  return {
    transform: `translateY(${dragOffsetY.value}px)`,
    transition: 'none',
  }
})

function onHandlePointerDown(e: PointerEvent) {
  if (e.button !== 0) return
  isDragging.value = true
  dragStartY = e.clientY
  dragLastY = e.clientY
  dragLastTime = performance.now()
  dragVelocityY = 0
  dragOffsetY.value = 0

  window.addEventListener('pointermove', onHandlePointerMove, { passive: false })
  window.addEventListener('pointerup', onHandlePointerUp)
  window.addEventListener('pointercancel', onHandlePointerUp)
}

function onHandlePointerMove(e: PointerEvent) {
  if (!isDragging.value) return
  e.preventDefault()
  const dy = Math.max(0, e.clientY - dragStartY)
  const now = performance.now()
  const dt = Math.max(1, now - dragLastTime)
  dragVelocityY = (e.clientY - dragLastY) / dt
  dragLastY = e.clientY
  dragLastTime = now
  dragOffsetY.value = dy
}

function cleanupDrag() {
  window.removeEventListener('pointermove', onHandlePointerMove)
  window.removeEventListener('pointerup', onHandlePointerUp)
  window.removeEventListener('pointercancel', onHandlePointerUp)
}

function onHandlePointerUp() {
  if (!isDragging.value) return
  cleanupDrag()
  const sheetHeight = sheetRef.value?.offsetHeight || 420
  const shouldDismiss = dragVelocityY > 0.45 || dragOffsetY.value > Math.min(160, sheetHeight * 0.28)
  isDragging.value = false
  dragOffsetY.value = 0
  if (shouldDismiss) {
    closeMobileSheet()
  }
}

onBeforeUnmount(() => {
  cleanupDrag()
})
</script>

<template>
  <Transition name="sheet-backdrop">
    <div
      v-if="mobileSheet"
      class="mobile-sheet-backdrop shape-rect"
      @click="closeMobileSheet"
    />
  </Transition>

  <Transition name="sheet-up">
    <section
      v-if="mobileSheet"
      ref="sheetRef"
      class="mobile-action-sheet shape-rect"
      :class="{ dragging: isDragging }"
      :style="sheetStyle"
      role="dialog"
      aria-modal="true"
      :aria-label="mobileSheet.title"
    >
      <!-- Drag Handle + Flat Geometric Sheet Header -->
      <div
        class="sheet-head shape-rect"
        @pointerdown="onHandlePointerDown"
      >
        <div class="handle-row">
          <span class="sheet-handle shape-pill" :class="{ active: isDragging }" />
        </div>

        <div class="sheet-title-row">
          <div class="sheet-title-left">
            <span class="sheet-accent shape-rect" />
            <h2 class="sheet-title">{{ mobileSheet.title }}</h2>
          </div>

          <button
            type="button"
            class="sheet-close-btn"
            title="关闭"
            @pointerdown.stop
            @click="closeMobileSheet"
          >
            <IconGlyph name="close" :size="15" />
          </button>
        </div>
      </div>

      <!-- Scrollable Sheet Body -->
      <CustomScrollArea class="sheet-scroll">
        <div class="sheet-body">
          <DoseFormView v-if="mobileSheet.kind === 'add-dose'" in-sheet />
          <DoseEditView v-else-if="mobileSheet.kind === 'edit-dose'" in-sheet />
          <LabFormView v-else-if="mobileSheet.kind === 'edit-lab'" />
          <DrugDetailView
            v-else-if="mobileSheet.kind === 'drug-detail'"
            :drug-id="mobileSheet.drugId || ''"
          />
          <PlanEditorView v-else-if="mobileSheet.kind === 'plan-editor'" in-sheet />
          <CustomDrugView v-else in-sheet />
        </div>
      </CustomScrollArea>
    </section>
  </Transition>
</template>

<style scoped>
.mobile-sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background-color: rgba(24, 21, 18, 0.36);
}

.mobile-action-sheet {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 65;
  max-height: 88dvh;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-base);
  border-top: 2px solid var(--accent-primary);
  overflow: hidden;
  padding-bottom: env(safe-area-inset-bottom, 0px);
  transition: transform 0.34s var(--ease-nonlinear);
}

.sheet-head {
  flex-shrink: 0;
  background-color: var(--bg-surface);
  border-bottom: 1px solid var(--divider-hairline);
  padding: 8px 14px 10px 14px;
  touch-action: none;
  user-select: none;
  cursor: grab;
}

.mobile-action-sheet.dragging .sheet-head {
  cursor: grabbing;
}

.handle-row {
  display: flex;
  justify-content: center;
  margin-bottom: 8px;
}

.sheet-handle {
  width: 44px;
  height: 4px;
  background-color: var(--sash-handle);
  transition:
    width 0.24s var(--ease-nonlinear),
    background-color 0.2s var(--ease-nonlinear);
}

.sheet-handle.active {
  width: 72px;
  background-color: var(--accent-primary);
}

.sheet-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sheet-title-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.sheet-accent {
  width: 5px;
  height: 16px;
  background-color: var(--accent-primary);
  flex-shrink: 0;
}

.sheet-title {
  margin: 0;
  font-size: var(--ui-font-lg);
  font-weight: 800;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sheet-close-btn {
  width: 30px;
  height: 30px;
  border-radius: 0%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-chip);
  color: var(--text-secondary);
  flex-shrink: 0;
  transition:
    border-radius 0.28s var(--ease-nonlinear),
    background-color 0.2s var(--ease-nonlinear),
    color 0.2s var(--ease-nonlinear);
}

.sheet-close-btn:active {
  border-radius: 50%;
  background-color: var(--accent-primary);
  color: var(--accent-primary-ink);
}

.sheet-scroll {
  flex: 1;
  min-height: 0;
}

.sheet-body {
  padding: 14px 14px 24px 14px;
}

/* Transitions */
.sheet-backdrop-enter-active,
.sheet-backdrop-leave-active {
  transition: opacity 0.26s var(--ease-standard);
}

.sheet-backdrop-enter-from,
.sheet-backdrop-leave-to {
  opacity: 0;
}

.sheet-up-enter-active {
  transition: transform 0.34s var(--ease-nonlinear);
}

.sheet-up-leave-active {
  transition: transform 0.24s var(--ease-standard);
}

.sheet-up-enter-from,
.sheet-up-leave-to {
  transform: translateY(100%);
}
</style>
