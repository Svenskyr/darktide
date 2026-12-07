// A minimal promise-based key-value store on IndexedDB. Values are stored as
// structured clones, so plain objects go in and come out without JSON.

const DB_NAME = 'darktide';
const DB_VERSION = 1;
const STORE = 'cache';

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
	dbPromise ??= new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => req.result.createObjectStore(STORE);
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
	// Let a later call retry if opening failed (private mode, quota, and so on).
	dbPromise.catch(() => (dbPromise = null));
	return dbPromise;
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T> {
	const db = await open();
	return new Promise((resolve, reject) => {
		const req = fn(db.transaction(STORE, mode).objectStore(STORE));
		req.onsuccess = () => resolve(req.result as T);
		req.onerror = () => reject(req.error);
	});
}

export const idbGet = <T>(key: string) => run<T | undefined>('readonly', (s) => s.get(key));
export const idbSet = (key: string, value: unknown) => run<IDBValidKey>('readwrite', (s) => s.put(value, key));
export const idbDelete = (key: string) => run<undefined>('readwrite', (s) => s.delete(key));

/** Delete every key that starts with `prefix`. */
export const idbDeletePrefix = (prefix: string) =>
	run<undefined>('readwrite', (s) => s.delete(IDBKeyRange.bound(prefix, `${prefix}￿`)));
