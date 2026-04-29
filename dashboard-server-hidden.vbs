' Spouští Dashboard backend (perma-login OAuth) skrytě na pozadí
Dim shell, fso, scriptPath, serverJs
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptPath = fso.GetParentFolderName(WScript.ScriptFullName)
serverJs = scriptPath & "\dashboard-server.js"
shell.CurrentDirectory = scriptPath
' 0 = hidden window, False = don't wait
shell.Run "cmd /c node """ & serverJs & """", 0, False
