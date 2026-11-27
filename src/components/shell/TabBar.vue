<script setup lang="ts">
import { computed } from 'vue'
import { VlTabBar, type TabBarItem, type IconName } from '@valance-ui/vue'
import { useWorkbench, type WorkspaceTab, type WorkspaceTabKind } from '../../composables/useWorkbench'
import { useDrugLibrary } from '../../composables/useDrugLibrary'
import { resolveDisplayDrugName, useTvpI18n } from '../../i18n'

const { t, locale } = useTvpI18n()
const { allDrugs } = useDrugLibrary()
const { openTabs, activeTabId, selectTab, closeTab, closeOtherTabs } = useWorkbench()

function tabIcon(kind: WorkspaceTabKind): IconName {
  switch (kind) {
    case 'curve': return 'curve'
    case 'add-dose': return 'plus'
    case 'drug-detail': return 'flask'
    case 'plan-editor': return 'calendar'
    case 'custom-drug': return 'edit'
    case 'credits': return 'book'
    case 'help': return 'help-circle'
  }
}

function localizedTabTitle(tab: WorkspaceTab): string {
  switch (tab.kind) {
    case 'curve': return t.value.tabs.curve
    case 'add-dose': return t.value.tabs.addDose
    case 'credits': return t.value.tabs.creditsTitle
    case 'help': return locale.value === 'en' ? 'Help & DDI' : '帮助与安全'
    case 'drug-detail':
      return resolveDisplayDrugName(tab.drugId || '', tab.title, allDrugs.value, locale.value)
    default: return tab.title
  }
}

const mappedTabs = computed<TabBarItem[]>(() =>
  openTabs.value.map((tab) => ({
    id: tab.id,
    title: localizedTabTitle(tab),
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
    :aria-label="t.nav.aria.tabBar"
    @select="selectTab"
    @close="closeTab"
  >
    <template v-if="openTabs.length > 1" #actions>
      <button
        type="button"
        class="tab-action-pill shape-pill"
        :title="t.tabBar.cleanTabsTitle"
        @click="closeOtherTabs(activeTabId)"
      >
        {{ t.tabBar.cleanTabs }}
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
