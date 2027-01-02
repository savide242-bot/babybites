import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Download,
  Share,
  PlusSquare,
  ExternalLink,
  RotateCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { useAdminRole } from '@/hooks/useAdminRole';
import { toast } from 'sonner';

export const SmartInstallBanner: React.FC = () => {
  const location = useLocation();
  const { isAdmin } = useAdminRole();
  const { installPrompt, isInstalled, installOutcome, promptToInstall } = usePWAInstall();

  const [isStandaloneApp, setIsStandaloneApp] = useState(false);
  const [deviceType, setDeviceType] = useState<'ios' | 'android' | 'desktop'>('desktop');
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [checkingPrompt, setCheckingPrompt] = useState(true);
  const [prompting, setPrompting] = useState(false);
  const [adminBypassed, setAdminBypassed] = useState(false);
  const [iosDismissed, setIosDismissed] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const isIOSDevice = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    const isAndroidDevice = /Android/i.test(ua);
    const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|TikTok|Snapchat/i.test(ua);

    setDeviceType(isIOSDevice ? 'ios' : isAndroidDevice ? 'android' : 'desktop');
    setIsInAppBrowser(inApp);

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://');

    setIsStandaloneApp(standalone);

    try {
      if (sessionStorage.getItem('babybites_admin_browser_bypass') === 'true') {
        setAdminBypassed(true);
      }
      if (sessionStorage.getItem('babybites_ios_browser_continue') === 'true') {
        setIosDismissed(true);
      }
    } catch {}

    // Give Chrome up to 1.4s to fire beforeinstallprompt while Service Worker activates
    const timer = setTimeout(() => setCheckingPrompt(false), 1400);
    return () => clearTimeout(timer);
  }, [isInstalled]);

  // Never block inside the installed PWA or on /admin routes
  const isAdminRoute = location.pathname.startsWith('/admin');
  if (isStandaloneApp || isInstalled || isAdminRoute || (isAdmin && adminBypassed)) {
    return null;
  }

  const handleOneTapInstall = async () => {
    if (prompting) return;
    setPrompting(true);
    try {
      const accepted = await promptToInstall();
      if (accepted) {
        toast.success('BabyBites installed! Opening app experience...');
      }
    } finally {
      setPrompting(false);
    }
  };

  const handleAdminBypass = () => {
    setAdminBypassed(true);
    try {
      sessionStorage.setItem('babybites_admin_browser_bypass', 'true');
    } catch {}
  };

  const handleOpenInChrome = () => {
    const cleanUrl = window.location.href.replace(/^https?:\/\//, '');
    window.location.href = `intent://${cleanUrl}#Intent;scheme=https;package=com.android.chrome;end`;
  };

  // 1. MANDATORY 1-TAP CHROME INSTALL GATE (when Chrome confirms app is not installed yet OR user just dismissed native dialog)
  if (installPrompt || installOutcome === 'dismissed') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Install BabyBites App"
        className="fixed inset-0 z-[100] bg-[#FAF9F5] dark:bg-[#0f1411] flex items-center justify-center p-5"
      >
        <div className="w-full max-w-md rounded-[28px] bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 shadow-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-[#1E5E3A] p-2.5 shadow-md flex items-center justify-center">
            <img
              src="/logo.png"
              alt="BabyBites"
              className="w-11 h-11 object-contain"
            />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF5EE] dark:bg-emerald-950/60 text-[#1E5E3A] dark:text-emerald-300 text-xs font-bold">
              <Smartphone className="w-3.5 h-3.5" />
              App Required
            </span>
            <h2 className="text-2xl font-serif font-bold text-stone-900 dark:text-white">
              Install BabyBites App
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
              {installOutcome === 'dismissed'
                ? 'Tap below to reopen the instant Chrome installer and confirm adding BabyBites to your home screen.'
                : 'Install BabyBites in one tap for faster loading, offline recipes, and real-time meal notifications.'}
            </p>
          </div>

          {installPrompt ? (
            <Button
              type="button"
              size="lg"
              onClick={handleOneTapInstall}
              disabled={prompting}
              className="w-full h-13 rounded-2xl bg-[#1E5E3A] hover:bg-[#16482c] text-white font-bold text-base shadow-lg active:scale-[0.98] transition-all cursor-pointer"
            >
              <Download className="w-5 h-5 mr-2" />
              {prompting ? 'Opening Chrome Installer...' : 'Install BabyBites App'}
            </Button>
          ) : (
            <div className="space-y-3">
              <Button
                type="button"
                size="lg"
                onClick={() => window.location.reload()}
                className="w-full h-12 rounded-2xl bg-[#1E5E3A] hover:bg-[#16482c] text-white font-bold text-sm shadow-md cursor-pointer"
              >
                <RotateCw className="w-4 h-4 mr-2" />
                Reload to Trigger Installer
              </Button>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Or tap Chrome menu <strong>(⋮)</strong> → <strong>Install app</strong>
              </p>
            </div>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={handleAdminBypass}
              className="inline-flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 underline pt-1 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin: Continue in browser for testing
            </button>
          )}
        </div>
      </div>
    );
  }

  // 2. IN-APP WEBVIEW (WhatsApp / Instagram / Facebook): redirect straight to Chrome for 1-tap install
  if (isInAppBrowser && deviceType === 'android') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Open in Chrome to Install BabyBites"
        className="fixed inset-0 z-[100] bg-[#FAF9F5] dark:bg-[#0f1411] flex items-center justify-center p-5"
      >
        <div className="w-full max-w-md rounded-[28px] bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 shadow-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-[#1E5E3A] p-2.5 shadow-md flex items-center justify-center">
            <img src="/logo.png" alt="BabyBites" className="w-11 h-11 object-contain" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-serif font-bold text-stone-900 dark:text-white">
              Open in Chrome to Install
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
              Tap below to open BabyBites in Google Chrome and install the app in one tap.
            </p>
          </div>
          <Button
            type="button"
            size="lg"
            onClick={handleOpenInChrome}
            className="w-full h-13 rounded-2xl bg-[#1E5E3A] hover:bg-[#16482c] text-white font-bold text-base shadow-lg cursor-pointer"
          >
            <ExternalLink className="w-5 h-5 mr-2" />
            Open in Chrome
          </Button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleAdminBypass}
              className="text-xs text-stone-400 underline cursor-pointer"
            >
              Admin: Continue here
            </button>
          )}
        </div>
      </div>
    );
  }

  // 3. iOS SAFARI FALLBACK (Apple WebKit does not support 1-tap beforeinstallprompt)
  if (deviceType === 'ios' && !iosDismissed) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add BabyBites to iPhone Home Screen"
        className="fixed inset-0 z-[100] bg-[#FAF9F5] dark:bg-[#0f1411] flex items-center justify-center p-5"
      >
        <div className="w-full max-w-md rounded-[28px] bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 shadow-2xl p-6 text-center space-y-5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#1E5E3A] p-2 shadow-md flex items-center justify-center">
            <img src="/logo.png" alt="BabyBites" className="w-10 h-10 object-contain" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-serif font-bold text-stone-900 dark:text-white">
              Add BabyBites to Home Screen
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-300">
              Tap Safari&apos;s <Share className="w-4 h-4 inline text-blue-600 mx-0.5" /> <strong>Share</strong> button, then choose <PlusSquare className="w-4 h-4 inline mx-0.5" /> <strong>Add to Home Screen</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIosDismissed(true);
              try {
                sessionStorage.setItem('babybites_ios_browser_continue', 'true');
              } catch {}
            }}
            className="text-xs text-stone-500 hover:text-stone-800 dark:text-stone-400 underline cursor-pointer"
          >
            Continue in Safari
          </button>
        </div>
      </div>
    );
  }

  // 4. While waiting 1.4s for Chrome's beforeinstallprompt or if user already has PWA installed on phone & opened a link in Chrome:
  if (checkingPrompt) {
    return null;
  }

  return (
    <div
      role="alert"
      className="w-full bg-[#1E5E3A] text-white px-3 sm:px-4 py-2 text-xs font-medium flex items-center justify-between gap-2 shadow-sm z-30"
    >
      <span className="truncate">
        Using browser mode — open the installed <strong>BabyBites App</strong> from your home screen for meal alerts.
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white text-[#1E5E3A] font-bold text-[11px] rounded-full shrink-0 cursor-pointer"
      >
        <Download className="w-3 h-3" />
        <span>Install</span>
      </button>
    </div>
  );
};

export default SmartInstallBanner;
