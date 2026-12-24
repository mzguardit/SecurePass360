import React from 'react';
import { FolderOpen, ToggleRight, Upload, Chrome } from 'lucide-react';
import { Button } from './ui/button';

interface ManualInstallGuideProps {
  onOpenFolder: () => void;
}

export function ManualInstallGuide({ onOpenFolder }: ManualInstallGuideProps) {
  return (
    <div className="space-y-6 p-4 bg-slate-900/50 rounded-lg border border-slate-800">
      <h4 className="font-semibold text-slate-200 flex items-center gap-2">
        <Chrome className="w-4 h-4 text-blue-400" />
        Manual Installation Guide
      </h4>
      
      <div className="grid gap-6 md:grid-cols-3">
        {/* Step 1 */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700">
            <span className="font-mono text-lg font-bold text-blue-400">1</span>
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-300">Open Extensions</p>
            <p className="text-xs text-slate-500">
              Go to <span className="font-mono bg-slate-950 px-1 rounded text-blue-300">chrome://extensions</span>
            </p>
          </div>
        </div>

        {/* Step 2 */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700">
            <ToggleRight className="w-6 h-6 text-green-400" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-300">Developer Mode</p>
            <p className="text-xs text-slate-500">
              Enable "Developer mode" in the top right corner
            </p>
          </div>
        </div>

        {/* Step 3 */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700">
            <Upload className="w-6 h-6 text-purple-400" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-300">Load Unpacked</p>
            <p className="text-xs text-slate-500">
              Click "Load unpacked" and select the extension folder
            </p>
          </div>
        </div>
      </div>

      <div className="pt-4 flex justify-center">
        <Button 
          onClick={onOpenFolder}
          className="bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 gap-2"
        >
          <FolderOpen className="w-4 h-4" />
          Open Extension Folder
        </Button>
      </div>
    </div>
  );
}
