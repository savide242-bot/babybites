import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useLanguage } from "@/hooks/useLanguage";
import { Download, Smartphone, Zap, Globe, Share, PlusSquare } from "lucide-react";
import { toast } from "sonner";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const Install = () => {
  const { t } = useLanguage();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    return (typeof window !== 'undefined' && (window as any).__pwaInstallPrompt) || null;
  });
  const [isInstallable, setIsInstallable] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://') ||
      localStorage.getItem('babybites_pwa_installed') === 'true';
    setIsStandalone(standalone);

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      (window as any).__pwaInstallPrompt = e;
      setIsInstallable(true);
    };

    if ((window as any).__pwaInstallPrompt) {
      setDeferredPrompt((window as any).__pwaInstallPrompt);
      setIsInstallable(true);
    }

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === "accepted") {
          toast.success("🎉 BabyBites installed successfully!");
          setDeferredPrompt(null);
          setIsInstallable(false);
          localStorage.setItem('babybites_pwa_installed', 'true');
        }
      } catch (err) {
        console.warn(err);
      }
    } else {
      const el = document.getElementById('manual-instructions');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FAF9F5] via-[#EAF5EE]/20 to-[#FAF9F5] dark:from-[#0f1411] dark:via-stone-900 dark:to-[#0f1411] p-4 sm:p-6 pb-24">
      <div className="max-w-2xl mx-auto space-y-6 pt-4 sm:pt-8">
        {/* Header */}
        <div className="text-center space-y-3">
          <div 
            style={{ width: '64px', height: '64px' }} 
            className="mx-auto rounded-2xl bg-emerald-500 p-2 shadow-md flex items-center justify-center overflow-hidden"
          >
            <img src="/logo.png" alt="BabyBites" style={{ width: '44px', height: '44px', objectFit: 'contain' }} />
          </div>
          <h1 className="text-3xl sm:text-4xl font-serif font-bold text-stone-900 dark:text-stone-50">
            {t('install.title')}
          </h1>
          <p className="text-sm sm:text-base text-stone-600 dark:text-stone-300 max-w-lg mx-auto">
            {t('install.description')}
          </p>

          {isStandalone && (
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-full text-xs font-semibold">
              ✓ App already installed &amp; running in native mode
            </div>
          )}
        </div>

        {/* Action Button */}
        <Button
          onClick={handleInstallClick}
          size="lg"
          className="w-full h-13 text-base sm:text-lg font-bold bg-[#1E5E3A] hover:bg-[#16482c] text-white shadow-lg transition-all active:scale-[0.99] cursor-pointer rounded-2xl"
        >
          <Download className="w-5 h-5 mr-2" />
          {isInstallable ? "Install BabyBites Now" : "Install App / View Guide"}
        </Button>

        {/* Features */}
        <div className="grid gap-3 sm:gap-4">
          <Card className="p-4 sm:p-5 bg-white dark:bg-stone-900 border-[#EBE8DF] dark:border-stone-800 shadow-xs">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 rounded-xl shrink-0">
                <Smartphone className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <h3 className="font-bold text-sm sm:text-base mb-1 text-stone-900 dark:text-stone-100">
                  {t('install.nativeExperience')}
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                  {t('install.nativeExperienceDesc')}
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5 bg-white dark:bg-stone-900 border-[#EBE8DF] dark:border-stone-800 shadow-xs">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 rounded-xl shrink-0">
                <Globe className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <h3 className="font-bold text-sm sm:text-base mb-1 text-stone-900 dark:text-stone-100">
                  {t('install.offlineAccess')}
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                  {t('install.offlineAccessDesc')}
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5 bg-white dark:bg-stone-900 border-[#EBE8DF] dark:border-stone-800 shadow-xs">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 rounded-xl shrink-0">
                <Zap className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <h3 className="font-bold text-sm sm:text-base mb-1 text-stone-900 dark:text-stone-100">
                  {t('install.fastLoading')}
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                  {t('install.fastLoadingDesc')}
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Step-by-step instructions */}
        <Card id="manual-instructions" className="p-5 bg-white dark:bg-stone-900 border-[#EBE8DF] dark:border-stone-800 shadow-xs">
          <h3 className="font-bold text-base mb-3 text-stone-900 dark:text-stone-100">
            Installation Steps by Device
          </h3>
          <div className="space-y-4 text-xs sm:text-sm text-stone-600 dark:text-stone-300">
            <div className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700/60">
              <strong className="text-stone-900 dark:text-stone-100 block text-sm mb-1">
                📱 iPhone &amp; iPad (Safari):
              </strong>
              <p>
                1. Tap the <strong>Share</strong> button <Share className="w-3.5 h-3.5 inline mx-1 text-blue-600" /> at the bottom of Safari.<br/>
                2. Scroll down and tap <strong>Add to Home Screen</strong> <PlusSquare className="w-3.5 h-3.5 inline mx-1" />.<br/>
                3. Tap <strong>Add</strong> in the top right corner. Done!
              </p>
            </div>

            <div className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700/60">
              <strong className="text-stone-900 dark:text-stone-100 block text-sm mb-1">
                🤖 Android (Chrome / Samsung Internet):
              </strong>
              <p>
                1. Tap the three dots <strong>(⋮)</strong> in the top-right corner.<br/>
                2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.<br/>
                3. Confirm by tapping <strong>Install</strong>.
              </p>
            </div>

            <div className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700/60">
              <strong className="text-stone-900 dark:text-stone-100 block text-sm mb-1">
                💻 Computer / Laptop (Chrome / Edge):
              </strong>
              <p>
                1. Look at the right side of the address bar at the top of the browser.<br/>
                2. Click the <strong>Install [⊕]</strong> icon.<br/>
                3. Click <strong>Install</strong>. The app will open in its own clean window!
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default Install;
