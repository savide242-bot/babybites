import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { 
  X, 
  Download, 
  Share, 
  PlusSquare,
  Smartphone,
  CheckCircle2,
  Sparkles
} from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'sonner';

export const SmartInstallBanner: React.FC = () => {
  const { installPrompt, isInstalled, promptToInstall } = usePWAInstall();
  const [isStandaloneApp, setIsStandaloneApp] = useState(false);
  const [floatingDismissed, setFloatingDismissed] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [deviceType, setDeviceType] = useState<'ios' | 'android' | 'desktop'>('desktop');

  useEffect(() => {
    // 1. Detect device environment
    const ua = navigator.userAgent || '';
    const isIOSDevice = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    const isAndroidDevice = /Android/i.test(ua);

    if (isIOSDevice) {
      setDeviceType('ios');
    } else if (isAndroidDevice) {
      setDeviceType('android');
    } else {
      setDeviceType('desktop');
    }

    // 2. Check if running in standalone mode (installed PWA)
    const checkStandalone = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as any).standalone === true ||
        document.referrer.includes('android-app://') ||
        localStorage.getItem('babybites_pwa_installed') === 'true';
      setIsStandaloneApp(standalone);
      return standalone;
    };

    if (checkStandalone()) return;

    // 3. Short snooze memory (15 minutes instead of 24h, to keep insisting)
    const snoozeTime = sessionStorage.getItem('babybites_install_snooze');
    if (snoozeTime) {
      const elapsed = Date.now() - parseInt(snoozeTime, 10);
      if (elapsed < 15 * 60 * 1000) {
        setFloatingDismissed(true);
      }
    }
  }, [isInstalled]);

  // If already installed and running as standalone app, hide everything
  if (isStandaloneApp || isInstalled) {
    return null;
  }

  const handleSnooze = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFloatingDismissed(true);
    try {
      sessionStorage.setItem('babybites_install_snooze', Date.now().toString());
    } catch {}
  };

  const handleActionClick = async () => {
    // Attempt native browser prompt first if supported
    if (installPrompt) {
      const accepted = await promptToInstall();
      if (accepted) {
        toast.success("🎉 BabyBites added to your device!");
        setFloatingDismissed(true);
        return;
      }
    }

    // Open step-by-step visual instruction guide for iOS, Android, or Desktop
    setShowGuideModal(true);
  };

  return (
    <>
      {/* 1. PERSISTENT TOP REMINDER BAR (ALWAYS VISIBLE IN BROWSER) */}
      <div 
        role="alert"
        className="w-full bg-[#1E5E3A] text-white px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-between gap-2 shadow-sm z-30 transition-all select-none"
      >
        <div className="flex items-center gap-2 overflow-hidden truncate">
          <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
          <span className="truncate">
            <strong className="font-semibold text-emerald-200">Web Preview:</strong> For the best experience, daily meal alerts &amp; offline recipes, install the app!
          </span>
        </div>
        <button
          type="button"
          onClick={handleActionClick}
          className="inline-flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-emerald-50 active:scale-95 text-[#1E5E3A] font-bold text-xs rounded-full shrink-0 shadow-xs transition-all cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>
      </div>

      {/* 2. FLOATING INSTALL CARD (POPS UP WITH HARD-CODED DIMENSIONS) */}
      {!floatingDismissed && (
        <aside 
          aria-label="Install BabyBites"
          style={{
            maxWidth: '360px',
            width: 'calc(100vw - 24px)',
            maxHeight: '180px'
          }}
          className="fixed bottom-[74px] sm:bottom-6 left-3 sm:left-auto sm:right-6 z-50 animate-in fade-in slide-in-from-bottom-5 duration-300 font-sans pointer-events-auto"
        >
          <div 
            style={{ maxWidth: '360px' }}
            className="relative rounded-2xl bg-[#0F172A] border border-slate-800 text-white p-4 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-md overflow-hidden"
          >
            {/* Close 'X' button to snooze for 15m */}
            <button
              type="button"
              onClick={handleSnooze}
              aria-label="Close"
              className="absolute top-3 right-3 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors z-10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Top row: App Icon + Titles */}
            <div className="flex items-start gap-3 pr-6">
              {/* App Icon badge strictly sized so it NEVER blows up */}
              <div 
                style={{ 
                  width: '48px', 
                  height: '48px', 
                  minWidth: '48px', 
                  maxWidth: '48px', 
                  minHeight: '48px', 
                  maxHeight: '48px' 
                }}
                className="rounded-xl bg-emerald-500 p-1.5 flex items-center justify-center shrink-0 shadow-md overflow-hidden"
              >
                <img 
                  src="/logo.png" 
                  alt="BabyBites" 
                  style={{ 
                    width: '32px', 
                    height: '32px', 
                    maxWidth: '32px', 
                    maxHeight: '32px', 
                    objectFit: 'contain' 
                  }}
                  className="block"
                  loading="eager"
                />
              </div>

              {/* Text content */}
              <div className="min-w-0 flex-1 pt-0.5">
                <h3 className="font-bold text-base text-white leading-tight">
                  Install BabyBites App
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-snug">
                  Add to home screen for faster, offline access
                </p>
              </div>
            </div>

            {/* Bottom row: Install button + Snooze */}
            <div className="mt-3.5 pt-0.5 flex items-center gap-3">
              <Button
                type="button"
                size="sm"
                onClick={handleActionClick}
                className="rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm px-6 h-9 shadow-sm transition-all active:scale-95 cursor-pointer"
              >
                Install
              </Button>

              <button
                type="button"
                onClick={handleSnooze}
                className="text-slate-400 hover:text-white text-sm font-medium px-2 py-1.5 transition-colors cursor-pointer"
              >
                Not now
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* 3. STEP-BY-STEP VISUAL INSTRUCTION MODAL */}
      <InstallGuideDialog 
        open={showGuideModal} 
        onOpenChange={setShowGuideModal} 
        deviceType={deviceType} 
      />
    </>
  );
};

interface InstallGuideProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deviceType: 'ios' | 'android' | 'desktop';
}

const InstallGuideDialog: React.FC<InstallGuideProps> = ({ open, onOpenChange, deviceType }) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-6 rounded-[28px] border border-[#EBE8DF] bg-[#FAF9F5] dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xl font-sans">
        <DialogHeader className="text-center space-y-2">
          <div 
            style={{ width: '56px', height: '56px', minWidth: '56px', minHeight: '56px' }}
            className="mx-auto rounded-2xl bg-white dark:bg-stone-800 p-2 border border-[#EBE8DF] dark:border-stone-700 shadow-sm flex items-center justify-center overflow-hidden"
          >
            <img 
              src="/logo.png" 
              alt="BabyBites" 
              style={{ width: '40px', height: '40px', objectFit: 'contain' }}
            />
          </div>
          <DialogTitle className="text-xl sm:text-2xl font-serif font-bold text-stone-950 dark:text-stone-50">
            Install BabyBites App
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-stone-600 dark:text-stone-300">
            For the best experience, follow these 3 quick steps on your device:
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 pt-2">
          {deviceType === 'ios' && (
            <>
              <div className="flex items-start gap-3 p-3 bg-white dark:bg-stone-800 rounded-xl border border-[#EBE8DF] dark:border-stone-700 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-[#EAF5EE] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                  1
                </div>
                <div className="text-xs text-stone-800 dark:text-stone-200">
                  <span className="font-bold block text-sm mb-0.5">Tap the Share Button</span>
                  In Safari, tap the <strong>Share</strong> button <Share className="w-3.5 h-3.5 inline mx-1 text-blue-600" /> at the bottom of your screen.
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-white dark:bg-stone-800 rounded-xl border border-[#EBE8DF] dark:border-stone-700 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-[#EAF5EE] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                  2
                </div>
                <div className="text-xs text-stone-800 dark:text-stone-200">
                  <span className="font-bold block text-sm mb-0.5">Select "Add to Home Screen"</span>
                  Scroll down the share menu and tap <strong>Add to Home Screen</strong> <PlusSquare className="w-3.5 h-3.5 inline mx-1 text-stone-700 dark:text-stone-300" />.
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-white dark:bg-stone-800 rounded-xl border border-[#EBE8DF] dark:border-stone-700 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-[#EAF5EE] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                  3
                </div>
                <div className="text-xs text-stone-800 dark:text-stone-200">
                  <span className="font-bold block text-sm mb-0.5">Confirm &amp; Launch</span>
                  Tap <strong>Add</strong> in the top-right corner. The BabyBites app icon will appear on your phone screen!
                </div>
              </div>
            </>
          )}

          {deviceType === 'android' && (
            <>
              <div className="flex items-start gap-3 p-3 bg-white dark:bg-stone-800 rounded-xl border border-[#EBE8DF] dark:border-stone-700 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-[#EAF5EE] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                  1
                </div>
                <div className="text-xs text-stone-800 dark:text-stone-200">
                  <span className="font-bold block text-sm mb-0.5">Tap the Browser Menu</span>
                  Tap the three dots <strong>(⋮)</strong> in the top-right corner of Chrome or your browser.
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-white dark:bg-stone-800 rounded-xl border border-[#EBE8DF] dark:border-stone-700 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-[#EAF5EE] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                  2
                </div>
                <div className="text-xs text-stone-800 dark:text-stone-200">
                  <span className="font-bold block text-sm mb-0.5">Select "Install App"</span>
                  Tap <strong>Install app</strong> or <strong>Add to Home screen</strong> in the menu.
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-white dark:bg-stone-800 rounded-xl border border-[#EBE8DF] dark:border-stone-700 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-[#EAF5EE] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                  3
                </div>
                <div className="text-xs text-stone-800 dark:text-stone-200">
                  <span className="font-bold block text-sm mb-0.5">Confirm Installation</span>
                  Tap <strong>Install</strong> to add BabyBites directly to your home screen and app drawer.
                </div>
              </div>
            </>
          )}

          {deviceType === 'desktop' && (
            <>
              <div className="flex items-start gap-3 p-3 bg-white dark:bg-stone-800 rounded-xl border border-[#EBE8DF] dark:border-stone-700 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-[#EAF5EE] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                  1
                </div>
                <div className="text-xs text-stone-800 dark:text-stone-200">
                  <span className="font-bold block text-sm mb-0.5">Check Address Bar</span>
                  Look at the right side of your browser's address bar at the top of this window.
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-white dark:bg-stone-800 rounded-xl border border-[#EBE8DF] dark:border-stone-700 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-[#EAF5EE] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                  2
                </div>
                <div className="text-xs text-stone-800 dark:text-stone-200">
                  <span className="font-bold block text-sm mb-0.5">Click the Install Icon</span>
                  Click the <strong>Install [⊕]</strong> icon or <strong>Computer icon</strong> in the URL bar.
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-white dark:bg-stone-800 rounded-xl border border-[#EBE8DF] dark:border-stone-700 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-[#EAF5EE] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                  3
                </div>
                <div className="text-xs text-stone-800 dark:text-stone-200">
                  <span className="font-bold block text-sm mb-0.5">Open Standalone App</span>
                  Click <strong>Install</strong> to launch BabyBites in its own clean window without browser tabs!
                </div>
              </div>
            </>
          )}
        </div>

        <Button
          type="button"
          onClick={() => onOpenChange(false)}
          className="w-full mt-2 rounded-full bg-[#1E5E3A] hover:bg-[#16482c] text-white font-bold text-sm h-11"
        >
          Got It, Thanks!
        </Button>
      </DialogContent>
    </Dialog>
  );
};

export default SmartInstallBanner;
