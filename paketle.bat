@echo off
chcp 65001 >nul
title WispFlow Studio - EXE Paketleyici
cd /d "%~dp0"
if not exist "package.json" cd ..

echo ======================================================
echo          WispFlow Studio - EXE Paketleyici
echo ======================================================
echo.

for /f "delims=" %%v in ('node -e "console.log(require('./package.json').version)"') do set "CUR_VER=%%v"

echo Mevcut Surum: [ %CUR_VER% ]
echo.
set "NEW_VER="
set /p "NEW_VER=Yeni surum numarasi [Ayni kalacaksa direkt ENTER]: "

if not "%NEW_VER%"=="" (
    for /f "delims=" %%u in ('node -e "const v=(process.argv[1]||'').trim(); if(!v){process.exit(0)}; const fs=require('fs'); const p='./package.json'; const pkg=JSON.parse(fs.readFileSync(p,'utf8')); pkg.version=v; fs.writeFileSync(p,JSON.stringify(pkg,null,2)+String.fromCharCode(10),'utf8'); console.log(v);" "%NEW_VER%"') do set "CUR_VER=%%u"
    echo.
    echo [OK] Surum guncellendi: %CUR_VER%
) else (
    echo.
    echo Surum degistirilmedi: %CUR_VER%
)

echo.
echo ======================================================
echo  Paketlenecek Surum: v%CUR_VER%
echo ======================================================
echo.
echo [1] Tasinabilir Tek Dosya (Portable - Kurulumsuz)
echo [2] Kurulabilir Surum (Setup Kurulum Sihirbazi)
echo [3] Ikisini de Uret (Hem Portable Hem Setup)
echo [4] Sadece Hafif Guncelleme Paketi (app.asar - Kurulumsuz ~15MB!)
echo.
set "SECIM=4"
set /p "SECIM=Seciminizi yapin [1, 2, 3 veya 4, Varsayilan 4]: "

echo.
echo [1/2] Arayuz derleniyor: vite build...
call npm run build
if %errorlevel% neq 0 goto :BUILD_ERR

echo.
echo [2/2] Paket olusturuluyor...

if "%SECIM%"=="1" goto :DO_PORTABLE
if "%SECIM%"=="2" goto :DO_SETUP
if "%SECIM%"=="3" goto :DO_BOTH
if "%SECIM%"=="4" goto :DO_PATCH
goto :DO_PATCH

:DO_PORTABLE
echo Portable exe hazirlaniyor...
call npx electron-builder --win portable
goto :AFTER_PACK

:DO_SETUP
echo Setup exe hazirlaniyor...
call npx electron-builder --win nsis
goto :AFTER_PACK

:DO_BOTH
echo Hem Portable hem Setup hazirlaniyor...
call npx electron-builder --win portable nsis
goto :AFTER_PACK

:DO_PATCH
echo.
echo Hafif guncelleme paketi olusturuluyor (electron-builder --dir)...
call npx electron-builder --dir
if not exist "release\win-unpacked\resources\app.asar" goto :PACK_ERR
copy /y "release\win-unpacked\resources\app.asar" "release\WispFlow_v%CUR_VER%_Patch.asar" >nul
echo.
echo ======================================================
echo  [OK] HAFIF GUNCELLEME PAKETI BASARIYLA HAZIRLANDI!
echo  Dosya : release\WispFlow_v%CUR_VER%_Patch.asar
echo  Boyut : ~15 MB (Sadece guncel kodlar)
echo.
echo  Bu dosyayi Google Drive veya sunucuya yukleyin.
echo  Yonetici panelinden linki paylasin.
echo  Kullanicilar 400MB yerine saniyeler icinde indirip
echo  hicbir kurulum yapmadan aninda acilacaktir!
echo ======================================================
goto :AFTER_PACK

:AFTER_PACK
if %errorlevel% neq 0 goto :PACK_ERR

echo.
echo ======================================================
echo   PAKETLEME BASARIYLA TAMAMLANDI!
echo   Uretilen Surum: v%CUR_VER%
echo   Cikti klasoru : release\
echo ======================================================
echo.
if exist "release" (
    explorer "release"
) else (
    explorer "%~dp0release"
)
pause
exit /b 0

:BUILD_ERR
echo.
echo [HATA] Vite build basarisiz oldu!
pause
exit /b 1

:PACK_ERR
echo.
echo [HATA] Paketleme sirasinda hata olustu!
pause
exit /b 1
