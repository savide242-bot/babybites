import React, { useState, useMemo, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { recipes, getMealCategory } from "@/data/recipes";
import {
  Sparkles,
  Clock,
  ArrowRight,
  Refrigerator,
  X,
  Plus,
  Bookmark,
  Trash2,
  Heart,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import customRecipeBgBaby from "@/assets/custom-recipe-bg-baby.webp";
import {
  CustomRecipeTemplateCard,
  type CustomRecipeData,
  type NutritionalBenefitRow,
} from "@/components/recipes/CustomRecipeTemplateCard";

export type CustomGeneratedRecipe = CustomRecipeData;
export type { NutritionalBenefitRow };

export const SAVED_RECIPES_STORAGE_KEY = "babybites_saved_custom_recipes_v1";

const POPULAR_PANTRY_STAPLES = [
  { name: "avocado", emoji: "🥑", label: "Avocado" },
  { name: "sweet potato", emoji: "🍠", label: "Sweet Potato" },
  { name: "banana", emoji: "🍌", label: "Banana" },
  { name: "oats", emoji: "🌾", label: "Oats" },
  { name: "apple", emoji: "🍎", label: "Apple" },
  { name: "carrot", emoji: "🥕", label: "Carrot" },
  { name: "broccoli", emoji: "🥦", label: "Broccoli" },
  { name: "salmon", emoji: "🐟", label: "Salmon" },
  { name: "egg", emoji: "🥚", label: "Egg" },
  { name: "yogurt", emoji: "🥛", label: "Yogurt" },
  { name: "chicken", emoji: "🍗", label: "Chicken" },
  { name: "pumpkin", emoji: "🎃", label: "Pumpkin" },
];

const QUICK_COMBO_IDEAS = [
  {
    title: "Avocado & Banana Mash",
    subtitle: "Creamy 6m+ first puree",
    ingredients: ["avocado", "banana"],
  },
  {
    title: "Sweet Potato & Carrot",
    subtitle: "Vitamin-A savory lunch",
    ingredients: ["sweet potato", "carrot"],
  },
  {
    title: "Oats, Apple & Yogurt",
    subtitle: "Warm nourishing breakfast",
    ingredients: ["oats", "apple", "yogurt"],
  },
];

// Ingredient profiles for harmonious culinary clustering
const INGREDIENT_PROFILES: Record<string, string[]> = {
  fruits: ["banana", "apple", "pear", "mango", "peach", "apricot", "strawberry", "blueberry", "raspberry", "kiwi", "melon", "papaya", "prune", "orange", "plum", "berries"],
  grains: ["oats", "oatmeal", "rice", "quinoa", "chia", "orzo", "pasta", "barley", "porridge"],
  proteins: ["chicken", "turkey", "beef", "salmon", "cod", "fish", "egg", "egg yolk", "tofu", "lentils", "chickpeas", "beans"],
  starchyVeggies: ["sweet potato", "potato", "carrot", "butternut squash", "pumpkin", "parsnip", "corn", "squash"],
  greenVeggies: ["broccoli", "spinach", "peas", "zucchini", "cauliflower", "green beans", "asparagus", "kale"],
  dairyFats: ["yogurt", "ricotta", "cottage cheese", "cheddar", "avocado", "coconut milk"]
};

function classifyIngredient(ing: string): string {
  const lower = ing.toLowerCase().trim();
  for (const [category, list] of Object.entries(INGREDIENT_PROFILES)) {
    if (list.some(item => lower.includes(item) || item.includes(lower))) {
      return category;
    }
  }
  return "other";
}

// Intelligent Culinary Clustering: Selects 2 to 4 harmonious ingredients instead of mixing everything
function selectHarmoniousIngredients(ingredients: string[], variationIndex: number = 0) {
  const clean = ingredients.map(i => i.trim().toLowerCase()).filter(Boolean);
  if (clean.length <= 3) {
    return { 
      selected: clean, 
      unused: [], 
      mealType: "natural",
      explanation: `All ${clean.length} ingredients blend harmoniously for your baby.`
    };
  }

  const categorized: Record<string, string[]> = {
    fruits: [],
    grains: [],
    proteins: [],
    starchyVeggies: [],
    greenVeggies: [],
    dairyFats: [],
    other: []
  };

  clean.forEach(ing => {
    const cat = classifyIngredient(ing);
    categorized[cat].push(ing);
  });

  const combos: Array<{ selected: string[]; mealType: string; explanation: string }> = [];

  // Combo Option A: Savory Lunch/Dinner (Protein + Starchy Veggie + Green Veggie)
  if (categorized.proteins.length > 0 && categorized.starchyVeggies.length > 0) {
    const selected = [
      categorized.proteins[0],
      categorized.starchyVeggies[0],
      categorized.greenVeggies[0] || categorized.starchyVeggies[1] || categorized.dairyFats[0]
    ].filter(Boolean);
    combos.push({
      selected,
      mealType: "savory",
      explanation: `Paired healthy protein (${categorized.proteins[0]}) with comforting veggies for a savory lunch/dinner.`
    });
  }

  // Combo Option B: Warm Morning Breakfast / Porridge (Grains + Sweet Fruits)
  if (categorized.grains.length > 0 && categorized.fruits.length > 0) {
    const selected = [
      categorized.grains[0],
      categorized.fruits[0],
      categorized.fruits[1] || categorized.dairyFats[0]
    ].filter(Boolean);
    combos.push({
      selected,
      mealType: "breakfast",
      explanation: `Paired nourishing ${categorized.grains[0]} with natural sweet ${categorized.fruits[0]} for a gentle morning breakfast.`
    });
  }

  // Combo Option C: Pure Garden Veggie Mash (Starchy Veggie + Green Veggie + Healthy Fat)
  if (categorized.starchyVeggies.length > 0 && categorized.greenVeggies.length > 0) {
    const selected = [
      categorized.starchyVeggies[0],
      categorized.greenVeggies[0],
      categorized.starchyVeggies[1] || categorized.dairyFats[0]
    ].filter(Boolean);
    combos.push({
      selected,
      mealType: "veggie",
      explanation: `Combined vibrant, vitamin-rich garden vegetables (${selected.join(", ")}) for healthy digestion and fiber.`
    });
  }

  // Combo Option D: Gentle Fruit Parfait (Fruits + Dairy/Fat)
  if (categorized.fruits.length >= 2) {
    const selected = [
      categorized.fruits[0],
      categorized.fruits[1],
      categorized.dairyFats[0] || categorized.grains[0]
    ].filter(Boolean);
    combos.push({
      selected,
      mealType: "fruit",
      explanation: `Paired sweet fruits (${categorized.fruits[0]} & ${categorized.fruits[1]}) for a gentle digestive snack.`
    });
  }

  // Pick the combo based on variationIndex
  let chosen = combos[variationIndex % combos.length];
  if (!chosen) {
    const selected = clean.slice(0, 3);
    chosen = {
      selected,
      mealType: "custom",
      explanation: `Selected 3 compatible ingredients for optimal texture and baby digestion.`
    };
  }

  const unused = clean.filter(i => !chosen.selected.includes(i));
  return {
    selected: chosen.selected,
    unused,
    mealType: chosen.mealType,
    explanation: chosen.explanation
  };
}

export function getNutritionalBenefitsTable(recipe: CustomGeneratedRecipe): NutritionalBenefitRow[] {
  const rows: NutritionalBenefitRow[] = [];
  const text = (recipe.title + " " + recipe.ingredients.join(" ") + " " + recipe.selectedIngredients.join(" ")).toLowerCase();

  if (text.includes("salmon") || text.includes("fish") || text.includes("tuna") || text.includes("cod")) {
    rows.push({
      nutrient: "Rich in omega-3s & high-quality protein",
      source: "Fresh salmon / fish",
      benefit: "Supports cognitive brain development and retina visual acuity"
    });
  }

  if (text.includes("sweet potato") || text.includes("potato") || text.includes("carrot") || text.includes("squash") || text.includes("pumpkin")) {
    rows.push({
      nutrient: "Vitamin A & complex carbs for energy",
      source: "Mashed sweet potato / root veggies",
      benefit: "Strengthens immune defenses, eye vision, and cellular energy"
    });
  }

  if (text.includes("egg") || text.includes("yolk")) {
    rows.push({
      nutrient: "Choline & bioavailable iron",
      source: "Whole egg / yolk",
      benefit: "Powers memory neural pathways and red blood cell production"
    });
  }

  if (text.includes("oat") || text.includes("oatmeal") || text.includes("quinoa") || text.includes("rice") || text.includes("bread") || text.includes("grain")) {
    rows.push({
      nutrient: "Iron and fiber from whole-grain binder",
      source: "Breadcrumbs / whole oats",
      benefit: "Nourishes gut microbiome and provides steady infant stamina"
    });
  }

  if (text.includes("banana") || text.includes("apple") || text.includes("pear") || text.includes("berry") || text.includes("berries") || text.includes("mango") || text.includes("peach")) {
    rows.push({
      nutrient: "Vitamin C & natural potassium",
      source: "Fresh gentle fruit",
      benefit: "Enhances iron absorption, cellular hydration, and gentle digestion"
    });
  }

  if (text.includes("spinach") || text.includes("broccoli") || text.includes("pea") || text.includes("zucchini") || text.includes("kale") || text.includes("green")) {
    rows.push({
      nutrient: "Folate, calcium & vital phytonutrients",
      source: "Tender green vegetables",
      benefit: "Supports bone mineral density and healthy infant growth"
    });
  }

  if (text.includes("avocado") || text.includes("oil") || text.includes("butter")) {
    rows.push({
      nutrient: "Healthy monounsaturated fatty acids",
      source: "Cold-pressed oil / avocado",
      benefit: "Supplies essential dense fats required for rapid infant brain wiring"
    });
  }

  if (text.includes("yogurt") || text.includes("ricotta") || text.includes("cheese") || text.includes("cottage")) {
    rows.push({
      nutrient: "Calcium & live active cultures",
      source: "Whole milk yogurt / dairy",
      benefit: "Builds strong teeth and enamel while cultivating healthy gut bacteria"
    });
  }

  if (text.includes("chicken") || text.includes("turkey") || text.includes("beef") || text.includes("lentil") || text.includes("bean")) {
    rows.push({
      nutrient: "Heme iron & zinc for motor skills",
      source: "Poultry / legumes",
      benefit: "Essential for physical motor milestones and strong immune function"
    });
  }

  // Ensure 3 clear rows
  if (rows.length === 0) {
    rows.push(
      {
        nutrient: "Essential micronutrients & minerals",
        source: "Fresh wholesome ingredients",
        benefit: "Powers pediatric cellular growth and vital organ development"
      },
      {
        nutrient: "Natural dietary fiber",
        source: "Pure plant-based foods",
        benefit: "Gentle on delicate tummies and encourages healthy microbiome flora"
      },
      {
        nutrient: "Clean infant energy",
        source: "Balanced macronutrients",
        benefit: "Provides calm, lasting energy without unnecessary refined additives"
      }
    );
  } else if (rows.length === 1) {
    rows.push(
      {
        nutrient: "Natural dietary fiber",
        source: "Whole food base",
        benefit: "Gentle on delicate tummies and encourages smooth infant digestion"
      },
      {
        nutrient: "Essential micronutrients",
        source: "Fresh ingredients",
        benefit: "Supports active daytime play and sound restorative sleep"
      }
    );
  } else if (rows.length === 2) {
    rows.push({
      nutrient: "Digestive prebiotics & moisture",
      source: "Natural plant moisture",
      benefit: "Ensures easy hydration and soft, comfortable bowel movements"
    });
  }

  return rows.slice(0, 4);
}

function generateCustomRecipe(
  allIngredients: string[], 
  targetAge: string,
  variationIndex: number = 0
): CustomGeneratedRecipe {
  const pairing = selectHarmoniousIngredients(allIngredients, variationIndex);
  const cleanIngs = pairing.selected;

  const primary = cleanIngs[0] ? cleanIngs[0].charAt(0).toUpperCase() + cleanIngs[0].slice(1) : "Nourishing";
  const secondary = cleanIngs[1] ? cleanIngs[1].charAt(0).toUpperCase() + cleanIngs[1].slice(1) : "";
  const third = cleanIngs[2] ? cleanIngs[2].charAt(0).toUpperCase() + cleanIngs[2].slice(1) : "";

  let title = "";
  let category = "Puree & Mash";

  if (pairing.mealType === "breakfast") {
    title = third ? `Warm ${primary}, ${secondary} & ${third} Morning Porridge` : `Creamy ${primary} & ${secondary} Breakfast Porridge`;
    category = "Breakfast & Porridge";
  } else if (pairing.mealType === "savory") {
    title = third ? `Gentle ${primary}, ${secondary} & ${third} Baby Mash` : `Savory ${primary} & ${secondary} Lunch Puree`;
    category = "Savory Lunch / Dinner";
  } else if (pairing.mealType === "fruit") {
    title = third ? `Silky ${primary}, ${secondary} & ${third} Fruit Melody` : `Velvety ${primary} & ${secondary} Puree`;
    category = "Fruit Puree & Snack";
  } else {
    title = secondary ? `Gentle ${primary} & ${secondary} Baby Bowl` : `Wholesome ${primary} First Bites`;
    category = "Puree & Mash";
  }

  // Age group labeling
  let ageLabel = "6+ Months • Adaptable Texture";
  if (targetAge === "6-8") ageLabel = "6–8 Months • Smooth Puree or Soft Spear";
  else if (targetAge === "9-11") ageLabel = "9–11 Months • Fork-Mashed / Pincer Grasp";
  else if (targetAge === "12-23") ageLabel = "12–23 Months • Soft Toddler Finger Food";
  else if (targetAge === "24") ageLabel = "24+ Months • Family-Style Plate";

  // Detailed recipe ingredients with realistic baby measurements
  const detailedIngredients: string[] = [];
  cleanIngs.forEach((ing, idx) => {
    const capitalized = ing.charAt(0).toUpperCase() + ing.slice(1);
    if (idx === 0) {
      detailedIngredients.push(`1 small or 1/2 cup ${capitalized} (freshly washed, peeled, and cut into steam-friendly pieces)`);
    } else if (idx === 1) {
      detailedIngredients.push(`1/2 cup ${capitalized} (cleaned and diced into small, tender cubes)`);
    } else {
      detailedIngredients.push(`2–3 tablespoons ${capitalized} (finely prepped for baby texture)`);
    }
  });

  // Always append standard safe infant moisture & healthy fat essentials
  detailedIngredients.push("1 teaspoon cold-pressed extra virgin olive oil (or unsalted butter for essential brain fats)");
  detailedIngredients.push("2–4 tablespoons warm breastmilk, formula, or vegetable steaming broth to adjust texture");

  // Step-by-step instructions
  const instructions = [
    `Wash, gently peel, and chop ${cleanIngs.join(" and ")} into small, uniform cubes so they cook evenly.`,
    `Place the ingredients in a steamer basket over boiling water. Cover and steam gently over medium heat for 12–15 minutes until completely fork-tender.`,
    `Texture stage: Transfer to a clean bowl. For 6–8 months, blend until silky smooth using cooking liquid or milk. For 9+ months, mash thoroughly with a fork for soft chewing practice. For 12+ months, leave as soft finger bites.`,
    `Gently fold in the healthy oil or butter for brain-building fatty acids. Let cool to lukewarm, and always test the temperature on the inside of your wrist before serving to your baby.`,
  ];

  const safetyTip = "Never add salt, sugar, honey, or cow's milk before 12 months. If introducing any of these ingredients for the first time, offer in the morning and observe baby for any sensitivities.";

  return {
    id: "custom-" + Date.now(),
    title,
    description: `A pediatrician-aligned recipe crafted with love around ${cleanIngs.join(", ")}. Balanced, gentle on delicate stomachs, and packed with wholesome nutrition.`,
    ageGroup: ageLabel,
    category,
    prepTime: "10 mins",
    cookTime: "15 mins",
    servings: "2–3 baby portions (Freezer friendly)",
    ingredients: detailedIngredients,
    instructions,
    safetyTip,
    selectedIngredients: cleanIngs,
    unusedIngredients: pairing.unused,
    pairingExplanation: pairing.explanation,
    createdAt: new Date().toISOString(),
  };
}

export const PantryHelper: React.FC = () => {
  const [inputText, setInputText] = useState("");
  const [activeIngredients, setActiveIngredients] = useState<string[]>([]);
  const [selectedAge, setSelectedAge] = useState<string>("All");
  const [activeTab, setActiveTab] = useState<"search" | "saved">("search");
  const [variationCount, setVariationCount] = useState(0);

  const [generatedRecipe, setGeneratedRecipe] = useState<CustomGeneratedRecipe | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const generatedCardRef = useRef<HTMLDivElement | null>(null);

  // Saved Recipes collection
  const [openedSavedRecipeId, setOpenedSavedRecipeId] = useState<string | null>(null);
  const [savedRecipes, setSavedRecipes] = useState<CustomGeneratedRecipe[]>(() => {
    try {
      const saved = localStorage.getItem(SAVED_RECIPES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_RECIPES_STORAGE_KEY, JSON.stringify(savedRecipes));
      window.dispatchEvent(new Event("storage"));
    } catch (e) {
      console.error(e);
    }
  }, [savedRecipes]);

  // Handle adding ingredients from text input
  const handleAddFromInput = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;

    const rawItems = inputText
      .split(/[,;\n]|(?:\band\b)|(?:\be\b)/i)
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 1);

    if (rawItems.length === 0) return;

    setActiveIngredients((prev) => Array.from(new Set([...prev, ...rawItems])));
    setInputText("");
    setGeneratedRecipe(null);
    toast.success(`Added ${rawItems.length} ingredient(s)`);
  };

  const toggleStaple = (name: string) => {
    setActiveIngredients((prev) =>
      prev.includes(name) ? prev.filter((i) => i !== name) : [...prev, name]
    );
    setGeneratedRecipe(null);
  };

  const removeIngredient = (ing: string) => {
    setActiveIngredients((prev) => prev.filter((i) => i !== ing));
    setGeneratedRecipe(null);
  };

  const clearAll = () => {
    setActiveIngredients([]);
    setGeneratedRecipe(null);
  };

  // Match existing recipes from database (at least 2 ingredients)
  const matchedRecipes = useMemo(() => {
    if (activeIngredients.length === 0) return [];

    return recipes
      .map((recipe) => {
        const ingredientsText = recipe.ingredients.join(" ").toLowerCase();
        const recipeTitle = recipe.title.toLowerCase();

        const matched = activeIngredients.filter(
          (ing) => ingredientsText.includes(ing) || recipeTitle.includes(ing)
        );
        const matchCount = matched.length;
        if (matchCount < 2) return null;

        if (selectedAge !== "All") {
          const recAge = recipe.ageGroup.toLowerCase();
          const target = selectedAge.toLowerCase();
          let matchAge = false;
          if (target.includes("6-8") && (recAge.includes("6-9") || recAge.includes("6-8"))) matchAge = true;
          else if (target.includes("9-11") && (recAge.includes("9-12") || recAge.includes("9-11"))) matchAge = true;
          else if (target.includes("12-23") && (recAge.includes("12-18") || recAge.includes("18-24") || recAge.includes("12-23"))) matchAge = true;
          else if (target.includes("24") && (recAge.includes("24") || recAge.includes("18-24"))) matchAge = true;
          if (!matchAge) return null;
        }

        const totalRecipeIngs = recipe.ingredients.length;
        const matchPercent = Math.min(100, Math.round((matchCount / Math.min(totalRecipeIngs, 4)) * 100));
        const missing = recipe.ingredients
          .filter((item) => {
            const lower = item.toLowerCase();
            return !matched.some((m) => lower.includes(m));
          })
          .slice(0, 3);

        return { recipe, matchCount, matchPercent, matched, missing };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.matchCount - a.matchCount || b.matchPercent - a.matchPercent)
      .slice(0, 30);
  }, [activeIngredients, selectedAge]);

  const scrollToGeneratedCard = () => {
    setTimeout(() => {
      generatedCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  // Generate Custom Recipe with optional explicit ingredient list (for 1-tap combos)
  const handleTriggerGenerate = (variation: number = 0, overrideIngredients?: string[]) => {
    const list = overrideIngredients ?? activeIngredients;
    if (list.length === 0) {
      toast.error("Please tap or add at least 1 ingredient first.");
      return;
    }

    if (overrideIngredients) {
      setActiveIngredients(overrideIngredients);
    }

    setIsGenerating(true);
    setTimeout(() => {
      const generated = generateCustomRecipe(list, selectedAge, variation);
      setGeneratedRecipe(generated);
      setIsGenerating(false);
      setVariationCount(variation);
      toast.success("✨ Custom recipe created!");
      scrollToGeneratedCard();
    }, 350);
  };

  // Save generated recipe to collection
  const handleSaveRecipe = (recipeToSave: CustomGeneratedRecipe) => {
    const alreadySaved = savedRecipes.some(
      (r) => r.id === recipeToSave.id || r.title === recipeToSave.title
    );
    if (alreadySaved) {
      toast.info("This recipe is already saved in your book!");
      return;
    }

    setSavedRecipes((prev) => [recipeToSave, ...prev]);
    toast.success("🎉 Recipe saved to your Recipe Book!");
  };

  const handleDeleteSavedRecipe = (id: string) => {
    setSavedRecipes((prev) => prev.filter((r) => r.id !== id));
    if (openedSavedRecipeId === id) {
      setOpenedSavedRecipeId(null);
    }
    toast.success("Recipe removed from saved list.");
  };

  const isCurrentGeneratedSaved = generatedRecipe
    ? savedRecipes.some((r) => r.id === generatedRecipe.id || r.title === generatedRecipe.title)
    : false;

  return (
    <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#121614] pb-24 pt-3 sm:pt-5 px-3.5 sm:px-5 w-full max-w-2xl mx-auto min-w-0 overflow-x-hidden text-stone-900 dark:text-stone-100 transition-colors">
      {/* Clean Editorial Header Card */}
      <div className="rounded-[24px] bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 p-4 sm:p-5 shadow-[0_6px_24px_-8px_rgba(30,94,58,0.08)] mb-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded-full bg-[#EAF5EE] dark:bg-emerald-950/70 text-[#1E5E3A] dark:text-emerald-300 border border-[#CCE0D2] dark:border-emerald-800/60">
            <Refrigerator className="w-3 h-3 text-[#1E5E3A] dark:text-emerald-400" />
            <span>Pantry Helper</span>
          </span>

          <div className="inline-flex items-center rounded-full bg-[#FAF9F5] dark:bg-stone-800 border border-[#EBE8DF] dark:border-stone-700 p-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab("search");
                setOpenedSavedRecipeId(null);
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                activeTab === "search"
                  ? "bg-[#1E5E3A] text-white shadow-2xs"
                  : "text-stone-600 dark:text-stone-300 hover:text-[#1E5E3A]"
              }`}
            >
              Kitchen
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("saved")}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                activeTab === "saved"
                  ? "bg-[#1E5E3A] text-white shadow-2xs"
                  : "text-stone-600 dark:text-stone-300 hover:text-[#1E5E3A]"
              }`}
            >
              <Bookmark className="w-3 h-3" />
              <span>Saved ({savedRecipes.length})</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-2xl font-serif font-bold text-[#184D30] dark:text-stone-100 tracking-tight leading-tight">
              What&rsquo;s in your kitchen today?
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
              Select what you have at home and turn it into a baby-safe meal in one tap.
            </p>
          </div>

          <img
            src={customRecipeBgBaby}
            alt="Happy baby eating"
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover shrink-0 border border-[#EBE8DF] dark:border-stone-700 shadow-2xs"
          />
        </div>
      </div>

      {/* Main Content */}
      {activeTab === "saved" ? (
        /* SAVED RECIPES VIEW */
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base sm:text-lg font-serif font-bold text-[#1E5E3A] dark:text-emerald-400 flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-[#48B774]" />
              <span>Saved Custom Recipes ({savedRecipes.length})</span>
            </h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setActiveTab("search");
                setOpenedSavedRecipeId(null);
              }}
              className="rounded-full text-xs h-8 border-[#EBE8DF] dark:border-stone-700 text-[#1E5E3A] dark:text-emerald-400"
            >
              + Create New
            </Button>
          </div>

          {savedRecipes.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-stone-900 rounded-[24px] border border-[#EBE8DF] dark:border-stone-800 shadow-xs">
              <Bookmark className="w-9 h-9 mx-auto text-stone-300 dark:text-stone-600 mb-2" />
              <p className="text-sm font-serif font-bold text-stone-800 dark:text-stone-200">
                No saved recipes yet
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-xs mx-auto">
                Create a recipe from your pantry ingredients and tap &ldquo;Save to Recipe Book&rdquo; to keep it here.
              </p>
            </div>
          ) : openedSavedRecipeId === null ? (
            <div className="space-y-2.5 font-sans animate-fade-in">
              {savedRecipes.map((rec, idx) => (
                <div
                  key={rec.id}
                  onClick={() => setOpenedSavedRecipeId(rec.id)}
                  className="flex items-center justify-between p-3.5 rounded-2xl bg-white hover:bg-[#F6FAF7] dark:bg-stone-900 dark:hover:bg-stone-800 border border-[#EBE8DF] dark:border-stone-800 shadow-2xs transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-8 h-8 rounded-full bg-[#1E5E3A] text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 group-hover:text-[#1E5E3A] dark:group-hover:text-emerald-400 transition-colors truncate">
                        {rec.title}
                      </h4>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                        {rec.category || "Custom Recipe"} &bull; {rec.ageGroup}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSavedRecipe(rec.id);
                      }}
                      className="p-1.5 rounded-full text-stone-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                      title="Delete recipe"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-[#1E5E3A] group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            (() => {
              const rec =
                savedRecipes.find((r) => r.id === openedSavedRecipeId) ||
                savedRecipes[0];
              if (!rec) return null;
              return (
                <CustomRecipeTemplateCard
                  recipe={rec}
                  nutritionalBenefits={getNutritionalBenefitsTable(rec)}
                  isSaved={true}
                  topBadgeRight="Saved Recipe"
                  closeLabel="Back to Saved Recipes"
                  onClose={() => setOpenedSavedRecipeId(null)}
                  onDelete={() => handleDeleteSavedRecipe(rec.id)}
                />
              );
            })()
          )}
        </div>
      ) : (
        /* KITCHEN BUILDER & RESULTS */
        <>
          <div className="bg-white dark:bg-stone-900 rounded-[24px] border border-[#EBE8DF] dark:border-stone-800 p-4 sm:p-5 shadow-[0_6px_24px_-8px_rgba(30,94,58,0.06)] mb-5 space-y-4">
            {/* Step 1: Type or Add Ingredient */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="pantry-input"
                  className="text-[11px] font-bold uppercase tracking-wider text-[#1E5E3A] dark:text-emerald-400"
                >
                  1. Pick or Type Ingredients
                </label>
                {activeIngredients.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="text-[11px] font-semibold text-stone-400 hover:text-red-500 transition-colors cursor-pointer"
                  >
                    Clear all ({activeIngredients.length})
                  </button>
                )}
              </div>

              <form onSubmit={handleAddFromInput} className="relative flex items-center w-full">
                <input
                  id="pantry-input"
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Type ingredients (e.g. oats, banana, avocado)..."
                  className="w-full h-11 pl-4 pr-20 rounded-2xl border border-[#DFDBD0] dark:border-stone-700 bg-[#FAF9F5] dark:bg-stone-800/60 text-xs sm:text-sm text-stone-800 dark:text-stone-100 placeholder-stone-400 dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-[#1E5E3A]/30 focus:border-[#1E5E3A] focus:bg-white dark:focus:bg-stone-800 transition-all"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1E5E3A] hover:bg-[#16482c] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>

            {/* Selected Custom Ingredients Bar (shown cleanly when any custom item is added) */}
            {activeIngredients.some(
              (ing) => !POPULAR_PANTRY_STAPLES.some((s) => s.name === ing)
            ) && (
              <div className="flex flex-wrap gap-1.5">
                {activeIngredients
                  .filter((ing) => !POPULAR_PANTRY_STAPLES.some((s) => s.name === ing))
                  .map((ing) => (
                    <span
                      key={ing}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF5EE] dark:bg-emerald-950/70 text-[#1E5E3A] dark:text-emerald-300 border border-[#CCE0D2] dark:border-emerald-800/70 text-xs font-semibold"
                    >
                      <span className="capitalize">{ing}</span>
                      <button
                        type="button"
                        onClick={() => removeIngredient(ing)}
                        className="w-3.5 h-3.5 rounded-full hover:bg-black/10 flex items-center justify-center cursor-pointer"
                        aria-label={`Remove ${ing}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
              </div>
            )}

            {/* Symmetrical 3-Column Quick-Tap Staples Grid */}
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {POPULAR_PANTRY_STAPLES.map((staple) => {
                const isSelected = activeIngredients.includes(staple.name);
                return (
                  <button
                    key={staple.name}
                    type="button"
                    onClick={() => toggleStaple(staple.name)}
                    className={`h-10 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                      isSelected
                        ? "bg-[#1E5E3A] text-white border-[#1E5E3A] shadow-xs"
                        : "bg-[#FAF9F5] hover:bg-[#EAF5EE] dark:bg-stone-800/80 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 border-[#EAE5D9] dark:border-stone-700"
                    }`}
                  >
                    <span className="text-sm leading-none shrink-0">{staple.emoji}</span>
                    <span className="truncate">{staple.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Step 2: Baby Age Stage */}
            <div className="pt-3 border-t border-[#F3F0E8] dark:border-stone-800">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-2">
                2. Baby&rsquo;s Stage
              </span>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {[
                  { id: "All", label: "All Ages" },
                  { id: "6-8", label: "6–8m Purees" },
                  { id: "9-11", label: "9–11m Mashes" },
                  { id: "12-23", label: "12–23m Finger Food" },
                  { id: "24", label: "24+m Family" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedAge(tab.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer border ${
                      selectedAge === tab.id
                        ? "bg-[#1E5E3A] text-white border-[#1E5E3A] shadow-2xs"
                        : "bg-[#FAF9F5] dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-[#EBE8DF] dark:border-stone-700 hover:bg-[#EAF5EE]/60"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 3: Clean Single CTA */}
            {activeIngredients.length > 0 && (
              <div className="pt-1">
                <Button
                  type="button"
                  onClick={() => handleTriggerGenerate(0)}
                  disabled={isGenerating}
                  className="w-full h-12 rounded-2xl bg-[#1E5E3A] hover:bg-[#15462a] text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <Sparkles className="w-4 h-4 text-emerald-200" />
                  <span>
                    {isGenerating
                      ? "Creating Baby Recipe..."
                      : `Create Custom Recipe (${activeIngredients.length} ${
                          activeIngredients.length === 1 ? "ingredient" : "ingredients"
                        })`}
                  </span>
                </Button>
              </div>
            )}
          </div>

          {/* GENERATED CUSTOM RECIPE TEMPLATE (Smiling Baby + Orange / Blue / Green Bars) */}
          <div ref={generatedCardRef}>
            {generatedRecipe && (
              <div className="mb-6">
                <CustomRecipeTemplateCard
                  recipe={generatedRecipe}
                  nutritionalBenefits={getNutritionalBenefitsTable(generatedRecipe)}
                  isSaved={isCurrentGeneratedSaved}
                  onSave={handleSaveRecipe}
                  canTryAnother={activeIngredients.length > 3}
                  onTryAnother={() => handleTriggerGenerate(variationCount + 1)}
                />
              </div>
            )}
          </div>

          {/* INITIAL STATE: 1-TAP VIDEO-FRIENDLY COMBOS OR MATCHED COOKBOOK RECIPES */}
          {activeIngredients.length === 0 ? (
            <div className="bg-white dark:bg-stone-900 rounded-[24px] border border-[#EBE8DF] dark:border-stone-800 p-4 sm:p-5 shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm sm:text-base font-serif font-bold text-[#184D30] dark:text-emerald-400">
                    Quick 1-Tap Meal Ideas
                  </h2>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Tap any combination to generate a complete baby recipe right away.
                  </p>
                </div>
                <Wand2 className="w-4 h-4 text-[#48B774] shrink-0" />
              </div>

              <div className="space-y-2">
                {QUICK_COMBO_IDEAS.map((combo) => (
                  <button
                    key={combo.title}
                    type="button"
                    onClick={() => handleTriggerGenerate(0, combo.ingredients)}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#FAF9F5] hover:bg-[#EAF5EE]/70 dark:bg-stone-800/70 dark:hover:bg-stone-800 border border-[#ECE7DC] dark:border-stone-700 text-left transition-all cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 group-hover:text-[#1E5E3A] dark:group-hover:text-emerald-400 transition-colors">
                        {combo.title}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        {combo.subtitle} &bull; {combo.ingredients.join(" + ")}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-stone-900 border border-[#DCEADE] dark:border-stone-700 text-[11px] font-semibold text-[#1E5E3A] dark:text-emerald-400 shrink-0">
                      <span>Create</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-3 px-1">
                <div>
                  <h2 className="text-base sm:text-lg font-serif font-bold text-[#1E5E3A] dark:text-emerald-400">
                    Cookbook Matches ({matchedRecipes.length})
                  </h2>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Recipes containing 2 or more of your selected ingredients.
                  </p>
                </div>
              </div>

              {matchedRecipes.length === 0 ? (
                <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 text-xs text-stone-600 dark:text-stone-300 flex items-center gap-2.5">
                  <Heart className="w-4 h-4 text-[#48B774] shrink-0" />
                  <span>
                    {generatedRecipe
                      ? "No exact cookbook match found for all ingredients, so we crafted the custom recipe above just for your kitchen."
                      : "Select at least 2 ingredients to see matching cookbook recipes, or tap Create Custom Recipe above."}
                  </span>
                </div>
              ) : (
                <div className="space-y-3 w-full min-w-0">
                  {matchedRecipes.map(({ recipe, matchCount, matched, missing }) => {
                    const cat = getMealCategory(recipe);

                    return (
                      <Link
                        key={recipe.id}
                        to={`/recipe/${recipe.id}`}
                        className="block p-3 sm:p-3.5 rounded-[20px] bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 shadow-[0_4px_16px_-4px_rgba(0,0,0,0.04)] hover:shadow-md transition-all duration-200 group hover:-translate-y-0.5 w-full min-w-0 overflow-hidden"
                      >
                        <div className="flex items-center gap-3 sm:gap-3.5 w-full min-w-0">
                          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-[16px] overflow-hidden bg-gray-100 dark:bg-stone-800 shrink-0 border border-[#EBE8DF] dark:border-stone-700 relative">
                            <img
                              src={recipe.image}
                              alt={recipe.title}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              loading="lazy"
                            />
                            <div className="absolute top-1.5 left-1.5">
                              <span className="px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-bold">
                                {cat}
                              </span>
                            </div>
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span className="px-2 py-0.5 rounded-full bg-[#EAF5EE] dark:bg-emerald-950/70 text-[#1E5E3A] dark:text-emerald-300 text-[10px] font-bold">
                                ✓ {matchCount} matching ingredients
                              </span>
                              <span className="text-[10px] text-gray-400 dark:text-stone-500 flex items-center gap-0.5">
                                <Clock className="w-2.5 h-2.5" /> {recipe.prepTime}
                              </span>
                            </div>

                            <h3 className="font-serif font-bold text-gray-900 dark:text-stone-100 text-sm leading-snug line-clamp-1 group-hover:text-forest dark:group-hover:text-emerald-400 transition-colors">
                              {recipe.title}
                            </h3>

                            <div className="flex flex-wrap items-center gap-1 mt-1.5">
                              {matched.map((m) => (
                                <span
                                  key={m}
                                  className="text-[10px] bg-[#EAF5EE] dark:bg-emerald-950/70 text-[#1E5E3A] dark:text-emerald-300 px-1.5 py-0.5 rounded-md font-medium"
                                >
                                  ✓ {m}
                                </span>
                              ))}
                              {missing.length > 0 && (
                                <span className="text-[10px] text-gray-400 dark:text-stone-500">
                                  + needs: {missing.join(", ")}
                                </span>
                              )}
                            </div>
                          </div>

                          <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-forest dark:group-hover:text-emerald-400 group-hover:translate-x-1 transition-all flex-shrink-0" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PantryHelper;
