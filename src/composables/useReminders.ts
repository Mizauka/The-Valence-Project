// ─── useReminders & PWA Lifecycle ─────────────────────────────────
// Registers the offline Service Worker, manages PWA install prompts,
// requests Notification permission, and fires scheduled medication plan alerts.

import { ref, computed } from 'vue'
import { usePlan } from './usePlan'
import { useWorkbench } from './useWorkbench'
import { useToast } from './useToast'
import { formatRouteLabel, type Plan } from '../engine'
import { getTvpMessages } from '../i18n'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const NOTIFIED_SLOTS_KEY = 'valence-notified-slots-v1'

const swReady = ref(false)
const isStandalone = ref(false)
const isIOS = ref(false)
const notificationSupported = ref(typeof window !== 'undefined' && 'Notification' in window)
const notificationPermission = ref<NotificationPermission>(
  typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default',
)
const deferredInstallPrompt = ref<BeforeInstallPromptEvent | null>(null)

let _initialized = false
let _swRegistration: ServiceWorkerRegistration | null = null
let _checkTimer: number | null = null

function loadNotifiedSlots(): Record<string, number> {
  try {
    const raw = localStorage.getItem(NOTIFIED_SLOTS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, number>
    // Prune entries older than 7 days
    const cutoff = Date.now() - 7 * 86_400_000
    const clean: Record<string, number> = {}
    for (const [k, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && ts >= cutoff) clean[k] = ts
    }
    return clean
  } catch {
    return {}
  }
}

function saveNotifiedSlot(slotKey: string) {
  try {
    const map = loadNotifiedSlots()
    map[slotKey] = Date.now()
    localStorage.setItem(NOTIFIED_SLOTS_KEY, JSON.stringify(map))
  } catch {
    // ignore storage quota errors
  }
}

function localDateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function isPlanDueToday(plan: Plan, now: Date): boolean {
  const intervalDays = Math.max(1, Math.round(plan.reminder?.intervalDays ?? 1))
  if (intervalDays <= 1) return true
  const baseDate = new Date(plan.createdAt || Date.now())
  const baseMidnight = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate()).getTime()
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const diffDays = Math.round((todayMidnight - baseMidnight) / 86_400_000)
  return diffDays >= 0 && diffDays % intervalDays === 0
}

function buildPlanBody(plan: Plan): string {
  const tr = getTvpMessages().settings.toasts
  if (!plan.doses.length) return tr.planDue(plan.name)
  const summary = plan.doses
    .slice(0, 3)
    .map(d => `${d.drugName} ${d.dose_amount}${d.dose_unit} (${formatRouteLabel(d.route)})`)
    .join(' · ')
  return plan.doses.length > 3 ? tr.planSummaryMore(summary, plan.doses.length) : summary
}

async function dispatchNotification(title: string, body: string, tag: string, planId = ''): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false
  if (Notification.permission !== 'granted') return false

  try {
    // Prefer ServiceWorkerRegistration.showNotification (mandatory on iOS/Android standalone PWA)
    const reg = _swRegistration ?? (navigator.serviceWorker ? await navigator.serviceWorker.ready.catch(() => null) : null)
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, {
        body,
        icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
        badge: `${import.meta.env.BASE_URL}icons/icon-192.png`,
        tag,
        data: { planId, url: import.meta.env.BASE_URL },
      })
      return true
    }

    // Fallback to standard Window Notification API on desktop browsers without SW
    const n = new Notification(title, {
      body,
      icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
      tag,
    })
    n.onclick = () => {
      window.focus()
      if (planId) {
        useWorkbench().openAddDoseTab(null, planId)
      }
      n.close()
    }
    return true
  } catch {
    return false
  }
}

export function useReminders() {
  const { plans } = usePlan()
  const { openAddDoseTab } = useWorkbench()
  const toast = useToast()

  const canInstall = computed(() => deferredInstallPrompt.value !== null && !isStandalone.value)

  async function checkDueReminders() {
    const now = new Date()
    const nowMinutes = now.getHours() * 60 + now.getMinutes()
    const todayKey = localDateKey(now)
    const notified = loadNotifiedSlots()

    for (const plan of plans.value) {
      const rem = plan.reminder
      if (!rem?.enabled || !rem.time) continue
      if (!isPlanDueToday(plan, now)) continue

      const parts = rem.time.split(':')
      const hh = Number(parts[0])
      const mm = Number(parts[1])
      if (!Number.isFinite(hh) || !Number.isFinite(mm)) continue
      const targetMinutes = hh * 60 + mm

      // Trigger within [target, target + 15 min] catch-up window
      const delta = nowMinutes - targetMinutes
      if (delta < 0 || delta > 15) continue

      const slotKey = `${plan.id}:${todayKey}:${rem.time}`
      if (notified[slotKey]) continue

      saveNotifiedSlot(slotKey)
      const tr = getTvpMessages().settings.toasts
      const title = tr.reminderNotifTitle(plan.name || tr.defaultPlanName)
      const body = buildPlanBody(plan)

      const sent = await dispatchNotification(title, body, `valence-plan-${plan.id}`, plan.id)
      if (!sent) {
        toast.info(`${title}: ${body}`)
      }
    }
  }

  async function requestNotificationPermission(): Promise<NotificationPermission> {
    const tr = getTvpMessages().settings.toasts
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.error(tr.notifUnsupported)
      return 'denied'
    }
    try {
      const result = await Notification.requestPermission()
      notificationPermission.value = result
      if (result === 'granted') {
        toast.success(tr.notifGranted)
      } else if (result === 'denied') {
        toast.error(tr.notifDenied)
      }
      return result
    } catch {
      return Notification.permission
    }
  }

  async function sendTestNotification(): Promise<void> {
    const tr = getTvpMessages().settings.toasts
    if (notificationPermission.value !== 'granted') {
      const perm = await requestNotificationPermission()
      if (perm !== 'granted') return
    }
    const ok = await dispatchNotification(
      tr.notifTestTitle,
      tr.notifTestBody,
      'valence-test-notification',
    )
    if (ok) {
      toast.success(tr.notifTestSent)
    } else {
      toast.error(tr.notifTestFailed)
    }
  }

  async function promptInstallPWA(): Promise<void> {
    const tr = getTvpMessages().settings.toasts
    const evt = deferredInstallPrompt.value
    if (!evt) return
    await evt.prompt()
    const choice = await evt.userChoice
    if (choice.outcome === 'accepted') {
      toast.success(tr.installAccepted)
    }
    deferredInstallPrompt.value = null
  }

  function initPwaAndReminders() {
    if (_initialized || typeof window === 'undefined') return
    _initialized = true

    const ua = navigator.userAgent || ''
    isIOS.value = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    isStandalone.value =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone)

    notificationSupported.value = 'Notification' in window
    if ('Notification' in window) {
      notificationPermission.value = Notification.permission
    }

    // Listen for Chromium PWA install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault()
      deferredInstallPrompt.value = e as BeforeInstallPromptEvent
    })

    window.addEventListener('appinstalled', () => {
      isStandalone.value = true
      deferredInstallPrompt.value = null
    })

    // Register Service Worker in secure contexts (HTTPS / localhost)
    if ('serviceWorker' in navigator && window.isSecureContext) {
      const swUrl = `${import.meta.env.BASE_URL}sw.js`
      navigator.serviceWorker
        .register(swUrl, { scope: import.meta.env.BASE_URL })
        .then((reg) => {
          _swRegistration = reg
          swReady.value = true
        })
        .catch(() => {
          swReady.value = false
        })

      navigator.serviceWorker.addEventListener('message', (event) => {
        const msg = event.data as { type?: string; planId?: string } | undefined
        if (msg?.type === 'OPEN_PLAN_DOSE' && msg.planId) {
          openAddDoseTab(null, msg.planId)
        }
      })
    }

    // Check URL query `?applyPlan=...` when launched from a notification tap
    try {
      const params = new URLSearchParams(window.location.search)
      const applyPlanId = params.get('applyPlan')
      if (applyPlanId) {
        openAddDoseTab(null, applyPlanId)
        params.delete('applyPlan')
        const cleanUrl = params.toString()
          ? `${window.location.pathname}?${params.toString()}`
          : window.location.pathname
        window.history.replaceState({}, '', cleanUrl)
      }
    } catch {
      // ignore URL parsing errors
    }

    // Periodic reminder check every 30s + immediate check when returning to foreground
    void checkDueReminders()
    _checkTimer = window.setInterval(() => {
      void checkDueReminders()
    }, 30_000)

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void checkDueReminders()
      }
    })
  }

  return {
    swReady,
    isStandalone,
    isIOS,
    canInstall,
    notificationSupported,
    notificationPermission,
    initPwaAndReminders,
    requestNotificationPermission,
    sendTestNotification,
    promptInstallPWA,
    checkDueReminders,
    stopTimer: () => {
      if (_checkTimer !== null) {
        clearInterval(_checkTimer)
        _checkTimer = null
      }
    },
  }
}
