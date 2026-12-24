!macro customInstall
  DetailPrint "Copying SecurePass360 Extension to Public folder..."
  CreateDirectory "C:\Users\Public\SecurePass360Extension"
  CopyFiles /SILENT "$INSTDIR\resources\extension\*" "C:\Users\Public\SecurePass360Extension"
!macroend

!macro customUnInstall
  DetailPrint "Removing SecurePass360 Extension from Public folder..."
  RMDir /r "C:\Users\Public\SecurePass360Extension"
!macroend