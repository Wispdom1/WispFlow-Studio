const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { isTrustedIpcSender } = require('../ipc-security.cjs');
const lm = require('../license-manager.cjs');

function makeTempConfigApp(cfg) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wispflow-p2-'));
    fs.writeFileSync(path.join(dir, 'cloud-config.json'), JSON.stringify(cfg), 'utf8');
    return {
        dir,
        app: { getPath: () => dir },
        cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
    };
}

test('isTrustedIpcSender blocks non-mainWindow, iframes, unexpected file://, spoofed dev URLs, closed windows, and navigated pages', () => {
    const distIndexPath = path.resolve(__dirname, '..', 'dist', 'index.html');
    const distUrl = pathToFileURL(distIndexPath).toString();
    const mainFrame = { url: distUrl };
    const mainWc = { mainFrame };
    const mainWindow = { webContents: mainWc, isDestroyed: () => false };

    // 1. Valid packaged sender
    assert.equal(isTrustedIpcSender({ sender: mainWc, senderFrame: mainFrame }, { mainWindow, isPackaged: true, distIndexPath }), true);

    // 2. Different webContents
    assert.equal(isTrustedIpcSender({ sender: {}, senderFrame: mainFrame }, { mainWindow, isPackaged: true, distIndexPath }), false);

    // 3. Subframe / iframe
    assert.equal(isTrustedIpcSender({ sender: mainWc, senderFrame: { url: distUrl } }, { mainWindow, isPackaged: true, distIndexPath }), false);

    // 4. Unexpected file:// URL
    const evilFileFrame = { url: 'file:///C:/Users/Public/evil.html' };
    assert.equal(isTrustedIpcSender({ sender: mainWc, senderFrame: evilFileFrame }, { mainWindow: { webContents: { mainFrame: evilFileFrame }, isDestroyed: () => false }, isPackaged: true, distIndexPath }), false);

    // 5. Destroyed / closed window
    assert.equal(isTrustedIpcSender({ sender: mainWc, senderFrame: mainFrame }, { mainWindow: { webContents: mainWc, isDestroyed: () => true }, isPackaged: true, distIndexPath }), false);

    // 6. Spoofed dev server URL (localhost:5173.evil.com)
    const spoofedFrame = { url: 'http://localhost:5173.evil.com/index.html' };
    assert.equal(isTrustedIpcSender({ sender: mainWc, senderFrame: spoofedFrame }, { mainWindow: { webContents: { mainFrame: spoofedFrame }, isDestroyed: () => false }, isPackaged: false, distIndexPath, devServerUrl: 'http://localhost:5173' }), false);

    // 7. Navigated to external https page
    const extFrame = { url: 'https://attacker.example/' };
    assert.equal(isTrustedIpcSender({ sender: mainWc, senderFrame: extFrame }, { mainWindow: { webContents: { mainFrame: extFrame }, isDestroyed: () => false }, isPackaged: false, distIndexPath, devServerUrl: 'http://localhost:5173' }), false);

    // 8. Valid dev sender
    const devFrame = { url: 'http://localhost:5173/' };
    const devWc = { mainFrame: devFrame };
    assert.equal(isTrustedIpcSender({ sender: devWc, senderFrame: devFrame }, { mainWindow: { webContents: devWc, isDestroyed: () => false }, isPackaged: false, distIndexPath, devServerUrl: 'http://localhost:5173' }), true);
});

test('concurrent token refresh shares a single network call and failed refresh clears session', async () => {
    const { app, cleanup } = makeTempConfigApp({
        databaseUrl: 'https://example-test-rtdb.firebaseio.com',
        firebaseApiKey: 'AIzaTestClientKeyOnly',
    });

    try {
        let refreshCalls = 0;
        lm._setSessionForTest({
            uid: 'uid-1',
            email: 'admin@example.com',
            idToken: 'expired-tok',
            refreshToken: 'ref-tok-1',
            expiresAt: Date.now() - 1000,
            verifiedAdmin: true,
        });

        const slowRefreshFetch = async () => {
            refreshCalls++;
            await new Promise((r) => setTimeout(r, 25));
            return {
                ok: true,
                json: async () => ({ id_token: 'new-tok-1', refresh_token: 'ref-tok-2', expires_in: '3600' }),
            };
        };

        const [r1, r2, r3] = await Promise.all([
            lm.ensureAdminIdToken(app, slowRefreshFetch),
            lm.ensureAdminIdToken(app, slowRefreshFetch),
            lm.ensureAdminIdToken(app, slowRefreshFetch),
        ]);
        assert.equal(refreshCalls, 1);
        assert.equal(r1.ok && r2.ok && r3.ok, true);
        assert.equal(r1.idToken, 'new-tok-1');

        // Failed refresh must clear session completely
        lm._setSessionForTest({
            uid: 'uid-1',
            email: 'admin@example.com',
            idToken: 'expired-tok',
            refreshToken: 'bad-ref-tok',
            expiresAt: Date.now() - 1000,
            verifiedAdmin: true,
        });
        const failFetch = async () => ({ ok: false, json: async () => ({ error: { message: 'TOKEN_EXPIRED' } }) });
        const failRes = await lm.ensureAdminIdToken(app, failFetch);
        assert.equal(failRes.ok, false);
        assert.equal(lm.getAdminAuthState().signedIn, false);
    } finally {
        lm.adminSignOut();
        cleanup();
    }
});

test('logout during in-flight token refresh prevents recreating session', async () => {
    const { app, cleanup } = makeTempConfigApp({
        databaseUrl: 'https://example-test-rtdb.firebaseio.com',
        firebaseApiKey: 'AIzaTestClientKeyOnly',
    });

    try {
        lm._setSessionForTest({
            uid: 'uid-1',
            email: 'admin@example.com',
            idToken: 'expired-tok',
            refreshToken: 'ref-tok-1',
            expiresAt: Date.now() - 1000,
            verifiedAdmin: true,
        });

        let releaseRefresh;
        const pendingRefreshFetch = () => new Promise((resolve) => {
            releaseRefresh = () => resolve({
                ok: true,
                json: async () => ({ id_token: 'resurrected-tok', refresh_token: 'ref-2', expires_in: '3600' }),
            });
        });

        const refreshPromise = lm.ensureAdminIdToken(app, pendingRefreshFetch);
        // User logs out while refresh is in flight
        lm.adminSignOut();
        releaseRefresh();

        const res = await refreshPromise;
        assert.equal(res.ok, false);
        assert.equal(lm.getAdminAuthState().signedIn, false);
    } finally {
        lm.adminSignOut();
        cleanup();
    }
});

test('sanitizeAuthError redacts Bearer headers, JSON secrets, query params, and JWTs', () => {
    const raw = 'POST https://x.com/v1?key=AIzaSecret123&auth=myIdTok Bearer myBearerTok {"idToken":"tok1","refreshToken":"ref1","password":"pw1"} eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig123';
    const cleaned = lm.sanitizeAuthError(raw);
    for (const secret of ['AIzaSecret123', 'myIdTok', 'myBearerTok', 'tok1', 'ref1', 'pw1', 'eyJhbGciOiJIUzI1NiJ9']) {
        assert.equal(cleaned.includes(secret), false, `Secret leaked: ${secret}`);
    }
});

test('checkCloudStatus reads only /devices/<hwid>/active.json', async () => {
    const { app, cleanup } = makeTempConfigApp({
        databaseUrl: 'https://example-test-rtdb.firebaseio.com',
    });
    try {
        let requestedUrl = '';
        const res = await lm.checkCloudStatus(app, 'WISP-1111-2222-3333-4444', async (url) => {
            requestedUrl = url;
            return { ok: true, json: async () => true };
        });
        assert.equal(requestedUrl, 'https://example-test-rtdb.firebaseio.com/devices/WISP-1111-2222-3333-4444/active.json');
        assert.deepEqual(res, { active: true });
    } finally {
        cleanup();
    }
});

test('electron.cjs enforces fetchHttpsSafe and isTrustedIpcSender on updater channels', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '..', 'electron.cjs'), 'utf8');
    assert.match(src, /function fetchHttpsSafe\(/);
    assert.match(src, /redirect:\s*'manual'/);
    for (const ch of ['start-in-app-update', 'cancel-in-app-update', 'apply-in-app-update']) {
        const idx = src.indexOf(`ipcMain.handle('${ch}'`);
        assert.ok(idx !== -1);
        assert.match(src.slice(idx, idx + 180), /isTrustedIpcSender\(event\)/);
    }
    // Public key must never be read from userData or temp
    const verifierSrc = fs.readFileSync(path.resolve(__dirname, '..', 'update-verifier.cjs'), 'utf8');
    assert.equal(/getPath\(['"]userData['"]\)/.test(verifierSrc), false);
    assert.equal(/getPath\(['"]temp['"]\)/.test(verifierSrc), false);
    assert.equal(verifierSrc.includes('os.tmpdir'), false);
});
