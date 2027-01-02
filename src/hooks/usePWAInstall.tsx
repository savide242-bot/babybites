import { useState, useEffect, useCallback } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const isCurrentlyStandalone = (): boolean => {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as any).standalone === true ||
    document.referrer.includes('android-app://')
  );
};

export const usePWAInstall = () => {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    return (typeof window !== 'undefined' && (window as any).__pwaInstallPrompt) || null;
  });
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isCurrentlyStandalone());
  const [installOutcome, setInstallOutcome] = useState<'idle' | 'accepted' | 'dismissed'>('idle');

  useEffect(() => {
    const checkIfInstalled = () => {
      const standalone = isCurrentlyStandalone();
      setIsInstalled(standalone);
      return standalone;
    };

    checkIfInstalled();

    if ((window as any).__pwaInstallPrompt) {
      setInstallPrompt((window as any).__pwaInstallPrompt);
      setIsInstalled(false);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      (window as any).__pwaInstallPrompt = e;
      setInstallPrompt(e as BeforeInstallPromptEvent);
      setIsInstalled(false);
      setInstallOutcome('idle');
      try {
        localStorage.removeItem('babybites_pwa_installed');
      } catch {}
    };

    const handleCustomPrompt = (e: any) => {
      if (e.detail) {
        setInstallPrompt(e.detail);
        setIsInstalled(false);
        setInstallOutcome('idle');
      }
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setInstallOutcome('accepted');
      (window as any).__pwaInstallPrompt = null;
      try {
        localStorage.setItem('babybites_pwa_installed', 'true');
      } catch (err) {
        console.warn('Could not store install state:', err);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('pwa-prompt-available', handleCustomPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('pwa-prompt-available', handleCustomPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptToInstall = useCallback(async (): Promise<boolean> => {
    const prompt = installPrompt || (window as any).__pwaInstallPrompt;
    if (!prompt) return false;

    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      // Clear consumed BeforeInstallPromptEvent regardless of outcome
      setInstallPrompt(null);
      (window as any).__pwaInstallPrompt = null;

      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        setInstallOutcome('accepted');
        try {
          localStorage.setItem('babybites_pwa_installed', 'true');
        } catch {}
        return true;
      }

      setInstallOutcome('dismissed');
      return false;
    } catch (err) {
      console.warn('PWA install prompt error:', err);
      setInstallPrompt(null);
      (window as any).__pwaInstallPrompt = null;
      return false;
    }
  }, [installPrompt]);

  return { installPrompt, isInstalled, installOutcome, promptToInstall };
};
