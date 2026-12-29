// ipc-security.cjs
// Electron IPC gönderici doğrulama yardımcısı (ana pencere, ana frame ve köken kontrolü).

const path = require('path');
const { URL, fileURLToPath } = require('url');

function isTrustedIpcSender(event, { mainWindow, isPackaged, distIndexPath, devServerUrl }) {
    if (!event || !mainWindow || (typeof mainWindow.isDestroyed === 'function' && mainWindow.isDestroyed())) {
        return false;
    }
    const wc = mainWindow.webContents;
    if (!wc || event.sender !== wc) {
        return false;
    }

    // Alt frame / iframe çağrılarını engelle (yalnızca ana frame'e izin ver)
    const frame = event.senderFrame;
    if (!frame) return false;
    if (wc.mainFrame && frame !== wc.mainFrame) {
        return false;
    }

    const frameUrl = typeof frame.url === 'string' ? frame.url : '';
    if (!frameUrl) return false;

    try {
        const parsed = new URL(frameUrl);
        if (isPackaged) {
            if (parsed.protocol !== 'file:') return false;
            const resolvedFrame = path.resolve(fileURLToPath(parsed));
            const resolvedDist = path.resolve(distIndexPath);
            return resolvedFrame.toLowerCase() === resolvedDist.toLowerCase();
        }

        const expected = new URL(devServerUrl || 'http://localhost:5173');
        return parsed.origin === expected.origin;
    } catch (_) {
        return false;
    }
}

module.exports = { isTrustedIpcSender };
