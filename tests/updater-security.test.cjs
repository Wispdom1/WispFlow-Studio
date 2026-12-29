const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const verifier = require('../update-verifier.cjs');

function makeTempUpdateFile(contents) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wispflow-upd-'));
    const filePath = path.join(dir, 'WispFlow_Update_1.2.0.asar');
    fs.writeFileSync(filePath, contents);
    return { dir, filePath };
}

test('auto-update is safely disabled when no trusted Ed25519 public key is configured', () => {
    const orig = process.env.WISPFLOW_UPDATE_PUBLIC_KEY;
    delete process.env.WISPFLOW_UPDATE_PUBLIC_KEY;
    const { dir, filePath } = makeTempUpdateFile('dummy-asar-content');
    try {
        assert.equal(verifier.isAutoUpdateEnabled(), false);
        const sha = verifier.computeFileSha256(filePath);
        const res = verifier.verifyUpdatePackage({
            filePath,
            expectedSha256: sha,
            version: '1.2.0',
            signature: 'ZmFrZQ==',
        });
        assert.equal(res.ok, false);
        assert.equal(res.disabled, true);
    } finally {
        if (orig !== undefined) process.env.WISPFLOW_UPDATE_PUBLIC_KEY = orig;
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('verifyUpdatePackage accepts valid Ed25519 signature + SHA-256 and rejects missing/invalid/tampered cases', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const { dir, filePath } = makeTempUpdateFile('valid-update-payload-bytes');

    try {
        const sha = verifier.computeFileSha256(filePath);
        const payload = verifier.buildUpdateSignaturePayload('1.2.0', sha);
        const validSig = crypto.sign(null, payload, privateKey).toString('base64');

        // 1) Valid signature + matching hash
        const okRes = verifier.verifyUpdatePackage({
            filePath,
            expectedSha256: sha,
            version: '1.2.0',
            signature: validSig,
            publicKeyPem: pubPem,
        });
        assert.equal(okRes.ok, true);
        assert.equal(okRes.sha256, sha);

        // 2) Missing signature
        const missingSigRes = verifier.verifyUpdatePackage({
            filePath,
            expectedSha256: sha,
            version: '1.2.0',
            signature: '',
            publicKeyPem: pubPem,
        });
        assert.equal(missingSigRes.ok, false);

        // 3) Invalid signature (signed for wrong version)
        const wrongSig = crypto.sign(null, verifier.buildUpdateSignaturePayload('9.9.9', sha), privateKey).toString('base64');
        const badSigRes = verifier.verifyUpdatePackage({
            filePath,
            expectedSha256: sha,
            version: '1.2.0',
            signature: wrongSig,
            publicKeyPem: pubPem,
        });
        assert.equal(badSigRes.ok, false);

        // 4) Wrong SHA-256 hash
        const wrongSha = '0'.repeat(64);
        const badHashRes = verifier.verifyUpdatePackage({
            filePath,
            expectedSha256: wrongSha,
            version: '1.2.0',
            signature: validSig,
            publicKeyPem: pubPem,
        });
        assert.equal(badHashRes.ok, false);

        // 5) Store verification & tampered file detection before apply
        const store = verifier.createVerifiedUpdateStore();
        assert.equal(store.verifyBeforeApply(filePath, { publicKeyPem: pubPem }).ok, false);

        store.record(filePath, { sha256: sha, version: '1.2.0', signature: validSig });
        assert.equal(store.verifyBeforeApply(filePath, { publicKeyPem: pubPem }).ok, true);

        // Tamper file on disk after download
        fs.writeFileSync(filePath, 'tampered-malicious-payload');
        assert.equal(store.verifyBeforeApply(filePath, { publicKeyPem: pubPem }).ok, false);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
