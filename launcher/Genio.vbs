' Abre o Gênio sem mostrar janela de console (chama o Genio.ps1 escondido).
' Argumento opcional: /background (só liga o servidor, usado ao iniciar o Windows).
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
extra = ""
If WScript.Arguments.Count > 0 Then
  If LCase(WScript.Arguments(0)) = "/background" Then extra = " -Background"
End If
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & dir & "\Genio.ps1""" & extra, 0, False
