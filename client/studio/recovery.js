// Local crash recovery (IndexedDB): the latest unsaved state of each open project, including paint pixels that
// were not uploaded yet. Written a couple of seconds after every change; cleared once the server has the save.
const DB = 'snx-studio-recovery';
let dbp = null;
function open() {
  dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('drafts', { keyPath: 'projectId' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction('drafts', mode);
    const req = fn(t.objectStore('drafts'));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
};

export const recovery = {
  save: (rec) => tx('readwrite', (s) => s.put({ ...rec, savedAt: Date.now() })).catch((e) => console.warn('recovery save failed', e)),
  get: (projectId) => tx('readonly', (s) => s.get(projectId)).catch(() => null),
  clear: (projectId) => tx('readwrite', (s) => s.delete(projectId)).catch(() => {}),
  all: () => tx('readonly', (s) => s.getAll()).catch(() => []),
};
