@echo off
rem Markdown Reader - tek tikla baslat
cd /d "%~dp0"

if not exist node_modules (
  echo Bagimliliklar kuruluyor...
  call npm install
)

if not exist dist (
  echo Uygulama derleniyor...
  call npm run build
)

echo Markdown Reader baslatiliyor... Tarayici acilacak.
echo Kapatmak icin bu pencereyi kapatabilirsin.
call npm run preview -- --open
