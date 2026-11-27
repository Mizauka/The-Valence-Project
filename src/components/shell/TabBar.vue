<script setup lang="ts">
import { computed } from 'vue'
import { VlTabBar, type TabBarItem, type IconName } from '@valance-ui/vue'
import { useWorkbench, type WorkspaceTabKind } from '../../composables/useWorkbench'

const { openTabs, activeTabId, selectTab, closeTab, closeOtherTabs } = useWorkbench()

function tabIcon(kind: WorkspaceTabKind): IconName {
  switch (kind) {
    case 'curve': return 'curve'
    case 'add-dose': return 'plus'
    case 'drug-detail': return 'flask'
    case 'plan-editor': return 'calendar'
    case 'custom-drug': return 'edit'
    case 'credits': return 'book'
  }
}

const mappedTabs = computed<TabBarItem[]>(() =>
  openTabs.value.map((tab) => ({
    id: tab.id,
    title: tab.title,
    subtitle: tab.subtitle,
    icon: tabIcon(tab.kind),
    tone: tab.kind === 'drug-detail' || tab.kind === 'plan-editor' ? 'secondary' : 'primary',
    pinned: tab.pinned,
  })),
)
</script>

<template>
  <VlTabBar
    :tabs="mappedTabs"
    :active-id="activeTabId"
    aria-label="工作区标签页"
    @select="selectTab"
    @close="closeTab"
  >
    <template v-if="openTabs.length > 1" #actions>
      <button
        type="button"
        class="tab-action-pill shape-pill"
        title="关闭其他标签页"
        @click="closeOtherTabs(activeTabId)"
      >
        清理标签
      </button>
    </template>
  </VlTabBar>
</template>

<style scoped>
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
