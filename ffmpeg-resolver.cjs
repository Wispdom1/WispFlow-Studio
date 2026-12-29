// ffmpeg-resolver.cjs
// Harici FFmpeg ikilisini güvenli biçimde bulur ve doğrular.
// WispFlow dağıtım paketine GPL-3.0 FFmpeg ikilisi gömülmez; kullanıcının sistemindeki FFmpeg kullanılır.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function isSafeExecutablePath(rawPath) {
    if (!rawPath || typeof rawPath !== 'string') return false;
    const trimmed = rawPath.trim();
    if (!trimmed || trimmed.startsWith('-')) return false;
    if (/[\0\r\n"&|<>^%!]/.test(trimmed)) return false;
    return true;
}

function validateFfmpegBinary(candidatePath, { spawnSyncImpl = spawnSync } = {}) {
    if (!isSafeExecutablePath(candidatePath)) return null;
    const resolved = path.resolve(candidatePath.trim());
    try {
        if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return null;
        const res = spawnSyncImpl(resolved, ['-hide_banner', '-version'], {
            encoding: 'utf8',
            timeout: 5000,
            windowsHide: true,
            shell: false,
        });
        if (res && res.status === 0 && /ffmpeg version/i.test(String(res.stdout || ''))) {
            return resolved;
        }
    } catch (_) {
        return null;
    }
    return null;
}

function findInSystemPath(spawnSyncImpl = spawnSync) {
    const cmd = process.platform === 'win32' ? 'where.exe' : 'which';
    try {
        const res = spawnSyncImpl(cmd, ['ffmpeg'], {
            encoding: 'utf8',
            timeout: 4000,
            windowsHide: true,
            shell: false,
        });
        if (res && res.status === 0 && res.stdout) {
            return String(res.stdout)
                .split(/\r?\n/)
                .map((s) => s.trim())
                .filter(Boolean);
        }
    } catch (_) {}
    return [];
}

function getCommonWindowsPaths() {
    if (process.platform !== 'win32') return [];
    const localAppData = process.env.LOCALAPPDATA || '';
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const programData = process.env.ProgramData || 'C:\\ProgramData';
    return [
        localAppData ? path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe') : '',
        'C:\\ffmpeg\\bin\\ffmpeg.exe',
        path.join(programFiles, 'ffmpeg', 'bin', 'ffmpeg.exe'),
        path.join(programData, 'chocolatey', 'bin', 'ffmpeg.exe'),
    ].filter(Boolean);
}

function resolveFfmpegPath({
    configuredPath = '',
    envPath = process.env.WISPFLOW_FFMPEG_PATH || '',
    isPackaged = false,
    spawnSyncImpl = spawnSync,
    devStaticLoader = null,
} = {}) {
    const candidates = [];

    if (configuredPath) candidates.push({ path: configuredPath, source: 'config' });
    if (envPath) candidates.push({ path: envPath, source: 'env' });

    for (const p of findInSystemPath(spawnSyncImpl)) {
        candidates.push({ path: p, source: 'PATH' });
    }
    for (const p of getCommonWindowsPaths()) {
        candidates.push({ path: p, source: 'system-dir' });
    }

    // Yalnızca paketlenmemiş geliştirme ortamında yerel dev bağımlılığı varsa yedek olarak dene
    if (!isPackaged && typeof devStaticLoader === 'function') {
        try {
            const devPath = devStaticLoader();
            if (devPath) candidates.push({ path: devPath, source: 'dev-optional' });
        } catch (_) {}
    }

    for (const c of candidates) {
        const valid = validateFfmpegBinary(c.path, { spawnSyncImpl });
        if (valid) {
            return { ok: true, path: valid, source: c.source };
        }
    }

    return {
        ok: false,
        path: null,
        error:
            'Sistemde FFmpeg bulunamadı. WispFlow Studio telif ve lisans uyumluluğu nedeniyle FFmpeg ikilisini paketlemez.\n' +
            'Kurmak için terminalde "winget install Gyan.FFmpeg" çalıştırın veya https://ffmpeg.org/download.html adresinden indirip PATH’e ekleyin (ya da WISPFLOW_FFMPEG_PATH tanımlayın).',
    };
}

module.exports = {
    isSafeExecutablePath,
    validateFfmpegBinary,
    resolveFfmpegPath,
};
