Unicode true
!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!include "MUI2.nsh"
Name "Blush"
OutFile "..\dist\Blush-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\Blush"
InstallDirRegKey HKCU "Software\Blush" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Blush ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1036 "ProductName" "Blush"
VIAddVersionKey /LANG=1036 "FileDescription" "Installation de Blush"
VIAddVersionKey /LANG=1036 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1036 "CompanyName" "Evern"
VIAddVersionKey /LANG=1036 "LegalCopyright" "Evern"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Blush.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Lancer Blush"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

Section "Blush" SecMain
  nsExec::Exec 'taskkill /IM Blush.exe /F'
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Desinstaller Blush.exe"
  CreateShortCut "$DESKTOP\Blush.lnk" "$INSTDIR\Blush.exe"
  CreateDirectory "$SMPROGRAMS"
  CreateShortCut "$SMPROGRAMS\Blush.lnk" "$INSTDIR\Blush.exe"
  WriteRegStr HKCU "Software\Blush" "InstallDir" "$INSTDIR"
  !define UK "Software\Microsoft\Windows\CurrentVersion\Uninstall\Blush"
  WriteRegStr HKCU "${UK}" "DisplayName" "Blush"
  WriteRegStr HKCU "${UK}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UK}" "Publisher" "Evern"
  WriteRegStr HKCU "${UK}" "DisplayIcon" "$INSTDIR\Blush.exe"
  WriteRegStr HKCU "${UK}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UK}" "UninstallString" '"$INSTDIR\Desinstaller Blush.exe"'
  WriteRegDWORD HKCU "${UK}" "NoModify" 1
  WriteRegDWORD HKCU "${UK}" "NoRepair" 1
  IfSilent 0 +2
  Exec '"$INSTDIR\Blush.exe"'
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM Blush.exe /F'
  Delete "$DESKTOP\Blush.lnk"
  Delete "$SMPROGRAMS\Blush.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Blush"
  DeleteRegKey HKCU "Software\Blush"
SectionEnd
