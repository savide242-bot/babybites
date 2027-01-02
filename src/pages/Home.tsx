import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { differenceInMonths } from "date-fns";
import { ChevronDown, ChevronUp, BellRing } from "lucide-react";
import SolidsClubWelcomeBanner from "@/components/home/SolidsClubWelcomeBanner";
import SolidsClubAgeSection from "@/components/home/SolidsClubAgeSection";
import SolidsClubQuickTools from "@/components/home/SolidsClubQuickTools";
import TodayAgeMenuCard from "@/components/home/TodayAgeMenuCard";
import { StreakDisplay } from "@/components/gamification/StreakDisplay";
import { useBabyProfiles } from "@/hooks/useBabyProfiles";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { useFeatureRelease } from "@/hooks/useFeatureRelease";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Link } from "react-router-dom";

// Import authentic 6-8 Months posters
import posterBreakfast68 from "@/assets/categories/breakfast-6-8m.webp";
import posterLunchDinner68 from "@/assets/categories/lunch-dinner-6-8m.webp";
import posterSnacks68 from "@/assets/categories/snacks-6-8m.webp";
import posterDesserts68 from "@/assets/categories/desserts-smoothies-6-8m.webp";

// Import authentic 9-11 Months posters
import posterBreakfast911 from "@/assets/categories/breakfast-9-11m.webp";
import posterLunchDinner911 from "@/assets/categories/lunch-dinner-9-11m.webp";
import posterSnacks911 from "@/assets/categories/snacks-9-11m.webp";
import posterDesserts911 from "@/assets/categories/desserts-smoothies-9-11m.webp";

// Import authentic 12-23 Months posters
import posterBreakfast1223 from "@/assets/categories/breakfast-12-23m.webp";
import posterLunchDinner1223 from "@/assets/categories/lunch-dinner-12-23m.webp";
import posterSnacks1223 from "@/assets/categories/snacks-12-23m.webp";
import posterDesserts1223 from "@/assets/categories/desserts-smoothies-12-23m.webp";

// Import authentic 24+ Months posters
import posterBreakfast24 from "@/assets/categories/breakfast-24m.webp";
import posterLunchDinner24 from "@/assets/categories/lunch-dinner-24m.webp";
import posterSnacks24 from "@/assets/categories/snacks-24m.webp";
import posterDesserts24 from "@/assets/categories/desserts-smoothies-24m.webp";

export const Home = () => {
  const { activeBaby } = useBabyProfiles();
  const { isSupported, isSubscribed, subscribe, isLoading: isSubscribing } = usePushNotifications();
  const { isStagingEnabled } = useFeatureRelease();
  const [motherName, setMotherName] = useState<string>("");
  const [babyName, setBabyName] = useState<string>("");
  const [babyBirthDate, setBabyBirthDate] = useState<string>("");
  const [babyAgeMonths, setBabyAgeMonths] = useState<number>(6);
  const [showOtherAges, setShowOtherAges] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const isIOS = typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true);

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
          setIsLoading(false);
          return;
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("mother_name, baby_name, baby_birth_date")
          .eq("id", session.user.id)
          .maybeSingle();

        if (profile) {
          setMotherName(profile.mother_name || "");
          setBabyName(profile.baby_name || "");
          if (profile.baby_birth_date) {
            setBabyBirthDate(profile.baby_birth_date);
            const age = differenceInMonths(new Date(), new Date(profile.baby_birth_date));
            setBabyAgeMonths(Math.max(0, age));
          }
        }
      } catch (err) {
        console.error("Error loading user profile:", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserData();
  }, []);

  const effectiveBabyName = activeBaby?.name || babyName;
  const effectiveBabyAge = activeBaby ? activeBaby.ageInMonths : babyAgeMonths;
  const effectiveBirthDate = activeBaby?.birthDate || babyBirthDate;

  const handleEnablePushBanner = async () => {
    const ok = await subscribe();
    if (ok) {
      toast.success("Notifications enabled! You'll get meal reminders and community updates.");
    } else {
      toast.error("Please allow notifications in your browser settings.");
    }
  };

  // Section 1: 6-8 Months (Official Posters)
  const age6to8Cards = [
    {
      title: "Breakfast",
      subtitle: "little morning moments",
      ageTag: "6-8 Months",
      image: posterBreakfast68,
      link: "/recipes?age=6-8&category=Breakfast",
      isPosterCard: true,
    },
    {
      title: "Lunch",
      subtitle: "nourishing midday moments",
      ageTag: "6-8 Months",
      image: posterLunchDinner68,
      link: "/recipes?age=6-8&category=Lunch",
      isPosterCard: true,
    },
    {
      title: "Dinner",
      subtitle: "cozy evening purees & stews",
      ageTag: "6-8 Months",
      image: posterLunchDinner68,
      link: "/recipes?age=6-8&category=Dinner",
      isPosterCard: true,
    },
    {
      title: "Snacks",
      subtitle: "tiny bites, happy days",
      ageTag: "6-8 Months",
      image: posterSnacks68,
      link: "/recipes?age=6-8&category=Snack",
      isPosterCard: true,
    },
    {
      title: "Desserts-Smoothies",
      subtitle: "sweet, soft and wholesome",
      ageTag: "6-8 Months",
      image: posterDesserts68,
      link: "/recipes?age=6-8&category=Dessert",
      isPosterCard: true,
    },
  ];

  // Section 2: 9-11 Months (Official Posters)
  const age9to11Cards = [
    {
      title: "Breakfast",
      subtitle: "little morning moments",
      ageTag: "9-11 Months",
      image: posterBreakfast911,
      link: "/recipes?age=9-11&category=Breakfast",
      isPosterCard: true,
    },
    {
      title: "Lunch-Dinner",
      subtitle: "nourishing little moments",
      ageTag: "9-11 Months",
      image: posterLunchDinner911,
      link: "/recipes?age=9-11&category=Lunch%20%26%20Dinner",
      isPosterCard: true,
    },
    {
      title: "Snacks",
      subtitle: "tiny bites, happy days",
      ageTag: "9-11 Months",
      image: posterSnacks911,
      link: "/recipes?age=9-11&category=Snack",
      isPosterCard: true,
    },
    {
      title: "Desserts-Smoothies",
      subtitle: "sweet, soft and wholesome",
      ageTag: "9-11 Months",
      image: posterDesserts911,
      link: "/recipes?age=9-11&category=Dessert",
      isPosterCard: true,
    },
  ];

  // Section 3: 12-23 Months (Official Posters)
  const age12to23Cards = [
    {
      title: "Breakfast",
      subtitle: "little morning moments",
      ageTag: "12-23 Months",
      image: posterBreakfast1223,
      link: "/recipes?age=12-23&category=Breakfast",
      isPosterCard: true,
    },
    {
      title: "Lunch-Dinner",
      subtitle: "nourishing little moments",
      ageTag: "12-23 Months",
      image: posterLunchDinner1223,
      link: "/recipes?age=12-23&category=Lunch%20%26%20Dinner",
      isPosterCard: true,
    },
    {
      title: "Snacks",
      subtitle: "tiny bites, happy days",
      ageTag: "12-23 Months",
      image: posterSnacks1223,
      link: "/recipes?age=12-23&category=Snack",
      isPosterCard: true,
    },
    {
      title: "Desserts-Smoothies",
      subtitle: "sweet, soft and wholesome",
      ageTag: "12-23 Months",
      image: posterDesserts1223,
      link: "/recipes?age=12-23&category=Dessert",
      isPosterCard: true,
    },
  ];

  // Section 4: 24+ Months (Official Posters)
  const age24PlusCards = [
    {
      title: "Breakfast",
      subtitle: "little morning moments",
      ageTag: "24+ Months",
      image: posterBreakfast24,
      link: "/recipes?age=24%2B&category=Breakfast",
      isPosterCard: true,
    },
    {
      title: "Lunch-Dinner",
      subtitle: "nourishing little moments",
      ageTag: "24+ Months",
      image: posterLunchDinner24,
      link: "/recipes?age=24%2B&category=Lunch%20%26%20Dinner",
      isPosterCard: true,
    },
    {
      title: "Snacks",
      subtitle: "tiny bites, happy days",
      ageTag: "24+ Months",
      image: posterSnacks24,
      link: "/recipes?age=24%2B&category=Snack",
      isPosterCard: true,
    },
    {
      title: "Desserts-Smoothies",
      subtitle: "sweet, soft and wholesome",
      ageTag: "24+ Months",
      image: posterDesserts24,
      link: "/recipes?age=24%2B&category=Dessert",
      isPosterCard: true,
    },
  ];

  const ageSections = [
    { key: "6-8", title: "6–8 Months", cards: age6to8Cards },
    { key: "9-11", title: "9–11 Months", cards: age9to11Cards },
    { key: "12-23", title: "12–23 Months", cards: age12to23Cards },
    { key: "24+", title: "24+ Months", cards: age24PlusCards },
  ];

  const primaryAgeKey =
    effectiveBabyAge <= 8
      ? "6-8"
      : effectiveBabyAge <= 11
      ? "9-11"
      : effectiveBabyAge <= 23
      ? "12-23"
      : "24+";

  const primaryAgeSection = ageSections.find((s) => s.key === primaryAgeKey) || ageSections[0];
  const otherAgeSections = ageSections.filter((s) => s.key !== primaryAgeKey);

  if (!isStagingEnabled) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] pb-24 pt-4 px-3 sm:px-4 max-w-2xl mx-auto w-full overflow-x-hidden">
        <SolidsClubWelcomeBanner
          motherName={motherName}
          babyName={babyName}
          babyAgeMonths={babyAgeMonths}
        />
        <div className="mt-4 mb-3">
          <StreakDisplay variant="home-banner" />
        </div>
        <SolidsClubQuickTools />
        <SolidsClubAgeSection title="6–8 Months" cards={age6to8Cards} />
        <SolidsClubAgeSection title="9–11 Months" cards={age9to11Cards} />
        <SolidsClubAgeSection title="12–23 Months" cards={age12to23Cards} />
        <SolidsClubAgeSection title="24+ Months" cards={age24PlusCards} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F5] pb-24 pt-4 px-3 sm:px-4 max-w-2xl mx-auto w-full overflow-x-hidden">
      {/* 1. Welcome Header */}
      <SolidsClubWelcomeBanner
        motherName={motherName}
        babyName={effectiveBabyName}
        babyAgeMonths={effectiveBabyAge}
      />

      {/* Quick Push Notification Activation Strip when not yet subscribed */}
      {!isSubscribed && (isSupported || (isIOS && !isStandalone)) && (
        <div className="mb-4 rounded-2xl bg-[#EEF7F1] dark:bg-emerald-950/40 border border-[#C8E4D2] dark:border-emerald-800/60 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#1E5E3A] text-white flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-900 dark:text-stone-100 truncate">
                Turn on Meal & Community Alerts
              </p>
              <p className="text-[11px] text-gray-600 dark:text-stone-400 truncate">
                {isIOS && !isStandalone
                  ? "Add BabyBites to Home Screen for iPhone notifications"
                  : "Never miss meal reminders, @mentions, or replies"}
              </p>
            </div>
          </div>
          {isIOS && !isStandalone ? (
            <Link to="/ios-push-setup">
              <Button size="sm" className="rounded-full bg-[#1E5E3A] hover:bg-[#164a2d] text-white text-xs h-8 px-3 shrink-0">
                Setup iOS
              </Button>
            </Link>
          ) : (
            <Button
              size="sm"
              onClick={handleEnablePushBanner}
              disabled={isSubscribing}
              className="rounded-full bg-[#1E5E3A] hover:bg-[#164a2d] text-white text-xs h-8 px-3.5 shrink-0"
            >
              {isSubscribing ? "..." : "Enable"}
            </Button>
          )}
        </div>
      )}

      {/* 2. Today's Age-Matched Menu & 1-Tap Meal Plan */}
      <TodayAgeMenuCard
        babyName={effectiveBabyName}
        babyAgeMonths={effectiveBabyAge}
        babyBirthDate={effectiveBirthDate}
      />

      {/* 3. Streak Banner */}
      <div className="mt-2 mb-5">
        <StreakDisplay variant="home-banner" />
      </div>

      {/* 4. Recommended Age Section FIRST */}
      <SolidsClubAgeSection
        title={primaryAgeSection.title}
        badge={effectiveBabyName ? `Recommended for ${effectiveBabyName} (${effectiveBabyAge}m)` : `Recommended (${effectiveBabyAge}m)`}
        cards={primaryAgeSection.cards}
      />

      {/* 5. Parent Everyday Tools */}
      <SolidsClubQuickTools />

      {/* 6. Other Age Stages Collapsible (Keeps Home Simple & Clean) */}
      <div className="mb-8">
        <button
          type="button"
          onClick={() => setShowOtherAges((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white dark:bg-[#161c18] border border-[#EBE8DF] dark:border-stone-800 text-sm font-bold text-forest dark:text-emerald-400 hover:bg-[#F5FAF7] transition-colors"
        >
          <span>Explore Other Age Stages ({otherAgeSections.map((s) => s.title).join(" • ")})</span>
          {showOtherAges ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
        </button>

        {showOtherAges && (
          <div className="mt-5 space-y-2">
            {otherAgeSections.map((section) => (
              <SolidsClubAgeSection
                key={section.key}
                title={section.title}
                cards={section.cards}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Home;
