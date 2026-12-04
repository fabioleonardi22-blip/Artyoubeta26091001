@echo off
rem Lancia la verifica dei flussi chiedendo i due indirizzi dei database (Windows).
rem Gli indirizzi non vengono salvati. Il report finisce in report-flussi.txt
cd /d "%~dp0.."
if not exist node_modules call npm ci
set /p DATABASE_URL=Indirizzo MySQL del SITO (MYSQL_PUBLIC_URL, progetto Artyou MySQL): 
set /p GESTIONALE_DATABASE_URL=Indirizzo MySQL del GESTIONALE (MYSQL_PUBLIC_URL, progetto GestionaleArtyou-Production; invio per saltare): 
set MYSQL_SSL=true
set GESTIONALE_MYSQL_SSL=true
node scripts\verifica-flussi.js %* > report-flussi.txt
type report-flussi.txt
echo.
echo Report salvato in report-flussi.txt (non contiene password).
pause
