import { useState, useEffect, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  ShoppingCart, ChefHat, Sparkles, RefreshCw,
  Calendar, TrendingUp, Utensils, Wand2, Hand, Check, PencilLine,
  AlertTriangle, Baby
} from "lucide-react";
import { recipes as staticRecipes, Recipe } from "@/data/recipes";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { DayCard } from "@/components/meal-planner/DayCard";
import { RecipePickerModal } from "@/components/meal-planner/RecipePickerModal";
import { NutritionBalanceWidget } from "@/components/meal-planner/NutritionBalanceWidget";
import { WeekTemplatesModal, WeekTemplate } from "@/components/meal-planner/WeekTemplatesModal";
import { WeekCompletionModal } from "@/components/meal-planner/WeekCompletionModal";
import { MealPlanSkeleton } from "@/components/skeletons/MealPlanSkeleton";
import PlanGeneratingOverlay from "@/components/meal-planner/PlanGeneratingOverlay";
import { 
  daysOfWeek, 
  mealTypes, 
  MealSlot, 
  MealPlan, 
  generateAutoPlan, 
  getWeekStartDate 
} from "@/utils/mealPlanGenerator";
import { useBabyProfiles } from "@/hooks/useBabyProfiles";
import { useAppRecipes } from "@/hooks/useAppRecipes";
import { BabySwitcher } from "@/components/baby/BabySwitcher";
import confetti from "canvas-confetti";
import { AtmosphericBackground } from "@/components/layout/AtmosphericBackground";


// ============================================================================
// BULLETPROOF MEAL PLAN PERSISTENCE (LocalStorage + Cloud Sync)
// ============================================================================
const STORAGE_KEY_PERSONALIZED = "babybites_persisted_personalized_plan_v4";
const STORAGE_KEY_CUSTOM = "babybites_persisted_custom_plan_v4";

const getMealPlanStorageKey = (type: "personalized" | "custom", uid?: string | null) => {
  const base = type === "personalized" ? STORAGE_KEY_PERSONALIZED : STORAGE_KEY_CUSTOM;
  if (!uid) return base;
  return `${base}_${uid}`;
};

const loadCachedPlan = (type: "personalized" | "custom", uid?: string | null, babyId?: string | null): MealPlan | null => {
  try {
    const base = type === "personalized" ? STORAGE_KEY_PERSONALIZED : STORAGE_KEY_CUSTOM;
    const candidateKeys = [
      getMealPlanStorageKey(type, uid),
      uid && babyId ? `${base}_${uid}_${babyId}` : null,
      uid ? `${base}_${uid}_default` : null,
      base,
    ].filter(Boolean) as string[];

    for (const key of candidateKeys) {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
          return parsed;
        }
      }
    }
  } catch (e) {
    console.warn("Failed to load cached plan from localStorage:", e);
  }
  return null;
};

const persistPlanLocal = (type: "personalized" | "custom", plan: MealPlan, uid?: string | null, _babyId?: string | null) => {
  try {
    const key = getMealPlanStorageKey(type, uid);
    if (plan && Object.keys(plan).length > 0) {
      localStorage.setItem(key, JSON.stringify(plan));
    } else {
      localStorage.removeItem(key);
    }
  } catch (e) {
    console.warn("Failed to persist plan to localStorage:", e);
  }
};

const buildPlanFromRows = (rows: any[]): MealPlan => {
  const result: MealPlan = {};
  rows.forEach((item: any) => {
    if (!result[item.day_of_week]) {
      result[item.day_of_week] = {};
    }
    result[item.day_of_week][item.meal_type] = {
      recipeId: item.recipe_id,
      prepared: item.prepared || false,
      dbId: item.id,
    };
  });
  return result;
};

const MealPlanner = () => {
  // Baby profile context for multi-child support
  const { activeBaby, activeBabyAgeMonths, activeBabyAgeCategory } = useBabyProfiles();
  const { recipes: appRecipes } = useAppRecipes();
  const allRecipes = useMemo(() => {
    return appRecipes && appRecipes.length > 0 ? appRecipes : staticRecipes;
  }, [appRecipes]);
  const recipes = allRecipes;

  // ========== COMPLETELY SEPARATE STATES ==========
  const [personalizedPlan, setPersonalizedPlan] = useState<MealPlan>({});
  const [customPlan, setCustomPlan] = useState<MealPlan>({});
  
  const [userId, setUserId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerContext, setPickerContext] = useState<{ day: string; mealType: string } | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [copySource, setCopySource] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("auto");
  const [babyAgeMonths, setBabyAgeMonths] = useState<number>(0);
  const [dietaryPrefs, setDietaryPrefs] = useState<string[]>([]);
  const [showWeekCompletionModal, setShowWeekCompletionModal] = useState(false);
  const [currentWeekStart, setCurrentWeekStart] = useState<string>(getWeekStartDate());
  const [hasShownCompletionModal, setHasShownCompletionModal] = useState(false);
  const [recentlyUsedRecipes, setRecentlyUsedRecipes] = useState<string[]>([]);
  const [personalizedPlanAccepted, setPersonalizedPlanAccepted] = useState(false);
  const [hasPersonalizedPlan, setHasPersonalizedPlan] = useState(false);
  const [hasCustomPlan, setHasCustomPlan] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const navigate = useNavigate();

  // Synchronize baby age from active baby profile
  useEffect(() => {
    if (activeBaby) {
      setBabyAgeMonths(activeBabyAgeMonths > 0 ? activeBabyAgeMonths : 6);
    }
  }, [activeBaby, activeBabyAgeMonths]);

  const isTooYoungForSolids = (activeBabyAgeMonths || babyAgeMonths) < 6;

  useEffect(() => { checkUser(); }, []);

  const checkUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setUserId(user.id);
      await loadUserProfile(user.id);
      await loadMealPlans(user.id);
    }
    setIsLoading(false);
  };

  const loadUserProfile = async (uid: string) => {
    const { data: profile } = await supabase
      .from('profiles')
      .select('baby_birth_date, dietary_preferences')
      .eq('id', uid)
      .maybeSingle();
    
    if (profile?.baby_birth_date) {
      const birthDate = new Date(profile.baby_birth_date);
      const now = new Date();
      const ageMonths = Math.floor((now.getTime() - birthDate.getTime()) / (30.44 * 24 * 60 * 60 * 1000));
      setBabyAgeMonths(Math.max(0, Math.min(24, ageMonths)));
    } else {
      setBabyAgeMonths(6);
    }
    
    if (profile?.dietary_preferences) {
      setDietaryPrefs(profile.dietary_preferences);
    }
  };

  // ========== LOAD PLANS SEPARATELY WITH PERMANENT CLOUD & LOCAL RESTORE ==========
  const syncPlanToCloud = async (
    uid: string,
    weekStart: string,
    plan: MealPlan,
    planType: "personalized" | "custom"
  ): Promise<MealPlan | null> => {
    try {
      const inserts: any[] = [];
      Object.entries(plan).forEach(([day, meals]) => {
        Object.entries(meals).forEach(([mealType, slot]) => {
          if (slot.recipeId) {
            inserts.push({
              user_id: uid,
              day_of_week: day,
              meal_type: mealType,
              recipe_id: slot.recipeId,
              prepared: slot.prepared || false,
              week_start_date: weekStart,
              plan_type: planType,
            });
          }
        });
      });

      if (inserts.length === 0) return null;

      await supabase
        .from('meal_plans')
        .delete()
        .eq('user_id', uid)
        .eq('week_start_date', weekStart)
        .eq('plan_type', planType);

      const { data, error } = await supabase
        .from('meal_plans')
        .upsert(inserts, { onConflict: 'user_id,week_start_date,day_of_week,meal_type,plan_type' })
        .select();

      if (error) {
        console.warn(`Cloud sync failed for ${planType} plan:`, error);
        return null;
      }

      if (data && data.length > 0) {
        return buildPlanFromRows(data);
      }
      return plan;
    } catch (e) {
      console.warn(`Cloud sync exception for ${planType}:`, e);
      return null;
    }
  };

  const loadMealPlans = async (uid: string) => {
    const weekStart = getWeekStartDate();
    setCurrentWeekStart(weekStart);

    // 1. Instantly restore from localStorage (0ms loading delay)
    const cachedPerso = loadCachedPlan("personalized", uid, activeBaby?.id);
    const cachedCust = loadCachedPlan("custom", uid, activeBaby?.id);

    if (cachedPerso && Object.keys(cachedPerso).length > 0) {
      setPersonalizedPlan(cachedPerso);
      setHasPersonalizedPlan(true);
      setPersonalizedPlanAccepted(true);
      setActiveTab("auto");
    }

    if (cachedCust && Object.keys(cachedCust).length > 0) {
      setCustomPlan(cachedCust);
      setHasCustomPlan(true);
    }

    // 2. Sync with Supabase Cloud (fetch most recent saved week per plan_type so plans NEVER disappear when a new week starts!)
    try {
      const { data, error } = await supabase
        .from('meal_plans')
        .select('*')
        .eq('user_id', uid)
        .order('week_start_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) {
        console.warn('Error loading meal plans from cloud:', error);
        return;
      }

      const allRows = data || [];
      const persoRowsAll = allRows.filter((item: any) => (item.plan_type || 'custom') === 'personalized');
      const customRowsAll = allRows.filter((item: any) => (item.plan_type || 'custom') === 'custom');

      // Resolve latest week for Personalized Plan (current week first, otherwise carry forward latest saved week)
      let persoPlan: MealPlan = {};
      if (persoRowsAll.length > 0) {
        const currentPersoRows = persoRowsAll.filter((r: any) => r.week_start_date === weekStart);
        if (currentPersoRows.length > 0) {
          persoPlan = buildPlanFromRows(currentPersoRows);
        } else {
          const latestWeek = persoRowsAll[0].week_start_date;
          const carriedRows = persoRowsAll.filter((r: any) => r.week_start_date === latestWeek);
          const carriedPlan = buildPlanFromRows(carriedRows);
          const synced = await syncPlanToCloud(uid, weekStart, carriedPlan, 'personalized');
          persoPlan = synced || carriedPlan;
        }
      } else if (cachedPerso && Object.keys(cachedPerso).length > 0) {
        const synced = await syncPlanToCloud(uid, weekStart, cachedPerso, 'personalized');
        persoPlan = synced || cachedPerso;
      }

      // Resolve latest week for Custom Plan (current week first, otherwise carry forward latest saved week)
      let custPlan: MealPlan = {};
      if (customRowsAll.length > 0) {
        const currentCustomRows = customRowsAll.filter((r: any) => r.week_start_date === weekStart);
        if (currentCustomRows.length > 0) {
          custPlan = buildPlanFromRows(currentCustomRows);
        } else {
          const latestWeek = customRowsAll[0].week_start_date;
          const carriedRows = customRowsAll.filter((r: any) => r.week_start_date === latestWeek);
          const carriedPlan = buildPlanFromRows(carriedRows);
          const synced = await syncPlanToCloud(uid, weekStart, carriedPlan, 'custom');
          custPlan = synced || carriedPlan;
        }
      } else if (cachedCust && Object.keys(cachedCust).length > 0) {
        const synced = await syncPlanToCloud(uid, weekStart, cachedCust, 'custom');
        custPlan = synced || cachedCust;
      }

      if (Object.keys(persoPlan).length > 0) {
        setPersonalizedPlan(persoPlan);
        setHasPersonalizedPlan(true);
        setPersonalizedPlanAccepted(true);
        persistPlanLocal("personalized", persoPlan, uid, activeBaby?.id);
      }

      if (Object.keys(custPlan).length > 0) {
        setCustomPlan(custPlan);
        setHasCustomPlan(true);
        persistPlanLocal("custom", custPlan, uid, activeBaby?.id);
      }

      if (Object.keys(persoPlan).length > 0 || Object.keys(custPlan).length > 0) {
        setActiveTab(Object.keys(persoPlan).length > 0 ? "auto" : "manual");
      }
    } catch (err) {
      console.warn("Exception in loadMealPlans:", err);
    }
  };

  const checkWeekCompletion = useCallback(() => {
    const totalMeals = Object.values(customPlan).reduce((acc, dayMeals) => acc + Object.keys(dayMeals).length, 0);
    const preparedMeals = Object.values(customPlan).reduce((acc, dayMeals) => acc + Object.values(dayMeals).filter(slot => slot.prepared).length, 0);
    const isComplete = totalMeals >= 7 && preparedMeals === totalMeals;
    if (isComplete && !hasShownCompletionModal && activeTab === "manual") {
      setShowWeekCompletionModal(true);
      setHasShownCompletionModal(true);
    }
  }, [customPlan, hasShownCompletionModal, activeTab]);

  useEffect(() => {
    if (Object.keys(customPlan).length > 0) checkWeekCompletion();
  }, [customPlan, checkWeekCompletion]);

  // ========== PERSONALIZED PLAN ACTIONS ==========
  const handleGeneratePersonalizedPlan = () => {
    setIsGenerating(true);
  };

  
  const autoSavePlanToCloud = async (uid: string, weekStart: string, plan: MealPlan) => {
    const saved = await syncPlanToCloud(uid, weekStart, plan, 'personalized');
    if (saved) {
      setPersonalizedPlan(saved);
      persistPlanLocal("personalized", saved, uid, activeBaby?.id);
    }
  };

  const onGenerationComplete = useCallback(() => {
    try {
      const newSeed = Date.now();
      const effectiveAge = activeBabyAgeMonths > 0 ? activeBabyAgeMonths : (babyAgeMonths || 6);
      const generated = generateAutoPlan(effectiveAge, dietaryPrefs, recentlyUsedRecipes, newSeed, allRecipes);
      
      // Update state
      setPersonalizedPlan(generated);
      setHasPersonalizedPlan(true);
      setPersonalizedPlanAccepted(true); // Automatically accepted and active!
      setActiveTab("auto");
      setIsGenerating(false);

      // PERSIST IMMEDIATELY TO LOCALSTORAGE
      persistPlanLocal("personalized", generated, userId, activeBaby?.id);

      // Auto-save in background to Supabase if logged in
      if (userId) {
        autoSavePlanToCloud(userId, currentWeekStart, generated);
        updateShoppingListFromPlan(generated);
      }

      try {
        confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
      } catch {
        // Safe fallback
      }
      toast.success(`🎉 Weekly plan generated and saved for ${activeBaby?.name || "your baby"}!`, {
        description: `Meals tailored for ${effectiveAge} months (${activeBabyAgeCategory}).`,
      });
    } catch (err: any) {
      console.error("Error in onGenerationComplete:", err);
      setIsGenerating(false);
      toast.error(`Error generating plan: ${err.message || "Please try again"}`);
    }
  }, [activeBabyAgeMonths, babyAgeMonths, dietaryPrefs, recentlyUsedRecipes, allRecipes, activeBaby, activeBabyAgeCategory, userId, currentWeekStart]);

  
  const togglePersonalizedPrepared = async (day: string, mealType: string) => {
    const slot = personalizedPlan[day]?.[mealType];
    if (!slot) return;
    const newPrepared = !slot.prepared;

    const updatedPlan: MealPlan = {
      ...personalizedPlan,
      [day]: {
        ...personalizedPlan[day],
        [mealType]: {
          ...slot,
          prepared: newPrepared,
        },
      },
    };

    setPersonalizedPlan(updatedPlan);
    persistPlanLocal("personalized", updatedPlan, userId, activeBaby?.id);

    if (slot.dbId) {
      try {
        await supabase.from('meal_plans').update({ prepared: newPrepared }).eq('id', slot.dbId);
      } catch (e) {
        console.warn("Cloud prepared toggle failed:", e);
      }
    } else if (userId) {
      autoSavePlanToCloud(userId, currentWeekStart, updatedPlan);
    }

    toast.success(newPrepared ? "Meal marked as prepared! 👶🥣" : "Meal marked as not prepared");
  };

  const regeneratePersonalizedPlan = () => {
    setIsGenerating(true);
  };

  const acceptPersonalizedPlan = async () => {
    if (!userId || isSaving) return;
    setIsSaving(true);
    try {
      // First delete old personalized plans for this week
      await supabase
        .from('meal_plans')
        .delete()
        .eq('user_id', userId)
        .eq('week_start_date', currentWeekStart)
        .eq('plan_type', 'personalized');

      // Save personalized plan with plan_type = 'personalized'
      const inserts: any[] = [];
      Object.entries(personalizedPlan).forEach(([day, meals]) => {
        Object.entries(meals).forEach(([mealType, slot]) => {
          if (slot.recipeId) {
            inserts.push({
              user_id: userId,
              day_of_week: day,
              meal_type: mealType,
              recipe_id: slot.recipeId,
              prepared: false,
              week_start_date: currentWeekStart,
              plan_type: 'personalized',
            });
          }
        });
      });

      const { data, error } = await supabase
        .from('meal_plans')
        .insert(inserts)
        .select();

      if (error) {
        console.error('Failed to accept plan:', error);
        toast.error(`Failed to save plan: ${error.message}`);
        return;
      }

      // Update local state with db IDs
      const savedPlan: MealPlan = {};
      data?.forEach(item => {
        if (!savedPlan[item.day_of_week]) savedPlan[item.day_of_week] = {};
        savedPlan[item.day_of_week][item.meal_type] = {
          recipeId: item.recipe_id,
          prepared: item.prepared || false,
          dbId: item.id,
        };
      });

      setPersonalizedPlan(savedPlan);
      setPersonalizedPlanAccepted(true);
      setHasPersonalizedPlan(true);
      persistPlanLocal("personalized", savedPlan, userId, activeBaby?.id);
      
      // Update shopping list from personalized plan ONLY
      await updateShoppingListFromPlan(savedPlan);
      
      confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } });
      toast.success("🎉 Plan saved! Your shopping list is ready.");
    } finally {
      setIsSaving(false);
    }
  };

  // ========== CUSTOM PLAN ACTIONS ==========
  const addMealToCustomPlan = async (day: string, mealType: string, recipeId: string) => {
    if (!userId || isSaving) return;
    setIsSaving(true);
    try {
      const { data, error } = await supabase
        .from('meal_plans')
        .upsert({
          user_id: userId,
          day_of_week: day,
          meal_type: mealType,
          recipe_id: recipeId,
          prepared: false,
          week_start_date: currentWeekStart,
          plan_type: 'custom',
        }, { 
          onConflict: 'user_id,week_start_date,day_of_week,meal_type,plan_type' 
        })
        .select()
        .single();

      if (error) {
        console.error('Failed to add meal:', error);
        toast.error(`Failed to add meal: ${error.message}`);
        return;
      }

      setCustomPlan((prev) => {
        const updated = {
          ...prev,
          [day]: {
            ...prev[day],
            [mealType]: { recipeId, prepared: false, dbId: data.id },
          },
        };
        persistPlanLocal("custom", updated, userId, activeBaby?.id);
        return updated;
      });
      
      setHasCustomPlan(true);
      const recipe = recipes.find(r => String(r.id) === String(recipeId));
      toast.success(`✅ ${recipe?.title || 'Recipe'} saved to ${day}!`);
    } finally {
      setIsSaving(false);
    }
  };

  const removeMealFromCustomPlan = async (day: string, mealType: string) => {
    const slot = customPlan[day]?.[mealType];
    if (!slot?.dbId) return;

    await supabase.from('meal_plans').delete().eq('id', slot.dbId);

    setCustomPlan((prev) => {
      const newPlan = { ...prev };
      if (newPlan[day]) {
        delete newPlan[day][mealType];
        if (Object.keys(newPlan[day]).length === 0) delete newPlan[day];
      }
      persistPlanLocal("custom", newPlan, userId, activeBaby?.id);
      return newPlan;
    });

    toast.info("Meal removed");
  };

  const toggleCustomPrepared = async (day: string, mealType: string) => {
    const slot = customPlan[day]?.[mealType];
    if (!slot?.dbId) return;

    const newPrepared = !slot.prepared;
    await supabase.from('meal_plans').update({ prepared: newPrepared }).eq('id', slot.dbId);

    setCustomPlan((prev) => {
      const updated = {
        ...prev,
        [day]: {
          ...prev[day],
          [mealType]: { ...slot, prepared: newPrepared },
        },
      };
      persistPlanLocal("custom", updated, userId, activeBaby?.id);
      return updated;
    });
  };

  const clearCustomDay = async (day: string) => {
    const dayMeals = customPlan[day];
    if (!dayMeals) return;

    const dbIds = Object.values(dayMeals).map(s => s.dbId).filter(Boolean);
    if (dbIds.length > 0) {
      await supabase.from('meal_plans').delete().in('id', dbIds);
    }

    setCustomPlan(prev => {
      const newPlan = { ...prev };
      delete newPlan[day];
      persistPlanLocal("custom", newPlan, userId, activeBaby?.id);
      return newPlan;
    });

    toast.info(`Cleared all meals for ${day}`);
  };

  const copyDay = (day: string) => {
    setCopySource(day);
    toast.info(`Now click another day to paste ${day}'s meals`);
  };

  const pasteDay = async (targetDay: string) => {
    if (!copySource || !customPlan[copySource]) {
      setCopySource(null);
      return;
    }
    const sourceMeals = customPlan[copySource];
    await clearCustomDay(targetDay);
    for (const [mealType, slot] of Object.entries(sourceMeals)) {
      await addMealToCustomPlan(targetDay, mealType, slot.recipeId);
    }
    setCopySource(null);
    toast.success(`Copied ${copySource}'s meals to ${targetDay}!`);
  };

  const applyTemplate = async (template: WeekTemplate) => {
    if (!userId || isSaving) return;
    setIsSaving(true);
    try {
      const upserts: any[] = [];
      Object.entries(template.meals).forEach(([day, meals]) => {
        Object.entries(meals).forEach(([mealType, recipeId]) => {
          if (recipeId) {
            upserts.push({
              user_id: userId,
              day_of_week: day,
              meal_type: mealType,
              recipe_id: recipeId,
              prepared: false,
              week_start_date: currentWeekStart,
              plan_type: 'custom',
            });
          }
        });
      });

      const { data, error } = await supabase
        .from('meal_plans')
        .upsert(upserts, { onConflict: 'user_id,week_start_date,day_of_week,meal_type,plan_type' })
        .select();

      if (error) {
        toast.error(`Failed to apply template: ${error.message}`);
        return;
      }

      const newPlan: MealPlan = {};
      data?.forEach(item => {
        if (!newPlan[item.day_of_week]) newPlan[item.day_of_week] = {};
        newPlan[item.day_of_week][item.meal_type] = {
          recipeId: item.recipe_id,
          prepared: item.prepared || false,
          dbId: item.id,
        };
      });

      setCustomPlan(newPlan);
      setHasCustomPlan(true);
      persistPlanLocal("custom", newPlan, userId, activeBaby?.id);
      confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } });
      toast.success(`🎉 Applied "${template.name}" template!`);
    } finally {
      setIsSaving(false);
    }
  };

  const generateNewWeekPlan = async () => {
    if (!userId || isSaving) return;
    setIsSaving(true);
    try {
      const currentRecipeIds: string[] = [];
      Object.values(customPlan).forEach(dayMeals => {
        Object.values(dayMeals).forEach(slot => {
          if (slot.recipeId) currentRecipeIds.push(slot.recipeId);
        });
      });
      
      const newRecentlyUsed = [...recentlyUsedRecipes, ...currentRecipeIds].slice(-56);
      setRecentlyUsedRecipes(newRecentlyUsed);
      
      const effectiveAge = activeBabyAgeMonths > 0 ? activeBabyAgeMonths : (babyAgeMonths || 6);
      const newPlan = generateAutoPlan(effectiveAge, dietaryPrefs, newRecentlyUsed, Date.now(), allRecipes);
      const newWeekStart = getWeekStartDate();
      
      const upserts: any[] = [];
      Object.entries(newPlan).forEach(([day, meals]) => {
        Object.entries(meals).forEach(([mealType, slot]) => {
          if (slot.recipeId) {
            upserts.push({
              user_id: userId,
              day_of_week: day,
              meal_type: mealType,
              recipe_id: slot.recipeId,
              prepared: false,
              week_start_date: newWeekStart,
              plan_type: 'custom',
            });
          }
        });
      });

      const { data, error } = await supabase
        .from('meal_plans')
        .upsert(upserts, { onConflict: 'user_id,week_start_date,day_of_week,meal_type,plan_type' })
        .select();

      if (error) {
        toast.error(`Failed to generate new plan: ${error.message}`);
        return;
      }

      const rebuiltPlan: MealPlan = {};
      data?.forEach(item => {
        if (!rebuiltPlan[item.day_of_week]) rebuiltPlan[item.day_of_week] = {};
        rebuiltPlan[item.day_of_week][item.meal_type] = {
          recipeId: item.recipe_id,
          prepared: item.prepared || false,
          dbId: item.id,
        };
      });

      setCustomPlan(rebuiltPlan);
      setCurrentWeekStart(newWeekStart);
      setHasShownCompletionModal(false);
      setHasCustomPlan(true);
      persistPlanLocal("custom", rebuiltPlan, userId, activeBaby?.id);
      
      confetti({ particleCount: 200, spread: 120, origin: { y: 0.6 } });
      toast.success("🎉 New week generated!");
    } finally {
      setIsSaving(false);
    }
  };

  // ========== SHOPPING LIST ==========
  const extractIngredientName = (ingredient: string): string => {
    let cleaned = ingredient
      .replace(/^\d+\/?\d*\s*(cup|cups|tbsp|tablespoon|tablespoons|tsp|teaspoon|teaspoons|oz|ounce|ounces|lb|pound|pounds|g|gram|grams|ml|piece|pieces|small|medium|large|pinch|dash|to taste|optional|finely|roughly|chopped|diced|minced|sliced|grated|peeled|mashed|cooked|raw|fresh|dried|ripe|very|about)\s*/gi, '')
      .replace(/^\d+\s*-\s*\d+\s*/g, '')
      .replace(/^\d+\s*/g, '')
      .replace(/\(.*?\)/g, '')
      .trim();
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  };

  const categorizeIngredient = (ingredient: string): string => {
    const lower = ingredient.toLowerCase();
    if (lower.includes('apple') || lower.includes('banana') || lower.includes('berry') || 
        lower.includes('mango') || lower.includes('avocado') || lower.includes('pear') ||
        lower.includes('orange') || lower.includes('blueberry') || lower.includes('peach')) return 'Fruits';
    if (lower.includes('carrot') || lower.includes('broccoli') || lower.includes('spinach') || 
        lower.includes('pea') || lower.includes('potato') || lower.includes('zucchini') ||
        lower.includes('tomato') || lower.includes('onion') || lower.includes('garlic')) return 'Vegetables';
    if (lower.includes('chicken') || lower.includes('beef') || lower.includes('turkey') || 
        lower.includes('salmon') || lower.includes('fish') || lower.includes('egg')) return 'Proteins';
    if (lower.includes('rice') || lower.includes('oat') || lower.includes('quinoa') || 
        lower.includes('pasta') || lower.includes('flour') || lower.includes('bread')) return 'Cereals & Grains';
    if (lower.includes('milk') || lower.includes('cheese') || lower.includes('yogurt') ||
        lower.includes('butter') || lower.includes('cream')) return 'Dairy';
    if (lower.includes('oil') || lower.includes('salt') || lower.includes('pepper') ||
        lower.includes('cinnamon') || lower.includes('cumin') || lower.includes('herb')) return 'Pantry Essentials';
    return 'Other';
  };

  const updateShoppingListFromPlan = async (plan: MealPlan) => {
    if (!userId) return;
    const ingredientsMap = new Map<string, { ingredient: string; category: string; fromRecipes: string[] }>();
    Object.entries(plan).forEach(([day, meals]) => {
      Object.entries(meals).forEach(([mealType, slot]) => {
        const recipe = allRecipes.find((r) => String(r.id) === String(slot.recipeId)) || recipes.find((r) => String(r.id) === String(slot.recipeId));
        if (recipe) {
          recipe.ingredients.forEach((ing) => {
            const cleanName = extractIngredientName(ing);
            const category = categorizeIngredient(cleanName);
            if (ingredientsMap.has(cleanName.toLowerCase())) {
              const existing = ingredientsMap.get(cleanName.toLowerCase())!;
              if (!existing.fromRecipes.includes(recipe.title)) existing.fromRecipes.push(recipe.title);
            } else {
              ingredientsMap.set(cleanName.toLowerCase(), { ingredient: cleanName, category, fromRecipes: [recipe.title] });
            }
          });
        }
      });
    });
    await supabase.from('shopping_list_items').delete().eq('user_id', userId);
    if (ingredientsMap.size > 0) {
      const items = Array.from(ingredientsMap.values()).map(item => ({
        user_id: userId,
        ingredient: item.ingredient,
        category: item.category,
        from_recipe: item.fromRecipes.join(", "),
        checked: false,
      }));
      await supabase.from('shopping_list_items').insert(items);
    }
  };

  // ========== UI HELPERS ==========
  const openPicker = (day: string, mealType: string) => {
    setPickerContext({ day, mealType });
    setPickerOpen(true);
  };

  const handleDayCopy = (day: string) => {
    if (copySource) pasteDay(day);
    else copyDay(day);
  };

  const currentPlan = activeTab === "auto" ? personalizedPlan : customPlan;

  const usedRecipeIds = useMemo(() => {
    const ids: string[] = [];
    Object.values(currentPlan).forEach(dayMeals => {
      Object.values(dayMeals).forEach(slot => {
        if (slot.recipeId) ids.push(slot.recipeId);
      });
    });
    return ids;
  }, [currentPlan]);

  const stats = useMemo(() => {
    let totalMeals = 0, preparedMeals = 0, totalCalories = 0, totalPrepTime = 0, totalProtein = 0;
    Object.values(currentPlan).forEach(dayMeals => {
      Object.values(dayMeals).forEach(slot => {
        totalMeals++;
        if (slot.prepared) preparedMeals++;
        const recipe = recipes.find(r => String(r.id) === String(slot.recipeId));
        if (recipe) {
          totalCalories += parseInt(recipe.nutrition?.calories) || 0;
          totalProtein += parseInt(recipe.nutrition?.protein) || 0;
          totalPrepTime += parseInt(recipe.prepTime) || 0;
        }
      });
    });
    return { totalMeals, preparedMeals, totalCalories, totalPrepTime, totalProtein };
  }, [currentPlan]);

  if (isLoading) return <MealPlanSkeleton />;

  return (
    <div className="relative min-h-screen bg-[#FAF9F5]/70 dark:bg-[#121614]/80 pb-24 w-full max-w-full overflow-x-hidden min-w-0 transition-colors">
      <AtmosphericBackground />
      <div className="relative z-10">
      {/* Plan Generating Overlay */}
      <PlanGeneratingOverlay
        isVisible={isGenerating}
        onComplete={onGenerationComplete}
        babyAgeMonths={activeBabyAgeMonths || babyAgeMonths || 6}
      />

      {/* Unified Elegant Header Card (Clean, Organized, Pediatric Design) */}
      <div className="px-3.5 sm:px-6 pt-3 pb-2 w-full max-w-6xl mx-auto">
        <div className="rounded-[24px] bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 p-4 sm:p-5 shadow-[0_4px_20px_-6px_rgba(30,94,58,0.06)]">
          {/* Top Row: Category Eyebrow + Full-Readability Child Switcher */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded-full bg-[#EAF5EE] dark:bg-emerald-950/60 text-[#1E5E3A] dark:text-emerald-300 border border-[#CCE0D2] dark:border-emerald-800/40 shrink-0">
              <ChefHat className="w-3 h-3 text-[#1E5E3A] dark:text-emerald-400" />
              <span>Meal Planner</span>
            </span>

            <BabySwitcher variant="header" />
          </div>

          {/* Title & Subtitle */}
          <div className="mb-3.5">
            <h1 className="text-[22px] sm:text-2xl font-serif font-bold text-[#184D30] dark:text-stone-100 tracking-tight leading-tight">
              Weekly Meal Planner
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 flex items-center gap-1.5">
              <span>🥑</span>
              <span className="font-medium text-stone-600 dark:text-stone-300">Pediatric BLW &amp; Purees</span>
              <span className="text-stone-300 dark:text-stone-600">&bull;</span>
              <span>4 meals daily</span>
            </p>
          </div>

          {/* Clean 3-Column Bento Summary + Progress Bar */}
          {!isTooYoungForSolids && stats.totalMeals > 0 && (() => {
            const progressPct = Math.round((stats.preparedMeals / stats.totalMeals) * 100);
            return (
              <div className="rounded-2xl bg-[#FAF9F5] dark:bg-stone-800/60 border border-[#EFECE4] dark:border-stone-800 p-3">
                <div className="grid grid-cols-3 divide-x divide-[#E8E3D7] dark:divide-stone-700/70 text-center">
                  <div className="px-1">
                    <div className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100 leading-tight">
                      {stats.totalMeals} Meals
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      Weekly Menu
                    </div>
                  </div>
                  <div className="px-1">
                    <div className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100 leading-tight">
                      ~15–20m
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      Avg Prep
                    </div>
                  </div>
                  <div className="px-1">
                    <div className="text-sm sm:text-base font-bold text-[#1E5E3A] dark:text-emerald-400 leading-tight">
                      {stats.preparedMeals} / {stats.totalMeals}
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      Prepared
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 pt-2.5 border-t border-[#ECE7DC] dark:border-stone-700/50">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-stone-600 dark:text-stone-300 mb-1.5">
                    <span>Weekly Progress</span>
                    <span className="text-[#1E5E3A] dark:text-emerald-400">{progressPct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#E5ECE6] dark:bg-stone-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1E5E3A] dark:bg-emerald-500 transition-all duration-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-3 sm:px-6 w-full max-w-full min-w-0 pt-2">
        {/* Too Young Warning */}
        {isTooYoungForSolids && (
          <Card className="mb-6 border-2 border-amber-400/50 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30">
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-full bg-amber-100 dark:bg-amber-900/50">
                  <Baby className="h-8 w-8 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="flex-1">
                  <h2 className="text-xl font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5" />
                    Your Baby is {babyAgeMonths} Month{babyAgeMonths !== 1 ? 's' : ''} Old
                  </h2>
                  <p className="text-amber-700 dark:text-amber-300 mt-2 leading-relaxed">
                    <strong>Solid foods are not recommended before 6 months of age.</strong>
                  </p>
                  <p className="text-amber-600 dark:text-amber-400 mt-2 text-sm leading-relaxed">
                    According to health organizations, babies should be exclusively breastfed or formula-fed 
                    until around 6 months old.
                  </p>
                  <div className="mt-4 p-3 rounded-lg bg-amber-100/50 dark:bg-amber-900/30">
                    <h3 className="font-semibold text-amber-800 dark:text-amber-200 mb-2">Signs of Readiness (around 6 months):</h3>
                    <ul className="text-sm text-amber-700 dark:text-amber-300 space-y-1">
                      <li>• Baby can sit up with minimal support</li>
                      <li>• Good head and neck control</li>
                      <li>• Shows interest in food when others eat</li>
                      <li>• Can bring objects to mouth</li>
                      <li>• Loss of tongue-thrust reflex</li>
                    </ul>
                  </div>
                  <p className="text-amber-600 dark:text-amber-400 mt-3 text-sm">
                    🍼 The meal planner will be available when your baby reaches 6 months!
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ========== TABS ========== */}
        {!isTooYoungForSolids && (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
          <TabsList className="grid w-full max-w-md mx-auto grid-cols-2 h-11 rounded-2xl bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 p-1 shadow-2xs">
            <TabsTrigger
              value="auto"
              className="flex items-center justify-center gap-1.5 rounded-xl text-xs sm:text-sm font-semibold text-stone-600 dark:text-stone-400 data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs transition-all"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Personalized Plan
            </TabsTrigger>
            <TabsTrigger
              value="manual"
              className="flex items-center justify-center gap-1.5 rounded-xl text-xs sm:text-sm font-semibold text-stone-600 dark:text-stone-400 data-[state=active]:bg-[#1E5E3A] data-[state=active]:text-white data-[state=active]:shadow-xs transition-all"
            >
              <PencilLine className="h-3.5 w-3.5" />
              My Custom Plan
            </TabsTrigger>
          </TabsList>

          {/* ========== PERSONALIZED PLAN TAB ========== */}
          <TabsContent value="auto" className="mt-4">
            {/* No plan generated yet — show CTA */}
            {!hasPersonalizedPlan && (
              <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center mb-6">
                  <Sparkles className="h-10 w-10 text-primary" />
                </div>
                <h2 className="text-2xl font-bold text-foreground mb-2">
                  ✨ Generate Weekly Plan for {activeBaby?.name || "Your Baby"}
                </h2>
                <p className="text-muted-foreground max-w-md mb-6">
                  We'll create a personalized meal plan based on {activeBaby?.name || "your baby"}'s age ({activeBabyAgeMonths || babyAgeMonths || 6} months • {activeBabyAgeCategory})
                  and nutritional needs. Varied and with zero repeats!
                </p>
                <Button
                  size="lg"
                  className="gap-2 text-lg px-8 py-6 bg-[#1E5E3A] hover:bg-[#1E5E3A]/90 text-white shadow-lg"
                  onClick={handleGeneratePersonalizedPlan}
                >
                  <Wand2 className="h-5 w-5" />
                  Generate {activeBaby?.name ? `${activeBaby.name}'s Plan` : "Baby's Plan"}
                </Button>
              </div>
            )}

            {/* Plan generated — show it */}
            {hasPersonalizedPlan && (
              <>
                {/* Unified Sleek Plan Control & Status Bar (Zero Truncation on Mobile) */}
                <div className="mb-4 p-3.5 rounded-2xl bg-white dark:bg-stone-900 border border-[#DCEADE] dark:border-emerald-800/50 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#EAF5EE] dark:bg-emerald-950/60 border border-[#CCE0D2] dark:border-emerald-800/50 text-[#1E5E3A] dark:text-emerald-400 flex items-center justify-center shrink-0">
                      {personalizedPlanAccepted ? <Check className="w-4 h-4 stroke-[2.5]" /> : <Sparkles className="w-4 h-4 text-[#1E5E3A]" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-serif font-bold text-stone-900 dark:text-stone-100">
                          {personalizedPlanAccepted ? "Your Active Meal Plan" : "Suggested Weekly Plan"}
                        </span>
                        <span className="text-[10px] text-[#1E5E3A] dark:text-emerald-400 font-bold px-2 py-0.5 rounded-full bg-[#EAF5EE] dark:bg-emerald-950/40 border border-[#CCE0D2] dark:border-emerald-800/50 shrink-0">
                          {personalizedPlanAccepted ? "Active ✓" : "Review"}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        {personalizedPlanAccepted
                          ? "Nutritionally balanced & synced to your groceries"
                          : `Optimized for ${activeBabyAgeMonths || babyAgeMonths || 6}-month-old`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {personalizedPlanAccepted ? (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={regeneratePersonalizedPlan}
                          className="h-9 px-3 text-xs font-semibold text-stone-700 dark:text-stone-300 border-[#EBE8DF] dark:border-stone-700 bg-[#FAF9F5] dark:bg-stone-800 hover:bg-[#F1EFE7] rounded-full flex items-center gap-1.5"
                          title="Generate a new varied plan"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Shuffle</span>
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => navigate("/shopping")}
                          className="h-9 px-4 flex-1 sm:flex-none rounded-full bg-[#1E5E3A] dark:bg-emerald-600 hover:bg-[#16482c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span className="whitespace-nowrap">Shopping List</span>
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={regeneratePersonalizedPlan}
                          className="h-9 px-3 text-xs font-semibold rounded-full border-[#EBE8DF] dark:border-stone-700 bg-[#FAF9F5] dark:bg-stone-800 flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Shuffle</span>
                        </Button>
                        <Button
                          size="sm"
                          onClick={acceptPersonalizedPlan}
                          disabled={isSaving}
                          className="h-9 px-4 flex-1 sm:flex-none rounded-full bg-[#1E5E3A] dark:bg-emerald-600 hover:bg-[#16482c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept Plan</span>
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {/* Day cards (read-only for personalized) */}
                <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                  <div className="lg:col-span-7 xl:col-span-8 space-y-4">
                    {daysOfWeek.map((day, index) => (
                      <DayCard
                        key={day}
                        day={day}
                        dayIndex={index}
                        meals={personalizedPlan[day] || {}}
                        onAddMeal={() => {}}
                        onRemoveMeal={() => {}}
                        onTogglePrepared={(mealType) => togglePersonalizedPrepared(day, mealType)}
                        onEditMeal={() => {}}
                        onCopyDay={() => {}}
                        onClearDay={() => {}}
                      />
                    ))}
                  </div>
                  <div className="lg:col-span-5 xl:col-span-4 space-y-5 lg:sticky lg:top-24">
                    <NutritionBalanceWidget mealPlan={personalizedPlan} />

                    {/* Quick shortcuts */}
                    <div className="rounded-[24px] bg-white border border-[#EBE8DF] shadow-[0_4px_20px_-4px_rgba(0,0,0,0.04)] p-4 sm:p-5">
                      <div className="flex items-center gap-2 mb-3">
                        <div className="w-7 h-7 rounded-xl bg-[#EAF5EE] border border-[#CCE0D2] flex items-center justify-center text-[#1E5E3A]">
                          <Sparkles className="w-3.5 h-3.5" />
                        </div>
                        <h4 className="font-serif font-bold text-gray-900 text-sm">
                          Personalized Plan Shortcuts
                        </h4>
                      </div>
                      <div className="space-y-2">
                        <Button
                          variant="outline"
                          className="w-full justify-start rounded-xl border-[#E8EDE4] hover:bg-[#F4F8F4] text-gray-700 h-10"
                          onClick={() => navigate("/shopping")}
                        >
                          <ShoppingCart className="h-4 w-4 mr-2 text-[#48B774]" />
                          View Weekly Grocery List
                        </Button>
                        <Button
                          variant="outline"
                          className="w-full justify-start rounded-xl border-[#E8EDE4] hover:bg-[#FAF9F5] text-gray-700 h-10"
                          onClick={regeneratePersonalizedPlan}
                        >
                          <RefreshCw className="h-4 w-4 mr-2 text-amber-600" />
                          Regenerate New Meal Mix
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </TabsContent>

          {/* ========== CUSTOM PLAN TAB ========== */}
          <TabsContent value="manual" className="mt-6">
            {/* Copy Mode Banner */}
            {copySource && (
              <Card className="mb-4 border-primary bg-primary/10 animate-pulse">
                <CardContent className="p-3 flex items-center justify-between">
                  <span className="text-sm font-medium">
                    📋 Click a day to paste {copySource}'s meals
                  </span>
                  <Button size="sm" variant="outline" onClick={() => setCopySource(null)}>
                    Cancel
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Empty State */}
            {Object.keys(customPlan).length === 0 && (
              <div className="mb-6 p-6 rounded-xl bg-gradient-to-r from-secondary/10 via-accent/10 to-primary/10 border border-secondary/20">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-full bg-secondary/20">
                    <PencilLine className="h-5 w-5 text-secondary-foreground" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-foreground mb-1">
                      Build Your Own Plan
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      This is your personal space. Add meals one by one to build your own weekly plan. 
                      All changes are saved automatically.
                    </p>
                    <div className="flex gap-2 mt-3">
                      <Button onClick={() => setTemplatesOpen(true)} size="sm" variant="secondary">
                        <Wand2 className="h-4 w-4 mr-1" />
                        Use Template
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Clean Custom Plan Action Bar when plan has meals */}
            {Object.keys(customPlan).length > 0 && (
              <div className="mb-4 p-3 rounded-2xl bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 shadow-2xs flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setTemplatesOpen(true)}
                  className="h-9 px-3.5 rounded-full text-xs font-semibold border-[#EBE8DF] dark:border-stone-700 bg-[#FAF9F5] dark:bg-stone-800 flex items-center gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#1E5E3A] dark:text-emerald-400" />
                  <span>Use Template</span>
                </Button>
                <Button
                  size="sm"
                  onClick={() => navigate("/shopping")}
                  className="h-9 px-4 rounded-full bg-[#1E5E3A] dark:bg-emerald-600 hover:bg-[#16482c] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Shopping List</span>
                </Button>
              </div>
            )}

            <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <div className="lg:col-span-7 xl:col-span-8 space-y-4">
                {daysOfWeek.map((day, index) => (
                  <DayCard
                    key={day}
                    day={day}
                    dayIndex={index}
                    meals={customPlan[day] || {}}
                    onAddMeal={(mealType) => openPicker(day, mealType)}
                    onRemoveMeal={(mealType) => removeMealFromCustomPlan(day, mealType)}
                    onTogglePrepared={(mealType) => toggleCustomPrepared(day, mealType)}
                    onEditMeal={(mealType) => openPicker(day, mealType)}
                    onCopyDay={() => handleDayCopy(day)}
                    onClearDay={() => clearCustomDay(day)}
                  />
                ))}
              </div>

              <div className="lg:col-span-5 xl:col-span-4 space-y-5 lg:sticky lg:top-24">
                <NutritionBalanceWidget mealPlan={customPlan} />
                
                <div className="rounded-[24px] bg-white border border-[#EBE8DF] shadow-[0_4px_20px_-4px_rgba(0,0,0,0.04)] p-4 sm:p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-7 h-7 rounded-xl bg-[#EAF5EE] border border-[#CCE0D2] flex items-center justify-center text-[#1E5E3A]">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <h4 className="font-serif font-bold text-gray-900 text-sm">
                      Planner Shortcuts
                    </h4>
                  </div>
                  <div className="space-y-2">
                    <Button
                      variant="outline"
                      className="w-full justify-start rounded-xl border-[#E8EDE4] hover:bg-[#F4F8F4] text-gray-700 h-10"
                      onClick={() => setTemplatesOpen(true)}
                    >
                      <Sparkles className="h-4 w-4 mr-2 text-primary" />
                      Apply Meal Template
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start rounded-xl border-[#E8EDE4] hover:bg-[#F4F8F4] text-gray-700 h-10"
                      onClick={() => navigate("/shopping")}
                    >
                      <ShoppingCart className="h-4 w-4 mr-2 text-[#48B774]" />
                      View Shopping List
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
        )}
      </div>

      {/* Modals */}
      <RecipePickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(recipeId) => {
          if (pickerContext) {
            addMealToCustomPlan(pickerContext.day, pickerContext.mealType, recipeId);
          }
          setPickerOpen(false);
        }}
        mealType={pickerContext?.mealType || ""}
        day={pickerContext?.day || ""}
        usedRecipeIds={usedRecipeIds}
        babyAgeMonths={babyAgeMonths}
      />

      <WeekTemplatesModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        onApplyTemplate={applyTemplate}
      />

      <WeekCompletionModal
        open={showWeekCompletionModal}
        onClose={() => setShowWeekCompletionModal(false)}
        onGenerateNewWeek={generateNewWeekPlan}
        completedMeals={stats.preparedMeals}
        weekNumber={Math.ceil((new Date().getTime() - new Date(new Date().getFullYear(), 0, 1).getTime()) / (7 * 24 * 60 * 60 * 1000))}
      />
      </div>
    </div>
  );
};

export default MealPlanner;
