@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul 2>&1

:: ============================================================
::  ARIA Desktop — Smoke Test Suite
::  Run from the repo root:  aria_test.bat
::  Requirements: curl, python, node (all on PATH)
:: ============================================================

set BACKEND_URL=http://127.0.0.1:8742
set FRONTEND_URL=http://127.0.0.1:5173
set PASS=0
set FAIL=0
set SKIP=0

:: Grab token from SQLite if available (adjust path as needed)
set TOKEN=test-token
for /f "tokens=*" %%i in ('python -c "import sqlite3,sys; db=sqlite3.connect('aria-backend/aria.db'); print(db.execute(\"SELECT value FROM settings WHERE key='api_secret'\").fetchone()[0])" 2^>nul') do set TOKEN=%%i

echo.
echo  ╔══════════════════════════════════════════════════════╗
echo  ║          ARIA Desktop — Smoke Test Suite             ║
echo  ╚══════════════════════════════════════════════════════╝
echo  Backend : %BACKEND_URL%
echo  Frontend: %FRONTEND_URL%
echo  Token   : %TOKEN:~0,8%...
echo.

:: ──────────────────────────────────────────────
::  HELPER MACROS
:: ──────────────────────────────────────────────

goto :start_tests

:pass
set /a PASS+=1
echo  [PASS] %~1
goto :eof

:fail
set /a FAIL+=1
echo  [FAIL] %~1
goto :eof

:skip
set /a SKIP+=1
echo  [SKIP] %~1
goto :eof

:header
echo.
echo  ── %~1 ──────────────────────────────────────────
goto :eof

:: ──────────────────────────────────────────────
::  SECTION 0 — Tooling prereqs
:: ──────────────────────────────────────────────
:start_tests
call :header "0. Tooling"

where curl >nul 2>&1
if %errorlevel%==0 (call :pass "curl is on PATH") else (call :fail "curl not found — install curl or add to PATH")

where python >nul 2>&1
if %errorlevel%==0 (call :pass "python is on PATH") else (call :fail "python not found")

where node >nul 2>&1
if %errorlevel%==0 (call :pass "node is on PATH") else (call :fail "node not found")

where npm >nul 2>&1
if %errorlevel%==0 (call :pass "npm is on PATH") else (call :fail "npm not found")

:: Check Python can import key packages
python -c "import fastapi" >nul 2>&1
if %errorlevel%==0 (call :pass "fastapi importable") else (call :fail "fastapi missing — run: pip install -r aria-backend/requirements.txt")

python -c "import faster_whisper" >nul 2>&1
if %errorlevel%==0 (call :pass "faster_whisper importable") else (call :skip "faster_whisper not installed (VoiceFlow will be placeholder)")

python -c "import sounddevice" >nul 2>&1
if %errorlevel%==0 (call :pass "sounddevice importable") else (call :skip "sounddevice not installed (VoiceFlow audio capture disabled)")

python -c "import chromadb" >nul 2>&1
if %errorlevel%==0 (call :pass "chromadb importable") else (call :skip "chromadb not installed (memory layer will degrade gracefully)")

:: ──────────────────────────────────────────────
::  SECTION 1 — Backend reachability
:: ──────────────────────────────────────────────
call :header "1. Backend Health"

curl -s --max-time 3 %BACKEND_URL%/health >nul 2>&1
if %errorlevel%==0 (
    call :pass "GET /health — reachable"
) else (
    call :fail "GET /health — backend not running (start with: cd aria-backend && python main.py)"
    echo.
    echo  NOTE: Remaining backend tests will likely fail if the daemon is down.
    echo.
)

:: Parse health fields
for /f "tokens=*" %%i in ('curl -s --max-time 3 %BACKEND_URL%/health 2^>nul') do set HEALTH_BODY=%%i

echo %HEALTH_BODY% | findstr /i "\"status\": \"ok\"" >nul 2>&1
if %errorlevel%==0 (call :pass "/health status=ok") else (call :fail "/health status is not ok — check backend logs")

echo %HEALTH_BODY% | findstr /i "ollama_available" >nul 2>&1
if %errorlevel%==0 (call :pass "/health contains ollama_available field") else (call :fail "/health missing ollama_available field")

echo %HEALTH_BODY% | findstr /i "whisper_loaded" >nul 2>&1
if %errorlevel%==0 (call :pass "/health contains whisper_loaded field") else (call :fail "/health missing whisper_loaded field")

:: Ollama reachability (separate from backend)
curl -s --max-time 3 http://127.0.0.1:11434 >nul 2>&1
if %errorlevel%==0 (call :pass "Ollama reachable at :11434") else (call :skip "Ollama not running — draft generation will use fallback/template")

:: ──────────────────────────────────────────────
::  SECTION 2 — Auth / token
:: ──────────────────────────────────────────────
call :header "2. Auth"

:: Without token — should 401 or 403
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" %BACKEND_URL%/api/nudges/pending 2^>nul') do set STATUS=%%i
if "%STATUS%"=="401" (call :pass "No token → 401 Unauthorized") else (
if "%STATUS%"=="403" (call :pass "No token → 403 Forbidden") else (
    call :fail "No token → got %STATUS% (expected 401 or 403) — auth middleware may be missing"
))

:: With token — should 200
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" -H "X-ARIA-Token: %TOKEN%" %BACKEND_URL%/api/nudges/pending 2^>nul') do set STATUS=%%i
if "%STATUS%"=="200" (call :pass "Valid token → 200 on /api/nudges/pending") else (
    call :fail "Valid token → got %STATUS% on /api/nudges/pending (expected 200)"
)

:: ──────────────────────────────────────────────
::  SECTION 3 — Core API endpoints
:: ──────────────────────────────────────────────
call :header "3. Core API Endpoints"

set H=-H "X-ARIA-Token: %TOKEN%"
set BASE=%BACKEND_URL%/api

:: Setup status
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" %H% %BASE%/setup/status 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "GET /api/setup/status → 200") else (call :fail "GET /api/setup/status → %S%")

:: Context current
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" %H% %BASE%/context/current 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "GET /api/context/current → 200") else (call :fail "GET /api/context/current → %S%")

:: Nudges pending
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" %H% %BASE%/nudges/pending 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "GET /api/nudges/pending → 200") else (call :fail "GET /api/nudges/pending → %S%")

:: Calendar lookahead
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" %H% "%BASE%/calendar/lookahead?hours=6" 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "GET /api/calendar/lookahead → 200") else (call :fail "GET /api/calendar/lookahead → %S%")

:: Patterns rhythm
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" %H% "%BASE%/patterns/rhythm?day=Monday" 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "GET /api/patterns/rhythm → 200") else (call :fail "GET /api/patterns/rhythm → %S%")

:: Settings GET
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" %H% %BASE%/settings 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "GET /api/settings → 200") else (call :fail "GET /api/settings → %S%")

:: Accounts GET
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" %H% %BASE%/accounts 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "GET /api/accounts → 200") else (call :fail "GET /api/accounts → %S%")

:: Memory stats
for /f "tokens=*" %%i in ('curl -s --max-time 3 -o nul -w "%%{http_code}" %H% %BASE%/memory/stats 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "GET /api/memory/stats → 200") else (call :fail "GET /api/memory/stats → %S%")

:: ──────────────────────────────────────────────
::  SECTION 4 — POST endpoints (payload validation)
:: ──────────────────────────────────────────────
call :header "4. POST Endpoints"

:: Compose draft — free type (no external call needed if Ollama is up)
for /f "tokens=*" %%i in ('curl -s --max-time 15 -o nul -w "%%{http_code}" -X POST %H% -H "Content-Type: application/json" -d "{\"type\":\"free\",\"context\":{\"nudge_reason\":\"Test smoke draft\"}}" %BASE%/compose/draft 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "POST /api/compose/draft → 200") else (call :fail "POST /api/compose/draft → %S% (may need Ollama or template fallback)")

:: Voice start
for /f "tokens=*" %%i in ('curl -s --max-time 5 -o nul -w "%%{http_code}" -X POST %H% -H "Content-Type: application/json" -d "{}" %BASE%/voice/start 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "POST /api/voice/start → 200") else (call :fail "POST /api/voice/start → %S%")

:: Voice stop (immediately after start — transcript will be empty, that's fine)
for /f "tokens=*" %%i in ('curl -s --max-time 10 -o nul -w "%%{http_code}" -X POST %H% -H "Content-Type: application/json" -d "{}" %BASE%/voice/stop 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "POST /api/voice/stop → 200 (empty transcript ok)") else (call :fail "POST /api/voice/stop → %S%")

:: Settings PATCH
for /f "tokens=*" %%i in ('curl -s --max-time 5 -o nul -w "%%{http_code}" -X PATCH %H% -H "Content-Type: application/json" -d "{\"nudge_intensity\":\"medium\"}" %BASE%/settings 2^>nul') do set S=%%i
if "%S%"=="200" (call :pass "PATCH /api/settings → 200") else (call :fail "PATCH /api/settings → %S%")

:: ──────────────────────────────────────────────
::  SECTION 5 — Nudge lifecycle
:: ──────────────────────────────────────────────
call :header "5. Nudge Lifecycle"

:: Fetch pending nudges and grab first ID
for /f "tokens=*" %%i in ('curl -s --max-time 3 %H% %BASE%/nudges/pending 2^>nul') do set NUDGE_RESP=%%i

:: Try to extract an ID — simple findstr for "id" field
echo %NUDGE_RESP% | findstr /i "\"id\"" >nul 2>&1
if %errorlevel%==0 (
    call :pass "Nudge list contains at least one nudge with id field"
    :: Extract first nudge id via python one-liner
    for /f "tokens=*" %%i in ('python -c "import json,sys; d=json.loads(sys.stdin.read()); print(d[\"nudges\"][0][\"id\"] if d.get(\"nudges\") else \"\")" 2^>nul ^<^< echo %NUDGE_RESP%') do set NUDGE_ID=%%i

    if not "!NUDGE_ID!"=="" (
        :: Snooze it
        for /f "tokens=*" %%i in ('curl -s --max-time 5 -o nul -w "%%{http_code}" -X POST %H% -H "Content-Type: application/json" -d "{\"minutes\":15}" %BASE%/nudges/!NUDGE_ID!/snooze 2^>nul') do set S=%%i
        if "!S!"=="200" (call :pass "POST /api/nudges/{id}/snooze → 200") else (call :fail "POST /api/nudges/{id}/snooze → !S!")
    ) else (
        call :skip "Could not parse nudge ID — skipping snooze/dismiss tests"
    )
) else (
    call :skip "No pending nudges — seeding a test nudge manually then retesting"
    :: Seed a dummy nudge via python directly
    python -c "
import sqlite3, uuid, time, json
db = sqlite3.connect('aria-backend/aria.db')
nid = str(uuid.uuid4())
db.execute(\"INSERT OR IGNORE INTO nudges (id, title, reason, urgency, score, nudge_type, context_json, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)\",
    (nid, 'Test nudge', 'Smoke test', 'queued', 0.5, 'test', '{}', 'pending', int(time.time())))
db.commit()
print(nid)
" >nul 2>&1
    if %errorlevel%==0 (call :pass "Seeded test nudge into SQLite") else (call :skip "Could not seed nudge — aria.db path may differ")
)

:: ──────────────────────────────────────────────
::  SECTION 6 — Frontend / Electron build
:: ──────────────────────────────────────────────
call :header "6. Frontend"

if exist "aria-desktop\package.json" (
    call :pass "aria-desktop/package.json found"
) else (
    call :fail "aria-desktop/package.json missing — wrong working directory?"
)

if exist "aria-desktop\node_modules" (
    call :pass "node_modules present (npm install done)"
) else (
    call :fail "node_modules missing — run: cd aria-desktop && npm install"
)

:: Check key source files per PRD
if exist "aria-desktop\src\main.jsx"                call :pass "src/main.jsx exists" & goto :check_app
call :fail "src/main.jsx missing"
:check_app
if exist "aria-desktop\src\App.jsx"                 call :pass "src/App.jsx exists" & goto :check_panel
call :fail "src/App.jsx missing"
:check_panel
if exist "aria-desktop\src\components\SidePanel.jsx" call :pass "src/components/SidePanel.jsx exists" & goto :check_electron
call :skip "src/components/SidePanel.jsx not found (may be named differently)"
:check_electron
if exist "aria-desktop\electron\main.js"             call :pass "electron/main.js exists" & goto :check_preload
call :fail "electron/main.js missing"
:check_preload
if exist "aria-desktop\electron\preload.js"          call :pass "electron/preload.js exists" & goto :check_stores
call :fail "electron/preload.js missing"
:check_stores
if exist "aria-desktop\src\stores"                   call :pass "src/stores/ directory exists" & goto :check_vite
call :skip "src/stores/ not found (Zustand stores may be inline)"
:check_vite

:: Try to reach dev server (only if already running)
curl -s --max-time 2 %FRONTEND_URL% >nul 2>&1
if %errorlevel%==0 (
    call :pass "Vite dev server responding at %FRONTEND_URL%"
) else (
    call :skip "Vite dev server not running (start with: cd aria-desktop && npm run dev)"
)

:: npm build dry-run (just check that the script exists in package.json)
node -e "const p=require('./aria-desktop/package.json'); process.exit(p.scripts&&p.scripts['dev:electron']?0:1)" >nul 2>&1
if %errorlevel%==0 (call :pass "package.json has dev:electron script") else (call :fail "package.json missing dev:electron script")

node -e "const p=require('./aria-desktop/package.json'); process.exit(p.scripts&&p.scripts.build?0:1)" >nul 2>&1
if %errorlevel%==0 (call :pass "package.json has build script") else (call :skip "package.json has no build script (add for production)")

:: ──────────────────────────────────────────────
::  SECTION 7 — Security checks
:: ──────────────────────────────────────────────
call :header "7. Security"

:: Backend must bind only to 127.0.0.1
python -c "
import ast, sys
src = open('aria-backend/main.py').read()
if '127.0.0.1' in src or 'host=\"127.0.0.1\"' in src or \"host='127.0.0.1'\" in src:
    sys.exit(0)
sys.exit(1)
" >nul 2>&1
if %errorlevel%==0 (call :pass "Backend binds to 127.0.0.1") else (call :fail "Backend may bind to 0.0.0.0 — fix in main.py per PRD Section 15")

:: nodeIntegration must be false in electron main
python -c "
src = open('aria-desktop/electron/main.js').read()
import sys
if 'nodeIntegration: false' in src or 'nodeIntegration:false' in src:
    sys.exit(0)
sys.exit(1)
" >nul 2>&1
if %errorlevel%==0 (call :pass "nodeIntegration: false in electron/main.js") else (call :fail "nodeIntegration not explicitly false — fix per PRD Section 15")

:: contextIsolation must be true
python -c "
src = open('aria-desktop/electron/main.js').read()
import sys
if 'contextIsolation: true' in src or 'contextIsolation:true' in src:
    sys.exit(0)
sys.exit(1)
" >nul 2>&1
if %errorlevel%==0 (call :pass "contextIsolation: true in electron/main.js") else (call :fail "contextIsolation not explicitly true — fix per PRD Section 15")

:: preload.js must use contextBridge
python -c "
src = open('aria-desktop/electron/preload.js').read()
import sys
if 'contextBridge' in src:
    sys.exit(0)
sys.exit(1)
" >nul 2>&1
if %errorlevel%==0 (call :pass "contextBridge used in preload.js") else (call :fail "preload.js missing contextBridge — fix per PRD Section 6")

:: Ollama should be PRIMARY (not fallback) in suggestion_gen.py
python -c "
src = open('aria-backend/engine/suggestion_gen.py').read()
import sys
# Check that 'ollama' appears before 'openrouter' in LLM_PRIORITY or call order
oi = src.find('ollama')
ori = src.find('openrouter')
if oi != -1 and ori != -1 and oi < ori:
    sys.exit(0)
sys.exit(1)
" >nul 2>&1
if %errorlevel%==0 (call :pass "Ollama is primary in suggestion_gen.py") else (call :fail "Ollama is not primary in suggestion_gen.py — fix per PRD Bug #4")

:: ──────────────────────────────────────────────
::  SECTION 8 — Known PRD bug fixes
:: ──────────────────────────────────────────────
call :header "8. PRD Bug Fixes"

:: Bug 1 — HeroUIProvider in main.jsx
python -c "
src = open('aria-desktop/src/main.jsx').read()
import sys
sys.exit(0 if 'HeroUIProvider' in src else 1)
" >nul 2>&1
if %errorlevel%==0 (call :pass "[Bug #1] HeroUIProvider present in main.jsx") else (call :fail "[Bug #1] HeroUIProvider missing from main.jsx")

:: Bug 2 — alwaysOnTop in electron/main.js
python -c "
src = open('aria-desktop/electron/main.js').read()
import sys
sys.exit(0 if 'alwaysOnTop' in src else 1)
" >nul 2>&1
if %errorlevel%==0 (call :pass "[Bug #2] alwaysOnTop present in electron/main.js") else (call :fail "[Bug #2] alwaysOnTop missing — window will open as normal browser tab")

:: Bug 3 — TTL / nudge expiry in urgency_engine.py
python -c "
src = open('aria-backend/engine/urgency_engine.py').read()
import sys
sys.exit(0 if 'ttl' in src.lower() or 'expir' in src.lower() or '4 * 3600' in src or '14400' in src else 1)
" >nul 2>&1
if %errorlevel%==0 (call :pass "[Bug #3] Nudge TTL/expiry logic present in urgency_engine.py") else (call :fail "[Bug #3] No TTL logic found in urgency_engine.py — nudges never expire")

:: ──────────────────────────────────────────────
::  SECTION 9 — ActivityWatch integration
:: ──────────────────────────────────────────────
call :header "9. ActivityWatch"

curl -s --max-time 2 http://127.0.0.1:5600/api/0/info >nul 2>&1
if %errorlevel%==0 (call :pass "ActivityWatch reachable at :5600") else (call :skip "ActivityWatch not running — activity-based nudges will not fire (install from activitywatch.net)")

:: ──────────────────────────────────────────────
::  SUMMARY
:: ──────────────────────────────────────────────
echo.
echo  ╔══════════════════════════════════════════════════════╗
echo  ║                    TEST SUMMARY                      ║
echo  ╠══════════════════════════════════════════════════════╣
echo  ║  PASSED : !PASS!
echo  ║  FAILED : !FAIL!
echo  ║  SKIPPED: !SKIP!
echo  ╚══════════════════════════════════════════════════════╝
echo.

if !FAIL!==0 (
    echo  All checks passed or skipped. ARIA looks healthy.
) else (
    echo  !FAIL! check(s) need attention. See [FAIL] lines above.
)

echo.
echo  ── Quick start commands ────────────────────────────────
echo  Backend only :  cd aria-backend ^&^& python main.py
echo  Frontend only:  cd aria-desktop ^&^& npm run dev
echo  Full desktop :  cd aria-desktop ^&^& npm run dev:electron
echo  This test    :  aria_test.bat  (from repo root)
echo.

endlocal
pause