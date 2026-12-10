import { initialState, type State } from './model'

type Record = { revision: number; state: State }
const key = 'journal'
let database: Promise<IDBDatabase> | undefined

function connect() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('market-replay-trading-journal', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('workspace')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return database
}

export async function load(): Promise<Record> {
  const db = await connect()
  return new Promise((resolve, reject) => {
    const request = db.transaction('workspace').objectStore('workspace').get(key)
    request.onsuccess = () => resolve(request.result ?? { revision: 0, state: initialState })
    request.onerror = () => reject(request.error)
  })
}

export async function save(record: Record) {
  const db = await connect()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('workspace', 'readwrite')
    const store = tx.objectStore('workspace')
    const request = store.get(key)
    let conflict = false
    request.onsuccess = () => {
      if ((request.result?.revision ?? 0) !== record.revision - 1) {
        conflict = true
        tx.abort()
        return
      }
      store.put(record, key)
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(conflict ? new Error('Another tab changed this workspace. Reload to continue with the latest saved data.') : tx.error)
  })
}
