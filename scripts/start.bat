@echo off
setlocal
where py >nul 2>nul
if errorlevel 1 goto try_python
py -3 -I -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if not errorlevel 1 goto use_py
:try_python
where python >nul 2>nul
if errorlevel 1 goto try_portable
python -I -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if not errorlevel 1 goto use_python
:try_portable
if exist "%~dp0.runtime\python.exe" goto use_portable
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0bootstrap.ps1"
if errorlevel 1 goto launch_error
:use_portable
"%~dp0.runtime\python.exe" -I "%~dp0launcher.py" %*
goto finished
:use_py
py -3 -I "%~dp0launcher.py" %*
goto finished
:use_python
python -I "%~dp0launcher.py" %*
:finished
if errorlevel 1 goto launch_error
exit /b 0
:launch_error
echo The local website could not start. Read the error above.
pause
exit /b 1
