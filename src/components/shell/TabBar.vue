<script setup lang="ts">
import IconGlyph, { type IconName } from '../ui/IconGlyph.vue'
import CustomScrollArea from '../ui/CustomScrollArea.vue'
import { useWorkbench, type WorkspaceTabKind } from '../../composables/useWorkbench'

const { openTabs, activeTabId, selectTab, closeTab, closeOtherTabs } = useWorkbench()

function tabIcon(kind: WorkspaceTabKind): IconName {
  switch (kind) {
    case 'curve': return 'curve'
    case 'add-dose': return 'plus'
    case 'drug-detail': return 'flask'
    case 'plan-editor': return 'calendar'
    case 'custom-drug': return 'edit'
  }
}

function isSecondaryKind(kind: WorkspaceTabKind): boolean {
  return kind === 'drug-detail' || kind === 'plan-editor'
}
</script>

<template>
  <div class="tabbar-wrap shape-rect" role="tablist" aria-label="工作区标签页">
    <CustomScrollArea class="tabs-scroll-area" orientation="horizontal" wheel-horizontal>
      <div class="tabs-row">
        <div
          v-for="tab in openTabs"
          :key="tab.id"
          class="tab-item shape-rect"
          :class="{
            active: activeTabId === tab.id,
            secondary: isSecondaryKind(tab.kind),
          }"
          role="tab"
          :aria-selected="activeTabId === tab.id"
          :title="tab.title"
          @click="selectTab(tab.id)"
          @auxclick.middle.prevent="closeTab(tab.id)"
        >
          <span class="tab-top-accent shape-rect" />
          <span
            class="tab-icon"
            :class="{
              secondary: isSecondaryKind(tab.kind),
              activeCircle: activeTabId === tab.id,
            }"
          >
            <IconGlyph :name="tabIcon(tab.kind)" :size="12" />
          </span>
          <span v-if="tab.subtitle" class="tab-sub">{{ tab.subtitle }}</span>
          <span class="tab-title">{{ tab.title }}</span>
          <button
            v-if="!tab.pinned"
            type="button"
            class="tab-close shape-circle"
            title="关闭标签页"
            @click.stop="closeTab(tab.id)"
          >
            <IconGlyph name="close" :size="10" />
          </button>
        </div>
      </div>
    </CustomScrollArea>

    <div v-if="openTabs.length > 1" class="tab-actions">
      <button
        type="button"
        class="tab-action-pill shape-pill"
        title="关闭其他标签页"
        @click="closeOtherTabs(activeTabId)"
      >
        清理标签
      </button>
    </div>
  </div>
</template>

<style scoped>
.tabbar-wrap {
  height: 44px;
  min-height: 44px;
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  background-color: var(--bg-surface);
  user-select: none;
  overflow: hidden;
}

.tabs-scroll-area {
  flex: 1;
  min-width: 0;
  height: 100%;
}

.tabs-row {
  display: flex;
  align-items: stretch;
  height: 100%;
  gap: 2px;
  padding-bottom: 4px;
}

.tab-item {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px 0 12px;
  min-width: 120px;
  max-width: 240px;
  flex-shrink: 0;
  cursor: pointer;
  background-color: var(--bg-activity);
  color: var(--text-muted);
  font-size: var(--ui-font-md);
  transition: background-color 0.18s var(--ease-standard), color 0.18s var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .tab-item:hover {
    background-color: var(--bg-hover);
    color: var(--text-primary);
  }
}

.tab-item.active {
  background-color: var(--bg-base);
  color: var(--text-primary);
  font-weight: 700;
}

.tab-top-accent {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background-color: var(--accent-primary);
  transform: scaleX(0);
  transform-origin: center;
  transition: transform 0.24s var(--ease-expressive);
}

.tab-item.active .tab-top-accent {
  transform: scaleX(1);
}

.tab-item.active.secondary .tab-top-accent {
  background-color: var(--accent-secondary);
}

.tab-icon {
  width: 20px;
  height: 20px;
  border-radius: 0%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--accent-primary-text);
  transition:
    border-radius 0.3s var(--ease-nonlinear),
    background-color 0.2s var(--ease-nonlinear),
    color 0.2s var(--ease-nonlinear);
}

.tab-icon.secondary {
  color: var(--accent-secondary-text);
}

.tab-icon.activeCircle {
  border-radius: 50%;
  background-color: var(--accent-primary-soft);
}

.tab-icon.secondary.activeCircle {
  background-color: var(--accent-secondary-soft);
}

.tab-sub {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-muted);
  flex-shrink: 0;
  white-space: nowrap;
}

.tab-title {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tab-close {
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  flex-shrink: 0;
  opacity: 0.65;
  transition: background-color 0.14s var(--ease-standard), color 0.14s var(--ease-standard), opacity 0.14s ease;
}

@media (hover: hover) and (pointer: fine) {
  .tab-item:hover .tab-close {
    opacity: 1;
  }

  .tab-close:hover {
    background-color: var(--accent-primary);
    color: var(--accent-primary-ink);
  }
}

.tab-item.active .tab-close {
  opacity: 1;
}

.tab-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 var(--pane-pad);
  background-color: var(--bg-surface);
  flex-shrink: 0;
}

.tab-action-pill {
  height: 24px;
  padding: 0 10px;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
  background-color: var(--bg-chip);
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 0.16s var(--ease-standard), color 0.16s var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .tab-action-pill:hover {
    background-color: var(--accent-primary-soft);
    color: var(--accent-primary-text);
  }
}
</style>
