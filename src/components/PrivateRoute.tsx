import { useEffect, useState, useRef } from "react";
import { Navigate, useLocation } from "react-router-dom";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import BannedScreen from "@/components/BannedScreen";
import { isPlaceholderMotherName, MASTER_SUPER_ADMINS, needsOnboarding as checkNeedsOnboarding } from "@/utils/onboardingUtils";

interface PrivateRouteProps {
  children: React.ReactNode;
}

const ONBOARDING_CACHE_KEY_PREFIX = "babybites_onboarded_v2_";

const isCachedOnboarded = (userId: string): boolean => {
  try {
    return localStorage.getItem(`${ONBOARDING_CACHE_KEY_PREFIX}${userId}`) === "true";
  } catch {
    return false;
  }
};

const setCachedOnboarded = (userId: string): void => {
  try {
    localStorage.setItem(`${ONBOARDING_CACHE_KEY_PREFIX}${userId}`, "true");
    localStorage.setItem(`babybites_user_onboarded_${userId}`, "true");
    localStorage.setItem(`babybites_onboarded_${userId}`, "true");
  } catch {
    // Ignore
  }
};

const clearCachedOnboarded = (userId: string): void => {
  try {
    localStorage.removeItem(`${ONBOARDING_CACHE_KEY_PREFIX}${userId}`);
    localStorage.removeItem(`babybites_user_onboarded_${userId}`);
    localStorage.removeItem(`babybites_onboarded_${userId}`);
  } catch {
    // Ignore
  }
};

const ensureUserProfile = async (user: User): Promise<void> => {
  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) return;

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  // Only insert columns that actually exist in the profiles table
  await supabase.from("profiles").upsert(
    {
      id: user.id,
      dietary_preferences: [],
      timezone,
    },
    { onConflict: "id" }
  );
};

const fetchNeedsOnboarding = async (
  userId: string,
  _userMetadata?: Record<string, unknown>,
  email?: string
): Promise<boolean> => {
  // 1. Fast path: Master super admins NEVER need onboarding
  if (email && MASTER_SUPER_ADMINS.includes(email.toLowerCase().trim())) {
    setCachedOnboarded(userId);
    return false;
  }

  // 2. Always verify against real DB profile so placeholders ("Loving Mom") or missing baby details are caught
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("mother_name, baby_name, baby_birth_date, bio, full_name")
    .eq("id", userId)
    .maybeSingle();

  if (error || !profile) {
    clearCachedOnboarded(userId);
    return true;
  }

  // Extract baby info from bio JSON if user uses multi-baby structure
  let bioBabyName: string | null = null;
  let bioBabyBirthDate: string | null = null;
  if (profile.bio) {
    try {
      const parsed = JSON.parse(profile.bio);
      if (Array.isArray(parsed.babies) && parsed.babies.length > 0) {
        bioBabyName = parsed.babies[0]?.name || null;
        bioBabyBirthDate = parsed.babies[0]?.birthDate || null;
      }
    } catch {
      // bio is plain text, ignore
    }
  }

  const effectiveProfile = {
    mother_name: !isPlaceholderMotherName(profile.mother_name)
      ? profile.mother_name
      : (!isPlaceholderMotherName(profile.full_name) ? profile.full_name : null),
    baby_name: profile.baby_name || bioBabyName,
    baby_birth_date: profile.baby_birth_date || bioBabyBirthDate,
  };

  const missingOnboarding = checkNeedsOnboarding(effectiveProfile, email);
  if (!missingOnboarding) {
    setCachedOnboarded(userId);
    return false;
  }

  clearCachedOnboarded(userId);
  return true;
};

const checkBanStatus = async (
  userId: string
): Promise<{ banned: boolean; reason?: string | null }> => {
  const { data: profile } = await supabase
    .from("profiles")
    .select("is_banned, banned_reason")
    .eq("id", userId)
    .maybeSingle();

  if (profile?.is_banned) {
    return { banned: true, reason: profile.banned_reason };
  }
  return { banned: false };
};

const PrivateRoute = ({ children }: PrivateRouteProps) => {
  const location = useLocation();

  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [profileChecking, setProfileChecking] = useState(false);

  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState<string | null>(null);

  // Tracks the user ID whose profile has already been verified in this session
  const checkedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession?.user?.id !== checkedUserIdRef.current) {
        checkedUserIdRef.current = null;
      }
    });

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        setSession(session);
      })
      .finally(() => setAuthReady(true));

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const isOnOnboardingPage = location.pathname === "/onboarding";
    const isOnFirstDayPage = location.pathname === "/first-day";

    if (!authReady) return;
    if (!session?.user) {
      setNeedsOnboarding(false);
      setProfileChecking(false);
      setIsBanned(false);
      checkedUserIdRef.current = null;
      return;
    }

    if (isOnOnboardingPage || isOnFirstDayPage) {
      setNeedsOnboarding(false);
      setProfileChecking(false);
      return;
    }

    const currentUserId = session.user.id;

    // Already verified in this session — skip
    if (checkedUserIdRef.current === currentUserId) {
      return;
    }

    // Fast path via v2 cache only, while still running background DB verification for placeholder profiles
    const alreadyOnboarded = isCachedOnboarded(currentUserId);
    if (alreadyOnboarded) {
      checkedUserIdRef.current = currentUserId;
      setNeedsOnboarding(false);
      setProfileChecking(false);
      // Background ban & real onboarding completeness verification
      checkBanStatus(currentUserId).then((ban) => {
        if (ban.banned) {
          setIsBanned(true);
          setBanReason(ban.reason || null);
          supabase.auth.signOut();
        }
      });
      fetchNeedsOnboarding(
        currentUserId,
        session.user.user_metadata as Record<string, unknown>,
        session.user.email
      ).then((stillNeeds) => {
        if (stillNeeds) {
          setNeedsOnboarding(true);
        }
      });
      return;
    }

    let cancelled = false;
    setProfileChecking(true);

    (async () => {
      // Check ban status first
      const banStatus = await checkBanStatus(currentUserId);
      if (cancelled) return;

      if (banStatus.banned) {
        setIsBanned(true);
        setBanReason(banStatus.reason || null);
        await supabase.auth.signOut();
        setProfileChecking(false);
        return;
      }

      await ensureUserProfile(session.user);
      const needs = await fetchNeedsOnboarding(
        currentUserId,
        session.user.user_metadata as Record<string, unknown>,
        session.user.email
      );
      if (!cancelled) {
        setNeedsOnboarding(needs);
        checkedUserIdRef.current = currentUserId;
      }
    })().finally(() => {
      if (!cancelled) setProfileChecking(false);
    });

    return () => {
      cancelled = true;
    };
  }, [authReady, session?.user?.id, location.pathname]);

  // Show banned screen
  if (isBanned) {
    return <BannedScreen reason={banReason} />;
  }

  // Only show skeleton on cold boot
  if (!authReady || (profileChecking && checkedUserIdRef.current !== session?.user?.id)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F5] dark:bg-[#0f1411]">
        <div className="w-full max-w-md space-y-4 p-6">
          <Skeleton className="h-12 w-full rounded-2xl bg-stone-200/60 dark:bg-stone-800/60" />
          <Skeleton className="h-28 w-full rounded-2xl bg-stone-200/60 dark:bg-stone-800/60" />
          <Skeleton className="h-28 w-full rounded-2xl bg-stone-200/60 dark:bg-stone-800/60" />
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/auth" replace />;
  }

  if (needsOnboarding) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
};

export default PrivateRoute;
