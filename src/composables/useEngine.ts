import { ref, readonly } from 'vue'
import { waitForEngine, engineRevision } from '../services/engineStore'
import { getTvpMessages } from '../i18n'

const isReady = ref(false)
const isLoading = ref(false)
const error = ref<string | null>(null)
let _initStarted = false

export function useEngine() {
  async function init(): Promise<void> {
    if (_initStarted && (isReady.value || isLoading.value)) return
    _initStarted = true
    isLoading.value = true
    error.value = null
    try {
      await waitForEngine()
      isReady.value = true
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : getTvpMessages().errors.engineInitFallback
      console.error('[useEngine] init failed:', e)
    } finally {
      isLoading.value = false
    }
  }

  return {
    isReady: readonly(isReady),
    isLoading: readonly(isLoading),
    error: readonly(error),
    revision: engineRevision,
    init,
  }
}
