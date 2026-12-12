@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto try_python
py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if not errorlevel 1 goto use_py
:try_python
where python >nul 2>nul
if errorlevel 1 goto missing_python
python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if not errorlevel 1 goto use_python
:missing_python
echo Python 3.10 or newer was not found.
echo Install Python 3 from https://www.python.org/downloads/windows/
echo Enable "Add Python to PATH", then run this file again.
pause
exit /b 1
:use_py
py -3 -I "%~dp0launcher.py"
goto finished
:use_python
python -I "%~dp0launcher.py"
:finished
if errorlevel 1 goto launch_error
exit /b 0
:launch_error
echo The local website could not start. Read the error above.
pause
exit /b 1
