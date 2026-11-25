// ─── useSettingsData ──────────────────────────────────────────────
// Weight, local directory sync, and JSON backup import/export.

import { ref, onMounted, watch } from 'vue'
import {
  clearAllDoses,
  engineRevision,
  exportAllData,
  getAllDosesSync,
  getWeight,
  importAllData,
  saveAll,
  setWeight,
} from '../services/engineStore'
import {
  checkExternalDirPermission,
  getExternalDirName,
  pickDataDirectory,
  requestExternalDirPermission,
  supportsFileSystemAccess,
} from '../services/persistence'
import { useToast } from './useToast'

export function useSettingsData() {
  const toast = useToast()

  const weight = ref(60)
  const weightDisplay = ref('60')
  const savedDirName = ref<string | null>(null)
  const dirPermissionGranted = ref(false)
  const fsSupported = supportsFileSystemAccess()
  const importInput = ref<HTMLInputElement | null>(null)
  const importing = ref(false)
  const exporting = ref(false)
  const syncMessage = ref('')

  async function syncWeightFromEngine() {
    try {
      const w = await getWeight()
      if (w > 0) {
        weight.value = w
        weightDisplay.value = String(w)
      }
    } catch {
      // Ignore if not ready yet
    }
  }

  onMounted(async () => {
    await syncWeightFromEngine()
    try {
      const name = await getExternalDirName()
      if (name) {
        savedDirName.value = name
        dirPermissionGranted.value = await checkExternalDirPermission()
      }
    } catch {
      // Ignore if unsupported
    }
  })

  watch(engineRevision, () => {
    syncWeightFromEngine()
  })

  function onWeightInput(e: Event): void {
    const val = (e.target as HTMLInputElement).value
    weightDisplay.value = val
    const num = parseFloat(val)
    if (Number.isFinite(num) && num > 0) {
      weight.value = num
    }
  }

  async function saveWeight(): Promise<void> {
    const v = parseFloat(weightDisplay.value)
    if (Number.isFinite(v) && v >= 10 && v <= 400) {
      weight.value = v
      await setWeight(v)
      toast.success(`体重已更新为 ${v} kg`)
    } else {
      weightDisplay.value = String(weight.value)
      toast.error('请输入 10–400 kg 之间的有效体重')
    }
  }

  async function syncToFolder(): Promise<void> {
    try {
      syncMessage.value = '正在选择文件夹…'
      savedDirName.value = await pickDataDirectory()
      dirPermissionGranted.value = true
      await saveAll()
      syncMessage.value = `已同步至 ${savedDirName.value}/data/`
      toast.success(syncMessage.value)
      setTimeout(() => { syncMessage.value = '' }, 3000)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '未知错误'
      if (e instanceof DOMException && e.name === 'AbortError') {
        syncMessage.value = ''
        return
      }
      syncMessage.value = '同步失败: ' + msg
      toast.error(syncMessage.value)
    }
  }

  async function reauthorizeDir(): Promise<void> {
    try {
      const granted = await requestExternalDirPermission()
      dirPermissionGranted.value = granted
      if (granted) {
        savedDirName.value = await getExternalDirName()
        await saveAll()
        toast.success('目录授权成功并已同步')
      }
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : '重新授权失败')
    }
  }

  async function doExport(): Promise<void> {
    exporting.value = true
    try {
      const jsonStr = await exportAllData()
      const blob = new Blob([jsonStr], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `valence-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('数据已导出为 JSON')
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : '导出失败')
    } finally {
      exporting.value = false
    }
  }

  function triggerImport(): void {
    if (importInput.value) {
      importInput.value.value = ''
      importInput.value.click()
    }
  }

  async function doImport(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    importing.value = true
    try {
      const text = await file.text()
      const stats = await importAllData(text)
      await syncWeightFromEngine()
      syncMessage.value = `导入成功：${stats.doses} 条用药、${stats.drugs} 种自定义药物、${stats.labs} 条血检`
      toast.success(syncMessage.value)
      setTimeout(() => { syncMessage.value = '' }, 4000)
    } catch (err: unknown) {
      syncMessage.value = '导入失败: ' + (err instanceof Error ? err.message : '未知错误')
      toast.error(syncMessage.value)
    } finally {
      importing.value = false
    }
  }

  async function clearAllRecords(): Promise<number> {
    const count = getAllDosesSync().length
    await clearAllDoses()
    toast.success(count > 0 ? `已清空全部 ${count} 条用药记录` : '当前没有用药记录')
    return count
  }

  return {
    weight,
    weightDisplay,
    savedDirName,
    dirPermissionGranted,
    fsSupported,
    importInput,
    importing,
    exporting,
    syncMessage,
    onWeightInput,
    saveWeight,
    syncToFolder,
    reauthorizeDir,
    doExport,
    triggerImport,
    doImport,
    clearAllRecords,
  }
}
