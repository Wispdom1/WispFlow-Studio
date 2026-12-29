// Renderer ↔ main köprüsü: preload.cjs'in sunduğu window.electronAPI (contextIsolation açık).
// Tarayıcıda açılırsa `available=false` olur.
const api = typeof window !== 'undefined' ? (window.electronAPI ?? null) : null;
export const available = !!api;

export const invoke = (channel, ...args) => (api ? api.invoke(channel, ...args) : Promise.resolve(null));
export const on = (channel, fn) => (api ? api.on(channel, fn) : () => { });

/** Sürükle-bırak edilen File → disk yolu */
export function pathOfFile(file) {
    try { return (api && api.pathForFile ? api.pathForFile(file) : null) || file.path || null; }
    catch (_) { return file.path || null; }
}

export const kindFromPath = (p) => {
    const ext = String(p).split('.').pop().toLowerCase();
    if (['mp4', 'mkv', 'mov', 'avi', 'webm', 'flv', 'm4v', 'ts'].includes(ext)) return 'video';
    if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'].includes(ext)) return 'audio';
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) return 'image';
    return null;
};
