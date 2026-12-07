@echo off
rem Lance la régie sur cet ordinateur, sans internet (double-clic).
cd /d "%~dp0"
set PORT=8080
echo Regie JT du Var : http://localhost:%PORT%  (laisser cette fenetre ouverte)
start "" "http://localhost:%PORT%"
where py >nul 2>nul && (py -m http.server %PORT% --bind 127.0.0.1) || (python -m http.server %PORT% --bind 127.0.0.1)
pause
