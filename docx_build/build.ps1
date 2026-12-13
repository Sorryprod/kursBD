# Сборка "Схема БД курсовой.docx": рисунки -> распаковка ЛР №1 -> замена тела -> упаковка.
# Запуск: powershell -File build.ps1  (один раз перед этим: npm i)
$here = $PSScriptRoot
Add-Type -AssemblyName System.IO.Compression.FileSystem
node "$here\diagrams.js"
if (Test-Path "$here\kurs_docx") { Remove-Item -Recurse -Force "$here\kurs_docx" }
[System.IO.Compression.ZipFile]::ExtractToDirectory("$here\..\..\Лабораторная работа №1 - Вариант 7.docx", "$here\kurs_docx")
node "$here\build.js"
$out = "$here\..\Схема БД курсовой.docx"
if (Test-Path $out) { Remove-Item $out }
[System.IO.Compression.ZipFile]::CreateFromDirectory("$here\kurs_docx", $out)
Remove-Item -Recurse -Force "$here\kurs_docx"
"готово: $out"
