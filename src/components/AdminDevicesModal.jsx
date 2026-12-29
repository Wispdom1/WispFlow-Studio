import React, { useState, useEffect } from 'react';
import {
    ShieldCheck, X, Plus, RefreshCw, Trash2, CheckCircle2, XCircle,
    Monitor, Copy, Check, Cloud, Database, ExternalLink, AlertTriangle, KeyRound,
    Sparkles, Upload, Download, Calendar, HardDrive, FileText, CheckSquare
} from 'lucide-react';

export default function AdminDevicesModal({ open, onClose, toast = () => {} }) {
    const [activeTab, setActiveTab] = useState('devices'); // 'devices' | 'update' | 'settings'

    const [devices, setDevices] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [showAddForm, setShowAddForm] = useState(false);

    // Yeni cihaz formu
    const [newName, setNewName] = useState('');
    const [newHwid, setNewHwid] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Bulut ayarları
    const [dbUrl, setDbUrl] = useState('');
    const [urlInput, setUrlInput] = useState('');
    const [apiKeyInput, setApiKeyInput] = useState('');
    const [savingUrl, setSavingUrl] = useState(false);

    // Firebase Auth Yönetici Oturumu
    const [authState, setAuthState] = useState({ signedIn: false, email: '', uid: '' });
    const [authEmail, setAuthEmail] = useState('');
    const [authPassword, setAuthPassword] = useState('');
    const [authLoading, setAuthLoading] = useState(false);
    const [authError, setAuthError] = useState(null);

    // Güncelleme Yayınlama Formu
    const [updateForm, setUpdateForm] = useState({
        version: '1.1.0',
        releaseDate: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        sizeMB: 85,
        title: 'WispFlow v1.1.0 Performans & Efekt Paketi',
        description: 'Önizleme takılmaları çözüldü, çoklu renk yeşil ekran ve yeni efektler eklendi.',
        notes: '• 8 katmanlı espor montajı için takılmasız önizleme motoru\n• Çoklu renk yeşil ekran (Chroma Key) silme desteği\n• Beat drop flaş ve kamera sarsıntısı efektleri\n• Geliştirici kapanış notu aracı ve UI optimizasyonları',
        downloadUrl: '',
        sha256: '',
        signature: '',
        mandatory: false,
    });
    const [publishingUpdate, setPublishingUpdate] = useState(false);
    const [latestUpdate, setLatestUpdate] = useState(null);

    const [copiedHwid, setCopiedHwid] = useState(null);

    const handleCopy = (hwid) => {
        navigator.clipboard.writeText(hwid);
        setCopiedHwid(hwid);
        setTimeout(() => setCopiedHwid(null), 2000);
    };

    // Bulut ayarlarını, cihaz listesini ve son güncellemeyi yükle
    const loadData = async () => {
        if (!window.electronAPI?.invoke) return;
        setLoading(true);
        setError(null);

        try {
            const cfg = await window.electronAPI.invoke('get-cloud-config');
            if (cfg?.databaseUrl) {
                setDbUrl(cfg.databaseUrl);
                setUrlInput(cfg.databaseUrl);
            }
            if (cfg?.firebaseApiKey) {
                setApiKeyInput(cfg.firebaseApiKey);
            }

            const auth = await window.electronAPI.invoke('admin-auth-state');
            setAuthState(auth || { signedIn: false, email: '', uid: '' });

            if (auth && auth.signedIn) {
                const res = await window.electronAPI.invoke('admin-get-devices');
                if (res.success) {
                    setDevices(res.devices || []);
                } else {
                    setError(res.error || 'Cihazlar alınamadı.');
                }
            } else {
                setDevices([]);
            }

            // En son güncellemeyi de çek
            const up = await window.electronAPI.invoke('check-update');
            if (up) setLatestUpdate(up);
        } catch (err) {
            setError(err.message || 'Veriler yüklenirken hata oluştu.');
        } finally {
            setLoading(false);
        }
    };

    const handleAdminLogin = async (e) => {
        e.preventDefault();
        if (!window.electronAPI?.invoke) return;
        setAuthLoading(true);
        setAuthError(null);
        try {
            const res = await window.electronAPI.invoke('admin-auth-login', {
                email: authEmail.trim(),
                password: authPassword,
            });
            if (res && res.success) {
                setAuthPassword('');
                toast('Firebase yönetici oturumu açıldı!', 'ok');
                await loadData();
            } else {
                setAuthError(res?.error || 'Giriş başarısız.');
            }
        } catch (err) {
            setAuthError(err.message || 'Giriş hatası.');
        } finally {
            setAuthLoading(false);
        }
    };

    const handleAdminLogout = async () => {
        if (!window.electronAPI?.invoke) return;
        await window.electronAPI.invoke('admin-auth-logout');
        setAuthState({ signedIn: false, email: '', uid: '' });
        setDevices([]);
        toast('Yönetici oturumu kapatıldı.', 'ok');
    };

    useEffect(() => {
        if (open) {
            loadData();
        }
    }, [open]);

    // Veritabanı URL kaydet
    const handleSaveUrl = async (e) => {
        e.preventDefault();
        setSavingUrl(true);
        try {
            await window.electronAPI.invoke('set-cloud-config', {
                databaseUrl: urlInput.trim(),
                firebaseApiKey: apiKeyInput.trim(),
            });
            setDbUrl(urlInput.trim());
            toast('Bulut yapılandırması kaydedildi!', 'ok');
            loadData();
        } catch (err) {
            toast('URL kaydedilemedi: ' + err.message, 'error');
        } finally {
            setSavingUrl(false);
        }
    };

    // Yeni cihaz ekle
    const handleAddDevice = async (e) => {
        e.preventDefault();
        if (!newHwid.trim()) return toast('Lütfen Cihaz Kimliğini (HWID) girin.', 'error');
        setSubmitting(true);
        try {
            const res = await window.electronAPI.invoke('admin-add-device', {
                hwid: newHwid.trim(),
                name: newName.trim() || 'Adsız Cihaz',
            });
            if (res.success) {
                toast(`"${newName.trim() || 'Yeni cihaz'}" başarıyla eklendi ve onaylandı!`, 'ok');
                setNewName('');
                setNewHwid('');
                setShowAddForm(false);
                loadData();
            } else {
                toast(res.error || 'Cihaz eklenemedi.', 'error');
            }
        } catch (err) {
            toast('İşlem hatası: ' + err.message, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    // Cihaz durumunu aç / kapa
    const handleToggle = async (hwid, currentStatus, name) => {
        try {
            const res = await window.electronAPI.invoke('admin-toggle-device', { hwid, active: !currentStatus });
            if (res.success) {
                toast(`"${name}" erişim izni ${!currentStatus ? 'AÇILDI' : 'KAPATILDI'}!`, 'ok');
                setDevices((prev) =>
                    prev.map((d) => (d.hwid === hwid ? { ...d, active: !currentStatus } : d))
                );
            } else {
                toast(res.error || 'İşlem başarısız.', 'error');
            }
        } catch (err) {
            toast('Hata: ' + err.message, 'error');
        }
    };

    // Cihaz sil
    const handleDelete = async (hwid, name) => {
        if (!confirm(`"${name}" adlı cihazı silmek istediğinize emin misiniz?`)) return;
        try {
            const res = await window.electronAPI.invoke('admin-delete-device', hwid);
            if (res.success) {
                toast(`"${name}" buluttan silindi.`, 'ok');
                setDevices((prev) => prev.filter((d) => d.hwid !== hwid));
            } else {
                toast(res.error || 'Silme başarısız.', 'error');
            }
        } catch (err) {
            toast('Hata: ' + err.message, 'error');
        }
    };

    // Güncelleme Yayınla
    const handlePublishUpdate = async (e) => {
        e.preventDefault();
        if (!updateForm.version.trim()) return toast('Lütfen bir sürüm numarası girin.', 'error');
        if (!updateForm.downloadUrl.trim()) return toast('Lütfen indirme linkini girin.', 'error');

        setPublishingUpdate(true);
        try {
            const res = await window.electronAPI.invoke('admin-publish-update', updateForm);
            if (res.success) {
                toast(`WispFlow v${updateForm.version} güncellemesi buluta başarıyla yayınlandı! `, 'ok');
                setLatestUpdate(updateForm);
            } else {
                toast(res.error || 'Güncelleme yayınlanamadı.', 'error');
            }
        } catch (err) {
            toast('Hata: ' + err.message, 'error');
        } finally {
            setPublishingUpdate(false);
        }
    };

    if (!open) return null;

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[9999] flex items-center justify-center p-4 select-none animate-in fade-in duration-150">
            <div className="bg-[#0d0e13] border border-[#20222d] rounded-xl w-full max-w-2xl max-h-[90vh] p-6 shadow-2xl flex flex-col gap-4 relative overflow-hidden">
                {/* Başlık Çubuğu */}
                <div className="flex items-center justify-between border-b border-[#2a2a34] pb-3 shrink-0">
                    <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-lg bg-[#15161f] border border-[#252735] flex items-center justify-center text-slate-200">
                            <ShieldCheck size={20} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-base font-extrabold text-white tracking-wide">WispFlow Yönetici Paneli</h2>
                                <span className={`text-[10px] font-bold border px-2 py-0.5 rounded-md ${
                                    authState.signedIn
                                        ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/30'
                                        : 'bg-[#181924] text-slate-300 border-[#2b2d3d]'
                                }`}>
                                    {authState.signedIn ? `Firebase Auth: ${authState.email}` : 'Oturum Açılmadı'}
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400">Lisanslı cihazları ve bulut güncellemelerini Firebase Auth ile yönetin.</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {authState.signedIn && (
                            <button
                                type="button"
                                onClick={handleAdminLogout}
                                className="px-2.5 py-1.5 rounded-lg bg-[#181820] hover:bg-rose-950/40 border border-[#2e2e3a] text-[11px] font-semibold text-slate-300 hover:text-rose-200 transition cursor-pointer"
                            >
                                Çıkış Yap
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={loadData}
                            title="Yenile"
                            className="p-2 rounded-lg bg-[#181820] hover:bg-[#22222c] border border-[#2e2e3a] text-slate-300 hover:text-white transition cursor-pointer"
                        >
                            <RefreshCw size={14} className={loading ? 'animate-spin text-slate-400' : ''} />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-lg bg-[#181820] hover:bg-rose-950/60 border border-[#2e2e3a] hover:border-rose-500/40 text-slate-400 hover:text-rose-200 transition cursor-pointer"
                        >
                            <X size={15} />
                        </button>
                    </div>
                </div>

                {/* Sekme Butonları */}
                <div className="flex items-center gap-1.5 bg-[#17171e] p-1 rounded-xl border border-[#272733] shrink-0">
                    <button
                        type="button"
                        onClick={() => setActiveTab('devices')}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                            activeTab === 'devices'
                                ? 'bg-[#222432] text-white border border-[#35384c] shadow-sm'
                                : 'text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        <Monitor size={14} />
                        <span>Aygıt Yönetimi ({devices.length})</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('update')}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                            activeTab === 'update'
                                ? 'bg-[#222432] text-white border border-[#35384c] shadow-sm'
                                : 'text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        <Sparkles size={14} />
                        <span> Güncelleme Yayınla</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className={`px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                            activeTab === 'settings'
                                ? 'bg-[#222432] text-white border border-[#35384c] shadow-sm'
                                : 'text-slate-400 hover:text-slate-200'
                        }`}
                        title="Veritabanı Ayarları"
                    >
                        <Database size={14} />
                    </button>
                </div>

                {/* Firebase Auth Oturum Kapısı (devices & update sekmeleri için zorunlu) */}
                {!authState.signedIn && activeTab !== 'settings' && (
                    <form onSubmit={handleAdminLogin} className="bg-[#14151d] border border-[#27293a] p-4 rounded-xl flex flex-col gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-white">
                            <KeyRound size={14} className="text-amber-400" />
                            <span>Firebase Yönetici Oturumu Gerekli</span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                            Cihazları listelemek, onaylamak/silmek ve güncelleme yayınlamak için Firebase Authentication yönetici hesabıyla giriş yapın. (Henüz yapılandırılmadıysa önce Veritabanı sekmesinden URL ve Web API Key girin.)
                        </p>
                        {authError && (
                            <div className="text-[11px] text-rose-300 bg-rose-950/40 border border-rose-500/30 px-3 py-2 rounded-lg">
                                {authError}
                            </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                                type="email"
                                value={authEmail}
                                onChange={(e) => setAuthEmail(e.target.value)}
                                placeholder="Yönetici E-posta"
                                className="bg-[#0e0f15] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white outline-none"
                                required
                            />
                            <input
                                type="password"
                                value={authPassword}
                                onChange={(e) => setAuthPassword(e.target.value)}
                                placeholder="Şifre"
                                className="bg-[#0e0f15] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white outline-none"
                                required
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={authLoading}
                            className="bg-white hover:bg-slate-200 text-black font-bold text-xs py-2 rounded-lg transition cursor-pointer disabled:opacity-50"
                        >
                            {authLoading ? 'Doğrulanıyor...' : 'Firebase ile Yönetici Girişi Yap'}
                        </button>
                    </form>
                )}

                {/* ================================================= TAB 1: AYGITLAR ================================================= */}
                {activeTab === 'devices' && authState.signedIn && (
                    <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-hidden">
                        <div className="flex items-center justify-between shrink-0">
                            <span className="text-xs font-bold text-slate-300">Kayıtlı ve Onaylı Cihazlar</span>
                            <button
                                type="button"
                                onClick={() => setShowAddForm((v) => !v)}
                                className="flex items-center gap-1.5 text-xs font-bold bg-white hover:bg-slate-200 text-black font-extrabold px-3 py-1.5 rounded-lg transition cursor-pointer shadow-sm"
                            >
                                <Plus size={13} />
                                <span>{showAddForm ? 'İptal' : 'Yeni Cihaz Onayla'}</span>
                            </button>
                        </div>

                        {/* Yeni Cihaz Formu */}
                        {showAddForm && (
                            <form onSubmit={handleAddDevice} className="bg-[#121319] border border-[#1f212a] p-3 rounded-lg flex flex-col gap-2.5 shrink-0 animate-in fade-in duration-150">
                                <span className="text-xs font-bold text-slate-200 flex items-center gap-1">
                                    <Plus size={12} /> Arkadaşının Cihazını Sisteme Ekle
                                </span>
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Kullanıcı Adı (örn: Ahmet - Masaüstü)"
                                        value={newName}
                                        onChange={(e) => setNewName(e.target.value)}
                                        className="bg-[#101016] border border-[#2a2a36] focus:border-slate-400 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 outline-none"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Cihaz Kodu (WISP-XXXX-XXXX-XXXX-XXXX)"
                                        value={newHwid}
                                        onChange={(e) => setNewHwid(e.target.value)}
                                        className="bg-[#101016] border border-[#2a2a36] focus:border-slate-400 rounded-lg px-3 py-2 font-mono text-xs text-white placeholder-slate-500 outline-none uppercase"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="bg-white hover:bg-slate-200 text-black font-bold text-xs py-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-2"
                                >
                                    <CheckCircle2 size={13} />
                                    <span>{submitting ? 'Kaydediliyor...' : 'Cihazı Onayla ve Kilidi Aç'}</span>
                                </button>
                            </form>
                        )}

                        {/* Cihaz Listesi */}
                        <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1 custom-scrollbar">
                            {devices.length === 0 ? (
                                <div className="text-center py-10 text-slate-500 text-xs flex flex-col items-center gap-2">
                                    <Monitor size={32} className="opacity-30 text-slate-400" />
                                    <span>Henüz kayıtlı cihaz yok veya veritabanı boş.</span>
                                </div>
                            ) : (
                                devices.map((dev) => (
                                    <div key={dev.hwid} className="bg-[#16161d] border border-[#22222d] hover:border-[#333342] p-3 rounded-xl flex items-center justify-between gap-3 transition">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${dev.active ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-rose-500/10 border-rose-500/30 text-rose-400'}`}>
                                                <Monitor size={17} />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs font-bold text-white truncate">{dev.name}</span>
                                                    {dev.active ? (
                                                        <span className="text-[9px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">AKTİF</span>
                                                    ) : (
                                                        <span className="text-[9px] font-bold text-rose-300 bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 rounded-full">ERİŞİMİ KAPALI</span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5 mt-0.5">
                                                    <span className="font-mono text-[10px] text-slate-400">{dev.hwid}</span>
                                                    <button type="button" onClick={() => handleCopy(dev.hwid)} className="text-slate-500 hover:text-white cursor-pointer p-0.5">
                                                        {copiedHwid === dev.hwid ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleToggle(dev.hwid, dev.active, dev.name)}
                                                className={`flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-lg border transition cursor-pointer ${
                                                    dev.active
                                                        ? 'border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200'
                                                        : 'border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
                                                }`}
                                            >
                                                {dev.active ? <XCircle size={13} /> : <CheckCircle2 size={13} />}
                                                <span>{dev.active ? 'Erişimi Kes' : 'İzni Aç'}</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(dev.hwid, dev.name)}
                                                className="w-8 h-8 rounded-lg bg-[#1c1c24] hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 flex items-center justify-center transition cursor-pointer border border-[#2a2a36]"
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}

                {/* ================================================= TAB 2: GÜNCELLEME YAYINLA ================================================= */}
                {activeTab === 'update' && authState.signedIn && (
                    <form onSubmit={handlePublishUpdate} className="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto pr-1 custom-scrollbar">
                        <div className="bg-[#121319] border border-[#1f212a] p-3 rounded-lg flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Sparkles size={16} className="text-slate-400" />
                                <span className="text-xs font-bold text-white">Bulut Otomatik Güncelleme Dağıtımı</span>
                            </div>
                            {latestUpdate?.version && (
                                <span className="text-[10px] text-slate-400">
                                    Şu an yayında olan: <strong className="text-slate-200">v{latestUpdate.version}</strong>
                                </span>
                            )}
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                            <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                                    <Sparkles size={10} /> Yeni Sürüm (Version)
                                </label>
                                <input
                                    type="text"
                                    value={updateForm.version}
                                    onChange={(e) => setUpdateForm({ ...updateForm, version: e.target.value })}
                                    placeholder="1.1.0"
                                    className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg px-3 py-2 text-xs text-white outline-none"
                                    required
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                                    <Calendar size={10} /> Yayın Tarihi
                                </label>
                                <input
                                    type="text"
                                    value={updateForm.releaseDate}
                                    onChange={(e) => setUpdateForm({ ...updateForm, releaseDate: e.target.value })}
                                    placeholder="3 Kasım 2026"
                                    className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg px-3 py-2 text-xs text-white outline-none"
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                                    <HardDrive size={10} /> Boyut (MB)
                                </label>
                                <input
                                    type="number"
                                    value={updateForm.sizeMB}
                                    onChange={(e) => setUpdateForm({ ...updateForm, sizeMB: e.target.value })}
                                    placeholder="85"
                                    className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg px-3 py-2 text-xs text-white outline-none"
                                />
                            </div>
                        </div>

                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-semibold text-slate-400">
                                SHA-256 Özeti (64 karakter hex — otomatik güncelleme doğrulaması için zorunlu)
                            </label>
                            <input
                                type="text"
                                value={updateForm.sha256 || ''}
                                onChange={(e) => setUpdateForm({ ...updateForm, sha256: e.target.value.trim() })}
                                placeholder="Örn: e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
                                className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg px-3 py-2 text-xs font-mono text-white outline-none"
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-semibold text-slate-400">
                                Ed25519 Dijital İmza (Base64 — zorunlu imza doğrulaması için)
                            </label>
                            <input
                                type="text"
                                value={updateForm.signature || ''}
                                onChange={(e) => setUpdateForm({ ...updateForm, signature: e.target.value.trim() })}
                                placeholder="Çevrimdışı özel anahtar ile imzalanmış Base64 Ed25519 imza"
                                className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg px-3 py-2 text-xs font-mono text-white outline-none"
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-semibold text-slate-400 flex items-center justify-between">
                                <span className="flex items-center gap-1">
                                    <Download size={10} /> İndirme Bağlantısı (.asar Yama veya .exe Setup)
                                </span>
                                {updateForm.downloadUrl?.toLowerCase().includes('.asar') && (
                                    <span className="text-[10px] font-bold text-purple-400 bg-purple-950/40 border border-purple-500/30 px-2 py-0.5 rounded-md">
                                        ⚡ Hafif Yama (.asar): Kurulumsuz ~15MB!
                                    </span>
                                )}
                            </label>
                            <input
                                type="url"
                                value={updateForm.downloadUrl}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    const isAsar = val.toLowerCase().includes('.asar');
                                    setUpdateForm((prev) => ({
                                        ...prev,
                                        downloadUrl: val,
                                        sizeMB: isAsar && (!prev.sizeMB || prev.sizeMB > 50) ? 15 : prev.sizeMB,
                                    }));
                                }}
                                placeholder="https://drive.google.com/file/d/... (Patch.asar veya Setup.exe)"
                                className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg px-3 py-2 text-xs text-white outline-none"
                                required
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                                <FileText size={10} /> Güncelleme Başlığı
                            </label>
                            <input
                                type="text"
                                value={updateForm.title}
                                onChange={(e) => setUpdateForm({ ...updateForm, title: e.target.value })}
                                placeholder="WispFlow v1.1.0 Espor & Performans Paketi"
                                className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg px-3 py-2 text-xs text-white outline-none"
                            />
                        </div>

                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-semibold text-slate-400">
                                Neler Yeni? Açıklaması & Maddeleri (Her satıra bir yenilik yazın)
                            </label>
                            <textarea
                                rows={4}
                                value={updateForm.notes}
                                onChange={(e) => setUpdateForm({ ...updateForm, notes: e.target.value })}
                                placeholder="• 8 katmanlı takılmasız önizleme motoru&#10;• Çoklu renk yeşil ekran (Chroma Key) silme&#10;• Beat drop flaş ve sarsıntı efektleri"
                                className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg p-3 text-xs text-white outline-none leading-relaxed resize-none custom-scrollbar"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={publishingUpdate}
                            className="w-full bg-white hover:bg-slate-200 text-black font-extrabold text-xs py-2.5 rounded-lg shadow-sm transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            <Upload size={14} />
                            <span>{publishingUpdate ? 'Buluta Yükleniyor...' : ' Güncellemeyi Buluta Yayınla (Tüm Kullanıcılara Bildir)'}</span>
                        </button>
                    </form>
                )}

                {/* ================================================= TAB 3: VERİTABANI ================================================= */}
                {activeTab === 'settings' && (
                    <form onSubmit={handleSaveUrl} className="flex-1 flex flex-col gap-3 min-h-0">
                        <div className="bg-[#16161d] border border-[#242430] p-4 rounded-xl flex flex-col gap-2">
                            <span className="text-xs font-bold text-white flex items-center gap-1.5">
                                <Database size={14} className="text-slate-400" /> Firebase Realtime Database Yapılandırması
                            </span>
                            <p className="text-[11px] text-slate-400 leading-relaxed">
                                Cihaz lisansları ve güncellemeler bu veritabanında saklanır. Normal kullanıcılar bu URL'ye asla doğrudan erişemez.
                            </p>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] font-semibold text-slate-300">Veritabanı URL'si</label>
                            <input
                                type="url"
                                value={urlInput}
                                onChange={(e) => setUrlInput(e.target.value)}
                                placeholder="https://proje-adi-default-rtdb.firebaseio.com"
                                className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg p-3 text-xs text-white outline-none font-mono"
                            />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] font-semibold text-slate-300">Firebase Web API Key (İstemci Kimliği)</label>
                            <input
                                type="text"
                                value={apiKeyInput}
                                onChange={(e) => setApiKeyInput(e.target.value)}
                                placeholder="Firebase Project Settings -> Web API Key"
                                className="bg-[#14141a] border border-[#2a2a36] focus:border-slate-400 rounded-lg p-3 text-xs text-white outline-none font-mono"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={savingUrl}
                            className="bg-white hover:bg-slate-200 text-black font-bold text-xs py-2 rounded-lg transition cursor-pointer"
                        >
                            {savingUrl ? 'Kaydediliyor...' : 'URL’yi Kaydet'}
                        </button>
                    </form>
                )}

                {/* Alt Bilgi */}
                <div className="border-t border-[#22222a] pt-3 text-[10px] text-slate-500 flex items-center justify-between shrink-0">
                    <span>* Eklenen veya güncellenen cihazlar anında yetkilendirilir, yeniden başlatma gerektirmez.</span>
                    <span className="font-mono text-slate-400">WispFlow Admin v1.0</span>
                </div>
            </div>
        </div>
    );
}
