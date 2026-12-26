# Starts FastAPI backend and React frontend in separate PowerShell windows
# Uses npm.cmd to avoid Windows PowerShell ExecutionPolicy errors on npm.ps1
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$backendCmd = @"
Set-Location '$root\backend'
if (Test-Path '.\venv\Scripts\uvicorn.exe') {
    .\venv\Scripts\uvicorn.exe main:app --reload --port 8000
} elseif (Get-Command uvicorn -ErrorAction SilentlyContinue) {
    uvicorn main:app --reload --port 8000
} elseif (Get-Command python -ErrorAction SilentlyContinue) {
    python -m uvicorn main:app --reload --port 8000
} else {
    Write-Host 'Python / uvicorn not found. Install Python 3.11+ and run: pip install -r requirements.txt' -ForegroundColor Red
}
"@

$frontendCmd = @"
Set-Location '$root\frontend'
if (-not (Test-Path '.\node_modules')) {
    Write-Host 'Installing frontend dependencies via npm.cmd...' -ForegroundColor Cyan
    npm.cmd install
}
npm.cmd run dev
"@

Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $backendCmd
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $frontendCmd

Write-Host "DOCU-FLOW Compliance Hub launching:" -ForegroundColor Magenta
Write-Host "  Backend API : http://127.0.0.1:8000/docs"
Write-Host "  Frontend UI : http://localhost:5173"
