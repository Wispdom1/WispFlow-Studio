#!/usr/bin/env node
// keygen.cjs - WispFlow Lisans Anahtarı Üretici
const readline = require('readline');
const { generateLicenseKey } = require('./license-manager.cjs');

function printBox(hwid, key) {
    console.log('\n========================================================');
    console.log('              WISPFLOW LİSANS ANAHTARI OLUŞTURULDU      ');
    console.log('========================================================');
    console.log(` Cihaz Kimliği (HWID) : ${hwid}`);
    console.log(` Lisans Anahtarı      : ${key}`);
    console.log('========================================================');
    console.log(' Bu anahtarı tester\'a gönder.');
    console.log(' Bu anahtar SADECE bu bilgisayarda/anakartta çalışır!');
    console.log(' Başka bilgisayara kopyalansa bile çalışmaz.');
    console.log('========================================================\n');
}

const arg = process.argv[2];

if (arg) {
    const cleanHWID = arg.trim().toUpperCase();
    const key = generateLicenseKey(cleanHWID);
    printBox(cleanHWID, key);
    process.exit(0);
}

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
});

console.log('\n--- WISPFLOW LİSANS ANAHTARI ÜRETİCİ ---');
rl.question('Arkadaşının Cihaz Kimliğini (HWID) girin: ', (answer) => {
    const cleanHWID = (answer || '').trim().toUpperCase();
    if (!cleanHWID) {
        console.error('Hata: Cihaz Kimliği boş olamaz!');
        rl.close();
        process.exit(1);
    }
    const key = generateLicenseKey(cleanHWID);
    printBox(cleanHWID, key);
    rl.close();
});
