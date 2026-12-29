import { createStore, clamp } from '../lib/util.js';
import { buildProgram, activeClipAt, activeVideoItemsAt, orderedOverlays, visibleAudioItems, isActiveAt, fadeAlpha, programSize, REF_W, OUTPUT_SIZES, normalizeFormat } from '../lib/project.js';
import { buildBaseOps, pipGeometry, PREVIEW_OUT, overlayScale, fitSize, coverRect } from '../lib/layout.js';
import { drawText, drawImageItem } from '../lib/textRaster.js';
import { loadImage } from '../lib/images.js';
import { motionOf } from '../lib/motion.js';
import { lookOf, buildCanvasFilter } from '../lib/looks.js';

const BLUR_DIV = 8;

/**
 * Önizleme motoru.
 *  - Katmanlı video ve ses desteği (V1 ana video, V2+ overlay video / yeşil ekran)
 *  - Playhead, React state'inin dışındaki bir store'da; sadece abone olan küçük bileşenler yeniden çizilir.
 *  - Kadraj / sıralama kodu export ile ortaktır (layout.js, project.js, textRaster.js).
 */
export class Player {
    constructor() {
        this.playhead = createStore(0);
        this.playing = createStore(false);
        this.project = null;
        this.mediaMap = new Map();
        this.program = { entries: [], end: 0 };
        this.duration = 0;
        this.videos = new Map();
        this.audios = new Map();
        this.images = new Map();
        this.outCanvas = null;
        this.srcCanvas = null;
        this.dirty = true;
        this.last = 0;
        this.raf = requestAnimationFrame(this.tick);
        this.small = document.createElement('canvas');
        this.cinemaMode = false;
        this.previewResolution = '1080p';
        this.clarityBoost = false;
    }

    /* ---------------------------------------------------------------- bağlantılar */
    attachOut(c) { this.outCanvas = c; this.invalidate(); }
    attachSrc(c) { this.srcCanvas = c; this.invalidate(); }
    invalidate() { this.dirty = true; }
    setCinemaMode(active, res = '1080p', clarity = false) {
        this.cinemaMode = Boolean(active);
        this.previewResolution = res || '1080p';
        this.clarityBoost = Boolean(clarity);
        this.invalidate();
    }
    dispose() {
        cancelAnimationFrame(this.raf);
        for (const v of this.videos.values()) { v.pause(); v.removeAttribute('src'); v.load(); }
        for (const a of this.audios.values()) { a.pause(); a.removeAttribute('src'); a.load(); }
        this.videos.clear(); this.audios.clear();
    }

    setData(project, media) {
        const prevProject = this.project;
        this.project = project;
        this.mediaMap = new Map(media.map((m) => [m.id, m]));
        this.program = buildProgram(project);
        this.duration = this.program.end;

        // Yalnızca kullanılan slotları koru (A/B ping-pong havuzu)
        const allVideoItems = (project.items || []).filter((i) => i.type === 'video');
        const usedVideoKeys = new Set(allVideoItems.map((i) => this.getClipKey(i)));
        for (const [key, v] of this.videos) {
            if (!usedVideoKeys.has(key)) {
                v.pause(); v.removeAttribute('src'); v.load(); this.videos.delete(key);
            }
        }
        const audioItems = (project.items || []).filter((i) => i.type === 'audio');
        const usedAudioKeys = new Set(audioItems.map((i) => this.getClipKey(i)));
        for (const it of audioItems) {
            const m = this.mediaMap.get(it.mediaId);
            if (m && !m.missing) this.getAudio(it, m);
        }
        for (const [key, a] of this.audios) {
            if (!usedAudioKeys.has(key)) { a.pause(); a.removeAttribute('src'); a.load(); this.audios.delete(key); }
        }

        const t = clamp(this.playhead.get(), 0, Math.max(0, this.duration));
        if (t !== this.playhead.get()) this.playhead.set(t);

        // Zaman yapısı, medya eşleşmesi veya klip süreleri/başlangıçları değiştiyse syncMedia yap
        // Sadece sürükleme (x, y, scale vb.) veya yazı rengi değiştiğinde video currentTime'ına dokunma (siyah ekranı önler)
        const timingChanged = !prevProject ||
            prevProject.items?.length !== project.items?.length ||
            project.items?.some((it, i) => {
                const prev = prevProject.items?.[i];
                if (!prev) return true;
                return prev.id !== it.id ||
                    prev.mediaId !== it.mediaId ||
                    prev.timelineStart !== it.timelineStart ||
                    prev.duration !== it.duration ||
                    prev.sourceStart !== it.sourceStart ||
                    prev.speed !== it.speed;
            });

        if (timingChanged) {
            this.syncMedia(t, false);
        }
        this.invalidate();
    }

    getClipKey(item) {
        if (!item) return 'v1:A';
        const trId = item.trackId || (item.type === 'audio' ? 'track-a1' : 'track-v1');
        const trackClips = (this.project?.items || [])
            .filter((i) => (i.trackId || (item.type === 'audio' ? 'track-a1' : 'track-v1')) === trId && i.type === item.type)
            .sort((a, b) => a.timelineStart - b.timelineStart);

        if (!trackClips.length) return `${trId}:A`;

        // Ping-pong A/B slot havuzu:
        // Uç uca birbirini takip eden ve aynı kaynaktan devam eden kesikler aynı slotta kalır.
        // Jump-cut ve farklı sahneler A <-> B arasında geçiş yapar.
        let currentSlot = 'A';
        if (trackClips[0].id === item.id) return `${trId}:${currentSlot}`;

        for (let k = 1; k < trackClips.length; k++) {
            const prev = trackClips[k - 1];
            const cur = trackClips[k];
            const isTouching = Math.abs(cur.timelineStart - (prev.timelineStart + prev.duration)) < 0.08;
            const prevSrcEnd = (prev.sourceStart || 0) + prev.duration * (prev.speed || 1);
            const isContiguousSrc = Math.abs((cur.sourceStart || 0) - prevSrcEnd) < 0.12;
            const isSameMedia = cur.mediaId === prev.mediaId;

            if (!(isTouching && isContiguousSrc && isSameMedia)) {
                currentSlot = currentSlot === 'A' ? 'B' : 'A';
            }
            if (cur.id === item.id) {
                return `${trId}:${currentSlot}`;
            }
        }
        return `${trId}:${currentSlot}`;
    }

    getVideo(item, m) {
        // Ping-pong A/B slot havuzu (Paralel donanım dekoder sınırını korur, takılmaları sıfırlar)
        const key = this.getClipKey(item);
        let v = this.videos.get(key);
        if (!v) {
            v = document.createElement('video');
            v.preload = 'auto';
            v.playsInline = true;
            if (m.url && m.url.startsWith('wispflow-media://')) v.crossOrigin = 'anonymous';
            v.src = m.url;
            v._currentUrl = m.url;
            v._pendingSeek = null;
            v._primedFor = null;
            v.addEventListener('seeked', () => {
                if (!this.playing.get() && v._pendingSeek !== null && Math.abs(v.currentTime - v._pendingSeek) > 0.04) {
                    const next = v._pendingSeek;
                    v._pendingSeek = null;
                    v.currentTime = next;
                } else {
                    v._pendingSeek = null;
                }
                this.invalidate();
            });
            v.addEventListener('loadeddata', () => this.invalidate());
            v.addEventListener('canplay', () => this.invalidate());
            v.addEventListener('error', () => {
                console.warn('Video element error on key', key, 'recovering...');
                try {
                    v.removeAttribute('src');
                    v.load();
                    v.src = m.url;
                    v._currentUrl = m.url;
                    v.load();
                } catch (_) {}
                this.invalidate();
            });
            this.videos.set(key, v);
        } else if (v._currentUrl !== m.url) {
            if (m.url && m.url.startsWith('wispflow-media://')) v.crossOrigin = 'anonymous';
            v.src = m.url;
            v._currentUrl = m.url;
            v._primedFor = null;
        }
        return v;
    }

    getAudio(item, m) {
        const key = this.getClipKey(item);
        let a = this.audios.get(key);
        if (!a) {
            a = new Audio();
            a.preload = 'auto';
            a.preservesPitch = false;
            if (m.url && m.url.startsWith('wispflow-media://')) a.crossOrigin = 'anonymous';
            a.src = m.url;
            a._currentUrl = m.url;
            a._primedFor = null;
            a.addEventListener('error', (e) => {
                console.warn('Audio element error on key', key, e);
                try {
                    a.removeAttribute('src');
                    a.load();
                    a.src = m.url;
                    a._currentUrl = m.url;
                    a.load();
                } catch (_) {}
            });
            this.audios.set(key, a);
        } else if (a._currentUrl !== m.url) {
            if (m.url && m.url.startsWith('wispflow-media://')) a.crossOrigin = 'anonymous';
            a.src = m.url;
            a._currentUrl = m.url;
            a._primedFor = null;
        }
        return a;
    }

    getImage(item) {
        const m = this.mediaMap.get(item.mediaId);
        if (!m) return null;
        if (!this.images.has(m.path)) {
            this.images.set(m.path, null);
            loadImage(m.path).then((img) => { this.images.set(m.path, img); this.invalidate(); });
        }
        return this.images.get(m.path);
    }

    /* ---------------------------------------------------------------- kontrol */
    play() {
        if (this.playing.get() || this.duration <= 0) return;
        if (this.playhead.get() >= this.duration - 0.03) this.playhead.set(0);
        this.playing.set(true);
        this.last = performance.now();
        this.syncMedia(this.playhead.get(), true);
    }

    pause() {
        if (!this.playing.get()) return;
        this.playing.set(false);
        this.syncMedia(this.playhead.get(), true);
    }

    toggle() { this.playing.get() ? this.pause() : this.play(); }

    seek(t) {
        t = clamp(t, 0, Math.max(0, this.duration));
        this.playhead.set(t);
        this.syncMedia(t, true);
        this.invalidate();
    }

    /* ---------------------------------------------------------------- senkron */
    syncMedia(t, hard) {
        const playing = this.playing.get();
        const activeV = activeVideoItemsAt(this.project, t);
        const liveVideoKeys = new Set(activeV.map((c) => this.getClipKey(c)));

        // 1) Aktif video katmanlarını senkronize et
        for (const clip of activeV) {
            const m = this.mediaMap.get(clip.mediaId);
            if (!m || m.missing) continue;
            const v = this.getVideo(clip, m);
            const srcT = clamp(clip.sourceStart + (t - clip.timelineStart) * clip.speed, 0, Math.max(0, (m.duration || 1e9) - 0.05));
            const rate = clamp(clip.speed, 0.0625, 16);
            const vFade = fadeAlpha(clip, t);
            const vol = clamp((clip.volume ?? 1) * vFade, 0, 1);
            if (Math.abs(v.volume - vol) > 0.01) v.volume = vol;
            const shouldMute = !m.hasAudio || vol <= 0;
            if (v.muted !== shouldMute) v.muted = shouldMute;
            const drift = Math.abs(v.currentTime - srcT);

            if (!playing) {
                if (!v.paused) v.pause();
                if (drift > 0.03) {
                    if (v.seeking) {
                        v._pendingSeek = srcT;
                    } else {
                        v._pendingSeek = null;
                        v.currentTime = srcT;
                    }
                }
                if (v.playbackRate !== rate) v.playbackRate = rate;
            } else {
                if (v.paused) {
                    if (drift > 0.25 && !v.seeking) {
                        v.currentTime = srcT;
                    }
                    v.play().catch(() => {});
                } else if (hard || drift > 0.5) {
                    if (!v.seeking) {
                        v._pendingSeek = null;
                        v.currentTime = srcT;
                    }
                }

                // Sabit ve temiz hız: Chromium ses resampler modülasyonu kaynaklı cızırtı/karıncalanmayı engeller
                if (v.playbackRate !== rate) v.playbackRate = rate;
                const vNeedPitch = Math.abs(rate - 1) > 0.01;
                if (v.preservesPitch !== vNeedPitch) v.preservesPitch = vNeedPitch;
            }
        }

        // Aktif olmayan videoları duraklat
        for (const [key, v] of this.videos) {
            if (!liveVideoKeys.has(key) && !v.paused) {
                v.pause();
            }
        }

        // 2) Aktif ses katmanlarını senkronize et
        const liveAudioKeys = new Set();
        for (const it of visibleAudioItems(this.project)) {
            const m = this.mediaMap.get(it.mediaId);
            if (!m || m.missing) continue;
            const a = this.getAudio(it, m);
            if (!isActiveAt(it, t)) continue;
            const aKey = this.getClipKey(it);
            liveAudioKeys.add(aKey);
            const srcT = clamp((it.sourceStart || 0) + (t - it.timelineStart) * (it.speed || 1), 0, Math.max(0, (m.duration || 1e9) - 0.05));
            const rate = clamp(it.speed || 1, 0.0625, 16);
            const vol = clamp((it.volume ?? 1) * fadeAlpha(it, t), 0, 1);
            if (Math.abs(a.volume - vol) > 0.01) a.volume = vol;
            if (a.muted) a.muted = false;
            const drift = Math.abs(a.currentTime - srcT);

            const aNeedPitch = Math.abs(rate - 1) > 0.01;
            if (a.preservesPitch !== aNeedPitch) a.preservesPitch = aNeedPitch;
            if (!playing) {
                if (!a.paused) a.pause();
                if (drift > 0.05) a.currentTime = srcT;
                if (a.playbackRate !== rate) a.playbackRate = rate;
            } else {
                if (a.paused) {
                    if (hard || drift > 0.1) a.currentTime = srcT;
                    if (a.playbackRate !== rate) a.playbackRate = rate;
                    a.play().catch(() => {});
                } else {
                    // Sabit hız: Chromium resampler modülasyonu kaynaklı cızırtı/karıncalanmayı tamamen önler
                    if (a.playbackRate !== rate) a.playbackRate = rate;
                    // Oynatma sırasında sadece kullanıcı manuel atlama yaptığında (hard) veya büyük kaymada (>0.6s) seek yap
                    if (hard || drift > 0.6) {
                        a.currentTime = srcT;
                    }
                }
            }
        }
        for (const [key, a] of this.audios) {
            if (!liveAudioKeys.has(key) && !a.paused) a.pause();
        }

        // 3) LOOKAHEAD STANDBY HAZIRLAMA (Ping-Pong A/B):
        // Yaklaşan sonraki klibin boşta bekleyen slotunu TEK BİR KEZ önceden seek et ve hazır tut.
        // Sadece video için donanım dekoderini önceden ısıt. Ses öğelerini sessize alıp çatlatmayı engeller.
        for (const item of (this.project?.items || [])) {
            if (item.type !== 'video') continue;
            const dt = item.timelineStart - t;
            // Kesiğe 0.0s - 1.2s kala standby slotunu hazırla
            if (dt >= -0.02 && dt <= 1.2) {
                const key = this.getClipKey(item);
                if (liveVideoKeys.has(key)) continue; // Canlı çalan slot meşgul
                const m = this.mediaMap.get(item.mediaId);
                if (!m || m.missing) continue;

                const vNext = this.getVideo(item, m);
                if (vNext._primedFor !== item.id) {
                    vNext._primedFor = item.id;
                    const targetSrcT = clamp(item.sourceStart || 0, 0, Math.max(0, (m.duration || 1e9) - 0.05));
                    vNext.muted = true;
                    vNext.playbackRate = clamp(item.speed || 1, 0.0625, 16);
                    if (Math.abs(vNext.currentTime - targetSrcT) > 0.06 && !vNext.seeking) {
                        vNext.currentTime = targetSrcT;
                    }
                }
            }
        }
    }

    tick = (now) => {
        this.raf = requestAnimationFrame(this.tick);
        if (this.playing.get()) {
            const currentT = this.playhead.get();
            const elapsed = Math.min(0.1, (now - this.last) / 1000);
            this.last = now;

            // Ana zaman saati: Monotonik akış + Donanım video dekoderi senkronizasyonu
            let nextT = currentT + elapsed;
            const activeV = activeVideoItemsAt(this.project, currentT);
            if (activeV.length) {
                const base = activeV[0];
                const key = this.getClipKey(base);
                const v = this.videos.get(key);
                if (v && !v.paused && v.readyState >= 2 && !v.seeking) {
                    const videoTime = base.timelineStart + (v.currentTime - (base.sourceStart || 0)) / (base.speed || 1);
                    if (Number.isFinite(videoTime)) {
                        const diff = videoTime - currentT;
                        // Kesik başlarında video saatin gerisinde kaldığında zamanı geriye çekip kilitlemeyi engelle:
                        if (diff > -0.05 && diff < 0.35) {
                            nextT = Math.max(currentT + elapsed * 0.4, videoTime);
                        }
                    }
                }
            } else {
                // Video yoksa zaman saatini çalan sesin donanım saatine kilitle (sıfır kayma ve pürüzsüz akış)
                const activeA = visibleAudioItems(this.project).filter((it) => isActiveAt(it, currentT));
                if (activeA.length) {
                    const baseA = activeA[0];
                    const aKey = this.getClipKey(baseA);
                    const a = this.audios.get(aKey);
                    if (a && !a.paused && !a.seeking) {
                        const audioTime = baseA.timelineStart + (a.currentTime - (baseA.sourceStart || 0)) / (baseA.speed || 1);
                        if (Number.isFinite(audioTime)) {
                            const diff = audioTime - currentT;
                            if (Math.abs(diff) < 0.25) {
                                nextT = audioTime;
                            }
                        }
                    }
                }
            }

            if (nextT >= this.duration) {
                this.playhead.set(this.duration);
                this.pause();
            } else {
                this.playhead.set(nextT);
                this.syncMedia(nextT, false);
            }
            this.dirty = true;
        }
        if (this.dirty && this.project) {
            this.dirty = false;
            try { this.draw(); } catch (e) { console.error('draw', e); }
        }
    };

    /* ---------------------------------------------------------------- çizim */
    /** Program karesinin srcRect (0..1) bölgesini hedef dikdörtgene çizer (letterbox'ı dikkate alır). */
    drawRegion(ctx, v, m, SW, SH, srcRect, dx, dy, dw, dh, chroma = null) {
        if (!v) return;
        const mw = v.videoWidth || m?.width || 0, mh = v.videoHeight || m?.height || 0;
        if (!mw || !mh) return;
        // readyState < 1 ise video metadata dahi okunmamış demektir
        if (v.readyState < 1) return;

        const sc = Math.min(SW / mw, SH / mh);
        const lw = mw * sc, lh = mh * sc, lx = (SW - lw) / 2, ly = (SH - lh) / 2;
        const rx = srcRect.x * SW, ry = srcRect.y * SH, rw = srcRect.w * SW, rh = srcRect.h * SH;
        const ix0 = Math.max(rx, lx), iy0 = Math.max(ry, ly), ix1 = Math.min(rx + rw, lx + lw), iy1 = Math.min(ry + rh, ly + lh);
        if (ix1 <= ix0 || iy1 <= iy0) return;

        const sx = (ix0 - lx) / sc;
        const sy = (iy0 - ly) / sc;
        const sw = (ix1 - ix0) / sc;
        const sh = (iy1 - iy0) / sc;
        const tx = dx + ((ix0 - rx) / rw) * dw;
        const ty = dy + ((iy0 - ry) / rh) * dh;
        const tw = ((ix1 - ix0) / rw) * dw;
        const th = ((iy1 - iy0) / rh) * dh;

        try {
            if (!chroma || !chroma.enabled) {
                ctx.drawImage(v, sx, sy, sw, sh, tx, ty, tw, th);
                return;
            }

            if (!this.chromaCanvas) {
                this.chromaCanvas = document.createElement('canvas');
            }
            const pw = Math.max(2, Math.min(1920, Math.round(tw)));
            const ph = Math.max(2, Math.min(1920, Math.round(th)));
            if (this.chromaCanvas.width !== pw || this.chromaCanvas.height !== ph) {
                this.chromaCanvas.width = pw;
                this.chromaCanvas.height = ph;
            }
            const octx = this.chromaCanvas.getContext('2d', { willReadFrequently: true });
            octx.drawImage(v, sx, sy, sw, sh, 0, 0, pw, ph);

            const imgData = octx.getImageData(0, 0, pw, ph);
            const d = imgData.data;
            const sim = Math.max(0.05, Math.min(0.8, chroma.sim ?? 0.28));
            const thresh = sim * 440;
            const smooth = Math.max(0.02, chroma.smooth ?? 0.10);
            const edge = thresh * smooth * 2.5;

            const targets = [];
            const colorList = Array.isArray(chroma.colors) && chroma.colors.length > 0
                ? chroma.colors
                : (chroma.color ? [chroma.color] : ['#00ff00']);

            for (const c of colorList) {
                if (typeof c === 'string' && c.startsWith('#')) {
                    const hex = c.slice(1);
                    if (hex.length === 6) {
                        targets.push({
                            r: parseInt(hex.slice(0, 2), 16) || 0,
                            g: parseInt(hex.slice(2, 4), 16) || 0,
                            b: parseInt(hex.slice(4, 6), 16) || 0,
                        });
                    }
                }
            }
            if (!targets.length) targets.push({ r: 0, g: 255, b: 0 });

            for (let i = 0; i < d.length; i += 4) {
                const r = d[i], g = d[i + 1], b = d[i + 2];
                let minDist = Infinity;
                for (let j = 0; j < targets.length; j++) {
                    const tg = targets[j];
                    const dr = r - tg.r, dg = g - tg.g, db = b - tg.b;
                    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
                    if (dist < minDist) minDist = dist;
                }
                if (minDist < thresh) {
                    if (minDist < thresh - edge) {
                        d[i + 3] = 0;
                    } else {
                        d[i + 3] = Math.round(((minDist - (thresh - edge)) / Math.max(1, edge)) * d[i + 3]);
                    }
                }
            }
            octx.putImageData(imgData, 0, 0);
            ctx.drawImage(this.chromaCanvas, 0, 0, pw, ph, tx, ty, tw, th);
        } catch (_) {
            // Video geçiş anında çizilemezse sessizce atla
        }
    }

    draw() {
        const t = this.playhead.get();
        const project = this.project;
        if (!project) return;
        const settings = project.settings;
        const fmt = settings.outputFormat;
        const activeV = activeVideoItemsAt(project, t);
        const baseClip = activeV[0] || null;
        const overlayClips = activeV.slice(1);

        const m = baseClip ? this.mediaMap.get(baseClip.mediaId) : null;
        const v = m && !m.missing ? this.getVideo(baseClip, m) : null;
        const progSize = programSize(this.program, this.mediaMap);
        const SW = (m && m.width) ? m.width : progSize.w;
        const SH = (m && m.height) ? m.height : progSize.h;

        /* kaynak monitör */
        if (this.srcCanvas) {
            const c = this.srcCanvas;
            const W = 960, H = Math.round((960 * SH) / SW);
            if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
            if (v) this.drawRegion(ctx, v, m, SW, SH, { x: 0, y: 0, w: 1, h: 1 }, 0, 0, W, H);
        }

        /* çıktı monitörü */
        if (!this.outCanvas) return;
        const normFmt = normalizeFormat(fmt);
        const isCinema = this.cinemaMode || (this.outCanvas.dataset && this.outCanvas.dataset.cinema === 'true');
        const cinemaRes = this.cinemaMode ? (this.previewResolution || '1080p') : ((this.outCanvas.dataset && this.outCanvas.dataset.res) || '1080p');
        const clarityBoost = this.clarityBoost || (this.outCanvas.dataset && this.outCanvas.dataset.clarity === 'true');

        const sizes = (OUTPUT_SIZES[cinemaRes] && OUTPUT_SIZES[cinemaRes][normFmt]) || (OUTPUT_SIZES['1080p'] && OUTPUT_SIZES['1080p'][normFmt]);
        const [OW, OH] = sizes || [1920, 1080];

        const c = this.outCanvas;
        if (c.width !== OW || c.height !== OH) { c.width = OW; c.height = OH; }
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, OW, OH);
        const scale = overlayScale(OW, normFmt);
        const look = lookOf(baseClip?.look);
        const shake = baseClip?.shake || 0;
        const flash = baseClip?.flash || 0;

        ctx.save();
        if (shake > 0.01) {
            ctx.translate(Math.sin(t * 62) * 14 * shake, Math.cos(t * 51) * 11 * shake);
        }

        // 1) Taban Video (Arka plan / Ana video)
        const baseIsOffscreen = !v || (baseClip && ((baseClip.videoScale ?? 1) < 0.2 || Math.abs((baseClip.videoY ?? 0.5) - 0.5) > 0.6));
        if (v) {
            for (const op of buildBaseOps({ outW: OW, outH: OH, srcW: SW, srcH: SH, settings })) {
                if (op.kind === 'blit') {
                    ctx.filter = buildCanvasFilter(baseClip, isCinema ? cinemaRes : '1080p', clarityBoost);
                    const clipChroma = baseClip?.chromaKey ? {
                        enabled: true,
                        colors: (baseClip.chromaColors && baseClip.chromaColors.length) ? baseClip.chromaColors : [baseClip.chromaColor || '#00ff00'],
                        color: baseClip.chromaColor || '#00ff00',
                        sim: baseClip.chromaSim ?? 0.28,
                        smooth: baseClip.chromaSmooth ?? 0.10
                    } : null;
                    if (op.role === 'game' && baseClip) {
                        const vs = baseClip.videoScale ?? 1.0;
                        const vx = baseClip.videoX ?? 0.5;
                        const vy = baseClip.videoY ?? 0.5;
                        const vr = baseClip.videoRot ?? 0;

                        const baseW = op.dst.w;
                        const baseH = op.dst.h;
                        const dw = baseW * vs;
                        const dh = baseH * vs;

                        const cx = (vx === 0.5) ? (op.dst.x + baseW / 2) : (vx * OW);
                        const cy = (vy === 0.5) ? (op.dst.y + baseH / 2) : (vy * OH);

                        ctx.save();
                        ctx.translate(cx, cy);
                        if (vr) ctx.rotate(vr * Math.PI / 180);
                        this.drawRegion(ctx, v, m, SW, SH, op.src, -dw / 2, -dh / 2, dw, dh, clipChroma);
                        ctx.restore();
                    } else {
                        this.drawRegion(ctx, v, m, SW, SH, op.src, op.dst.x, op.dst.y, op.dst.w, op.dst.h, clipChroma);
                    }
                    ctx.filter = 'none';
                } else {
                    const sw = Math.max(2, Math.ceil(op.dst.w / BLUR_DIV)), sh = Math.max(2, Math.ceil(op.dst.h / BLUR_DIV));
                    const s = this.small;
                    if (s.width !== sw || s.height !== sh) { s.width = sw; s.height = sh; }
                    const sctx = s.getContext('2d');
                    sctx.clearRect(0, 0, sw, sh);
                    const sig = Math.max(0.5, op.sigma / BLUR_DIV);
                    sctx.filter = `blur(${sig.toFixed(2)}px)`;
                    const mg = Math.ceil(sig * 3);
                    this.drawRegion(sctx, v, m, SW, SH, op.src, -mg, -mg, sw + mg * 2, sh + mg * 2);
                    sctx.filter = 'none';
                    ctx.drawImage(s, op.dst.x, op.dst.y, op.dst.w, op.dst.h);
                    if (op.dim > 0) { ctx.fillStyle = `rgba(0,0,0,${op.dim})`; ctx.fillRect(op.dst.x, op.dst.y, op.dst.w, op.dst.h); }
                }
            }
        } else if (overlayClips.length > 0 && (settings.blur || 0) > 0) {
            // Taban video yoksa veya bitmişse, üst katmandaki videodan sinematik zemin üret
            const topIt = overlayClips[0];
            const topM = this.mediaMap.get(topIt.mediaId);
            if (topM && !topM.missing) {
                const topV = this.getVideo(topIt, topM);
                if (topV && topV.readyState >= 1) {
                    const mw = topV.videoWidth || topM.width || 1280;
                    const mh = topV.videoHeight || topM.height || 720;
                    const srcA = mw / Math.max(1, mh);
                    const sigma = Math.max(0, settings.blur) * 0.6 * (OW / REF_W.vertical);
                    const sw = Math.max(2, Math.ceil(OW / BLUR_DIV)), sh = Math.max(2, Math.ceil(OH / BLUR_DIV));
                    const s = this.small;
                    if (s.width !== sw || s.height !== sh) { s.width = sw; s.height = sh; }
                    const sctx = s.getContext('2d');
                    sctx.clearRect(0, 0, sw, sh);
                    const sig = Math.max(0.5, sigma / BLUR_DIV);
                    sctx.filter = `blur(${sig.toFixed(2)}px)`;
                    const mg = Math.ceil(sig * 3);
                    this.drawRegion(sctx, topV, topM, mw, mh, coverRect(srcA, OW, OH, 0.5, 0.5), -mg, -mg, sw + mg * 2, sh + mg * 2);
                    sctx.filter = 'none';
                    ctx.drawImage(s, 0, 0, OW, OH);
                    if ((settings.bgDim || 0.35) > 0) {
                        ctx.fillStyle = `rgba(0,0,0,${settings.bgDim || 0.35})`;
                        ctx.fillRect(0, 0, OW, OH);
                    }
                }
            }
        }
        ctx.restore();

        const baseFadeAlpha = baseClip ? fadeAlpha(baseClip, t) : 1;
        if (baseClip && baseFadeAlpha < 0.999) {
            ctx.fillStyle = `rgba(0,0,0,${clamp(1 - baseFadeAlpha, 0, 1)})`;
            ctx.fillRect(0, 0, OW, OH);
        }

        if (v && flash > 0.02) {
            const pulse = Math.max(0, Math.sin(t * 18) * 0.35 + 0.15) * flash;
            if (pulse > 0.02) { ctx.fillStyle = `rgba(255,255,255,${pulse})`; ctx.fillRect(0, 0, OW, OH); }
        }

        // 2) Üst Video Katmanları (V2, V3 vb. - Yeşil ekran / Overlay)
        for (const it of overlayClips) {
            const om = this.mediaMap.get(it.mediaId);
            if (!om || om.missing) continue;
            const ov = this.getVideo(it, om);
            if (!ov || ov.readyState < 1) continue;

            const mw = ov.videoWidth || om.width || 1280;
            const mh = ov.videoHeight || om.height || 720;
            const srcA = mw / Math.max(1, mh);
            const fit = fitSize(srcA, OW, OH);

            const vs = it.videoScale ?? 1.0;
            const vx = it.videoX ?? 0.5;
            const vy = it.videoY ?? 0.5;
            const vr = it.videoRot ?? 0;

            const dw = fit.w * vs;
            const dh = fit.h * vs;
            const cx = (vx === 0.5) ? (OW / 2) : (vx * OW);
            const cy = (vy === 0.5) ? (OH / 2) : (vy * OH);

            const oLook = lookOf(it.look);
            const ovChroma = it.chromaKey ? {
                enabled: true,
                colors: (it.chromaColors && it.chromaColors.length) ? it.chromaColors : [it.chromaColor || '#00ff00'],
                color: it.chromaColor || '#00ff00',
                sim: it.chromaSim ?? 0.28,
                smooth: it.chromaSmooth ?? 0.10
            } : null;

            const ovFade = fadeAlpha(it, t);
            ctx.save();
            ctx.translate(cx, cy);
            if (vr) ctx.rotate(vr * Math.PI / 180);
            const ovFilter = buildCanvasFilter(it, isCinema ? cinemaRes : '1080p', clarityBoost);
            if (ovFilter && ovFilter !== 'none') ctx.filter = ovFilter;
            if (ovFade < 0.999) ctx.globalAlpha = ovFade;
            this.drawRegion(ctx, ov, om, mw, mh, { x: 0, y: 0, w: 1, h: 1 }, -dw / 2, -dh / 2, dw, dh, ovChroma);
            ctx.restore();
        }

        // 3) PIP, Metin, Görsel Katmanları
        for (const it of orderedOverlays(project)) {
            if (!isActiveAt(it, t)) continue;
            const a = fadeAlpha(it, t);
            const mot = motionOf(it, t, a);
            if (it.type === 'zoom') {
                if (!v) continue;
                const g = pipGeometry(it, OW, OH, SW, SH);
                const pipChroma = it.chromaKey ? {
                    enabled: true,
                    colors: (it.chromaColors && it.chromaColors.length) ? it.chromaColors : [it.chromaColor || '#00ff00'],
                    color: it.chromaColor || '#00ff00',
                    sim: it.chromaSim ?? 0.28,
                    smooth: it.chromaSmooth ?? 0.10
                } : null;
                this.drawRegion(ctx, v, m, SW, SH, g.src, g.dst.x, g.dst.y, g.dst.w, g.dst.h, pipChroma);
                const bw = Math.round((it.borderWidth || 0) * scale);
                if (bw > 0) {
                    ctx.strokeStyle = it.borderColor; ctx.lineWidth = bw;
                    ctx.strokeRect(g.dst.x + bw / 2, g.dst.y + bw / 2, g.dst.w - bw, g.dst.h - bw);
                }
            } else if (it.type === 'text') {
                drawText(ctx, it, it.x * OW + mot.dx * scale, it.y * OH + mot.dy * scale, scale, mot.alpha, mot);
            } else if (it.type === 'image') {
                drawImageItem(ctx, it, this.getImage(it), it.x * OW + mot.dx * scale, it.y * OH + mot.dy * scale, OW, mot.alpha, mot);
            }
        }
    }
}
