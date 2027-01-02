import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAdminRole } from "@/hooks/useAdminRole";

const RELEASE_CONFIG_KEY = "app_release_config";
const LOCAL_RELEASE_CACHE = "babybites_release_config_v1";
const ADMIN_SIMULATE_USER_KEY = "babybites_admin_simulate_user_v1";
const RELEASE_EVENT = "babybites-release-changed";

export interface ReleaseConfig {
  liveForAll: boolean;
  publishedAt?: string | null;
  version?: string;
}

const DEFAULT_CONFIG: ReleaseConfig = {
  liveForAll: false,
  publishedAt: null,
  version: "v2-simplified",
};

function readCachedConfig(): ReleaseConfig {
  try {
    const raw = localStorage.getItem(LOCAL_RELEASE_CACHE);
    if (raw) return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_CONFIG;
}

function readSimulateUserFlag(): boolean {
  try {
    return sessionStorage.getItem(ADMIN_SIMULATE_USER_KEY) === "true";
  } catch {
    return false;
  }
}

export function useFeatureRelease() {
  const { isAdmin, isLoading: isAdminLoading } = useAdminRole();
  const [config, setConfig] = useState<ReleaseConfig>(readCachedConfig);
  const [simulateUserView, setSimulateUserView] = useState<boolean>(readSimulateUserFlag);
  const [isUpdating, setIsUpdating] = useState(false);

  const syncFromCloud = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("recipe_image_overrides")
        .select("image_url")
        .eq("recipe_id", RELEASE_CONFIG_KEY)
        .maybeSingle();

      if (!error && data?.image_url) {
        const parsed = JSON.parse(data.image_url);
        const next: ReleaseConfig = { ...DEFAULT_CONFIG, ...parsed };
        setConfig(next);
        try {
          localStorage.setItem(LOCAL_RELEASE_CACHE, JSON.stringify(next));
        } catch {}
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    syncFromCloud();

    const onLocalChange = (e: any) => {
      if (e.detail?.config) setConfig(e.detail.config);
      if (typeof e.detail?.simulateUserView === "boolean") {
        setSimulateUserView(e.detail.simulateUserView);
      }
    };

    window.addEventListener(RELEASE_EVENT, onLocalChange);

    const channel = supabase
      .channel("app_release_config_sync")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "recipe_image_overrides",
          filter: `recipe_id=eq.${RELEASE_CONFIG_KEY}`,
        },
        () => {
          syncFromCloud();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener(RELEASE_EVENT, onLocalChange);
      supabase.removeChannel(channel);
    };
  }, [syncFromCloud]);

  const setPublishedToAll = useCallback(
    async (liveForAll: boolean) => {
      if (!isAdmin) return false;
      setIsUpdating(true);
      try {
        const next: ReleaseConfig = {
          liveForAll,
          publishedAt: liveForAll ? new Date().toISOString() : null,
          version: "v2-simplified",
        };
        const { error } = await supabase.from("recipe_image_overrides").upsert({
          recipe_id: RELEASE_CONFIG_KEY,
          image_url: JSON.stringify(next),
          updated_at: new Date().toISOString(),
        });
        if (error) throw error;

        setConfig(next);
        try {
          localStorage.setItem(LOCAL_RELEASE_CACHE, JSON.stringify(next));
        } catch {}
        window.dispatchEvent(new CustomEvent(RELEASE_EVENT, { detail: { config: next } }));

        if (liveForAll) {
          // Wake active PWAs in background when publishing globally
          supabase.functions.invoke("notify-update").catch(() => {});
        }
        return true;
      } catch (err) {
        console.error("Failed updating release config:", err);
        return false;
      } finally {
        setIsUpdating(false);
      }
    },
    [isAdmin]
  );

  const toggleSimulateUserView = useCallback((simulate: boolean) => {
    setSimulateUserView(simulate);
    try {
      sessionStorage.setItem(ADMIN_SIMULATE_USER_KEY, simulate ? "true" : "false");
    } catch {}
    window.dispatchEvent(new CustomEvent(RELEASE_EVENT, { detail: { simulateUserView: simulate } }));
  }, []);

  // Admin ALWAYS sees staging updates unless temporarily simulating regular user view
  const isStagingEnabled = isAdmin ? !simulateUserView : Boolean(config.liveForAll);

  return {
    isAdmin,
    isAdminLoading,
    isPublishedToAll: Boolean(config.liveForAll),
    publishedAt: config.publishedAt,
    isStagingEnabled,
    simulateUserView,
    isUpdating,
    publishToAll: () => setPublishedToAll(true),
    revertToAdminOnly: () => setPublishedToAll(false),
    toggleSimulateUserView,
  };
}
