// transcribe-worker.cjs
// WispFlow Whisper AI Bağımsız Arka Plan İşlemcisi (Worker Subprocess)
// Electron ana thread'ini (Main Process) ASLA tıkamaz, pencerenin "Yanıt Vermiyor"a düşmesini %100 engeller!

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn: spawnFF } = require('child_process');

let isCanceled = false;

process.on('message', async (msg) => {
    if (!msg) return;

    if (msg.type === 'cancel') {
        isCanceled = true;
        process.exit(0);
        return;
    }

    if (msg.type === 'start') {
        await runTranscription(msg.payload);
    }
});

function send(progress) {
    if (isCanceled) return;
    try {
        if (process.send) {
            process.send({ type: 'progress', ...progress });
        }
    } catch (_) {}
}

const ALLOWED_WHISPER_MODELS = new Set(['tiny', 'base', 'small', 'medium']);

async function runTranscription({ videoPath, modelSize = 'tiny', language = 'tr', wordLevel = false, ffmpegPath, whisperCache }) {
    const tmpWav = path.join(os.tmpdir(), `wispcut_tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.wav`);

    try {
        if (!videoPath || typeof videoPath !== 'string') {
            throw new Error('Geçersiz video dosya yolu.');
        }
        const resolvedVideoPath = path.resolve(videoPath);
        if (resolvedVideoPath.startsWith('-') || !fs.existsSync(resolvedVideoPath)) {
            throw new Error('Video dosyası bulunamadı: ' + videoPath);
        }
        const safeModelSize = ALLOWED_WHISPER_MODELS.has(modelSize) ? modelSize : 'tiny';

        // 1) FFmpeg ile sesi 16kHz mono WAV'a dönüştür (Konuşma netleştirici filtre zinciri)
        send({ msg: 'Ses çıkarılıyor ve netleştiriliyor...', pct: 5 });

        await new Promise((resolve, reject) => {
            const proc = spawnFF(ffmpegPath, [
                '-hide_banner', '-loglevel', 'error',
                '-i', resolvedVideoPath,
                '-af', 'highpass=f=100,lowpass=f=7500,dynaudnorm=f=150:g=15:p=0.9',
                '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le',
                '-y', tmpWav,
            ], { windowsHide: true });

            let errOut = '';
            proc.stderr.on('data', (d) => { errOut += d; });
            proc.on('error', reject);
            proc.on('close', (code) => {
                if (code === 0) resolve();
                else reject(new Error('FFmpeg WAV hatası: ' + errOut.slice(-300)));
            });
        });

        if (isCanceled) return;

        // 2) @huggingface/transformers ONNX Pipeline yükleme
        send({ msg: 'Whisper AI motoru hazırlanıyor...', pct: 15 });

        fs.mkdirSync(whisperCache, { recursive: true });

        const { pipeline, env } = await import('@huggingface/transformers');
        env.cacheDir = whisperCache;
        env.allowLocalModels = true;
        // Donanım CPU çekirdeklerine göre çoklu iş parçacığı optimizasyonu
        if (env.backends && env.backends.onnx && env.backends.onnx.wasm) {
            env.backends.onnx.wasm.numThreads = Math.min(4, Math.max(1, os.cpus().length - 1));
        }

        const modelId = 'Xenova/whisper-' + safeModelSize;
        let lastPct = 15;

        const whisperPipeline = await pipeline('automatic-speech-recognition', modelId, {
            dtype: 'q8',
            progress_callback: (info) => {
                if (isCanceled) return;
                if (info.status === 'downloading') {
                    const filePct = info.total ? Math.round((info.loaded / info.total) * 100) : 0;
                    const overall = 15 + Math.round(filePct * 0.55);
                    if (overall > lastPct) { lastPct = overall; }
                    send({ msg: `Model hazırlanıyor (${info.file || ''})...`, pct: Math.min(70, lastPct) });
                } else if (info.status === 'ready') {
                    send({ msg: 'Model hazırlandı.', pct: 72 });
                }
            },
        });

        if (isCanceled) return;

        // 3) WAV dosyasını PCM Float32Array olarak oku
        send({ msg: 'Ses verisi analiz ediliyor...', pct: 75 });
        const wavBuf = fs.readFileSync(tmpWav);

        let dataOffset = 44;
        try {
            if (wavBuf.toString('ascii', 0, 4) === 'RIFF' && wavBuf.toString('ascii', 8, 12) === 'WAVE') {
                let pos = 12;
                while (pos < wavBuf.length - 8) {
                    const chunkId = wavBuf.toString('ascii', pos, pos + 4);
                    const chunkSize = wavBuf.readUInt32LE(pos + 4);
                    if (chunkId === 'data') { dataOffset = pos + 8; break; }
                    pos += 8 + chunkSize + (chunkSize % 2);
                }
            }
        } catch (_) { dataOffset = 44; }

        const numSamples = Math.floor((wavBuf.length - dataOffset) / 2);
        if (numSamples < 160) {
            throw new Error('Videoda işlenebilir ses bulunamadı.');
        }

        const audioData = new Float32Array(numSamples);
        for (let i = 0; i < numSamples; i++) {
            audioData[i] = wavBuf.readInt16LE(dataOffset + i * 2) / 32768.0;
        }

        send({ msg: 'Yapay zeka konuşmaları metne döküyor...', pct: 80 });

        const LANG_MAP = {
            tr: 'turkish', en: 'english', de: 'german', fr: 'french',
            es: 'spanish', ar: 'arabic', ru: 'russian', ja: 'japanese',
            ko: 'korean', zh: 'chinese', it: 'italian', pt: 'portuguese',
        };
        const whisperLang = language === 'auto' ? null : (LANG_MAP[language] || language);

        const audioDurSec = numSamples / 16000;
        const chunkLen = audioDurSec > 30 ? 30 : Math.max(10, Math.ceil(audioDurSec));
        const strideLen = Math.min(5, Math.floor(chunkLen / 4));

        const pipelineOpts = {
            return_timestamps: wordLevel ? 'word' : true,
            task: 'transcribe',
            chunk_length_s: chunkLen,
            stride_length_s: strideLen,
            no_repeat_ngram_size: wordLevel ? 0 : 3,
            repetition_penalty: 1.25,
            temperature: 0,
        };
        if (whisperLang) pipelineOpts.language = whisperLang;

        const result = await whisperPipeline(audioData, pipelineOpts);

        send({ msg: 'Altyazı blokları oluşturuluyor...', pct: 98 });

        const cleanSub = (rawStr) => {
            if (!rawStr) return '';
            let t = String(rawStr).trim();
            t = t.replace(/\*[^*]+\*/g, ' ');
            t = t.replace(/\[[^\]]+\]/g, ' ');
            t = t.replace(/\([^)]+\)/g, ' ');
            t = t.replace(/\s+/g, ' ').trim();
            t = t.replace(/\b(\S+)(?:\s+\1){2,}\b/gi, '$1');
            if (!/[a-zA-Z0-9ğüşıöçĞÜŞİÖÇ]/.test(t)) return '';
            return t;
        };

        let raw = [];
        if (result.chunks && result.chunks.length > 0) {
            raw = result.chunks;
        } else if (result.text && cleanSub(result.text).length > 0) {
            raw = [{ text: result.text, timestamp: [0, audioDurSec] }];
        }

        const segments = raw
            .map((c) => {
                const cleaned = cleanSub(c.text);
                const tStart = Array.isArray(c.timestamp) ? (c.timestamp[0] || 0) : 0;
                const tEnd = Array.isArray(c.timestamp) ? (c.timestamp[1] || (tStart + 1.5)) : (tStart + 1.5);
                return { text: cleaned, start: Math.max(0, tStart), end: Math.max(tStart + 0.2, tEnd) };
            })
            .filter((s) => s.text.length > 0);

        if (process.send) {
            process.send({ type: 'done', segments });
        }
    } catch (err) {
        if (process.send) {
            process.send({ type: 'error', error: err.message || String(err) });
        }
    } finally {
        try {
            if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
        } catch (_) {}
        setTimeout(() => process.exit(0), 100);
    }
}
