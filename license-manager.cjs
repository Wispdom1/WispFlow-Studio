// license-manager.cjs
// WispCut Hardware-Locked Licensing & Cloud Device Management System (HWID)
const { execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');

// Lisans tuzu (ortam değişkeninden okunur; açık kaynak geliştirme modunda varsayılan yer tutucu kullanılır)
function getLicenseSalt() {
    return (process.env.WISPFLOW_LICENSE_SALT || '').trim() || 'WISPFLOW-OSS-DEV-SALT-CHANGE-IN-PROD';
}

/**
 * Donanım bilgilerini toplar (Windows MachineGuid, HwProfileGuid, CPU Model, RAM)
 * PowerShell/WMI timeout ve ağ/MAC değişimlerinden kaynaklanan HWID kaymalarını önlemek için
 * yalnızca anlık ve kalıcı sistem/donanım kimliklerini kullanır.
 */
function getRawHardwareInfo() {
    let machineGuid = '';
    let hwProfileGuid = '';

    // 1. Windows MachineGuid (Registry - ~10ms, deterministik)
    try {
        const out = execSync('reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid', { encoding: 'utf8', timeout: 3000, stdio: ['pipe', 'pipe', 'ignore'] });
        const match = out.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
        if (match) machineGuid = match[1].trim();
    } catch (_) {}

    // 2. Windows Hardware Profile GUID (Registry - ~10ms, deterministik)
    try {
        const out = execSync('reg query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\IDConfigDB\\Hardware Profiles\\0001" /v HwProfileGuid', { encoding: 'utf8', timeout: 3000, stdio: ['pipe', 'pipe', 'ignore'] });
        const match = out.match(/HwProfileGuid\s+REG_SZ\s+([^\r\n]+)/i);
        if (match) hwProfileGuid = match[1].trim();
    } catch (_) {}

    // 3. Sabit CPU modeli ve toplam RAM (Node.js os modülü - 0ms)
    let cpuModel = 'DEFAULT-CPU';
    try {
        const cpus = os.cpus();
        if (cpus && cpus[0] && cpus[0].model) cpuModel = cpus[0].model.trim();
    } catch (_) {}
    const totalMem = String(os.totalmem() || 0);

    return {
        machineGuid: machineGuid || 'DEFAULT-GUID',
        hwProfileGuid: hwProfileGuid || 'DEFAULT-HWPROF',
        cpuModel,
        totalMem,
    };
}

let cachedHWID = null;

/**
 * Bilgisayara özel tekil Donanım Kimliğini (HWID) üretir
 * Örnek: WISP-8F4A-32E1-9BC7-44D1
 */
function getHWID() {
    if (cachedHWID) return cachedHWID;
    const info = getRawHardwareInfo();
    const rawSignature = `${info.machineGuid}|${info.hwProfileGuid}|${info.cpuModel}|${info.totalMem}`;
    const hash = crypto.createHash('sha256').update(rawSignature).digest('hex').toUpperCase();
    cachedHWID = `WISP-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}`;
    return cachedHWID;
}

/**
 * Belirli bir HWID için geçerli lisans anahtarını üretir
 */
function generateLicenseKey(hwid) {
    if (!hwid) return '';
    const cleanHWID = String(hwid).trim().toUpperCase();
    const hmac = crypto.createHmac('sha256', getLicenseSalt()).update(cleanHWID).digest('hex').toUpperCase();
    return `KEY-${hmac.slice(0, 4)}-${hmac.slice(4, 8)}-${hmac.slice(8, 12)}-${hmac.slice(12, 16)}`;
}

/**
 * Verilen lisans anahtarının bu bilgisayarın HWID'si ile uyuşup uyuşmadığını doğrular
 */
function verifyLicense(hwid, key) {
    if (!hwid || !key) return false;
    const cleanKey = String(key).trim().toUpperCase().replace(/\s+/g, '');
    const expected = generateLicenseKey(hwid);
    return cleanKey === expected;
}

/**
 * Dosya yolları
 */
function getLicenseFilePath(app) {
    try {
        return path.join(app.getPath('userData'), 'license.json');
    } catch (_) {
        const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
        return path.join(appData, 'WispCut', 'license.json');
    }
}

function getCloudConfigPath(app) {
    try {
        return path.join(app.getPath('userData'), 'cloud-config.json');
    } catch (_) {
        const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
        return path.join(appData, 'WispCut', 'cloud-config.json');
    }
}

/**
 * Bulut ayarlarını oku
 */
function getCloudConfig(app) {
    let fileCfg = null;
    // 1. Önce userData'ya bak
    const userCfgPath = getCloudConfigPath(app);
    if (fs.existsSync(userCfgPath)) {
        try {
            fileCfg = JSON.parse(fs.readFileSync(userCfgPath, 'utf8'));
        } catch (_) {}
    }
    // 2. Uygulama ana dizinindeki cloud-config.json'a bak
    if (!fileCfg) {
        const rootCfgPath = path.join(__dirname, 'cloud-config.json');
        if (fs.existsSync(rootCfgPath)) {
            try {
                fileCfg = JSON.parse(fs.readFileSync(rootCfgPath, 'utf8'));
            } catch (_) {}
        }
    }

    const envDb = (process.env.WISPFLOW_FIREBASE_DB_URL || '').trim();
    const envApiKey = (process.env.WISPFLOW_FIREBASE_API_KEY || '').trim();
    const envAdmins = (process.env.WISPFLOW_ADMIN_HWIDS || '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

    const base = fileCfg || { databaseUrl: '', firebaseApiKey: '', adminHwid: '', adminHwids: [] };
    if (!base.databaseUrl && envDb) base.databaseUrl = envDb;
    if (!base.firebaseApiKey && envApiKey) base.firebaseApiKey = envApiKey;
    if (envAdmins.length) {
        const merged = new Set([...(Array.isArray(base.adminHwids) ? base.adminHwids : []), ...envAdmins]);
        base.adminHwids = [...merged];
    }
    return base;
}

/**
 * Bulut ayarlarını kaydet
 */
function setCloudConfig(app, config) {
    const userCfgPath = getCloudConfigPath(app);
    const dir = path.dirname(userCfgPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const current = getCloudConfig(app);
    const updated = { ...current, ...config };
    fs.writeFileSync(userCfgPath, JSON.stringify(updated, null, 2), 'utf8');

    // Mümkünse ana dizindeki dosyaya da yaz (paketleme için)
    try {
        const rootCfgPath = path.join(__dirname, 'cloud-config.json');
        fs.writeFileSync(rootCfgPath, JSON.stringify(updated, null, 2), 'utf8');
    } catch (_) {}

    return { success: true, config: updated };
}

/**
 * Mevcut bilgisayar yönetici (Admin) mi?
 */
function isCurrentUserAdmin(app) {
    const hwid = getHWID();
    const cfg = getCloudConfig(app);
    if (cfg.adminHwid && hwid === String(cfg.adminHwid).trim().toUpperCase()) return true;
    if (Array.isArray(cfg.adminHwids) && cfg.adminHwids.map((x) => String(x).trim().toUpperCase()).includes(hwid)) return true;
    return false;
}

/**
 * Firebase Realtime Database URL'sini temizler (örn: https://xxx.firebaseio.com)
 */
function cleanFirebaseUrl(rawUrl) {
    if (!rawUrl) return '';
    let u = String(rawUrl).trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    return u;
}

/**
 * Buluttan cihaz durumunu sorgula
 */
async function checkCloudStatus(app, hwid, fetchImpl = fetch) {
    const cfg = getCloudConfig(app);
    const dbUrl = cleanFirebaseUrl(cfg.databaseUrl);
    if (!dbUrl) return null; // Bulut yapılandırılmamış

    // Yalnızca tekil cihazın boolean 'active' durumunu oku (cihaz adı/tarih gibi veriler sızdırılmaz)
    const url = `${dbUrl}/devices/${encodeURIComponent(hwid)}/active.json`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    try {
        const res = await fetchImpl(url, { signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok) return null;
        const activeVal = await res.json();
        if (typeof activeVal === 'boolean') {
            return { active: activeVal };
        }
        if (activeVal && typeof activeVal === 'object' && typeof activeVal.active === 'boolean') {
            return activeVal;
        }
        return null;
    } catch (e) {
        clearTimeout(timeout);
        return null; // internet yok veya hata
    }
}

/**
 * Lisans durumunu denetler (Bulut öncelikli + Çevrimdışı yedek)
 */
async function checkLicenseStatus(app) {
    const hwid = getHWID();
    const isAdmin = isCurrentUserAdmin(app);

    // Yönetici kendi bilgisayarındaysa her zaman tam yetkili
    if (isAdmin) {
        return { activated: true, hwid, isAdmin: true, status: 'admin' };
    }

    // Açık kaynak / bağımsız kurulum modu: Bulut yapılandırılmamışsa ve lisans zorunlu değilse doğrudan aç
    const cfg = getCloudConfig(app);
    const hasCloudDb = Boolean(cleanFirebaseUrl(cfg.databaseUrl));
    const hasAdminConfig = Boolean(cfg.adminHwid) || (Array.isArray(cfg.adminHwids) && cfg.adminHwids.length > 0);
    if (!hasCloudDb && !hasAdminConfig && process.env.WISPFLOW_REQUIRE_LICENSE !== 'true') {
        return { activated: true, hwid, isAdmin: false, status: 'open-source' };
    }

    // 1. Bulut Kontrolü (Varsa doğrudan bulut kuralı geçerlidir)
    const cloudRecord = await checkCloudStatus(app, hwid);
    if (cloudRecord) {
        if (cloudRecord.active === false) {
            return {
                activated: false,
                hwid,
                isAdmin: false,
                status: 'blocked',
                error: 'Erişiminiz yönetici tarafından kapatıldı!',
                name: cloudRecord.name || 'Cihaz',
            };
        }
        if (cloudRecord.active === true) {
            return {
                activated: true,
                hwid,
                isAdmin: false,
                status: 'active',
                name: cloudRecord.name || 'Cihaz',
            };
        }
    }

    // 2. Çevrimdışı Lisans Dosyası Kontrolü (Yedek)
    const licPath = getLicenseFilePath(app);
    if (fs.existsSync(licPath)) {
        try {
            const content = fs.readFileSync(licPath, 'utf8');
            const data = JSON.parse(content);
            if (data.hwid === hwid && verifyLicense(hwid, data.key)) {
                return { activated: true, hwid, isAdmin: false, status: 'active', activatedAt: data.activatedAt };
            }
        } catch (_) {}
    }

    return {
        activated: false,
        hwid,
        isAdmin: false,
        status: cloudRecord === null ? 'unregistered' : 'unregistered',
    };
}

/**
 * Lisans Anahtarıyla Etkinleştirme
 */
function activateLicense(app, inputKey) {
    const hwid = getHWID();
    const isValid = verifyLicense(hwid, inputKey);

    if (!isValid) {
        return { success: false, error: 'Girdiğiniz lisans anahtarı geçersiz veya bu bilgisayara ait değil!' };
    }

    const licPath = getLicenseFilePath(app);
    try {
        const dir = path.dirname(licPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        const cleanKey = String(inputKey).trim().toUpperCase();
        const payload = {
            hwid,
            key: cleanKey,
            activatedAt: new Date().toISOString(),
            pcName: os.hostname(),
        };

        fs.writeFileSync(licPath, JSON.stringify(payload, null, 2), 'utf8');
        return { success: true };
    } catch (err) {
        return { success: false, error: 'Lisans dosyası kaydedilemedi: ' + err.message };
    }
}

/* ==========================================================================
   YÖNETİCİ (ADMIN) FIREBASE AUTH OTURUMU & BULUT İŞLEMLERİ
   ========================================================================== */

// Yönetici kimlik doğrulama oturumu yalnızca ana süreç belleğinde tutulur (renderer'a token sızdırılmaz)
let adminAuthSession = null; // { uid, email, idToken, refreshToken, expiresAt, verifiedAdmin }
let adminSessionEpoch = 0;
let adminRefreshPromise = null;

function getAdminAuthState() {
    if (!adminAuthSession || !adminAuthSession.verifiedAdmin) {
        return { signedIn: false, email: '', uid: '' };
    }
    return {
        signedIn: true,
        email: adminAuthSession.email || '',
        uid: adminAuthSession.uid || '',
    };
}

function sanitizeAuthError(errOrMsg) {
    const raw = errOrMsg && errOrMsg.message ? String(errOrMsg.message) : String(errOrMsg || '');
    return raw
        .replace(/([?&](?:auth|key|refresh_token|access_token|id_token)=)[^&\s]+/gi, '$1[REDACTED]')
        .replace(/(refresh_token=)[^&\s]+/gi, '$1[REDACTED]')
        .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]')
        .replace(/("(?:idToken|refreshToken|id_token|refresh_token|password|apiKey)"\s*:\s*")[^"]*"/gi, '$1[REDACTED]"')
        .replace(/\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g, '[REDACTED_JWT]');
}

function adminSignOut() {
    adminSessionEpoch++;
    adminRefreshPromise = null;
    if (adminAuthSession) {
        adminAuthSession.idToken = '';
        adminAuthSession.refreshToken = '';
        adminAuthSession.uid = '';
        adminAuthSession.email = '';
        adminAuthSession.expiresAt = 0;
        adminAuthSession.verifiedAdmin = false;
    }
    adminAuthSession = null;
    return { success: true };
}

async function adminSignIn(app, { email, password, fetchImpl = fetch }) {
    const cfg = getCloudConfig(app);
    const dbUrl = cleanFirebaseUrl(cfg.databaseUrl);
    const apiKey = String(cfg.firebaseApiKey || '').trim();

    if (!dbUrl) return { success: false, error: 'Önce Veritabanı sekmesinden Firebase RTDB URL’sini kaydedin.' };
    if (!apiKey) return { success: false, error: 'Firebase Web API Key (firebaseApiKey) tanımlanmamış.' };
    if (!email || !password) return { success: false, error: 'Yönetici e-posta ve şifresi zorunludur.' };

    const loginEpoch = ++adminSessionEpoch;
    adminRefreshPromise = null;

    try {
        const authUrl = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`;
        const authRes = await fetchImpl(authUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: String(email).trim(),
                password: String(password),
                returnSecureToken: true,
            }),
        });
        const authData = await authRes.json().catch(() => ({}));
        if (loginEpoch !== adminSessionEpoch) {
            return { success: false, error: 'Giriş işlemi oturum değişikliği nedeniyle iptal edildi.' };
        }
        if (!authRes.ok || !authData.idToken || !authData.localId) {
            const code = sanitizeAuthError(authData?.error?.message || authRes.statusText || 'Giriş başarısız');
            return { success: false, error: 'Firebase Auth girişi başarısız: ' + code };
        }

        // Kullanıcının Firebase RTDB /admins/{uid} kaydının true olduğunu doğrula
        const adminCheckUrl = `${dbUrl}/admins/${encodeURIComponent(authData.localId)}.json?auth=${encodeURIComponent(authData.idToken)}`;
        const adminRes = await fetchImpl(adminCheckUrl);
        if (loginEpoch !== adminSessionEpoch) {
            return { success: false, error: 'Giriş işlemi oturum değişikliği nedeniyle iptal edildi.' };
        }
        if (!adminRes.ok) {
            adminAuthSession = null;
            return { success: false, error: 'Admin yetkisi doğrulanamadı (' + adminRes.status + ').' };
        }
        const isAllowedAdmin = await adminRes.json();
        if (loginEpoch !== adminSessionEpoch) {
            return { success: false, error: 'Giriş işlemi oturum değişikliği nedeniyle iptal edildi.' };
        }
        if (isAllowedAdmin !== true) {
            adminAuthSession = null;
            return { success: false, error: 'Bu hesap Firebase /admins listesinde yönetici olarak tanımlı değil.' };
        }

        const expiresInSec = Number(authData.expiresIn) || 3600;
        adminAuthSession = {
            uid: authData.localId,
            email: authData.email || String(email).trim(),
            idToken: authData.idToken,
            refreshToken: authData.refreshToken || '',
            expiresAt: Date.now() + Math.max(60, expiresInSec - 120) * 1000,
            verifiedAdmin: true,
        };
        return { success: true, user: getAdminAuthState() };
    } catch (e) {
        if (loginEpoch === adminSessionEpoch) adminAuthSession = null;
        return { success: false, error: 'Firebase Auth bağlantı hatası: ' + sanitizeAuthError(e) };
    }
}

async function ensureAdminIdToken(app, fetchImpl = fetch) {
    if (!adminAuthSession || !adminAuthSession.verifiedAdmin || !adminAuthSession.idToken) {
        return { ok: false, error: 'Yetkisiz erişim: Lütfen önce Firebase Yönetici oturumu açın.' };
    }

    if (Date.now() < adminAuthSession.expiresAt) {
        return { ok: true, idToken: adminAuthSession.idToken, epoch: adminSessionEpoch };
    }

    if (adminRefreshPromise) {
        return adminRefreshPromise;
    }

    const cfg = getCloudConfig(app);
    const apiKey = String(cfg.firebaseApiKey || '').trim();
    const sessionRef = adminAuthSession;
    const epochAtStart = adminSessionEpoch;
    const refreshTok = sessionRef.refreshToken;

    if (!apiKey || !refreshTok) {
        adminSignOut();
        return { ok: false, error: 'Yönetici oturumunun süresi doldu; lütfen tekrar giriş yapın.' };
    }

    adminRefreshPromise = (async () => {
        try {
            const refreshUrl = `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`;
            const res = await fetchImpl(refreshUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshTok)}`,
            });
            const data = await res.json().catch(() => ({}));

            // Yenileme sırasında logout veya yeni giriş olduysa eski oturumu asla geri yazma
            if (!adminAuthSession || adminAuthSession !== sessionRef || adminSessionEpoch !== epochAtStart) {
                return { ok: false, error: 'Oturum kapatıldı; yenileme iptal edildi.' };
            }

            if (!res.ok || !data.id_token) {
                adminSignOut();
                return { ok: false, error: 'Oturum yenilenemedi; lütfen tekrar giriş yapın.' };
            }
            adminAuthSession.idToken = data.id_token;
            adminAuthSession.refreshToken = data.refresh_token || adminAuthSession.refreshToken;
            adminAuthSession.expiresAt = Date.now() + Math.max(60, (Number(data.expires_in) || 3600) - 120) * 1000;
            return { ok: true, idToken: adminAuthSession.idToken, epoch: adminSessionEpoch };
        } catch (e) {
            if (adminAuthSession === sessionRef && adminSessionEpoch === epochAtStart) {
                adminSignOut();
            }
            return { ok: false, error: 'Oturum yenileme hatası: ' + sanitizeAuthError(e) };
        } finally {
            adminRefreshPromise = null;
        }
    })();

    return adminRefreshPromise;
}

/**
 * Tüm kayıtlı cihazları buluttan getir (Firebase Auth idToken zorunlu)
 */
async function fetchCloudDevices(app, fetchImpl = fetch) {
    const auth = await ensureAdminIdToken(app, fetchImpl);
    if (!auth.ok) return { success: false, authRequired: true, error: auth.error };

    const cfg = getCloudConfig(app);
    const dbUrl = cleanFirebaseUrl(cfg.databaseUrl);
    if (!dbUrl) return { success: false, error: 'Bulut veritabanı URL’si henüz girilmedi.' };

    const url = `${dbUrl}/devices.json?auth=${encodeURIComponent(auth.idToken)}`;
    try {
        const res = await fetchImpl(url);
        if (auth.epoch !== adminSessionEpoch) {
            return { success: false, authRequired: true, error: 'Oturum kapatıldı.' };
        }
        if (!res.ok) return { success: false, error: 'Bulut bağlantı hatası: ' + res.statusText };
        const data = await res.json();
        if (!data) return { success: true, devices: [] };

        const list = Object.entries(data).map(([hwid, item]) => ({
            hwid,
            name: item.name || 'İsimsiz Cihaz',
            active: item.active !== false,
            createdAt: item.createdAt || '',
            updatedAt: item.updatedAt || '',
        }));

        // Yeni eklenenler üstte görünsün
        list.reverse();
        return { success: true, devices: list };
    } catch (e) {
        return { success: false, error: 'Veritabanına bağlanılamadı: ' + sanitizeAuthError(e) };
    }
}

/**
 * Yeni cihaz ekle veya güncelle (Firebase Auth idToken zorunlu)
 */
async function addCloudDevice(app, { hwid, name }, fetchImpl = fetch) {
    const auth = await ensureAdminIdToken(app, fetchImpl);
    if (!auth.ok) return { success: false, authRequired: true, error: auth.error };

    const cfg = getCloudConfig(app);
    const dbUrl = cleanFirebaseUrl(cfg.databaseUrl);
    if (!dbUrl) return { success: false, error: 'Bulut veritabanı URL’si girilmedi.' };

    const cleanHWID = String(hwid).trim().toUpperCase();
    const cleanName = String(name || 'İsimsiz Cihaz').trim();

    const url = `${dbUrl}/devices/${encodeURIComponent(cleanHWID)}.json?auth=${encodeURIComponent(auth.idToken)}`;
    const payload = {
        name: cleanName,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };

    try {
        const res = await fetchImpl(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        if (!res.ok) return { success: false, error: 'Kaydedilemedi: ' + res.statusText };
        return { success: true };
    } catch (e) {
        return { success: false, error: sanitizeAuthError(e) };
    }
}

/**
 * Cihazın erişimini aç veya kapat (Aktif/Pasif toggle — Firebase Auth idToken zorunlu)
 */
async function toggleCloudDevice(app, { hwid, active }, fetchImpl = fetch) {
    const auth = await ensureAdminIdToken(app, fetchImpl);
    if (!auth.ok) return { success: false, authRequired: true, error: auth.error };

    const cfg = getCloudConfig(app);
    const dbUrl = cleanFirebaseUrl(cfg.databaseUrl);
    if (!dbUrl) return { success: false, error: 'Bulut veritabanı URL’si girilmedi.' };

    const cleanHWID = String(hwid).trim().toUpperCase();
    const url = `${dbUrl}/devices/${encodeURIComponent(cleanHWID)}.json?auth=${encodeURIComponent(auth.idToken)}`;

    try {
        const res = await fetchImpl(url, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ active: !!active, updatedAt: new Date().toISOString() }),
        });
        if (!res.ok) return { success: false, error: 'Güncellenemedi: ' + res.statusText };
        return { success: true };
    } catch (e) {
        return { success: false, error: sanitizeAuthError(e) };
    }
}

/**
 * Cihazı buluttan tamamen sil (Firebase Auth idToken zorunlu)
 */
async function deleteCloudDevice(app, hwid, fetchImpl = fetch) {
    const auth = await ensureAdminIdToken(app, fetchImpl);
    if (!auth.ok) return { success: false, authRequired: true, error: auth.error };

    const cfg = getCloudConfig(app);
    const dbUrl = cleanFirebaseUrl(cfg.databaseUrl);
    if (!dbUrl) return { success: false, error: 'Bulut veritabanı URL’si girilmedi.' };

    const cleanHWID = String(hwid).trim().toUpperCase();
    const url = `${dbUrl}/devices/${encodeURIComponent(cleanHWID)}.json?auth=${encodeURIComponent(auth.idToken)}`;

    try {
        const res = await fetchImpl(url, { method: 'DELETE' });
        if (!res.ok) return { success: false, error: 'Silinemedi: ' + res.statusText };
        return { success: true };
    } catch (e) {
        return { success: false, error: sanitizeAuthError(e) };
    }
}


/**
 * Yeni bir güncellemeyi Firebase buluta yayınla (Firebase Auth idToken zorunlu)
 */
async function publishCloudUpdate(app, payload, fetchImpl = fetch) {
    const auth = await ensureAdminIdToken(app, fetchImpl);
    if (!auth.ok) return { success: false, authRequired: true, error: auth.error };

    const cfg = getCloudConfig(app);
    const dbUrl = cleanFirebaseUrl(cfg.databaseUrl);
    if (!dbUrl) return { success: false, error: 'Bulut veritabanı URL’si girilmedi.' };

    const url = `${dbUrl}/updates/latest.json?auth=${encodeURIComponent(auth.idToken)}`;
    try {
        const res = await fetchImpl(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                version: String(payload.version || '').trim(),
                releaseDate: String(payload.releaseDate || '').trim(),
                sizeMB: Number(payload.sizeMB) || 0,
                title: String(payload.title || '').trim(),
                description: String(payload.description || '').trim(),
                notes: Array.isArray(payload.notes) ? payload.notes : String(payload.notes || '').split('\n').map(s => s.trim()).filter(Boolean),
                downloadUrl: String(payload.downloadUrl || '').trim(),
                sha256: String(payload.sha256 || '').trim().toLowerCase(),
                signature: String(payload.signature || '').trim(),
                mandatory: !!payload.mandatory,
                publishedAt: new Date().toISOString()
            })
        });
        if (!res.ok) return { success: false, error: 'Güncelleme kaydedilemedi: ' + res.statusText };
        return { success: true };
    } catch (err) {
        return { success: false, error: 'Bağlantı hatası: ' + sanitizeAuthError(err) };
    }
}

/**
 * Buluttaki en son güncellemeyi kontrol et
 */
async function fetchCloudUpdate(app) {
    const cfg = getCloudConfig(app);
    const dbUrl = cleanFirebaseUrl(cfg.databaseUrl);
    if (!dbUrl) return null;

    const url = `${dbUrl}/updates/latest.json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) return null;
        const data = await res.json();
        return data || null;
    } catch (_) {
        return null;
    }
}

module.exports = {
    publishCloudUpdate,
    fetchCloudUpdate,
    getHWID,
    generateLicenseKey,
    verifyLicense,
    checkLicenseStatus,
    activateLicense,
    getCloudConfig,
    setCloudConfig,
    isCurrentUserAdmin,
    sanitizeAuthError,
    checkCloudStatus,
    adminSignIn,
    adminSignOut,
    getAdminAuthState,
    ensureAdminIdToken,
    fetchCloudDevices,
    addCloudDevice,
    toggleCloudDevice,
    deleteCloudDevice,
    _setSessionForTest: (s) => {
        adminSessionEpoch++;
        adminRefreshPromise = null;
        adminAuthSession = s;
    },
};
