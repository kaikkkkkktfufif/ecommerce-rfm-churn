@echo off
rem Double-click to open the shop operations report tool (tool\ops_gui.pyw).
rem Uses the conda environment "ds"; falls back to pythonw on PATH.
set "PY=%USERPROFILE%\anaconda3\envs\ds\pythonw.exe"
if not exist "%PY%" set "PY=pythonw"
start "" "%PY%" "%~dp0tool\ops_gui.pyw"
