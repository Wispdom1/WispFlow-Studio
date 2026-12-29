import { invoke } from './ipc.js';
import { toFileUrl } from './util.js';

// Görseller diskten bayt olarak okunup Blob URL'ye çevrilir → canvas asla "tainted" olmaz (export güvenli)
const cache = new Map();

export function loadImage(path) {
    if (cache.has(path)) return cache.get(path);
    const p = (async () => {
        let url;
        try {
            const bytes = await invoke('read-file-bytes', path);
            url = bytes ? URL.createObjectURL(new Blob([bytes])) : toFileUrl(path);
        } catch (_) { url = toFileUrl(path); }
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
    })().catch(() => null);
    cache.set(path, p);
    return p;
}
