// update-verifier.cjs
// Zorunlu Ed25519 dijital imza ve SHA-256 bütünlük doğrulama modülü.
// Özel imzalama anahtarı (private key) ASLA uygulamaya gömülmez; yalnızca açık anahtar (public key) ile doğrulama yapılır.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function getTrustedUpdatePublicKey(opts = {}) {
    const fromOpt = typeof opts.publicKeyPem === 'string' ? opts.publicKeyPem : '';
    const fromEnv = typeof process.env.WISPFLOW_UPDATE_PUBLIC_KEY === 'string' ? process.env.WISPFLOW_UPDATE_PUBLIC_KEY : '';
    const raw = (fromOpt || fromEnv).replace(/\\n/g, '\n').trim();
    if (raw) return raw;

    // İsteğe bağlı olarak yalnızca uygulama paketi (__dirname) içindeki salt-okunur açık anahtar dosyasını kontrol et.
    // userData veya temp dizinindeki anahtarlar güvenilir kabul edilmez.
    const bundledPemPath = path.join(__dirname, 'update-public-key.pem');
    if (fs.existsSync(bundledPemPath)) {
        try {
            const content = fs.readFileSync(bundledPemPath, 'utf8').trim();
            if (content.includes('BEGIN PUBLIC KEY')) return content;
        } catch (_) {}
    }
    return null;
}

function isAutoUpdateEnabled(opts = {}) {
    return Boolean(getTrustedUpdatePublicKey(opts));
}

function computeFileSha256(targetPath) {
    const hash = crypto.createHash('sha256');
    hash.update(fs.readFileSync(targetPath));
    return hash.digest('hex').toLowerCase();
}

function buildUpdateSignaturePayload(version, sha256) {
    return Buffer.from(`wispflow-update:v1:${String(version || '').trim()}:${String(sha256 || '').trim().toLowerCase()}`, 'utf8');
}

function verifyUpdatePackage({ filePath, expectedSha256, version, signature, publicKeyPem }) {
    const pubKey = getTrustedUpdatePublicKey({ publicKeyPem });
    if (!pubKey) {
        return {
            ok: false,
            disabled: true,
            error: 'Otomatik güncelleme güvenlik nedeniyle devre dışı: Güvenilir Ed25519 açık anahtarı yapılandırılmamış.',
        };
    }

    const cleanExpected = String(expectedSha256 || '').trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(cleanExpected)) {
        return {
            ok: false,
            error: 'Güvenlik doğrulaması başarısız: Geçerli SHA-256 özeti sağlanmadı.',
        };
    }

    if (!signature || typeof signature !== 'string' || !signature.trim()) {
        return {
            ok: false,
            error: 'Güvenlik doğrulaması başarısız: Ed25519 güncelleme imzası eksik.',
        };
    }

    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        return {
            ok: false,
            error: 'Güvenlik doğrulaması başarısız: Güncelleme dosyası bulunamadı.',
        };
    }

    const actual = computeFileSha256(filePath);
    const aBuf = Buffer.from(actual, 'hex');
    const bBuf = Buffer.from(cleanExpected, 'hex');
    if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) {
        return {
            ok: false,
            error: 'Güvenlik doğrulaması başarısız: İndirilen güncelleme dosyasının SHA-256 özeti eşleşmiyor.',
        };
    }

    try {
        const payload = buildUpdateSignaturePayload(version, actual);
        const validSig = crypto.verify(null, payload, pubKey, Buffer.from(signature.trim(), 'base64'));
        if (!validSig) {
            return {
                ok: false,
                error: 'Güvenlik doğrulaması başarısız: Ed25519 dijital imza geçersiz.',
            };
        }
    } catch (_) {
        return {
            ok: false,
            error: 'Güvenlik doğrulaması başarısız: Ed25519 imza doğrulanamadı.',
        };
    }

    return { ok: true, sha256: actual };
}

function createVerifiedUpdateStore() {
    const store = new Map();

    return {
        record(filePath, meta) {
            const resolved = path.resolve(filePath);
            store.set(resolved, {
                sha256: String(meta.sha256 || '').toLowerCase(),
                version: String(meta.version || ''),
                signature: String(meta.signature || ''),
                verifiedAt: Date.now(),
            });
            return resolved;
        },
        has(filePath) {
            return store.has(path.resolve(filePath));
        },
        verifyBeforeApply(filePath, opts = {}) {
            const resolved = path.resolve(filePath);
            const meta = store.get(resolved);
            if (!meta) {
                return {
                    ok: false,
                    error: 'Güvenlik doğrulaması başarısız: Bu oturumda doğrulanmamış güncelleme dosyası uygulanamaz.',
                };
            }
            return verifyUpdatePackage({
                filePath: resolved,
                expectedSha256: meta.sha256,
                version: meta.version,
                signature: meta.signature,
                publicKeyPem: opts.publicKeyPem,
            });
        },
        clear() {
            store.clear();
        },
    };
}

module.exports = {
    getTrustedUpdatePublicKey,
    isAutoUpdateEnabled,
    computeFileSha256,
    buildUpdateSignaturePayload,
    verifyUpdatePackage,
    createVerifiedUpdateStore,
};
