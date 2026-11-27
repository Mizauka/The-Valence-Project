// ─── Persistence Layer ────────────────────────────────────────────
// OPFS (Origin Private File System) + IndexedDB for directory handles.
// Automatically falls back to localStorage when OPFS is unavailable.

import { getTvpMessages } from '../i18n'

const IDB_NAME = 'valence_handles'
const IDB_STORE = 'handles'
const IDB_KEY = 'externalDir'

interface PermissionableHandle extends FileSystemDirectoryHandle {
  queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>
  requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>
}

interface WindowWithFS extends Window {
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionableHandle>
}

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idbPut(key: string, value: unknown): Promise<void> {
  const db = await openIDB()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      tx.objectStore(IDB_STORE).put(value, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

async function idbGet<T = unknown>(key: string): Promise<T | undefined> {
  const db = await openIDB()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly')
      const req = tx.objectStore(IDB_STORE).get(key)
      req.onsuccess = () => resolve(req.result as T | undefined)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

// ─── OPFS ─────────────────────────────────────────────────────────

let _opfsRoot: FileSystemDirectoryHandle | null = null
let _opfsUnavailable = false

async function getOPFS(): Promise<FileSystemDirectoryHandle | null> {
  if (_opfsRoot) return _opfsRoot
  if (_opfsUnavailable) return null
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    _opfsUnavailable = true
    return null
  }
  try {
    const root = await navigator.storage.getDirectory()
    _opfsRoot = await root.getDirectoryHandle('valence', { create: true })
    return _opfsRoot
  } catch {
    _opfsUnavailable = true
    return null
  }
}

export function writeFallback(key: string, value: string): void {
  try {
    localStorage.setItem('valence_' + key, value)
  } catch {
    // Ignore storage quota errors
  }
}

export function readFallback(key: string): string | null {
  try {
    return localStorage.getItem('valence_' + key)
  } catch {
    return null
  }
}

export async function opfsWrite(fileName: string, content: string): Promise<void> {
  const dir = await getOPFS()
  if (!dir) {
    writeFallback(fileName, content)
    return
  }
  try {
    const handle = await dir.getFileHandle(fileName, { create: true })
    const writable = await handle.createWritable()
    await writable.write(content)
    await writable.close()
  } catch {
    writeFallback(fileName, content)
  }
}

export async function opfsRead(fileName: string): Promise<string | null> {
  const dir = await getOPFS()
  if (!dir) return readFallback(fileName)
  try {
    const handle = await dir.getFileHandle(fileName)
    const file = await handle.getFile()
    return await file.text()
  } catch {
    return readFallback(fileName)
  }
}

// ─── External Directory (File System Access API) ──────────────────

let _externalDirHandle: PermissionableHandle | null = null

export function supportsFileSystemAccess(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window
}

export async function restoreExternalDir(): Promise<void> {
  try {
    const handle = await idbGet<PermissionableHandle>(IDB_KEY)
    if (!handle?.queryPermission) return
    const perm = await handle.queryPermission({ mode: 'readwrite' })
    if (perm === 'granted') {
      _externalDirHandle = handle
    }
  } catch {
    // Ignore restore failure
  }
}

export function getExternalDirHandle(): FileSystemDirectoryHandle | null {
  return _externalDirHandle
}

export async function getExternalDirName(): Promise<string | null> {
  if (_externalDirHandle) return _externalDirHandle.name
  try {
    const handle = await idbGet<PermissionableHandle>(IDB_KEY)
    return handle?.name ?? null
  } catch {
    return null
  }
}

export async function checkExternalDirPermission(): Promise<boolean> {
  try {
    const handle = _externalDirHandle ?? (await idbGet<PermissionableHandle>(IDB_KEY))
    if (!handle?.queryPermission) return false
    const perm = await handle.queryPermission({ mode: 'readwrite' })
    return perm === 'granted'
  } catch {
    return false
  }
}

export async function requestExternalDirPermission(): Promise<boolean> {
  try {
    const handle = await idbGet<PermissionableHandle>(IDB_KEY)
    if (!handle?.requestPermission) return false
    const perm = await handle.requestPermission({ mode: 'readwrite' })
    if (perm === 'granted') {
      _externalDirHandle = handle
      return true
    }
    return false
  } catch {
    return false
  }
}

export async function pickDataDirectory(): Promise<string> {
  const win = window as WindowWithFS
  if (!win.showDirectoryPicker) {
    throw new Error(getTvpMessages().errors.fsUnsupported)
  }
  const handle = await win.showDirectoryPicker({ mode: 'readwrite' })
  _externalDirHandle = handle
  await idbPut(IDB_KEY, handle)
  return handle.name
}

export async function readExternalFile(fileName: string): Promise<string | null> {
  if (!_externalDirHandle?.queryPermission) return null
  try {
    const perm = await _externalDirHandle.queryPermission({ mode: 'readwrite' })
    if (perm !== 'granted') return null

    let dirHandle: FileSystemDirectoryHandle = _externalDirHandle
    try {
      dirHandle = await _externalDirHandle.getDirectoryHandle('data')
    } catch {
      // No data subdir, fall back to root
    }

    const fileHandle = await dirHandle.getFileHandle(fileName)
    const file = await fileHandle.getFile()
    return await file.text()
  } catch {
    return null
  }
}

export async function writeExternalFile(fileName: string, content: string): Promise<void> {
  if (!_externalDirHandle?.queryPermission) return
  try {
    const perm = await _externalDirHandle.queryPermission({ mode: 'readwrite' })
    if (perm !== 'granted') return

    let dataDir: FileSystemDirectoryHandle = _externalDirHandle
    try {
      dataDir = await _externalDirHandle.getDirectoryHandle('data', { create: true })
    } catch {
      // Fall back to root
    }

    const fh = await dataDir.getFileHandle(fileName, { create: true })
    const w = await fh.createWritable()
    await w.write(content)
    await w.close()
  } catch (e) {
    console.warn('[persistence] external write failed:', e)
  }
}
