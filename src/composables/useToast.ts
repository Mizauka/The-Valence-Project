import { ref, readonly } from 'vue'

export interface ToastMessage {
  id: number
  text: string
  tone: 'info' | 'success' | 'error'
}

const currentToast = ref<ToastMessage | null>(null)
let _nextId = 1
let _timer: ReturnType<typeof setTimeout> | null = null

export function useToast() {
  function show(text: string, tone: ToastMessage['tone'] = 'info', duration = 2600): void {
    if (_timer) clearTimeout(_timer)
    currentToast.value = { id: _nextId++, text, tone }
    _timer = setTimeout(() => {
      currentToast.value = null
      _timer = null
    }, duration)
  }

  function dismiss(): void {
    if (_timer) {
      clearTimeout(_timer)
      _timer = null
    }
    currentToast.value = null
  }

  return {
    toast: readonly(currentToast),
    show,
    info: (text: string) => show(text, 'info'),
    success: (text: string) => show(text, 'success'),
    error: (text: string) => show(text, 'error', 3600),
    dismiss,
  }
}
