@echo off
rem Double-click: start the local web app (tool\web_app.py) and open it in the browser.
rem A minimized console window keeps the server running; close it to quit.
set "PY=%USERPROFILE%\anaconda3\envs\ds\python.exe"
if not exist "%PY%" set "PY=python"
start "ECOMMERCE-ASSISTANT (close this window to quit)" /min "%PY%" -W ignore "%~dp0tool\web_app.py"
