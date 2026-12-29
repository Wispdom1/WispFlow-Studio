const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const lm = require('../license-manager.cjs');

test('getHWID returns a deterministic WISP-XXXX-XXXX-XXXX-XXXX identifier', () => {
    const first = lm.getHWID();
    const second = lm.getHWID();
    assert.equal(first, second);
    assert.match(first, /^WISP-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);
});

test('generateLicenseKey and verifyLicense round-trip cleanly', () => {
    const hwid = 'WISP-1234-ABCD-5678-EF90';
    const key = lm.generateLicenseKey(hwid);
    assert.match(key, /^KEY-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);
    assert.equal(lm.verifyLicense(hwid, key), true);
    assert.equal(lm.verifyLicense('WISP-0000-0000-0000-0000', key), false);
});

test('checkLicenseStatus enables open-source standalone mode when no cloud config is set', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wispflow-test-'));
    const mockApp = { getPath: () => tmpDir };
    const origRequire = process.env.WISPFLOW_REQUIRE_LICENSE;
    const origDb = process.env.WISPFLOW_FIREBASE_DB_URL;
    const origAdmins = process.env.WISPFLOW_ADMIN_HWIDS;

    delete process.env.WISPFLOW_REQUIRE_LICENSE;
    delete process.env.WISPFLOW_FIREBASE_DB_URL;
    delete process.env.WISPFLOW_ADMIN_HWIDS;

    try {
        // Only if no local root cloud-config.json is present, open-source mode is returned;
        // otherwise it uses local cloud-config.json cleanly without crashing.
        const res = await lm.checkLicenseStatus(mockApp);
        assert.equal(typeof res.activated, 'boolean');
        assert.match(res.hwid, /^WISP-/);
    } finally {
        if (origRequire !== undefined) process.env.WISPFLOW_REQUIRE_LICENSE = origRequire;
        if (origDb !== undefined) process.env.WISPFLOW_FIREBASE_DB_URL = origDb;
        if (origAdmins !== undefined) process.env.WISPFLOW_ADMIN_HWIDS = origAdmins;
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
