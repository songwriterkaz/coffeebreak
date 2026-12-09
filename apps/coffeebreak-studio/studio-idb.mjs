// IndexedDB adapter. Audio is a compressed blob, not a base64 string.
import { bytesOf } from "./studio-storage.mjs";

const DB_NAME = "cbStudio";
const DB_VERSION = 2;
const STORES = ["audio", "songs", "jobs", "meta", "weights", "temp"];

function req(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("storage transaction aborted"));
  });
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function openStudioStore() {
  const db = await openDb();
  async function get(name, key) {
    return req(db.transaction(name).objectStore(name).get(key));
  }
  async function put(name, key, value) {
    const tx = db.transaction(name, "readwrite");
    tx.objectStore(name).put(value, key);
    await txDone(tx);
  }
  async function del(name, key) {
    const tx = db.transaction(name, "readwrite");
    tx.objectStore(name).delete(key);
    await txDone(tx);
  }
  async function all(name) {
    return req(db.transaction(name).objectStore(name).getAll());
  }
  async function clearCounted(name) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, "readwrite");
      const store = tx.objectStore(name);
      let freed = 0;
      const cursor = store.openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        const value = row.value;
        if (value && value.bytes && value.bytes.byteLength) freed += value.bytes.byteLength;
        else if (value && value.byteLength) freed += value.byteLength;
        else if (value && typeof value.size === "number") freed += value.size;
        row.delete();
        row.continue();
      };
      cursor.onerror = () => reject(cursor.error);
      tx.oncomplete = () => resolve(freed);
      tx.onerror = () => reject(tx.error);
    });
  }
  return {
    async putSong(song) { await put("songs", song.id, song); },
    async getSong(id) { return (await get("songs", id)) || null; },
    async deleteSong(id) { await del("songs", id); },
    async listSongs() {
      const rows = (await all("songs")) || [];
      return rows.sort((a, b) => (b.at || 0) - (a.at || 0));
    },
    async putAudio(id, bytes) {
      const raw = await bytesOf(bytes);
      await put("audio", id, { bytes: raw });
    },
    async getAudio(id) {
      const value = await get("audio", id);
      if (!value) return null;
      if (value.bytes) return bytesOf(value.bytes);
      return bytesOf(value);
    },
    async deleteAudio(id) { await del("audio", id); },
    async putJob(job) { await put("jobs", job.id, job); },
    async getJob(id) { return (await get("jobs", id)) || null; },
    async deleteJob(id) { await del("jobs", id); },
    async listJobs() {
      const rows = (await all("jobs")) || [];
      return rows.sort((a, b) => (a.index || 0) - (b.index || 0) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
    },
    async putWeight(id, bytes) { await put("weights", id, { bytes: await bytesOf(bytes) }); },
    async clearWeights() { return clearCounted("weights"); },
    async putTemp(id, bytes) { await put("temp", id, { bytes: await bytesOf(bytes) }); },
    async deleteTemp(id) { await del("temp", id); },
    async clearTemp() { return clearCounted("temp"); },
    async getMeta(key) { return (await get("meta", key)) ?? null; },
    async setMeta(key, value) { await put("meta", key, value); },
  };
}
