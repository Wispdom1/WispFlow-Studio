// @ts-nocheck
const { app, BrowserWindow, ipcMain, dialog, shell, protocol } = require('electron');
const path = require('path');
const fs = require('fs');
const { Readable } = require('stream');
const engine = require('./render-engine.cjs');
const licenseManager = require('./license-manager.cjs');
const updateVerifier = require('./update-verifier.cjs');
const ffmpegResolver = require('./ffmpeg-resolver.cjs');
const { isTrustedIpcSender: checkTrustedSender } = require('./ipc-security.cjs');

// Güvenli yerel medya protokolü (webSecurity: true ile video/ses/görsel ve canvas erişimi için)
protocol.registerSchemesAsPrivileged([
    {
        scheme: 'wispflow-media',
        privileges: {
            standard: true,
            secure: true,
            supportFetchAPI: true,
            corsEnabled: true,
            stream: true,
        },
    },
]);

const MEDIA_MIME_TYPES = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.avi': 'video/x-msvideo',
    '.flv': 'video/x-flv',
    '.ts': 'video/mp2t',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.flac': 'audio/flac',
    '.opus': 'audio/opus',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.svg': 'image/svg+xml',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
};

function isAllowedMediaFile(filePath) {
    if (!filePath || typeof filePath !== 'string') return false;
    const ext = path.extname(filePath).toLowerCase();
    return Object.prototype.hasOwnProperty.call(MEDIA_MIME_TYPES, ext);
}

// GPU Donanım Hızlandırma & Akıcı Video Çözücü Desteği (D3D11 / NVDEC / QuickSync)
// Not: Canvas drawImage uyumluluğu için zero-copy ve hardware-overlays KAPALI tutulmalıdır;
// aksi takdirde video karesi tuval (canvas) üzerine çizilirken siyah ekran verir.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-accelerated-video-decode');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport');

let ffmpegPath = null;
let ffmpegLastError = null;

function resolveExternalFfmpeg() {
    const res = ffmpegResolver.resolveFfmpegPath({
        isPackaged: app.isPackaged,
        devStaticLoader: () => {
            try { return engine.fixAsarPath(require('ffmpeg-static')); } catch (_) { return null; }
        },
    });
    if (res.ok) {
        ffmpegPath = res.path;
        ffmpegLastError = null;
    } else {
        ffmpegPath = null;
        ffmpegLastError = res.error;
    }
    return ffmpegPath;
}
resolveExternalFfmpeg();

let mainWindow = null;
let currentRender = null; // { cancel }

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1600,
        height: 960,
        minWidth: 1280,
        minHeight: 760,
        title: 'WispFlow',
        icon: path.join(__dirname, 'assets', 'icon.png'),
        backgroundColor: '#07080c',
        autoHideMenuBar: true,
        show: false,
        center: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            webSecurity: true,
            sandbox: true,
            backgroundThrottling: false,   // oynatma sırasında akıcı kalsın
            autoplayPolicy: 'no-user-gesture-required',
            devTools: !app.isPackaged,
            preload: path.join(__dirname, 'preload.cjs'),
        },
    });

    const reveal = () => {
        if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isVisible()) return;
        mainWindow.show(); mainWindow.focus(); mainWindow.moveTop();
    };
    mainWindow.once('ready-to-show', reveal);
    setTimeout(reveal, 3000); // ready-to-show gelmezse zorla göster

    // Paketlenen üretim ortamında tersine mühendislik ve inceleme araçlarını kilitle
    if (app.isPackaged) {
        mainWindow.webContents.on('devtools-opened', () => {
            mainWindow.webContents.closeDevTools();
        });
        mainWindow.webContents.on('before-input-event', (event, input) => {
            if (input.key === 'F12' ||
                (input.control && input.shift && ['I', 'i', 'J', 'j', 'C', 'c'].includes(input.key)) ||
                (input.control && ['U', 'u'].includes(input.key))) {
                event.preventDefault();
            }
        });
    }

    if (app.isPackaged) mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
    else mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173');

    // Harici sayfalara yönlendirmeyi ve beklenmeyen yeni pencereleri engelle
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https:\/\//i.test(url)) shell.openExternal(url);
        return { action: 'deny' };
    });
    mainWindow.webContents.on('will-navigate', (event, navUrl) => {
        const devOrigin = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
        const isAllowed = app.isPackaged
            ? navUrl.startsWith('file://')
            : navUrl.startsWith(devOrigin);
        if (!isAllowed) event.preventDefault();
    });

    mainWindow.on('closed', () => { mainWindow = null; });
}

function registerMediaProtocol() {
    protocol.handle('wispflow-media', async (request) => {
        try {
            const reqUrl = new URL(request.url);
            const rawPath = reqUrl.searchParams.get('p');
            if (!rawPath) return new Response('Bad Request', { status: 400 });

            const resolved = ensureExtracted(rawPath);
            if (!resolved || !isAllowedMediaFile(resolved)) {
                return new Response('Forbidden', { status: 403 });
            }
            if (!fs.existsSync(resolved)) {
                return new Response('Not Found', { status: 404 });
            }

            const stat = fs.statSync(resolved);
            if (!stat.isFile()) {
                return new Response('Forbidden', { status: 403 });
            }

            const ext = path.extname(resolved).toLowerCase();
            const contentType = MEDIA_MIME_TYPES[ext] || 'application/octet-stream';
            const total = stat.size;
            const baseHeaders = {
                'Content-Type': contentType,
                'Accept-Ranges': 'bytes',
                'Access-Control-Allow-Origin': '*',
            };

            const rangeHeader = request.headers.get('range');
            if (rangeHeader) {
                const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
                if (!match) {
                    return new Response('Range Not Satisfiable', {
                        status: 416,
                        headers: { ...baseHeaders, 'Content-Range': `bytes */${total}` },
                    });
                }
                const start = match[1] ? Number(match[1]) : 0;
                const end = match[2] ? Math.min(total - 1, Number(match[2])) : Math.max(0, total - 1);
                if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
                    return new Response('Range Not Satisfiable', {
                        status: 416,
                        headers: { ...baseHeaders, 'Content-Range': `bytes */${total}` },
                    });
                }
                const chunkSize = end - start + 1;
                const stream = fs.createReadStream(resolved, { start, end });
                return new Response(Readable.toWeb(stream), {
                    status: 206,
                    headers: {
                        ...baseHeaders,
                        'Content-Range': `bytes ${start}-${end}/${total}`,
                        'Content-Length': String(chunkSize),
                    },
                });
            }

            const stream = fs.createReadStream(resolved);
            return new Response(Readable.toWeb(stream), {
                status: 200,
                headers: {
                    ...baseHeaders,
                    'Content-Length': String(total),
                },
            });
        } catch (_) {
            return new Response('Internal Server Error', { status: 500 });
        }
    });
}

app.whenReady().then(() => {
    registerMediaProtocol();
    createWindow();
});
app.on('window-all-closed', () => { if (currentRender) currentRender.cancel(); app.quit(); });

/* ---------------------------------------------------------------- donanım lisansı & bulut aygıt yönetimi */
function isTrustedIpcSender(event) {
    return checkTrustedSender(event, {
        mainWindow,
        isPackaged: app.isPackaged,
        distIndexPath: path.join(__dirname, 'dist', 'index.html'),
        devServerUrl: process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173',
    });
}

ipcMain.handle('get-license-status', async (event) => {
    if (!isTrustedIpcSender(event)) return { activated: false, hwid: '', isAdmin: false, error: 'Yetkisiz IPC göndericisi.' };
    return licenseManager.checkLicenseStatus(app);
});

ipcMain.handle('activate-license', async (event, key) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    return licenseManager.activateLicense(app, key);
});

ipcMain.handle('get-cloud-config', async (event) => {
    if (!isTrustedIpcSender(event)) return { databaseUrl: '', adminHwid: '', isAdmin: false };
    if (!licenseManager.isCurrentUserAdmin(app)) return { databaseUrl: '', adminHwid: '', isAdmin: false };
    return licenseManager.getCloudConfig(app);
});

ipcMain.handle('set-cloud-config', async (event, cfg) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    if (!licenseManager.isCurrentUserAdmin(app)) return { success: false, error: 'Yetkisiz erişim!' };
    return licenseManager.setCloudConfig(app, cfg);
});

ipcMain.handle('admin-get-devices', async (event) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    return licenseManager.fetchCloudDevices(app);
});

ipcMain.handle('admin-add-device', async (event, payload) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    return licenseManager.addCloudDevice(app, payload);
});

ipcMain.handle('admin-toggle-device', async (event, payload) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    return licenseManager.toggleCloudDevice(app, payload);
});

ipcMain.handle('admin-delete-device', async (event, hwid) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    return licenseManager.deleteCloudDevice(app, hwid);
});

ipcMain.handle('admin-is-admin', async (event) => {
    if (!isTrustedIpcSender(event)) return false;
    return licenseManager.isCurrentUserAdmin(app);
});

ipcMain.handle('admin-auth-state', async (event) => {
    if (!isTrustedIpcSender(event)) return { signedIn: false, email: '', uid: '' };
    return licenseManager.getAdminAuthState();
});

ipcMain.handle('admin-auth-login', async (event, creds) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    return licenseManager.adminSignIn(app, creds || {});
});

ipcMain.handle('admin-auth-logout', async (event) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    return licenseManager.adminSignOut();
});

ipcMain.handle('admin-publish-update', async (event, payload) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    return licenseManager.publishCloudUpdate(app, payload);
});

ipcMain.handle('check-update', async (event) => {
    if (!isTrustedIpcSender(event)) return null;
    return licenseManager.fetchCloudUpdate(app);
});

ipcMain.handle('get-update-capability', async (event) => {
    if (!isTrustedIpcSender(event)) return { enabled: false };
    return { enabled: updateVerifier.isAutoUpdateEnabled() };
});

ipcMain.handle('open-external-url', async (event, url) => {
    if (!isTrustedIpcSender(event)) return false;
    if (typeof url === 'string' && /^https:\/\//i.test(url.trim())) {
        shell.openExternal(url.trim());
        return true;
    }
    return false;
});

/* ---------------------------------------------------------------- uygulama içi otomatik güncelleme indirici */
let currentDownloadAbort = null;
const verifiedUpdateStore = updateVerifier.createVerifiedUpdateStore();

function toDirectDownloadUrl(rawUrl) {
    if (!rawUrl) return rawUrl;
    let url = rawUrl.trim();
    // 1. Google Drive link converter
    const gdriveMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (url.includes('drive.google.com') && gdriveMatch) {
        const fileId = gdriveMatch[1];
        return `https://drive.google.com/uc?id=${fileId}&export=download&confirm=t`;
    }
    // 2. Dropbox link converter
    if (url.includes('dropbox.com')) {
        return url.replace(/[?&]dl=0/, '').replace(/\?$/, '') + (url.includes('?') ? '&dl=1' : '?dl=1');
    }
    return url;
}

async function fetchHttpsSafe(rawUrl, options = {}, maxRedirects = 5) {
    let current = String(rawUrl || '').trim();
    for (let i = 0; i <= maxRedirects; i++) {
        if (!/^https:\/\//i.test(current)) {
            throw new Error('Güvenlik nedeniyle yalnızca HTTPS yönlendirmelerine izin verilir.');
        }
        const res = await fetch(current, { ...options, redirect: 'manual' });
        if (res.status >= 300 && res.status < 400) {
            const loc = res.headers.get('location');
            if (!loc) return res;
            current = new URL(loc, current).toString();
            continue;
        }
        return res;
    }
    throw new Error('Çok fazla yönlendirme.');
}

ipcMain.handle('start-in-app-update', async (event, { downloadUrl, version, sizeMB, sha256, signature }) => {
    if (!isTrustedIpcSender(event)) {
        return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    }
    if (!updateVerifier.isAutoUpdateEnabled()) {
        return {
            success: false,
            disabled: true,
            error: 'Otomatik güncelleme güvenlik nedeniyle devre dışı: Güvenilir Ed25519 açık anahtarı yapılandırılmamış.',
        };
    }
    if (!downloadUrl) return { success: false, error: 'İndirme bağlantısı boş.' };
    downloadUrl = toDirectDownloadUrl(downloadUrl);
    if (!/^https:\/\//i.test(downloadUrl)) {
        return { success: false, error: 'Güvenlik nedeniyle yalnızca HTTPS güncelleme bağlantıları desteklenir.' };
    }
    const cleanSha = String(sha256 || '').trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(cleanSha)) {
        return { success: false, error: 'Otomatik güncelleme güvenlik doğrulaması: Geçerli SHA-256 özeti sağlanmamış.' };
    }
    if (!signature || typeof signature !== 'string' || !signature.trim()) {
        return { success: false, error: 'Otomatik güncelleme güvenlik doğrulaması: Ed25519 dijital imza eksik.' };
    }

    const controller = new AbortController();
    currentDownloadAbort = controller;

    const tempDir = app.getPath('temp');
    const safeVer = String(version || 'latest').replace(/[^a-zA-Z0-9._-]/g, '');
    const isAsar = downloadUrl.toLowerCase().includes('.asar');
    const isZip = !isAsar && downloadUrl.toLowerCase().includes('.zip');
    const ext = isAsar ? 'asar' : isZip ? 'zip' : 'exe';
    const fileName = `WispFlow_Update_${safeVer}.${ext}`;
    const destPath = path.join(tempDir, fileName);

    try {
        let res = await fetchHttpsSafe(downloadUrl, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            }
        });

        // Google Drive büyük dosya onay ekranı (Virüs taraması uyarısı) bypass
        const cType = (res.headers.get('content-type') || '').toLowerCase();
        if (cType.includes('text/html') && downloadUrl.includes('google.com')) {
            const html = await res.text();
            const confirmMatch = html.match(/confirm=([a-zA-Z0-9_-]+)/) || html.match(/name="confirm"\s+value="([^"]+)"/);
            const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/);
            const gdriveMatch = downloadUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
            if (confirmMatch && gdriveMatch) {
                const fileId = gdriveMatch[1];
                const confirmToken = confirmMatch[1];
                const uuid = uuidMatch ? uuidMatch[1] : '';
                const cookie = (res.headers.getSetCookie ? res.headers.getSetCookie().join('; ') : res.headers.get('set-cookie')) || '';
                const secondUrl = `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=${confirmToken}${uuid ? '&uuid=' + uuid : ''}`;
                
                res = await fetchHttpsSafe(secondUrl, {
                    signal: controller.signal,
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        'Cookie': cookie,
                    }
                });
            }
        }

        if (!res.ok) {
            return { success: false, error: `İndirme sunucusu yanıt vermedi: HTTP ${res.status}` };
        }

        const contentLength = Number(res.headers.get('content-length')) || 0;
        const totalExpected = contentLength > 0 ? contentLength : (Number(sizeMB) || 50) * 1024 * 1024;

        const fileStream = fs.createWriteStream(destPath);
        const reader = res.body.getReader();

        let transferred = 0;
        let lastReportTime = Date.now();
        let lastTransferred = 0;
        let speedMBps = 0;

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            transferred += value.length;
            fileStream.write(Buffer.from(value));

            const now = Date.now();
            const elapsed = (now - lastReportTime) / 1000;
            if (elapsed >= 0.3) {
                speedMBps = +(((transferred - lastTransferred) / (1024 * 1024)) / elapsed).toFixed(1);
                lastReportTime = now;
                lastTransferred = transferred;

                const percent = Math.min(100, Math.round((transferred / totalExpected) * 100));
                const transferredMB = +(transferred / (1024 * 1024)).toFixed(1);
                const totalMB = +(totalExpected / (1024 * 1024)).toFixed(1);

                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('update-download-progress', {
                        percent,
                        transferredMB,
                        totalMB,
                        speedMBps,
                    });
                }
            }
        }

        fileStream.end();
        await new Promise((resolve) => fileStream.on('finish', resolve));

        // ── DOSYA TÜRÜNÜ MAGIC BYTES (İÇERİK) İLE TESPİT ET ──────────────────────
        // Google Drive linklerinde dosya adı ve uzantısı URL'de bulunmaz.
        // Bu yüzden dosyanın ilk 4 baytına bakarak gerçek türünü anlıyoruz!
        let detectedKind = isAsar ? 'asar' : (isZip ? 'zip' : 'exe');
        try {
            const fd = fs.openSync(destPath, 'r');
            const head = Buffer.alloc(8);
            fs.readSync(fd, head, 0, 8, 0);
            fs.closeSync(fd);

            // ASAR Format: İlk 4 bayt 04 00 00 00
            if (head[0] === 4 && head[1] === 0 && head[2] === 0 && head[3] === 0) {
                detectedKind = 'asar';
            }
            // ZIP Format: PK (0x50 0x4B)
            else if (head[0] === 0x50 && head[1] === 0x4B) {
                detectedKind = 'zip';
            }
            // EXE Format: MZ (0x4D 0x5A)
            else if (head[0] === 0x4D && head[1] === 0x5A) {
                detectedKind = 'exe';
            }
        } catch (_) {}

        // Eğer dosya aslında asar arşivi ama .exe olarak kaydedilmişse, uzantısını düzelt
        let finalPath = destPath;
        if (detectedKind === 'asar' && !destPath.toLowerCase().endsWith('.asar')) {
            finalPath = destPath.replace(/\.[a-zA-Z0-9]+$/, '.asar');
            try {
                if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
                fs.renameSync(destPath, finalPath);
            } catch (_) {
                finalPath = destPath;
            }
        } else if (detectedKind === 'zip' && !destPath.toLowerCase().endsWith('.zip')) {
            finalPath = destPath.replace(/\.[a-zA-Z0-9]+$/, '.zip');
            try {
                if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
                fs.renameSync(destPath, finalPath);
            } catch (_) {
                finalPath = destPath;
            }
        }

        const check = updateVerifier.verifyUpdatePackage({
            filePath: finalPath,
            expectedSha256: cleanSha,
            version,
            signature,
        });
        if (!check.ok) {
            try { if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath); } catch (_) {}
            currentDownloadAbort = null;
            return { success: false, error: check.error };
        }

        verifiedUpdateStore.record(finalPath, {
            sha256: check.sha256,
            version: String(version || ''),
            signature: String(signature || ''),
        });

        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-download-progress', {
                percent: 100,
                transferredMB: +(transferred / (1024 * 1024)).toFixed(1),
                totalMB: +(transferred / (1024 * 1024)).toFixed(1),
                speedMBps: 0,
            });
        }

        currentDownloadAbort = null;
        return { success: true, filePath: finalPath, isAsar: detectedKind === 'asar', sha256: check.sha256 };
    } catch (err) {
        currentDownloadAbort = null;
        try { if (fs.existsSync(destPath)) fs.unlinkSync(destPath); } catch (_) {}
        if (err.name === 'AbortError') {
            return { success: false, aborted: true };
        }
        return { success: false, error: 'İndirme hatası: ' + err.message };
    }
});

ipcMain.handle('cancel-in-app-update', async (event) => {
    if (!isTrustedIpcSender(event)) return false;
    if (currentDownloadAbort) {
        currentDownloadAbort.abort();
        currentDownloadAbort = null;
        return true;
    }
    return false;
});

ipcMain.handle('apply-in-app-update', async (event, { filePath, isAsar }) => {
    if (!isTrustedIpcSender(event)) {
        return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    }
    if (!filePath || typeof filePath !== 'string') {
        return { success: false, error: 'Güncelleme dosyası bulunamadı.' };
    }
    const resolvedPath = path.resolve(filePath);
    const resolvedTemp = path.resolve(app.getPath('temp'));
    const inTempDir = resolvedPath.toLowerCase().startsWith(resolvedTemp.toLowerCase() + path.sep);
    if (!inTempDir || /["&|<>^%!\r\n]/.test(resolvedPath) || !fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
        return { success: false, error: 'Geçersiz veya güvenli olmayan güncelleme dosya yolu.' };
    }
    const applyCheck = verifiedUpdateStore.verifyBeforeApply(resolvedPath);
    if (!applyCheck.ok) {
        return { success: false, error: applyCheck.error };
    }
    filePath = resolvedPath;

    try {
        let isPatchAsar = isAsar || filePath.toLowerCase().endsWith('.asar');

        // Dosya başlığını (Magic Bytes) kontrol et — adı .exe olsa bile ASAR ise tespit et!
        try {
            const fd = fs.openSync(filePath, 'r');
            const head = Buffer.alloc(4);
            fs.readSync(fd, head, 0, 4, 0);
            fs.closeSync(fd);
            if (head[0] === 4 && head[1] === 0 && head[2] === 0 && head[3] === 0) {
                isPatchAsar = true;
            }
        } catch (_) {}

        // ── YÖNTEM 1: app.asar swap (Hafif güncelleme, ~15MB, KURULUMSUZ & ANINDA) ─────────
        if (isPatchAsar) {
            if (!app.isPackaged) {
                return { success: false, error: 'Geliştirici ortamında asar güncellemesi uygulanamaz. Paketli sürümde çalışır.' };
            }

            const resourcesDir = process.resourcesPath;
            const targetAsar = path.join(resourcesDir, 'app.asar');
            const backupAsar = path.join(resourcesDir, 'app.asar.bak');
            const exePath = process.execPath;
            const tempDir = app.getPath('temp');
            const updaterBat = path.join(tempDir, `wispflow_updater_${Date.now()}.bat`);

            // Windows dosya kilidi çözümü:
            // Electron kapandıktan hemen sonra arka planda çalışarak dosyayı kopyalar ve uygulamayı yeniden başlatır.
            // timeout /t 3: Electron ve Chromium'un tüm process'lerinin tamamen kapanması için yeterli süre
            // copy başarısız olursa (dosya hâlâ kilitliyse) 2 kez daha dener, sonra WispFlow'u AÇMAZ (eski sürüm açılmasın)
            const batContent = [
                '@echo off',
                'chcp 65001 >nul',
                'timeout /t 3 /nobreak >nul',
                `if exist "${targetAsar}" ( copy /y "${targetAsar}" "${backupAsar}" >nul )`,
                // İlk deneme
                `copy /y "${filePath}" "${targetAsar}" >nul`,
                'if %ERRORLEVEL% NEQ 0 (',
                '    timeout /t 2 /nobreak >nul',
                `    copy /y "${filePath}" "${targetAsar}" >nul`,
                ')',
                'if %ERRORLEVEL% NEQ 0 (',
                '    timeout /t 3 /nobreak >nul',
                `    copy /y "${filePath}" "${targetAsar}" >nul`,
                ')',
                // Sadece başarılıysa eski güncelleme dosyasını sil ve uygulamayı aç
                'if %ERRORLEVEL% EQU 0 (',
                `    del /f /q "${filePath}" >nul 2>nul`,
                `    start "" "${exePath}"`,
                ') else (',
                '    echo Guncelleme uygulanamadi: Dosya kilidi acilamadi. >nul',
                ')',
                '(goto) 2>nul & del "%~f0"',
                'exit'
            ].join('\r\n');

            fs.writeFileSync(updaterBat, batContent, 'utf8');

            const { spawn } = require('child_process');
            const child = spawn('cmd.exe', ['/c', updaterBat], {
                detached: true,
                stdio: 'ignore',
                windowsHide: true,
            });
            child.unref();

            setTimeout(() => {
                app.exit(0);
            }, 800);

            return { success: true };
        }

        // ── YÖNTEM 2: Tam kurulum (.exe / .zip) — Windows UAC (Yönetici İzni) Uyumlu ──────
        const isZip = filePath.toLowerCase().endsWith('.zip');
        if (isZip) {
            await shell.openPath(filePath);
            return { success: true };
        }

        // shell.openPath, Windows UAC ("Yönetici Olarak Çalıştır") onayını sorunsuz tetikler
        const openErr = await shell.openPath(filePath);
        if (openErr) {
            // Alternatif: cmd.exe /c start "" "filePath"
            const { spawn } = require('child_process');
            const child = spawn('cmd.exe', ['/c', 'start', '""', filePath], {
                detached: true,
                stdio: 'ignore',
                windowsHide: true,
            });
            child.unref();
        }

        setTimeout(() => app.quit(), 800);
        return { success: true };

    } catch (err) {
        return { success: false, error: 'Güncelleme uygulanamadı: ' + err.message };
    }
});

ipcMain.handle('rollback-asar-update', async (event) => {
    if (!isTrustedIpcSender(event)) return { success: false, error: 'Yetkisiz IPC göndericisi.' };
    try {
        if (!app.isPackaged) return { success: false, error: 'Sadece paketli sürümde geçerlidir.' };
        const resourcesDir = process.resourcesPath;
        const targetAsar = path.join(resourcesDir, 'app.asar');
        const backupAsar = path.join(resourcesDir, 'app.asar.bak');
        if (!fs.existsSync(backupAsar)) return { success: false, error: 'Geri dönülecek yedek (.bak) bulunamadı.' };

        const exePath = process.execPath;
        const tempDir = app.getPath('temp');
        const rollbackBat = path.join(tempDir, `wispflow_rollback_${Date.now()}.bat`);

        const batContent = [
            '@echo off',
            'chcp 65001 >nul',
            'timeout /t 3 /nobreak >nul',
            `copy /y "${backupAsar}" "${targetAsar}" >nul`,
            'if %ERRORLEVEL% NEQ 0 (',
            '    timeout /t 2 /nobreak >nul',
            `    copy /y "${backupAsar}" "${targetAsar}" >nul`,
            ')',
            'if %ERRORLEVEL% EQU 0 (',
            `    start "" "${exePath}"`,
            ')',
            '(goto) 2>nul & del "%~f0"',
            'exit'
        ].join('\r\n');

        fs.writeFileSync(rollbackBat, batContent, 'utf8');

        const { spawn } = require('child_process');
        const child = spawn('cmd.exe', ['/c', rollbackBat], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
        });
        child.unref();

        setTimeout(() => {
            app.exit(0);
        }, 300);

        return { success: true };
    } catch (err) {
        return { success: false, error: err.message };
    }
});

const needFfmpeg = () => {
    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
        resolveExternalFfmpeg();
    }
    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
        throw new Error(ffmpegLastError || 'Sistemde FFmpeg bulunamadı. Lütfen FFmpeg kurup PATH’e ekleyin veya WISPFLOW_FFMPEG_PATH tanımlayın.');
    }
    return ffmpegPath;
};

/* ---------------------------------------------------------------- medya seçimi */
const FILTERS = {
    video: [{ name: 'Video', extensions: ['mp4', 'mkv', 'mov', 'avi', 'webm', 'flv', 'm4v', 'ts'] }],
    audio: [{ name: 'Ses', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'] }],
    image: [{ name: 'Görsel', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }],
    any: [
        { name: 'Tüm Medya', extensions: ['mp4', 'mkv', 'mov', 'avi', 'webm', 'flv', 'm4v', 'ts', 'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] },
    ],
};

ipcMain.handle('select-media-files', async (event, type = 'video', multi = true) => {
    if (!isTrustedIpcSender(event)) return [];
    const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Medya Seç',
        filters: FILTERS[type] || FILTERS.any,
        properties: multi ? ['openFile', 'multiSelections'] : ['openFile'],
    });
    if (result.canceled) return [];
    return result.filePaths;
});

function normalizeFsPath(file) {
    if (!file || typeof file !== 'string') return file;
    let p = file.trim();
    if (p.startsWith('file://')) {
        try {
            p = decodeURIComponent(p.replace(/^file:\/\/\/?/, ''));
            if (!/^[a-zA-Z]:/.test(p) && /^\/[a-zA-Z]:/.test(p)) {
                p = p.slice(1);
            }
        } catch (_) {}
    }
    p = path.normalize(p);
    if (!path.isAbsolute(p)) {
        const bundled = getBundledLibraryRoot();
        if (bundled && fs.existsSync(path.join(bundled, p))) {
            p = path.join(bundled, p);
        } else if (fs.existsSync(path.join(__dirname, p))) {
            p = path.join(__dirname, p);
        }
    }
    return p;
}

function ensureExtracted(file) {
    if (!file || typeof file !== 'string') return file;
    const p = normalizeFsPath(file);
    const fixed = engine.fixAsarPath(p);
    if (fs.existsSync(fixed)) return fixed;

    // Eğer asar.unpacked henüz yoksa (eski sürüm / patch öncesi), tekil dosyayı temp'e çıkar
    if (p.includes('app.asar')) {
        try {
            const tempDir = path.join(app.getPath('temp'), 'wispflow-assets');
            const parts = p.split('app.asar');
            const rel = parts[1].replace(/^[\\/]/, '');
            const dest = path.join(tempDir, rel);
            if (!fs.existsSync(dest)) {
                fs.mkdirSync(path.dirname(dest), { recursive: true });
                fs.writeFileSync(dest, fs.readFileSync(p));
            }
            return dest;
        } catch (_) {}
    }
    return fixed;
}

ipcMain.handle('resolve-path', async (event, file) => (isTrustedIpcSender(event) ? ensureExtracted(file) : null));

/* ---------------------------------------------------------------- analiz */
ipcMain.handle('probe-media', async (event, file) => {
    if (!isTrustedIpcSender(event)) return { ok: false, duration: 0, width: 0, height: 0, fps: 0, hasVideo: false, hasAudio: false, error: 'Yetkisiz IPC göndericisi.' };
    try {
        const realPath = ensureExtracted(file);
        const info = await engine.probeMedia(needFfmpeg(), realPath);
        if (info) info.realPath = realPath;
        return info;
    } catch (err) {
        console.error('probe-media error:', err);
        return { ok: false, duration: 0, width: 0, height: 0, fps: 0, hasVideo: false, hasAudio: false, error: err.message };
    }
});
ipcMain.handle('extract-waveform', async (event, file, duration) => (isTrustedIpcSender(event) ? engine.extractWaveform(needFfmpeg(), ensureExtracted(file), duration) : null));
ipcMain.handle('media-thumb', async (event, file, at) => (isTrustedIpcSender(event) ? engine.mediaThumb(needFfmpeg(), ensureExtracted(file), at) : null));

let encoderCache = null;
ipcMain.handle('detect-encoders', async (event) => {
    if (!isTrustedIpcSender(event)) return [];
    if (!encoderCache) encoderCache = await engine.detectEncoders(needFfmpeg());
    return encoderCache;
});

/* ---------------------------------------------------------------- render */
ipcMain.handle('start-render', async (event, spec) => {
    if (!isTrustedIpcSender(event)) return { error: 'Yetkisiz IPC göndericisi.' };
    if (currentRender) return { error: 'Zaten bir render çalışıyor.' };
    let ff;
    try { ff = needFfmpeg(); } catch (e) { return { error: e.message }; }

    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    const save = await dialog.showSaveDialog(mainWindow, {
        title: `${spec.outW}x${spec.outH} MP4 olarak kaydet`,
        defaultPath: `WispFlow_${spec.outW}x${spec.outH}_${stamp}.mp4`,
        filters: [{ name: 'MP4 Video', extensions: ['mp4'] }],
    });
    if (save.canceled || !save.filePath) return { canceled: true };

    const handle = engine.startRender({
        ffmpegPath: ff,
        spec,
        outputPath: save.filePath,
        onProgress: (p) => { if (!event.sender.isDestroyed()) event.sender.send('render-progress', p); },
    });
    currentRender = handle;
    try {
        return await handle.promise;
    } catch (e) {
        return { error: e.message };
    } finally {
        currentRender = null;
    }
});

ipcMain.handle('cancel-render', async (event) => { if (!isTrustedIpcSender(event)) return false; if (currentRender) currentRender.cancel(); return true; });
ipcMain.handle('reveal-file', async (event, p) => {
    if (!isTrustedIpcSender(event)) return false;
    if (typeof p === 'string' && fs.existsSync(p)) shell.showItemInFolder(p);
    return true;
});

/* ---------------------------------------------------------------- proje dosyası + otomatik kayıt */
ipcMain.handle('save-project', async (event, json, existingPath) => {
    if (!isTrustedIpcSender(event)) return null;
    let target = existingPath;
    if (target) {
        const ext = path.extname(String(target)).toLowerCase();
        if (!['.wispflow', '.wispcut', '.json'].includes(ext)) {
            throw new Error('Geçersiz proje dosya uzantısı.');
        }
    }
    if (!target) {
        const r = await dialog.showSaveDialog(mainWindow, {
            title: 'Projeyi Kaydet',
            defaultPath: 'proje.wispflow',
            filters: [{ name: 'WispFlow Projesi (*.wispflow, *.wispcut)', extensions: ['wispflow', 'wispcut'] }],
        });
        if (r.canceled || !r.filePath) return null;
        target = r.filePath;
    }
    fs.writeFileSync(target, json, 'utf8');
    return { path: target };
});

ipcMain.handle('open-project', async (event) => {
    if (!isTrustedIpcSender(event)) return null;
    const r = await dialog.showOpenDialog(mainWindow, {
        title: 'Proje Aç',
        filters: [{ name: 'WispFlow Projesi (*.wispflow, *.wispcut)', extensions: ['wispflow', 'wispcut'] }],
        properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    return { path: r.filePaths[0], json: fs.readFileSync(r.filePaths[0], 'utf8') };
});

const autosavePath = () => path.join(app.getPath('userData'), 'autosave.wispflow');
ipcMain.handle('autosave-write', async (event, json) => { if (!isTrustedIpcSender(event)) return false; try { fs.writeFileSync(autosavePath(), json, 'utf8'); return true; } catch (_) { return false; } });
ipcMain.handle('autosave-read', async (event) => {
    if (!isTrustedIpcSender(event)) return null;
    try {
        if (fs.existsSync(autosavePath())) return fs.readFileSync(autosavePath(), 'utf8');
        const legacy = path.join(app.getPath('userData'), 'autosave.wispcut');
        if (fs.existsSync(legacy)) return fs.readFileSync(legacy, 'utf8');
        return null;
    } catch (_) { return null; }
});
ipcMain.handle('read-file-bytes', async (event, p) => {
    if (!isTrustedIpcSender(event)) return null;
    try {
        const resolved = ensureExtracted(p);
        if (!resolved || !isAllowedMediaFile(resolved)) return null;
        return fs.readFileSync(resolved);
    } catch (_) {
        return null;
    }
});
ipcMain.handle('path-exists', async (event, files) => (isTrustedIpcSender(event) ? (files || []).map((f) => fs.existsSync(f)) : []));

/* ---------------------------------------------------------------- kalıcı efekt / ses / görsel / video kütüphanesi */
const libraryRoot = () => path.join(app.getPath('userData'), 'library');
const manifestPath = () => path.join(libraryRoot(), 'manifest.json');
const readManifest = () => {
    try { return JSON.parse(fs.readFileSync(manifestPath(), 'utf8')); }
    catch (_) { return { items: [] }; }
};
const writeManifest = (m) => {
    fs.mkdirSync(libraryRoot(), { recursive: true });
    fs.writeFileSync(manifestPath(), JSON.stringify(m, null, 2), 'utf8');
};

function getBundledLibraryRoot() {
    const unpacked = path.join(process.resourcesPath || '', 'app.asar.unpacked', 'assets', 'library');
    if (fs.existsSync(unpacked)) return unpacked;
    const local = path.join(__dirname, 'assets', 'library');
    if (fs.existsSync(local)) return local;
    return null;
}

function scanBundledAssets() {
    const root = getBundledLibraryRoot();
    if (!root) return [];
    const items = [];
    const EXT_KIND = {
        mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', aac: 'audio', flac: 'audio',
        png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image',
        mp4: 'video', mov: 'video', webm: 'video', mkv: 'video',
    };

    function walk(dir, category) {
        try {
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const ent of entries) {
                const full = path.join(dir, ent.name);
                if (ent.isDirectory()) {
                    walk(full, ent.name);
                } else if (ent.isFile()) {
                    const ext = path.extname(ent.name).slice(1).toLowerCase();
                    const kind = EXT_KIND[ext];
                    if (kind) {
                        const name = path.parse(ent.name).name;
                        items.push({
                            id: 'bundled-' + kind + '-' + ent.name.replace(/[^\w.-]/g, '_'),
                            kind,
                            name,
                            category: category || 'Paket',
                            path: full,
                            builtin: true,
                            ext,
                        });
                    }
                }
            }
        } catch (_) {}
    }

    walk(root, 'Paket');
    return items;
}

ipcMain.handle('library-list', async (event) => {
    if (!isTrustedIpcSender(event)) return [];
    const man = readManifest();
    const userItems = (man.items || []).filter((it) => it && it.path && fs.existsSync(it.path));
    const bundledItems = scanBundledAssets();
    const seen = new Set();
    const result = [];
    for (const it of [...bundledItems, ...userItems]) {
        if (!seen.has(it.path)) {
            seen.add(it.path);
            result.push(it);
        }
    }
    return result;
});

ipcMain.handle('library-write', async (event, payload) => {
    if (!isTrustedIpcSender(event) || !payload || !payload.id || !payload.bytes) return null;
    const kind = payload.kind === 'audio' ? 'audio' : 'image';
    const ext = String(payload.ext || (kind === 'audio' ? 'wav' : 'png')).replace(/[^a-z0-9]/gi, '') || 'bin';
    const dir = path.join(libraryRoot(), kind);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${String(payload.id).replace(/[^\w.-]/g, '_')}.${ext}`);
    fs.writeFileSync(file, Buffer.from(payload.bytes));
    const item = {
        id: payload.id, kind, name: payload.name || payload.id, category: payload.category || '',
        path: file, builtin: !!payload.builtin, ext,
    };
    const man = readManifest();
    man.items = (man.items || []).filter((x) => x.id !== item.id).concat(item);
    writeManifest(man);
    return item;
});

ipcMain.handle('library-add', async (event, kind = 'audio') => {
    if (!isTrustedIpcSender(event)) return [];
    const k = kind === 'video' ? 'video' : kind === 'image' ? 'image' : 'audio';
    const result = await dialog.showOpenDialog(mainWindow, {
        title: k === 'video' ? 'Kütüphaneye video/animasyon ekle' : k === 'image' ? 'Kütüphaneye görsel ekle' : 'Kütüphaneye ses ekle',
        filters: FILTERS[k] || FILTERS.any,
        properties: ['openFile', 'multiSelections'],
    });
    if (result.canceled) return [];
    const man = readManifest();
    const added = [];
    for (const src of result.filePaths) {
        const ext = path.extname(src).slice(1).toLowerCase() || 'bin';
        const id = `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        const dir = path.join(libraryRoot(), k);
        fs.mkdirSync(dir, { recursive: true });
        const dest = path.join(dir, `${id}.${ext}`);
        fs.copyFileSync(src, dest);
        const item = { id, kind: k, name: path.basename(src), category: 'özel', path: dest, builtin: false, ext };
        man.items = (man.items || []).filter((x) => x.id !== item.id).concat(item);
        added.push(item);
    }
    writeManifest(man);
    return added;
});

ipcMain.handle('library-remove', async (event, id) => {
    if (!isTrustedIpcSender(event)) return false;
    const man = readManifest();
    const it = (man.items || []).find((x) => x.id === id);
    if (!it || it.builtin) return false;
    try { fs.unlinkSync(it.path); } catch (_) { /* yok */ }
    man.items = (man.items || []).filter((x) => x.id !== id);
    writeManifest(man);
    return true;
});

/* ---------------------------------------------------------------- otomatik transkripsiyon (Yerel Whisper Worker) */
// Bağımsız worker child process'te çalışır — Main Process / UI event loop'unu ASLA kilitlemez!
// "Yanıt Vermiyor" hatası tamamen önlenmiştir.
let activeTranscribeWorker = null;

ipcMain.handle('transcribe-video', async (event, opts) => {
    if (!isTrustedIpcSender(event)) return { ok: false, error: 'Yetkisiz IPC göndericisi.' };
    const videoPath = opts && opts.videoPath;
    const modelSize = (opts && opts.modelSize) || 'tiny';
    const language = (opts && opts.language) || 'auto';
    const wordLevel = !!(opts && opts.wordLevel);

    if (activeTranscribeWorker) return { error: 'Zaten bir altyazı işlemi devam ediyor.' };
    let ff;
    try { ff = needFfmpeg(); } catch (e) { return { error: e.message }; }

    const whisperCache = path.join(app.getPath('userData'), 'whisper-cache');
    fs.mkdirSync(whisperCache, { recursive: true });

    return new Promise((resolve) => {
        const { fork } = require('child_process');
        const workerScript = path.join(__dirname, 'transcribe-worker.cjs');

        const safeWorkerEnv = {};
        for (const k of ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'APPDATA', 'LOCALAPPDATA', 'HOME', 'USERPROFILE', 'HF_HOME', 'TRANSFORMERS_CACHE']) {
            if (process.env[k] !== undefined) safeWorkerEnv[k] = process.env[k];
        }
        const worker = fork(workerScript, [], {
            silent: false,
            env: safeWorkerEnv,
        });

        activeTranscribeWorker = worker;

        worker.on('message', (msg) => {
            if (!msg) return;
            if (msg.type === 'progress') {
                try {
                    if (!event.sender.isDestroyed()) {
                        event.sender.send('transcribe-progress', { msg: msg.msg, pct: msg.pct });
                    }
                } catch (_) {}
            } else if (msg.type === 'done') {
                activeTranscribeWorker = null;
                resolve({ ok: true, segments: msg.segments });
            } else if (msg.type === 'error') {
                activeTranscribeWorker = null;
                resolve({ ok: false, error: msg.error || 'Transkripsiyon hatası oluştu.' });
            }
        });

        worker.on('error', (err) => {
            activeTranscribeWorker = null;
            resolve({ ok: false, error: 'Worker başlatılamadı: ' + err.message });
        });

        worker.on('exit', (code) => {
            if (activeTranscribeWorker === worker) {
                activeTranscribeWorker = null;
                resolve({ ok: false, error: 'İşlem beklenmedik şekilde sonlandı (kod: ' + code + ')' });
            }
        });

        worker.send({
            type: 'start',
            payload: {
                videoPath,
                modelSize,
                language,
                wordLevel,
                ffmpegPath: ff,
                whisperCache,
            },
        });
    });
});

ipcMain.handle('cancel-transcribe', async (event) => {
    if (!isTrustedIpcSender(event)) return false;
    if (activeTranscribeWorker) {
        try {
            activeTranscribeWorker.send({ type: 'cancel' });
            setTimeout(() => {
                if (activeTranscribeWorker) {
                    try { activeTranscribeWorker.kill('SIGKILL'); } catch (_) {}
                    activeTranscribeWorker = null;
                }
            }, 300);
        } catch (_) {
            try { activeTranscribeWorker.kill('SIGKILL'); } catch (_) {}
            activeTranscribeWorker = null;
        }
    }
    return true;
});

