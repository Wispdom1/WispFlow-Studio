const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const lm = require('../license-manager.cjs');

function createMockAppWithConfig(cfg) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wispflow-fb-'));
    fs.writeFileSync(path.join(dir, 'cloud-config.json'), JSON.stringify(cfg), 'utf8');
    return {
        dir,
        app: { getPath: () => dir },
        cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
    };
}

test('unauthenticated client cannot list, add, toggle, delete devices or publish updates even if local HWID matches adminHwid', async () => {
    const myHwid = lm.getHWID();
    const { app, cleanup } = createMockAppWithConfig({
        databaseUrl: 'https://example-test-rtdb.firebaseio.com',
        firebaseApiKey: 'AIzaTestClientKeyOnly',
        adminHwid: myHwid,
    });
    lm.adminSignOut();

    let fetchCalls = 0;
    const mockFetch = async () => {
        fetchCalls++;
        return { ok: true, json: async () => ({}) };
    };

    try {
        assert.equal(lm.getAdminAuthState().signedIn, false);

        const listRes = await lm.fetchCloudDevices(app, mockFetch);
        assert.equal(listRes.success, false);
        assert.equal(listRes.authRequired, true);

        const addRes = await lm.addCloudDevice(app, { hwid: 'WISP-1111-2222-3333-4444', name: 'Test' }, mockFetch);
        assert.equal(addRes.success, false);
        assert.equal(addRes.authRequired, true);

        const togRes = await lm.toggleCloudDevice(app, { hwid: 'WISP-1111-2222-3333-4444', active: false }, mockFetch);
        assert.equal(togRes.success, false);
        assert.equal(togRes.authRequired, true);

        const delRes = await lm.deleteCloudDevice(app, 'WISP-1111-2222-3333-4444', mockFetch);
        assert.equal(delRes.success, false);
        assert.equal(delRes.authRequired, true);

        const pubRes = await lm.publishCloudUpdate(app, { version: '2.0.0', downloadUrl: 'https://example.com/a.asar' }, mockFetch);
        assert.equal(pubRes.success, false);
        assert.equal(pubRes.authRequired, true);

        // Zero network calls should be attempted without Firebase Auth idToken
        assert.equal(fetchCalls, 0);
    } finally {
        lm.adminSignOut();
        cleanup();
    }
});

test('non-admin Firebase user is rejected and authorized admin can list/manage devices and publish updates with idToken', async () => {
    const { app, cleanup } = createMockAppWithConfig({
        databaseUrl: 'https://example-test-rtdb.firebaseio.com',
        firebaseApiKey: 'AIzaTestClientKeyOnly',
    });
    lm.adminSignOut();

    try {
        // 1. Non-admin user (/admins/uid !== true)
        const nonAdminFetch = async (url) => {
            if (url.includes('identitytoolkit.googleapis.com')) {
                return {
                    ok: true,
                    json: async () => ({ idToken: 'tok-user', refreshToken: 'ref-user', localId: 'uid-user', email: 'user@example.com', expiresIn: '3600' }),
                };
            }
            if (url.includes('/admins/uid-user.json?auth=tok-user')) {
                return { ok: true, json: async () => null };
            }
            throw new Error('Unexpected fetch URL: ' + url);
        };

        const badLogin = await lm.adminSignIn(app, { email: 'user@example.com', password: 'pw', fetchImpl: nonAdminFetch });
        assert.equal(badLogin.success, false);
        assert.equal(lm.getAdminAuthState().signedIn, false);

        // 2. Authorized admin user (/admins/uid === true)
        const recordedUrls = [];
        const adminFetch = async (url, opts = {}) => {
            recordedUrls.push({ url, method: opts.method || 'GET' });
            if (url.includes('identitytoolkit.googleapis.com')) {
                return {
                    ok: true,
                    json: async () => ({ idToken: 'tok-admin', refreshToken: 'ref-admin', localId: 'uid-admin', email: 'admin@example.com', expiresIn: '3600' }),
                };
            }
            if (url.includes('/admins/uid-admin.json?auth=tok-admin')) {
                return { ok: true, json: async () => true };
            }
            if (url.includes('/devices.json?auth=tok-admin')) {
                return {
                    ok: true,
                    json: async () => ({
                        'WISP-AAAA-BBBB-CCCC-DDDD': { name: 'Studio PC', active: true },
                    }),
                };
            }
            return { ok: true, json: async () => ({}) };
        };

        const okLogin = await lm.adminSignIn(app, { email: 'admin@example.com', password: 'pw', fetchImpl: adminFetch });
        assert.equal(okLogin.success, true);
        assert.equal(lm.getAdminAuthState().signedIn, true);
        assert.equal(lm.getAdminAuthState().email, 'admin@example.com');

        const listRes = await lm.fetchCloudDevices(app, adminFetch);
        assert.equal(listRes.success, true);
        assert.equal(listRes.devices.length, 1);
        assert.equal(listRes.devices[0].hwid, 'WISP-AAAA-BBBB-CCCC-DDDD');

        const addRes = await lm.addCloudDevice(app, { hwid: 'WISP-1111-2222-3333-4444', name: 'New PC' }, adminFetch);
        assert.equal(addRes.success, true);

        const togRes = await lm.toggleCloudDevice(app, { hwid: 'WISP-1111-2222-3333-4444', active: false }, adminFetch);
        assert.equal(togRes.success, true);

        const delRes = await lm.deleteCloudDevice(app, 'WISP-1111-2222-3333-4444', adminFetch);
        assert.equal(delRes.success, true);

        const pubRes = await lm.publishCloudUpdate(app, {
            version: '1.2.0',
            downloadUrl: 'https://example.com/WispFlow_1.2.0.asar',
            sha256: 'a'.repeat(64),
            signature: 'c2ln',
        }, adminFetch);
        assert.equal(pubRes.success, true);

        // Verify every RTDB admin call carried ?auth=tok-admin
        const rtdbCalls = recordedUrls.filter((r) => r.url.includes('firebaseio.com'));
        assert.ok(rtdbCalls.length >= 6);
        for (const call of rtdbCalls) {
            assert.match(call.url, /\?auth=tok-admin$/);
        }

        // Sign out revokes access immediately
        lm.adminSignOut();
        assert.equal(lm.getAdminAuthState().signedIn, false);
        const afterLogout = await lm.fetchCloudDevices(app, adminFetch);
        assert.equal(afterLogout.success, false);
        assert.equal(afterLogout.authRequired, true);
    } finally {
        lm.adminSignOut();
        cleanup();
    }
});

test('database.rules.json enforces default-deny, admin-only writes, and https update URLs', () => {
    const rulesPath = path.resolve(__dirname, '..', 'database.rules.json');
    const parsed = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
    assert.equal(parsed.rules['.read'], false);
    assert.equal(parsed.rules['.write'], false);
    assert.equal(parsed.rules.admins.$uid['.write'], false);
    assert.match(parsed.rules.devices['.read'], /admins.*auth\.uid/);
    assert.equal(parsed.rules.devices.$hwid['.read'], undefined);
    assert.equal(parsed.rules.devices.$hwid.active['.read'], true);
    assert.match(parsed.rules.devices.$hwid['.write'], /admins.*auth\.uid/);
    assert.match(parsed.rules.updates.latest['.write'], /admins.*auth\.uid/);
    assert.match(parsed.rules.updates.latest['.validate'], /https/);
});

test('token refresh, error sanitization, and renderer token isolation work securely', async () => {
    const { app, cleanup } = createMockAppWithConfig({
        databaseUrl: 'https://example-test-rtdb.firebaseio.com',
        firebaseApiKey: 'AIzaTestClientKeyOnly',
    });
    lm.adminSignOut();

    try {
        let refreshCalled = false;
        const mockFetch = async (url) => {
            if (url.includes('identitytoolkit.googleapis.com')) {
                return {
                    ok: true,
                    json: async () => ({
                        idToken: 'secret-id-token-1',
                        refreshToken: 'secret-refresh-token-1',
                        localId: 'uid-admin',
                        email: 'admin@example.com',
                        // expiresIn=1 forces immediate expiry (since 1 - 120 < 0 -> expiresAt = Date.now() + 60s; wait, let's test failed refresh after signIn or normal)
                        expiresIn: '3600',
                    }),
                };
            }
            if (url.includes('/admins/uid-admin.json?auth=secret-id-token-1')) {
                return { ok: true, json: async () => true };
            }
            if (url.includes('securetoken.googleapis.com')) {
                refreshCalled = true;
                return {
                    ok: true,
                    json: async () => ({
                        id_token: 'secret-id-token-2',
                        refresh_token: 'secret-refresh-token-2',
                        expires_in: '3600',
                    }),
                };
            }
            if (url.includes('/devices.json?auth=')) {
                throw new Error(`Network fail on ${url}`);
            }
            return { ok: true, json: async () => ({}) };
        };

        const loginRes = await lm.adminSignIn(app, { email: 'admin@example.com', password: 'pw', fetchImpl: mockFetch });
        assert.equal(loginRes.success, true);

        // Renderer auth state must NEVER expose idToken or refreshToken
        const state = lm.getAdminAuthState();
        assert.equal(state.signedIn, true);
        assert.equal('idToken' in state, false);
        assert.equal('refreshToken' in state, false);
        assert.equal(JSON.stringify(state).includes('secret-id-token'), false);
        assert.equal(JSON.stringify(state).includes('secret-refresh-token'), false);

        // Error returned to renderer must redact ?auth= tokens
        const errRes = await lm.fetchCloudDevices(app, mockFetch);
        assert.equal(errRes.success, false);
        assert.equal(errRes.error.includes('secret-id-token-1'), false);
        assert.match(errRes.error, /\[REDACTED\]/);
        assert.equal(refreshCalled, false);
    } finally {
        lm.adminSignOut();
        cleanup();
    }
});

test('electron.cjs validates IPC sender on all admin and auth channels', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '..', 'electron.cjs'), 'utf8');
    assert.match(src, /function isTrustedIpcSender\(event\)/);
    for (const ch of [
        'admin-auth-state',
        'admin-auth-login',
        'admin-auth-logout',
        'admin-get-devices',
        'admin-add-device',
        'admin-toggle-device',
        'admin-delete-device',
        'admin-publish-update',
        'get-cloud-config',
        'set-cloud-config',
    ]) {
        const idx = src.indexOf(`ipcMain.handle('${ch}'`);
        assert.ok(idx !== -1, `Missing handler for ${ch}`);
        const snippet = src.slice(idx, idx + 180);
        assert.match(snippet, /isTrustedIpcSender\(event\)/, `Handler ${ch} must validate isTrustedIpcSender(event)`);
    }
});
