<script setup lang="ts">
import IconGlyph from '../ui/IconGlyph.vue'
import { useWorkbench } from '../../composables/useWorkbench'

const {
  isMobile,
  activitySection,
  leftShown,
  mobileDrawerSection,
  setActivitySection,
  setMobileDrawerSection,
} = useWorkbench()
</script>

<template>
  <nav class="activity-bar shape-rect" :class="{ mobile: isMobile }" aria-label="工作台活动栏">
    <!-- Mobile Push-Drawer Mode: Matches CatsOnPlains far-left rail (Library top, Settings bottom) -->
    <template v-if="isMobile">
      <div class="activity-group">
        <button
          type="button"
          class="activity-btn"
          :class="{ active: mobileDrawerSection === 'library' }"
          title="物质参数库"
          @click="setMobileDrawerSection('library')"
        >
          <IconGlyph name="flask" :size="18" />
        </button>
      </div>

      <div class="activity-group bottom">
        <button
          type="button"
          class="activity-btn"
          :class="{ active: mobileDrawerSection === 'settings' }"
          title="外观与数据设置"
          @click="setMobileDrawerSection('settings')"
        >
          <IconGlyph name="settings" :size="18" />
        </button>
      </div>
    </template>

    <!-- Desktop & Dual-Pane Workbench Mode -->
    <template v-else>
      <div class="activity-group">
        <button
          type="button"
          class="activity-btn"
          :class="{ active: leftShown && activitySection === 'history' }"
          title="用药记录"
          @click="setActivitySection('history')"
        >
          <IconGlyph name="clock" :size="18" />
        </button>

        <button
          type="button"
          class="activity-btn"
          :class="{ active: leftShown && activitySection === 'library' }"
          title="物质参数库"
          @click="setActivitySection('library')"
        >
          <IconGlyph name="flask" :size="18" />
        </button>

        <button
          type="button"
          class="activity-btn"
          :class="{ active: leftShown && activitySection === 'plans' }"
          title="周期用药方案"
          @click="setActivitySection('plans')"
        >
          <IconGlyph name="calendar" :size="18" />
        </button>
      </div>

      <div class="activity-group bottom">
        <button
          type="button"
          class="activity-btn"
          :class="{ active: leftShown && activitySection === 'settings' }"
          title="外观与数据设置"
          @click="setActivitySection('settings')"
        >
          <IconGlyph name="settings" :size="18" />
        </button>
      </div>
    </template>
  </nav>
</template>

<style scoped>
.activity-bar {
  width: 50px;
  min-width: 50px;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 8px 0;
  background-color: var(--bg-activity);
  user-select: none;
  flex-shrink: 0;
}

.activity-bar.mobile {
  padding: 8px 0 calc(12px + env(safe-area-inset-bottom, 0px)) 0;
}

.activity-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

/* M3 Expressive Morph: Pure square when idle -> Pure circle when active */
.activity-btn {
  width: 36px;
  height: 36px;
  border-radius: 0%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  background-color: transparent;
  transition:
    border-radius 0.32s var(--ease-nonlinear),
    background-color 0.22s var(--ease-nonlinear),
    color 0.22s var(--ease-nonlinear);
}

@media (hover: hover) and (pointer: fine) {
  .activity-btn:hover {
    color: var(--text-primary);
    background-color: var(--bg-hover);
  }
}

.activity-btn:active {
  color: var(--text-primary);
  background-color: var(--bg-hover);
}

.activity-btn.active {
  border-radius: 50%;
  background-color: var(--accent-primary);
  color: var(--accent-primary-ink);
}

@media (hover: hover) and (pointer: fine) {
  .activity-btn.active:hover {
    background-color: var(--accent-primary-hover);
  }
}

.activity-btn.active:active {
  background-color: var(--accent-primary-hover);
}
</style>
