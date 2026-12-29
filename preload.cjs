// Güvenli köprü: renderer sadece izin verilen kanalları kullanabilir (contextIsolation: true)
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const INVOKE = new Set([
    'select-media-files', 'probe-media', 'extract-waveform', 'media-thumb', 'detect-encoders', 'read-file-bytes', 'path-exists', 'resolve-path',
    'start-render', 'cancel-render', 'reveal-file',
    'save-project', 'open-project', 'autosave-write', 'autosave-read',
    'library-list', 'library-write', 'library-add', 'library-remove',
    'transcribe-video', 'cancel-transcribe',
    // Lisans & Yönetici Kanalları
    'get-license-status', 'activate-license',
    'get-cloud-config', 'set-cloud-config',
    'admin-get-devices', 'admin-add-device', 'admin-toggle-device', 'admin-delete-device', 'admin-is-admin',
    'admin-auth-state', 'admin-auth-login', 'admin-auth-logout',
    'admin-publish-update', 'check-update', 'get-update-capability', 'open-external-url',
    'start-in-app-update', 'cancel-in-app-update', 'apply-in-app-update', 'rollback-asar-update',
]);
const ON = new Set(['render-progress', 'transcribe-progress', 'update-download-progress']);

contextBridge.exposeInMainWorld('electronAPI', {
    invoke: (channel, ...args) => {
        if (!INVOKE.has(channel)) return Promise.reject(new Error(`İzin verilmeyen kanal: ${channel}`));
        return ipcRenderer.invoke(channel, ...args);
    },
    on: (channel, fn) => {
        if (!ON.has(channel)) return () => { };
        const handler = (_, payload) => fn(payload);
        ipcRenderer.on(channel, handler);
        return () => ipcRenderer.removeListener(channel, handler);
    },
    pathForFile: (file) => { try { return webUtils.getPathForFile(file); } catch (_) { return null; } },
});
