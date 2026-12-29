import React, { useState, useEffect } from 'react';
import { Lock, Cpu, Copy, Check, RefreshCw, KeyRound, AlertCircle, Sparkles, CheckCircle2 } from 'lucide-react';

export default function ActivationModal({ hwid, onActivateSuccess }) {
    const [copied, setCopied] = useState(false);
    const [checking, setChecking] = useState(false);
    const [approved, setApproved] = useState(false);
    const [showManualKey, setShowManualKey] = useState(false);
    const [keyInput, setKeyInput] = useState('');
    const [manualLoading, setManualLoading] = useState(false);
    const [error, setError] = useState(null);

    const handleCopy = () => {
        if (!hwid) return;
        navigator.clipboard.writeText(hwid);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
    };

    // Lisans durumunu kontrol et
    const checkStatus = async (isManual = false) => {
        if (!window.electronAPI?.invoke) return;
        if (isManual) setChecking(true);
        try {
            const res = await window.electronAPI.invoke('get-license-status');
            if (res && res.activated) {
                setApproved(true);
                setTimeout(() => {
                    onActivateSuccess();
                }, 900);
            } else if (isManual) {
                setError('Henüz yönetici onayı alınmadı. Lütfen geliştiricinin cihazınızı eklemesini bekleyin.');
                setTimeout(() => setError(null), 4000);
            }
        } catch (_) {
        } finally {
            if (isManual) setChecking(false);
        }
    };

    // Canlı Polling: 2.5 saniyede bir otomatik denetler (Kapa-aç yapmaya gerek yok!)
    useEffect(() => {
        let active = true;
        const interval = setInterval(async () => {
            if (!active || approved) return;
            if (!window.electronAPI?.invoke) return;
            try {
                const res = await window.electronAPI.invoke('get-license-status');
                if (active && res && res.activated) {
                    setApproved(true);
                    setTimeout(() => {
                        onActivateSuccess();
                    }, 800);
                }
            } catch (_) {}
        }, 2500);

        return () => {
            active = false;
            clearInterval(interval);
        };
    }, [approved, onActivateSuccess]);

    // Çevrimdışı manuel lisans anahtarı ile etkinleştirme
    const handleManualActivate = async (e) => {
        if (e) e.preventDefault();
        const clean = keyInput.trim().toUpperCase();
        if (!clean) {
            setError('Lütfen lisans anahtarınızı girin.');
            return;
        }

        setManualLoading(true);
        setError(null);

        try {
            if (window.electronAPI?.invoke) {
                const res = await window.electronAPI.invoke('activate-license', clean);
                if (res && res.success) {
                    setApproved(true);
                    setTimeout(() => onActivateSuccess(), 800);
                } else {
                    setError(res?.error || 'Geçersiz lisans anahtarı!');
                }
            }
        } catch (err) {
            setError(err.message || 'Doğrulama hatası oluştu.');
        } finally {
            setManualLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[9999] flex items-center justify-center p-4 select-none animate-in fade-in duration-150">
            <div className="bg-[#0d0e13] border border-[#20222d] rounded-2xl w-full max-w-md p-6 shadow-2xl flex flex-col gap-5 relative overflow-hidden">
                {/* Arka plan dekoratif parlama */}
                
                {/* Başlık ve Durum İkonu */}
                <div className="flex flex-col items-center text-center gap-2.5">
                    <div className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-all duration-200 ${
                        approved
                            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-400'
                            : 'bg-[#191428] border-[#3b2b5a] text-[#c4b5fd]'
                    }`}>
                        {approved ? <CheckCircle2 size={24} /> : <Lock size={22} />}
                    </div>
                    <div>
                        <div className="flex items-center justify-center gap-1.5 mb-1.5">
                            <span className="text-[10px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-md bg-[#161722] text-slate-300 border border-[#262838] flex items-center gap-1">
                                <Cpu size={10} /> Cihaz Güvenlik Kilidi
                            </span>
                        </div>
                        <h2 className="text-xl font-black text-white tracking-wide">
                            {approved ? 'Cihaz Onaylandı!' : 'WispFlow Giriş Ekranı'}
                        </h2>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed max-w-sm">
                            {approved
                                ? 'Yetkilendirme başarıyla tamamlandı. WispFlow açılıyor...'
                                : 'Bu program donanım korumalıdır. Aşağıdaki Giriş Kodunu yöneticinize iletin.'}
                        </p>
                    </div>
                </div>

                {/* Giriş Kodu (HWID) Alanı - Tek Tıkla Kopyalama */}
                <div className="flex flex-col gap-2">
                    <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                        <span>Cihaz Giriş Kodunuz (HWID)</span>
                        <span className="text-[10px] text-slate-500">Tek tıkla kopyalayın</span>
                    </label>
                    <div className="flex items-center gap-2 bg-[#181820] border border-[#2d2d3a] rounded-2xl p-2 px-3.5 focus-within:border-slate-400 transition">
                        <span className="font-mono text-sm font-black text-[#d8b4fe] tracking-wider select-all flex-1 truncate">
                            {hwid || 'Hesaplanıyor...'}
                        </span>
                        <button
                            type="button"
                            onClick={handleCopy}
                            className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border transition cursor-pointer shrink-0 shadow-sm ${
                                copied
                                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                    : 'bg-[#181922] hover:bg-[#222432] border-[#292b3a] text-slate-300 hover:text-white'
                            }`}
                        >
                            {copied ? (
                                <>
                                    <Check size={13} className="text-emerald-400" />
                                    <span>Kopyalandı!</span>
                                </>
                            ) : (
                                <>
                                    <Copy size={13} />
                                    <span>Kopyala</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Canlı Onay Bekleme Durumu (Radar / Canlı Dinleme) */}
                {!approved && (
                    <div className="flex flex-col gap-2.5 bg-[#121319] border border-[#1f212a] rounded-xl p-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="relative flex h-2.5 w-2.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
                                </span>
                                <span className="text-xs font-bold text-amber-300">Yönetici Onayı Bekleniyor</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => checkStatus(true)}
                                disabled={checking}
                                className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-white transition cursor-pointer disabled:opacity-50"
                            >
                                <RefreshCw size={11} className={checking ? 'animate-spin text-slate-300' : ''} />
                                <span>{checking ? 'Kontrol...' : 'Şimdi Denetle'}</span>
                            </button>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                            Yönetici bu kodu sistemden onayladığı anda program <strong className="text-slate-200">otomatik olarak açılacaktır</strong>. Uygulamayı kapatıp açmanıza gerek yoktur.
                        </p>
                    </div>
                )}

                {/* Hata Bildirimi */}
                {error && (
                    <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-2.5 px-3 flex items-start gap-2 text-rose-200 text-xs animate-in fade-in duration-150">
                        <AlertCircle size={15} className="text-rose-400 shrink-0 mt-0.5" />
                        <span className="leading-snug">{error}</span>
                    </div>
                )}

                {/* Çevrimdışı Lisans Anahtarı Seçeneği (Opsiyonel / Gizlenebilir) */}
                {!approved && (
                    <div className="pt-1">
                        <button
                            type="button"
                            onClick={() => setShowManualKey((v) => !v)}
                            className="text-[11px] text-slate-500 hover:text-slate-400 underline underline-offset-2 transition cursor-pointer block mx-auto"
                        >
                            {showManualKey ? '▲ Çevrimdışı Anahtar Girişini Kapat' : '▼ İnternetiniz yoksa lisans anahtarı girin'}
                        </button>

                        {showManualKey && (
                            <form onSubmit={handleManualActivate} className="mt-3 flex flex-col gap-2 animate-in fade-in duration-150 bg-[#121319] p-3 rounded-xl border border-[#1f212a]">
                                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                                    <KeyRound size={12} className="text-slate-400" />
                                    <span>Manuel Lisans Anahtarı</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={keyInput}
                                        onChange={(e) => setKeyInput(e.target.value)}
                                        placeholder="KEY-XXXX-XXXX-XXXX-XXXX"
                                        className="flex-1 bg-[#0a0b0e] border border-[#232532] focus:border-slate-400 rounded-lg px-3 py-2 font-mono text-xs text-white placeholder-slate-600 outline-none uppercase"
                                    />
                                    <button
                                        type="submit"
                                        disabled={manualLoading}
                                        className="bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-extrabold text-xs px-3.5 py-2 rounded-lg shadow-sm transition cursor-pointer disabled:opacity-50"
                                    >
                                        {manualLoading ? '...' : 'Gir'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
