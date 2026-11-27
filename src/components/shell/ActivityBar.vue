<script setup lang="ts">
import { computed } from 'vue'
import { VlActivityBar, type ActivityBarItem } from '@valance-ui/vue'
import {
  useWorkbench,
  type ActivitySection,
  type MobileDrawerSection,
} from '../../composables/useWorkbench'

const {
  isMobile,
  activitySection,
  leftShown,
  mobileDrawerSection,
  setActivitySection,
  setMobileDrawerSection,
} = useWorkbench()

const topItems = computed<ActivityBarItem[]>(() => {
  if (isMobile.value) {
    return [
      {
        id: 'library',
        icon: 'flask',
        label: '物质参数库',
        title: '物质参数库',
        active: mobileDrawerSection.value === 'library',
      },
    ]
  }
  return [
    {
      id: 'history',
      icon: 'clock',
      label: '用药记录',
      title: '用药记录',
      active: leftShown.value && activitySection.value === 'history',
    },
    {
      id: 'library',
      icon: 'flask',
      label: '物质参数库',
      title: '物质参数库',
      active: leftShown.value && activitySection.value === 'library',
    },
    {
      id: 'plans',
      icon: 'calendar',
      label: '周期用药方案',
      title: '周期用药方案',
      active: leftShown.value && activitySection.value === 'plans',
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

  return [
    {
      id: 'credits',
      icon: 'heart',
      label: '鸣谢与开源引用',
      title: '鸣谢与开源引用',
      active: creditsActive,
    },
    {
      id: 'settings',
      icon: 'settings',
      label: '外观与数据设置',
      title: '外观与数据设置',
      active: settingsActive,
    },
  ]
})

function handleSelect(item: ActivityBarItem) {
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
    aria-label="工作台活动栏"
    @select="handleSelect"
  />
</template>
