import React, { useState, useEffect } from 'react';
import {
    Sparkles, Download, Calendar, HardDrive, CheckCircle2, X,
    ArrowRight, AlertCircle, RefreshCw, Check, Zap
} from 'lucide-react';

export default function UpdateModal({ update, mode = 'available', onClose }) {
    const isWhatsNew = mode === 'whats-new';

    // 'idle' | 'downloading' | 'ready' | 'error'
    const [stage, setStage] = useState('idle');
    const [progress, setProgress] = useState({ percent: 0, transferredMB: 0, totalMB: 0, speedMBps: 0 });
    const [downloadedFilePath, setDownloadedFilePath] = useState(null);
    const [errorMsg, setErrorMsg] = useState(null);
    const [installing, setInstalling] = useState(false);
    const [autoUpdateEnabled, setAutoUpdateEnabled] = useState(false);

    // Otomatik güncelleme yeteneğini kontrol et (güvenilir Ed25519 açık anahtarı var mı)
    useEffect(() => {
        if (!window.electronAPI?.invoke) return;
        window.electronAPI.invoke('get-update-capability')
            .then((res) => setAutoUpdateEnabled(Boolean(res && res.enabled)))
            .catch(() => setAutoUpdateEnabled(false));
    }, []);

    // Canlı indirme ilerlemesini dinle
    useEffect(() => {
        if (!update || !window.electronAPI?.on) return;
        const unsub = window.electronAPI.on('update-download-progress', (data) => {
            if (data) {
                setProgress({
                    percent: data.percent ?? 0,
                    transferredMB: data.transferredMB ?? 0,
                    totalMB: data.totalMB ?? 0,
                    speedMBps: data.speedMBps ?? 0,
                });
            }
        });
        return () => unsub();
    }, [update]);

    if (!update) return null;

    // Uygulama içinde indirmeyi başlat
    const handleStartInAppDownload = async () => {
        if (!window.electronAPI?.invoke) return;
        setStage('downloading');
        setErrorMsg(null);
        setProgress({ percent: 0, transferredMB: 0, totalMB: update.sizeMB || 0, speedMBps: 0 });

        try {
            const res = await window.electronAPI.invoke('start-in-app-update', {
                downloadUrl: update.downloadUrl,
                version: update.version,
                sizeMB: update.sizeMB,
                sha256: update.sha256 || '',
                signature: update.signature || '',
            });

            if (res && res.success) {
                setDownloadedFilePath(res.filePath);
                setStage('ready');
            } else if (res && res.aborted) {
                setStage('idle');
            } else {
                setErrorMsg(res?.error || 'Güncelleme paketi indirilemedi.');
                setStage('error');
            }
        } catch (err) {
            setErrorMsg(err.message || 'İndirme sırasında bir hata oluştu.');
            setStage('error');
        }
    };

    // İndirmeyi iptal et
    const handleCancelDownload = async () => {
        if (window.electronAPI?.invoke) {
            await window.electronAPI.invoke('cancel-in-app-update');
        }
        setStage('idle');
    };

    // Yeniden başlat ve yükle
    const handleApplyAndRestart = async () => {
        if (!downloadedFilePath || !window.electronAPI?.invoke) return;
        setInstalling(true);
        try {
            const isAsar = downloadedFilePath.toLowerCase().endsWith('.asar') || update.downloadUrl?.toLowerCase().includes('.asar');
            const res = await window.electronAPI.invoke('apply-in-app-update', { filePath: downloadedFilePath, isAsar });
            if (!res.success) {
                setErrorMsg(res.error || 'Kurulum başlatılamadı.');
                setStage('error');
                setInstalling(false);
            }
        } catch (err) {
            setErrorMsg(err.message || 'Kurulum hatası.');
            setStage('error');
            setInstalling(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[9999] flex items-center justify-center p-4 select-none animate-in fade-in duration-200">
            <div className="bg-[#0d0e13] border border-[#20222d] rounded-2xl w-full max-w-lg p-6 shadow-2xl flex flex-col gap-4 relative overflow-hidden">
                {/* Arka plan parlama efekti */}
                
                {/* Üst Başlık */}
                <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                        <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shadow-lg shrink-0 transition-all ${
                            stage === 'ready'
                                ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-400'
                                : 'bg-[#191428] border-[#3b2b5a] text-[#c4b5fd]'
                        }`}>
                            {stage === 'ready' ? <CheckCircle2 size={26} /> : <Sparkles size={24} />}
                        </div>
                        <div>
                            <span className="text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-md bg-[#1a142c] text-[#c4b5fd] border border-[#3b2a5d]">
                                {isWhatsNew
                                    ? 'Güncelleme Başarılı'
                                    : stage === 'downloading'
                                    ? 'İndiriliyor...'
                                    : stage === 'ready'
                                    ? '✅ Güncelleme Hazır!'
                                    : '🚀 Yeni Sürüm Hazır!'}
                            </span>
                            <h2 className="text-lg font-black text-white mt-1 leading-snug">
                                {stage === 'ready'
                                    ? 'Kurulum İçin Yeniden Başlatın'
                                    : update.title || `WispFlow v${update.version}`}
                            </h2>
                        </div>
                    </div>
                    {stage !== 'downloading' && !update.mandatory && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 rounded-xl hover:bg-[#20202a] text-slate-400 hover:text-white transition cursor-pointer"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>

                {/* ======================= DURUM 1 & 4: NORMAL BİLGİ & NELER YENİ ======================= */}
                {stage === 'idle' && (
                    <>
                        {/* Bilgi Rozetleri (Sürüm, Tarih, Boyut) */}
                        <div className="grid grid-cols-3 gap-2 bg-[#18181f] border border-[#262632] p-3 rounded-2xl">
                            <div className="flex flex-col items-center justify-center text-center">
                                <span className="text-[10px] text-slate-500 font-medium">Sürüm</span>
                                <span className="text-xs font-bold text-slate-200 font-mono">v{update.version}</span>
                            </div>
                            <div className="flex flex-col items-center justify-center text-center border-x border-[#262632]">
                                <span className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
                                    <Calendar size={10} /> Tarih
                                </span>
                                <span className="text-xs font-semibold text-slate-200 truncate max-w-full px-1">
                                    {update.releaseDate || 'Güncel'}
                                </span>
                            </div>
                            <div className="flex flex-col items-center justify-center text-center">
                                <span className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
                                    <HardDrive size={10} /> Boyut
                                </span>
                                <span className="text-xs font-semibold text-emerald-400">
                                    {update.sizeMB ? `${update.sizeMB} MB` : 'Bilinmiyor'}
                                </span>
                            </div>
                        </div>

                        {/* Açıklama & Değişiklik Notları */}
                        <div className="flex flex-col gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                {isWhatsNew ? 'Bu Sürümdeki Yenilikler' : 'Neler Yeni?'}
                            </span>
                            {update.description && (
                                <p className="text-xs text-slate-300 leading-relaxed bg-[#16161d] p-3 rounded-xl border border-[#22222d]">
                                    {update.description}
                                </p>
                            )}
                            {Array.isArray(update.notes) && update.notes.length > 0 && (
                                <div className="max-h-40 overflow-y-auto flex flex-col gap-1.5 pr-1 custom-scrollbar">
                                    {update.notes.map((note, idx) => (
                                        <div key={idx} className="flex items-start gap-2 text-xs text-slate-300 bg-[#14141a] p-2.5 rounded-xl border border-[#1f1f28]">
                                            <CheckCircle2 size={14} className="text-slate-400 shrink-0 mt-0.5" />
                                            <span className="leading-relaxed">{note}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Alt Butonlar */}
                        <div className="flex items-center gap-2 pt-2 border-t border-[#22222d]">
                            {!isWhatsNew ? (
                                <>
                                    {!update.mandatory && (
                                        <button
                                            type="button"
                                            onClick={onClose}
                                            className="flex-1 py-2.5 rounded-xl border border-[#2e2e38] text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-[#1a1a22] transition cursor-pointer"
                                        >
                                            Daha Sonra
                                        </button>
                                    )}
                                    {autoUpdateEnabled ? (
                                        <button
                                            type="button"
                                            onClick={handleStartInAppDownload}
                                            className="flex-[2] py-2 px-4 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] active:scale-[0.99] text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-[0_2px_12px_rgba(124,58,237,0.35)]"
                                        >
                                            <Download size={14} />
                                            <span>Güncelle</span>
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled={!update.downloadUrl}
                                            onClick={() => update.downloadUrl && window.electronAPI?.invoke('open-external-url', update.downloadUrl)}
                                            title="Otomatik güncelleme için güvenilir Ed25519 imza anahtarı yapılandırılmamış."
                                            className="flex-[2] py-2 px-4 rounded-lg bg-[#1a142c] border border-[#3b2b5a] text-[#c4b5fd] hover:text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                        >
                                            <Download size={14} />
                                            <span>Tarayıcıdan İndir (Oto. Devre Dışı)</span>
                                        </button>
                                    )}
                                </>
                            ) : (
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="w-full py-2.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] active:scale-[0.99] text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-[0_2px_12px_rgba(124,58,237,0.35)]"
                                >
                                    <span>Harika, Kurguya Başla!</span>
                                    <ArrowRight size={14} />
                                </button>
                            )}
                        </div>
                    </>
                )}

                {/* ======================= DURUM 2: UYGULAMA İÇİNDE İNDİRİLİYOR ======================= */}
                {stage === 'downloading' && (
                    <div className="flex flex-col gap-4 py-2 animate-in fade-in duration-200">
                        <div className="bg-[#16161d] p-4 rounded-2xl border border-[#252533] flex flex-col gap-3">
                            <div className="flex items-center justify-between text-xs font-bold">
                                <span className="text-white flex items-center gap-2">
                                    <span className="relative flex h-2 w-2">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-slate-300 opacity-75" />
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-slate-200" />
                                    </span>
                                    <span>Paket İndiriliyor...</span>
                                </span>
                                <span className="text-white font-mono text-sm font-bold">{progress.percent}%</span>
                            </div>

                            {/* İlerleme Çubuğu */}
                            <div className="w-full h-3 bg-[#101016] rounded-full overflow-hidden border border-[#2a2a38] p-0.5">
                                <div
                                    className="h-full bg-[#8b5cf6] rounded-full transition-all duration-300 shadow-[0_0_8px_#7c3aed]"
                                    style={{ width: `${Math.max(2, progress.percent)}%` }}
                                />
                            </div>

                            {/* Detay Bilgisi */}
                            <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium">
                                <span>
                                    {progress.transferredMB} MB / {progress.totalMB || update.sizeMB || '?'} MB
                                </span>
                                <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                                    <Zap size={11} /> {progress.speedMBps} MB/s
                                </span>
                            </div>
                        </div>

                        <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                            Tarayıcı açılmasına gerek yoktur. İndirme bittiğinde WispFlow otomatik olarak güncellenecektir.
                        </p>

                        <div className="flex justify-end pt-1">
                            <button
                                type="button"
                                onClick={handleCancelDownload}
                                className="px-4 py-2 rounded-xl border border-[#2a2a36] hover:bg-[#1a1a24] text-xs font-semibold text-slate-400 hover:text-white transition cursor-pointer"
                            >
                                İptal Et
                            </button>
                        </div>
                    </div>
                )}

                {/* ======================= DURUM 3: İNDİRME TAMAMLANDI & KURULUM HAZIR ======================= */}
                {stage === 'ready' && (
                    <div className="flex flex-col gap-4 py-2 animate-in fade-in duration-200">
                        <div className="bg-emerald-950/30 border border-emerald-500/40 p-4 rounded-2xl flex flex-col gap-2 text-center items-center">
                            <span className="text-sm font-extrabold text-emerald-300 flex items-center gap-1.5">
                                <CheckCircle2 size={16} /> Güncelleme Paketi Başarıyla İndirildi!
                            </span>
                            <p className="text-xs text-slate-300 leading-relaxed max-w-sm">
                                {update.downloadUrl?.toLowerCase().includes('.asar') || downloadedFilePath?.toLowerCase().endsWith('.asar')
                                    ? `WispFlow v${update.version} yaması hazır! Kurulum sihirbazı gerekmez; program 1 saniyede güncellenerek açılacaktır.`
                                    : `WispFlow v${update.version} kurulumu için program kapatılacak ve yeni sürüm otomatik olarak başlatılacaktır.`}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={handleApplyAndRestart}
                            disabled={installing}
                            className="w-full py-2.5 rounded-lg bg-white hover:bg-slate-200 active:scale-[0.99] text-black font-extrabold text-xs shadow-sm transition cursor-pointer flex items-center justify-center gap-2"
                        >
                            {installing ? (
                                <>
                                    <RefreshCw size={14} className="animate-spin" />
                                    <span>Yeniden Başlatılıyor...</span>
                                </>
                            ) : (
                                <>
                                    <Sparkles size={14} />
                                    <span>Yeniden Başlat ve Güncelle</span>
                                </>
                            )}
                        </button>
                    </div>
                )}

                {/* Hata Durumu */}
                {stage === 'error' && (
                    <div className="flex flex-col gap-3 py-2 animate-in fade-in duration-150">
                        <div className="bg-rose-950/50 border border-rose-500/40 p-3.5 rounded-2xl flex items-start gap-2.5 text-rose-200 text-xs">
                            <AlertCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
                            <div className="flex flex-col gap-1">
                                <strong className="text-white">İndirme Başarısız Oldu</strong>
                                <span>{errorMsg || 'Bilinmeyen bir hata oluştu.'}</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setStage('idle')}
                                className="flex-1 py-2 rounded-lg border border-[#2a2a36] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                            >
                                Geri Dön
                            </button>
                            {update.downloadUrl && (
                                <button
                                    type="button"
                                    onClick={() => window.electronAPI?.invoke('open-external-url', update.downloadUrl)}
                                    className="flex-1 py-2 rounded-lg border border-[#3b2b5a] bg-[#1a142c] text-[#c4b5fd] hover:text-white text-xs font-semibold cursor-pointer"
                                >
                                    Tarayıcıda Aç
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleStartInAppDownload}
                                className="flex-1 py-2 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-bold text-xs cursor-pointer shadow-sm"
                            >
                                Tekrar Dene
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
