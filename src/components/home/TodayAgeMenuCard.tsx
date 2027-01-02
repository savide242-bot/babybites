import React, { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { Calendar, Check, Clock, Sparkles, ArrowRight, Utensils } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { recipes, Recipe } from "@/data/recipes";
import { getRecipesByMealType, generateInitialMealPlan, getWeekStartDate } from "@/utils/mealPlanGenerator";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface TodayAgeMenuCardProps {
  babyName?: string;
  babyAgeMonths: number;
  babyBirthDate?: string;
}

interface TodaySlot {
  mealType: "breakfast" | "lunch" | "snack" | "dinner";
  label: string;
  emoji: string;
  recipe: Recipe;
  prepared: boolean;
  fromSavedPlan: boolean;
}

const MEAL_ORDER: Array<{ key: "breakfast" | "lunch" | "snack" | "dinner"; label: string; emoji: string }> = [
  { key: "breakfast", label: "Breakfast", emoji: "🌅" },
  { key: "lunch", label: "Lunch", emoji: "☀️" },
  { key: "snack", label: "Snack", emoji: "🍎" },
  { key: "dinner", label: "Dinner", emoji: "🌙" },
];

const recipeById = new Map<string, Recipe>(recipes.map((r) => [r.id, r]));

export const TodayAgeMenuCard: React.FC<TodayAgeMenuCardProps> = ({
  babyName,
  babyAgeMonths,
  babyBirthDate,
}) => {
  const [slots, setSlots] = useState<TodaySlot[]>([]);
  const [hasSavedPlan, setHasSavedPlan] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);

  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const todayDayName = dayNames[new Date().getDay()];
  const effectiveAge = babyAgeMonths > 0 ? babyAgeMonths : 6;
  const ageStageLabel =
    effectiveAge <= 8
      ? "6–8 Months (Purees & Soft Mashes)"
      : effectiveAge <= 11
      ? "9–11 Months (Soft Finger Foods)"
      : effectiveAge <= 23
      ? "12–23 Months (Toddler Plates)"
      : "24+ Months (Family Meals)";

  const buildFallbackSlots = useCallback((): TodaySlot[] => {
    const picked = new Set<string>();
    return MEAL_ORDER.map((m) => {
      const candidates = getRecipesByMealType(m.key, effectiveAge, recipes);
      const chosen = candidates.find((r) => !picked.has(r.id)) || candidates[0] || recipes[0];
      if (chosen) picked.add(chosen.id);
      return {
        mealType: m.key,
        label: m.label,
        emoji: m.emoji,
        recipe: chosen,
        prepared: false,
        fromSavedPlan: false,
      };
    });
  }, [effectiveAge]);

  const loadTodaysMenu = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id;
      const weekStart = getWeekStartDate();

      if (userId) {
        const { data: rows } = await supabase
          .from("meal_plans")
          .select("meal_type, recipe_id, prepared")
          .eq("user_id", userId)
          .eq("day_of_week", todayDayName)
          .order("created_at", { ascending: false });

        if (rows && rows.length > 0) {
          const rowByType = new Map<string, any>();
          rows.forEach((row) => {
            if (!rowByType.has(row.meal_type)) {
              rowByType.set(row.meal_type, row);
            }
          });

          const resolvedSlots: TodaySlot[] = [];
          MEAL_ORDER.forEach((m) => {
            const match = rowByType.get(m.key);
            const rec = match ? recipeById.get(match.recipe_id) : undefined;
            if (rec) {
              resolvedSlots.push({
                mealType: m.key,
                label: m.label,
                emoji: m.emoji,
                recipe: rec,
                prepared: Boolean(match.prepared),
                fromSavedPlan: true,
              });
            }
          });

          if (resolvedSlots.length > 0) {
            setHasSavedPlan(true);
            setSlots(resolvedSlots);
            setIsLoading(false);
            return;
          }
        }
      }

      // Check local cached weekly plan fallback
      if (userId) {
        try {
          const raw = localStorage.getItem(`babybites_persisted_personalized_plan_v4_${userId}`);
          if (raw) {
            const parsed = JSON.parse(raw);
            const todayLocal = parsed?.[todayDayName];
            if (todayLocal) {
              const localSlots: TodaySlot[] = [];
              MEAL_ORDER.forEach((m) => {
                const slot = todayLocal[m.key];
                const rec = slot?.recipeId ? recipeById.get(slot.recipeId) : undefined;
                if (rec) {
                  localSlots.push({
                    mealType: m.key,
                    label: m.label,
                    emoji: m.emoji,
                    recipe: rec,
                    prepared: Boolean(slot.prepared),
                    fromSavedPlan: true,
                  });
                }
              });
              if (localSlots.length > 0) {
                setHasSavedPlan(true);
                setSlots(localSlots);
                setIsLoading(false);
                return;
              }
            }
          }
        } catch {}
      }

      setHasSavedPlan(false);
      setSlots(buildFallbackSlots());
    } catch (err) {
      console.warn("TodayAgeMenuCard load notice:", err);
      setHasSavedPlan(false);
      setSlots(buildFallbackSlots());
    } finally {
      setIsLoading(false);
    }
  }, [todayDayName, buildFallbackSlots]);

  useEffect(() => {
    loadTodaysMenu();
  }, [loadTodaysMenu]);

  const handleGenerateWeeklyPlan = async () => {
    setIsGenerating(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      const birthObj = babyBirthDate ? new Date(babyBirthDate) : new Date(Date.now() - effectiveAge * 30.44 * 24 * 60 * 60 * 1000);
      const ok = await generateInitialMealPlan(session.user.id, birthObj, []);
      if (ok) {
        toast.success(`Weekly Meal Plan ready for ${babyName || "your baby"} (${effectiveAge}m)!`);
        await loadTodaysMenu();
      } else {
        toast.error("Could not save meal plan right now.");
      }
    } catch {
      toast.error("Could not generate meal plan.");
    } finally {
      setIsGenerating(false);
    }
  };

  const togglePrepared = async (slot: TodaySlot, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!slot.fromSavedPlan) return;

    const nextPrepared = !slot.prepared;
    setSlots((prev) =>
      prev.map((s) => (s.mealType === slot.mealType ? { ...s, prepared: nextPrepared } : s))
    );

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        await supabase
          .from("meal_plans")
          .update({ prepared: nextPrepared })
          .eq("user_id", session.user.id)
          .eq("day_of_week", todayDayName)
          .eq("meal_type", slot.mealType)
          .eq("recipe_id", slot.recipe.id);
      }
      toast.success(nextPrepared ? `${slot.label} marked prepared!` : `${slot.label} unmarked`);
    } catch {
      // keep optimistic UI cleanly
    }
  };

  return (
    <section className="mb-7 rounded-[28px] bg-white dark:bg-[#161c18] border border-[#E6E2D8] dark:border-stone-800 p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(30,94,58,0.08)]">
      <div className="flex items-start justify-between gap-3 mb-3.5">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EAF5EE] dark:bg-emerald-950/60 text-[#1E5E3A] dark:text-emerald-400 text-[11px] font-bold mb-1.5">
            <Sparkles className="w-3 h-3" />
            <span>{ageStageLabel}</span>
          </div>
          <h2 className="text-lg sm:text-xl font-serif font-bold text-gray-900 dark:text-stone-100 leading-snug">
            {babyName ? `Today's Menu for ${babyName}` : `Today's Recommended Menu`}
          </h2>
          <p className="text-xs text-gray-500 dark:text-stone-400 mt-0.5">
            {hasSavedPlan
              ? `${todayDayName}'s active meal plan tailored for ${effectiveAge} months`
              : `Age-matched ideas for ${effectiveAge} months — save as your 7-day plan in 1 tap`}
          </p>
        </div>

        <Link
          to="/planner"
          className="inline-flex items-center gap-1 text-xs font-bold text-[#1E5E3A] dark:text-emerald-400 hover:underline shrink-0 pt-1"
        >
          <span>Full Week</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-2xl bg-stone-100 dark:bg-stone-800/60 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {slots.map((slot) => (
            <Link
              key={slot.mealType}
              to={`/recipe/${slot.recipe.id}`}
              className={`group flex items-center gap-3 p-2.5 rounded-2xl border transition-all ${
                slot.prepared
                  ? "bg-[#F3FAF6] dark:bg-emerald-950/30 border-[#BCE3CB] dark:border-emerald-800/60"
                  : "bg-[#FAF9F5] dark:bg-stone-900/60 border-[#ECE8DF] dark:border-stone-800 hover:border-[#48B774]/60"
              }`}
            >
              <img
                src={slot.recipe.image}
                alt={slot.recipe.title}
                className="w-12 h-12 rounded-xl object-cover shrink-0 bg-stone-100"
                loading="lazy"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#1E5E3A] dark:text-emerald-400">
                  <span>{slot.emoji}</span>
                  <span>{slot.label}</span>
                </div>
                <p className={`text-xs font-bold text-gray-900 dark:text-stone-100 truncate mt-0.5 ${slot.prepared ? "line-through opacity-75" : ""}`}>
                  {slot.recipe.title}
                </p>
                <div className="flex items-center gap-1 text-[10px] text-gray-500 dark:text-stone-400 mt-0.5">
                  <Clock className="w-3 h-3" />
                  <span>{slot.recipe.prepTime}</span>
                </div>
              </div>
              {slot.fromSavedPlan && (
                <button
                  type="button"
                  onClick={(e) => togglePrepared(slot, e)}
                  title={slot.prepared ? "Mark as not prepared" : "Mark as prepared"}
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    slot.prepared
                      ? "bg-[#1E5E3A] text-white"
                      : "bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-400 hover:text-[#1E5E3A]"
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              )}
            </Link>
          ))}
        </div>
      )}

      {!hasSavedPlan && !isLoading && (
        <div className="mt-3.5 pt-3 border-t border-[#ECE8DF] dark:border-stone-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-stone-300">
            <Utensils className="w-4 h-4 text-[#1E5E3A] shrink-0" />
            <span>Want this turned into your full 7-day plan + shopping list?</span>
          </div>
          <Button
            type="button"
            onClick={handleGenerateWeeklyPlan}
            disabled={isGenerating}
            className="rounded-full bg-[#1E5E3A] hover:bg-[#164a2d] text-white text-xs font-bold px-4 h-9 shrink-0"
          >
            <Calendar className="w-3.5 h-3.5 mr-1.5" />
            {isGenerating ? "Creating Plan..." : `Create ${effectiveAge}m Meal Plan`}
          </Button>
        </div>
      )}
    </section>
  );
};

export default TodayAgeMenuCard;
