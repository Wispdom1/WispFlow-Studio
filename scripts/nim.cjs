#!/usr/bin/env node
// scripts/nim.cjs
// WispFlow Studio - NVIDIA NIM Geliştirici & Kodlama Asistanı CLI (Global & Local)

const fs = require('fs');
const path = require('path');
const os = require('os');

const NVIDIA_API_BASE = 'https://integrate.api.nvidia.com/v1';

// Geliştirme için en uygun modeller
const DEV_MODELS = {
    coder: 'poolside/laguna-xs-2.1',             // Kodlama ve terminal odaklı 33B MoE
    architect: 'nvidia/nemotron-3-ultra-550b-a55b', // 1M Token dev mimari analizi
    fast: 'nvidia/nemotron-3.5-lightning-30b-a3b',  // Ultra hızlı genel geliştirici asistanı
    logic: 'deepseek-ai/deepseek-v4.1-flash',       // Çok dilli mantık ve refactor
    omni: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning' // Multimodal ses/video
};

// API Anahtarını bul (Global -> Ortam Değişkeni -> .env -> Registry)
function resolveApiKey(cliKey) {
    if (cliKey) return cliKey.trim();
    if (process.env.NVIDIA_API_KEY) return process.env.NVIDIA_API_KEY.trim();

    // 1. Global ~/.gemini/nvidia_key
    try {
        const globalKeyPath = path.join(os.homedir(), '.gemini', 'nvidia_key');
        if (fs.existsSync(globalKeyPath)) {
            const k = fs.readFileSync(globalKeyPath, 'utf8').trim();
            if (k) return k;
        }
    } catch (_) {}

    // 2. Çalışma dizinindeki (.cwd) .env
    try {
        const cwdEnv = path.join(process.cwd(), '.env');
        if (fs.existsSync(cwdEnv)) {
            const content = fs.readFileSync(cwdEnv, 'utf8');
            const match = content.match(/NVIDIA_API_KEY\s*=\s*([^\r\n]+)/);
            if (match && match[1]) return match[1].trim().replace(/^["']|["']$/g, '');
        }
    } catch (_) {}

    // 3. Script dizinindeki .env
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) {
        const content = fs.readFileSync(envPath, 'utf8');
        const match = content.match(/NVIDIA_API_KEY\s*=\s*([^\r\n]+)/);
        if (match && match[1]) return match[1].trim().replace(/^["']|["']$/g, '');
    }

    return null;
}

// API Çağrısı
async function callNvidiaChat({ messages, model = DEV_MODELS.coder, apiKey, temperature = 0.3, maxTokens = 4096 }) {
    if (!apiKey) {
        throw new Error(
            'NVIDIA API anahtarı bulunamadı!\n' +
            'Lütfen `~/.gemini/nvidia_key` dosyasına anahtarınızı kaydedin veya `--key=nvapi-...` parametresi verin.'
        );
    }

    const res = await fetch(`${NVIDIA_API_BASE}/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model,
            messages,
            temperature,
            max_tokens: maxTokens
        })
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(`NVIDIA API Hatası (${res.status}): ${text}`);
    }

    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
}

// Komutları işle
async function main() {
    const args = process.argv.slice(2);
    if (!args.length || args.includes('--help') || args.includes('-h')) {
        console.log(`
╔════════════════════════════════════════════════════════════════════╗
║                   NVIDIA NIM Dev CLI (Global)                      ║
╚════════════════════════════════════════════════════════════════════╝

Kullanım:
  nim test                             -> API Bağlantısını test eder
  nim ask "<soru>"                    -> Kodlama/Geliştirme sorusu sorar
  nim review <dosyaYolu>              -> Kod incelemesi (Review) yapar
  nim refactor <dosyaYolu> "<istek>"  -> Kodu optimize eder/refactor eder
  nim arch                            -> 1M Nemotron ile proje mimari analizi

Opsiyonlar:
  --model=<modelId>  -> Kullanılacak modeli belirler (varsayılan: ${DEV_MODELS.coder})
  --key=<nvapi-...>  -> Geçici API anahtarı tanımlar
        `);
        return;
    }

    let modelArg = null;
    let keyArg = null;
    const cleanArgs = [];

    for (const arg of args) {
        if (arg.startsWith('--model=')) modelArg = arg.split('=')[1];
        else if (arg.startsWith('--key=')) keyArg = arg.split('=')[1];
        else cleanArgs.push(arg);
    }

    const apiKey = resolveApiKey(keyArg);
    const command = cleanArgs[0];

    try {
        switch (command) {
            case 'test': {
                console.log('🔄 NVIDIA NIM API bağlantısı test ediliyor...');
                const reply = await callNvidiaChat({
                    messages: [{ role: 'user', content: 'Ping! Say OK.' }],
                    model: DEV_MODELS.fast,
                    apiKey,
                    maxTokens: 10
                });
                console.log('✅ Bağlantı Başarılı! Yanıt:', reply.trim());
                console.log('⚡ Kullanılan Model:', DEV_MODELS.fast);
                break;
            }

            case 'ask': {
                const question = cleanArgs.slice(1).join(' ');
                if (!question) {
                    console.error('❌ Hata: Lütfen sorunuzu tırnak içinde belirtin: nim ask "..."');
                    process.exit(1);
                }
                const model = modelArg || DEV_MODELS.coder;
                console.log(`🤖 Model [${model}] düşünüyor...\n`);
                const reply = await callNvidiaChat({
                    messages: [
                        { role: 'system', content: 'Sen uzman bir yazılım mühendisi ve sistem mimarısın.' },
                        { role: 'user', content: question }
                    ],
                    model,
                    apiKey
                });
                console.log(reply);
                break;
            }

            case 'review': {
                const filePath = cleanArgs[1];
                if (!filePath || !fs.existsSync(filePath)) {
                    console.error('❌ Hata: Geçerli bir dosya yolu girin: nim review <dosya>');
                    process.exit(1);
                }
                const content = fs.readFileSync(filePath, 'utf8');
                const model = modelArg || DEV_MODELS.architect;
                console.log(`🔍 [${filePath}] inceleniyor (Model: ${model})...\n`);

                const prompt = `Aşağıdaki dosyanın kod kalitesini, güvenlik açıklarını, performansını ve temiz kod (Clean Code) uyumunu incele.
Önemli bug'ları, bellek sızıntılarını ve iyileştirme tavsiyelerini açıkla:

Dosya: ${filePath}
\`\`\`
${content}
\`\`\``;

                const reply = await callNvidiaChat({
                    messages: [{ role: 'user', content: prompt }],
                    model,
                    apiKey,
                    maxTokens: 3000
                });
                console.log(reply);
                break;
            }

            case 'refactor': {
                const filePath = cleanArgs[1];
                const instructions = cleanArgs.slice(2).join(' ') || 'Kodu daha temiz, performanslı ve okunabilir hale getir.';
                if (!filePath || !fs.existsSync(filePath)) {
                    console.error('❌ Hata: Geçerli bir dosya yolu girin: nim refactor <dosya> "<talimat>"');
                    process.exit(1);
                }
                const content = fs.readFileSync(filePath, 'utf8');
                const model = modelArg || DEV_MODELS.coder;
                console.log(`⚡ [${filePath}] refactor ediliyor (Model: ${model})...\n`);

                const prompt = `Aşağıdaki kodu şu talimata göre yeniden düzenle:
Talimat: ${instructions}

Dosya: ${filePath}
\`\`\`
${content}
\`\`\`

Yalnızca düzeltilmiş ve refactor edilmiş kod parçalarını ve yapılan değişikliklerin kısa bir özetini sun.`;

                const reply = await callNvidiaChat({
                    messages: [{ role: 'user', content: prompt }],
                    model,
                    apiKey,
                    maxTokens: 4000
                });
                console.log(reply);
                break;
            }

            case 'arch': {
                const model = modelArg || DEV_MODELS.architect;
                console.log(`🏛️ Proje Mimarisi Analiz Ediliyor (Model: ${model} - 1M Token)...\n`);

                // Projenin önemli dosyalarını topla
                const filesToScan = [
                    'package.json',
                    'electron.cjs',
                    'render-engine.cjs',
                    'src/lib/project.js',
                    'src/lib/exporter.js'
                ];

                let bundle = '';
                for (const f of filesToScan) {
                    if (fs.existsSync(f)) {
                        bundle += `\n\n--- DOSYA: ${f} ---\n` + fs.readFileSync(f, 'utf8');
                    }
                }

                if (!bundle) {
                    bundle = `Çalışma Dizini: ${process.cwd()}\nDosya Listesi:\n` + fs.readdirSync(process.cwd()).slice(0, 30).join('\n');
                }

                const prompt = `Sen baş sistem mimarısın. Projenin çekirdek yapısı aşağıdadır.
Projenin genel mimarisini değerlendir:
1. Mimari yapı güvenli ve ölçeklenebilir mi?
2. Darboğaz (bottleneck) olabilecek noktalar neler?
3. Mimariyi bir sonraki seviyeye taşımak için en acil 3 önerin nedir?

KODLAR/DOSYALAR:
${bundle}`;

                const reply = await callNvidiaChat({
                    messages: [{ role: 'user', content: prompt }],
                    model,
                    apiKey,
                    maxTokens: 4000
                });
                console.log(reply);
                break;
            }

            default:
                console.error(`Bilinmeyen komut: ${command}. Yardım için: nim --help`);
                process.exit(1);
        }
    } catch (err) {
        console.error('\n❌ Hata:', err.message);
        process.exit(1);
    }
}

main();
