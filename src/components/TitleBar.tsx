import { useState, useEffect } from 'react';
import { Minus, Square, X, Chrome, HelpCircle, Info, FileText, Shield, Lock } from 'lucide-react';
import { Logo } from './Logo';
import { Button } from './ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function TitleBar({ unlocked = false }: { unlocked?: boolean }) {
  const [showMenu, setShowMenu] = useState(false);
  const [showLicense, setShowLicense] = useState(false);
  const [isPro, setIsPro] = useState(false);

  useEffect(() => {
      const checkPro = async () => {
          try {
              // @ts-ignore
              const config = await window.electronAPI?.getConfig();
              if (config?.isPro) setIsPro(true);
          } catch(e) {}
      };
      checkPro();
  }, []);

  const handleMinimize = () => {
    window.electronAPI?.minimizeWindow();
  };

  const handleMaximize = () => {
    window.electronAPI?.maximizeWindow();
  };

  const handleClose = () => {
    window.electronAPI?.closeWindow();
  };

  const handleLock = async () => {
      try {
          // @ts-ignore
          await window.electronAPI?.lockVault();
      } catch(e) {}
  };

  const handleLaunchChrome = async () => {
    try {
        // @ts-ignore
        await window.electronAPI.launchChromeWithExtension();
    } catch (e) {
        console.error(e);
    }
  };

  return (
    <div className="h-10 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800 flex items-center justify-between px-4 select-none drag-region">
      <div className="flex items-center gap-3 text-xs text-slate-400">
        <Logo className="w-4 h-4" />
        <span className="font-medium">SecurePass360</span>
        
        <div className="h-4 w-px bg-slate-800 mx-1" />
        
        <Button 
            variant="ghost" 
            size="sm" 
            onClick={handleLaunchChrome}
            className="h-7 gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
        >
            <Chrome className="w-3 h-3" />
            Launch Secure Browser
        </Button>
      </div>
      
      <div className="flex items-center gap-1 no-drag relative">
        {unlocked && (<Button 
            variant="ghost" 
            size="sm" 
            onClick={handleLock}
            className="mr-2 h-7 gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 text-xs font-medium text-slate-200 hover:bg-slate-700 hover:text-white"
        >
            <Lock className="w-3 h-3" />
            Lock Vault
        </Button>)}

        {/* Help Menu */}
        <div className="relative">
            <button
                onClick={() => setShowMenu(!showMenu)}
                className="w-8 h-8 flex items-center justify-center hover:bg-slate-800/50 rounded transition-colors text-slate-400 hover:text-white"
                title="Help & About"
            >
                <HelpCircle className="w-4 h-4" />
            </button>
            
            {showMenu && (
                <>
                    <div className="fixed inset-0 z-[9998]" onClick={() => setShowMenu(false)} />
                    <div className="absolute right-0 top-full mt-1 w-48 bg-slate-900 border border-slate-800 rounded-lg shadow-xl z-[9999] py-1 animate-in fade-in zoom-in-95 duration-100">
                        <button 
                            onClick={() => {
                                // @ts-ignore
                                window.electronAPI?.openExternal('https://mzguard.com/index.html');
                                setShowMenu(false);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-2"
                        >
                            <Info className="w-4 h-4" />
                            About / Help
                        </button>
                        <button 
                            onClick={() => {
                                setShowLicense(true);
                                setShowMenu(false);
                            }}
                            className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-slate-800 hover:text-white flex items-center gap-2"
                        >
                            <FileText className="w-4 h-4" />
                            License Info
                        </button>
                    </div>
                </>
            )}
        </div>

        <div className="w-px h-4 bg-slate-800 mx-1" />

        <button
          onClick={handleMinimize}
          className="w-8 h-8 flex items-center justify-center hover:bg-slate-800/50 rounded transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          onClick={handleMaximize}
          className="w-8 h-8 flex items-center justify-center hover:bg-slate-800/50 rounded transition-colors"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          onClick={handleClose}
          className="w-8 h-8 flex items-center justify-center hover:bg-red-500/20 hover:text-red-400 rounded transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {/* License Modal */}
      <AlertDialog open={showLicense} onOpenChange={setShowLicense}>
        <AlertDialogContent className="bg-slate-900 border-slate-800 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
                <Shield className={`w-5 h-5 ${isPro ? 'text-blue-500' : 'text-slate-500'}`} />
                SecurePass360 License
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400 space-y-2">
              <p><strong>License:</strong> PolyForm Noncommercial 1.0.0</p>
              <p>Free for personal and noncommercial use. Commercial use requires written permission from MZGuard.</p>
              <div className="text-xs text-slate-500 mt-4 pt-4 border-t border-slate-800">
                  Copyright (c) 2026 MZGuard.
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setShowLicense(false)} className="bg-blue-600 hover:bg-blue-500 text-white">Close</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>    </div>
  );
}
