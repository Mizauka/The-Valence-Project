<script setup lang="ts">
import { computed } from 'vue'
import { VlActivityBar, type ActivityBarItem } from '@valance-ui/vue'
import {
  useWorkbench,
  type ActivitySection,
  type MobileDrawerSection,
} from '../../composables/useWorkbench'
import { useTvpI18n } from '../../i18n'

const { t, locale } = useTvpI18n()

const {
  isMobile,
  activitySection,
  leftShown,
  mobileDrawerSection,
  activeTab,
  setActivitySection,
  setMobileDrawerSection,
  openHelpTab,
} = useWorkbench()

const isEn = computed(() => locale.value === 'en')

const topItems = computed<ActivityBarItem[]>(() => {
  if (isMobile.value) {
    return [
      {
        id: 'library',
        icon: 'flask',
        label: t.value.nav.activity.library,
        title: t.value.nav.activity.library,
        active: mobileDrawerSection.value === 'library',
      },
      {
        id: 'colors',
        icon: 'palette',
        label: isEn.value ? 'Substance Colors' : '物质配色',
        title: isEn.value ? 'Substance Colors' : '物质配色',
        active: mobileDrawerSection.value === 'colors',
      },
    ]
  }
  return [
    {
      id: 'history',
      icon: 'clock',
      label: t.value.nav.activity.history,
      title: t.value.nav.activity.history,
      active: leftShown.value && activitySection.value === 'history',
    },
    {
      id: 'library',
      icon: 'flask',
      label: t.value.nav.activity.library,
      title: t.value.nav.activity.library,
      active: leftShown.value && activitySection.value === 'library',
    },
    {
      id: 'plans',
      icon: 'calendar',
      label: t.value.nav.activity.plans,
      title: t.value.nav.activity.plans,
      active: leftShown.value && activitySection.value === 'plans',
    },
    {
      id: 'colors',
      icon: 'palette',
      label: isEn.value ? 'Substance Colors' : '物质配色',
      title: isEn.value ? 'Substance Colors' : '物质配色',
      active: leftShown.value && activitySection.value === 'colors',
    },
  ]
})

const bottomItems = computed<ActivityBarItem[]>(() => {
  const creditsActive = isMobile.value
    ? mobileDrawerSection.value === 'credits'
    : leftShown.value && activitySection.value === 'credits'
  const settingsActive = isMobile.value
    ? mobileDrawerSection.value === 'settings'
    : leftShown.value && activitySection.value === 'settings'

  const list: ActivityBarItem[] = []
  if (!isMobile.value) {
    list.push({
      id: 'help',
      icon: 'help-circle',
      label: isEn.value ? 'Help & DDI' : '帮助与相互作用',
      title: isEn.value ? 'Help & DDI' : '帮助与相互作用',
      active: activeTab.value.kind === 'help',
    })
  }
  list.push(
    {
      id: 'credits',
      icon: 'heart',
      label: t.value.nav.activity.credits,
      title: t.value.nav.activity.credits,
      active: creditsActive,
    },
    {
      id: 'settings',
      icon: 'settings',
      label: t.value.nav.activity.settings,
      title: t.value.nav.activity.settings,
      active: settingsActive,
    },
  )
  return list
})

function handleSelect(item: ActivityBarItem) {
  if (item.id === 'help') {
    openHelpTab()
    return
  }
  if (isMobile.value) {
    setMobileDrawerSection(item.id as MobileDrawerSection)
  } else {
    setActivitySection(item.id as ActivitySection)
  }
}
</script>

<template>
  <VlActivityBar
    :items="topItems"
    :bottom-items="bottomItems"
    :mobile="isMobile"
    :aria-label="t.nav.aria.activityBar"
    @select="handleSelect"
  />
</template>
