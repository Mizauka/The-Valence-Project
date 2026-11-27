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
import { getTvpMessages } from '../i18n'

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
    const tr = getTvpMessages().settings.toasts
    const v = parseFloat(weightDisplay.value)
    if (Number.isFinite(v) && v >= 10 && v <= 400) {
      weight.value = v
      await setWeight(v)
      toast.success(tr.weightUpdated(v))
    } else {
      weightDisplay.value = String(weight.value)
      toast.error(tr.weightInvalid)
    }
  }

  async function syncToFolder(): Promise<void> {
    const msgSet = getTvpMessages()
    const tr = msgSet.settings.toasts
    try {
      syncMessage.value = tr.syncPicking
      savedDirName.value = await pickDataDirectory()
      dirPermissionGranted.value = true
      await saveAll()
      syncMessage.value = tr.syncedTo(savedDirName.value || '')
      toast.success(syncMessage.value)
      setTimeout(() => { syncMessage.value = '' }, 3000)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : msgSet.errors.unknownError
      if (e instanceof DOMException && e.name === 'AbortError') {
        syncMessage.value = ''
        return
      }
      syncMessage.value = tr.syncFailed(msg)
      toast.error(syncMessage.value)
    }
  }

  async function reauthorizeDir(): Promise<void> {
    const tr = getTvpMessages().settings.toasts
    try {
      const granted = await requestExternalDirPermission()
      dirPermissionGranted.value = granted
      if (granted) {
        savedDirName.value = await getExternalDirName()
        await saveAll()
        toast.success(tr.reauthSuccess)
      }
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : tr.reauthFailed)
    }
  }

  async function doExport(): Promise<void> {
    const tr = getTvpMessages().settings.toasts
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
      toast.success(tr.exported)
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : tr.exportFailed)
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
    const msgSet = getTvpMessages()
    const tr = msgSet.settings.toasts
    importing.value = true
    try {
      const text = await file.text()
      const stats = await importAllData(text)
      await syncWeightFromEngine()
      syncMessage.value = tr.importedStats(stats.doses, stats.drugs, stats.labs)
      toast.success(syncMessage.value)
      setTimeout(() => { syncMessage.value = '' }, 4000)
    } catch (err: unknown) {
      syncMessage.value = tr.importFailed(err instanceof Error ? err.message : msgSet.errors.unknownError)
      toast.error(syncMessage.value)
    } finally {
      importing.value = false
    }
  }

  async function clearAllRecords(): Promise<number> {
    const tr = getTvpMessages().settings.toasts
    const count = getAllDosesSync().length
    await clearAllDoses()
    toast.success(count > 0 ? tr.clearedCount(count) : tr.noDosesToClear)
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
