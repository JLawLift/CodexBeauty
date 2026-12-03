Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
rootDir = fso.GetParentFolderName(scriptDir)
entryJs = fso.BuildPath(rootDir, "bin\codex-beauty.mjs")

sh.CurrentDirectory = rootDir
cmd = "node """ & entryJs & """ launch --port=9229 --relaunch --auto-exit"
sh.Run cmd, 0, False
