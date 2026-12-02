/**
 * Certificates picked on the signup page wait here until the new teacher's first
 * sign-in: before the email is confirmed there is no session to save them with,
 * and files are too large for the account's signup metadata.
 */
export interface PendingCertificate {
  id: string;
  title: string;
  fileName: string;
  fileData: string;
  fileSize: number;
}

const DB_NAME = 'josoor-pending-teacher-files';
const STORE = 'certificates';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

const key = (email: string) => email.trim().toLowerCase();

export function savePendingCertificates(email: string, certs: PendingCertificate[]): Promise<void> {
  return run<void>('readwrite', (s) => s.put(certs, key(email)));
}

export async function takePendingCertificates(email: string): Promise<PendingCertificate[]> {
  try {
    return (await run<PendingCertificate[] | undefined>('readonly', (s) => s.get(key(email)))) || [];
  } catch {
    return [];
  }
}

export function clearPendingCertificates(email: string): Promise<void> {
  return run<void>('readwrite', (s) => s.delete(key(email))).catch(() => undefined);
}
