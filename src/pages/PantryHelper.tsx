import React, { useState, useMemo, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { recipes as staticRecipes, getMealCategory } from "@/data/recipes";
import { useAppRecipes } from "@/hooks/useAppRecipes";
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

// Multi-word ingredients preserved as single items when parsing natural sentences
const MULTI_WORD_FOODS = [
  "sweet potato",
  "sweet potatoes",
  "butternut squash",
  "green beans",
  "green peas",
  "cottage cheese",
  "cream cheese",
  "peanut butter",
  "almond butter",
  "cashew butter",
  "sunflower butter",
  "coconut milk",
  "oat milk",
  "almond milk",
  "whole milk",
  "cow milk",
  "greek yogurt",
  "olive oil",
  "coconut oil",
  "avocado oil",
  "brown rice",
  "white rice",
  "egg yolk",
  "egg yolks",
  "chia seeds",
  "flax seeds",
  "hemp seeds",
  "bell pepper",
  "chicken breast",
  "ground beef",
  "ground turkey",
  "white fish",
  "rolled oats",
  "baby spinach",
];

// Typo, plural, and bilingual normalization map
const INGREDIENT_NORMALIZATIONS: Record<string, string> = {
  otas: "oats",
  oast: "oats",
  oat: "oats",
  oatmeals: "oatmeal",
  aveia: "oats",
  bananas: "banana",
  bannana: "banana",
  bananna: "banana",
  avocados: "avocado",
  avacado: "avocado",
  abacate: "avocado",
  apples: "apple",
  aples: "apple",
  maca: "apple",
  "maçã": "apple",
  eggs: "egg",
  ovos: "egg",
  ovo: "egg",
  carrots: "carrot",
  carots: "carrot",
  cenoura: "carrot",
  cenouras: "carrot",
  "sweet potatoes": "sweet potato",
  "batata doce": "sweet potato",
  potatoes: "potato",
  batata: "potato",
  batatas: "potato",
  brocoli: "broccoli",
  brocolis: "broccoli",
  pears: "pear",
  peras: "pear",
  pera: "pear",
  peaches: "peach",
  pessego: "peach",
  mangos: "mango",
  mangoes: "mango",
  manga: "mango",
  strawberries: "strawberry",
  morango: "strawberry",
  morangos: "strawberry",
  blueberries: "blueberry",
  mirtilo: "blueberry",
  raspberries: "raspberry",
  yoghurt: "yogurt",
  iogurte: "yogurt",
  chickn: "chicken",
  frango: "chicken",
  salmo: "salmon",
  salmao: "salmon",
  "salmão": "salmon",
  pumpkn: "pumpkin",
  abobora: "pumpkin",
  "abóbora": "pumpkin",
  peas: "peas",
  ervilha: "peas",
  ervilhas: "peas",
  spinach: "spinach",
  espinafre: "spinach",
  zucchini: "zucchini",
  abobrinha: "zucchini",
  tomatoes: "tomato",
  tomate: "tomato",
  berries: "berries",
  oranges: "orange",
  laranja: "orange",
  rice: "rice",
  arroz: "rice",
};

// Filler / conversational words that must NEVER be treated as ingredients
const SENTENCE_STOPWORDS = new Set([
  "i", "im", "i'm", "ive", "i've", "we", "you", "me", "my", "our", "your",
  "have", "has", "had", "got", "get", "getting", "make", "made", "making",
  "cook", "cooking", "create", "build", "give", "find", "suggest", "want",
  "need", "use", "using", "only", "just", "also", "too", "really", "actually",
  "currently", "today", "tonight", "right", "now", "here", "there", "is",
  "are", "was", "were", "be", "been", "am", "it", "this", "that", "these",
  "those", "the", "a", "an", "some", "few", "little", "bit", "lot", "lots",
  "left", "leftover", "leftovers", "available", "remaining", "extra", "fresh",
  "organic", "raw", "frozen", "cooked", "in", "on", "at", "from", "for", "to",
  "of", "with", "without", "about", "into", "onto", "fridge", "refrigerator",
  "freezer", "pantry", "kitchen", "cabinet", "cupboard", "home", "house",
  "table", "bowl", "baby", "babies", "toddler", "kid", "kids", "child",
  "son", "daughter", "month", "months", "old", "meal", "meals", "recipe",
  "recipes", "food", "foods", "ingredient", "ingredients", "item", "items",
  "thing", "things", "stuff", "something", "anything", "nothing", "please",
  "thanks", "thank", "help", "can", "could", "would", "what", "which",
  "cup", "cups", "tbsp", "tsp", "tablespoon", "tablespoons", "teaspoon",
  "teaspoons", "gram", "grams", "g", "kg", "oz", "ml", "slice", "slices",
  "piece", "pieces", "handful", "pinch", "drop", "drops", "small", "medium",
  "large", "half", "quarter", "whole", "one", "two", "three", "four", "five",
  "six", "seven", "eight", "nine", "ten",
  // Portuguese conversational fillers
  "eu", "tenho", "temos", "tem", "aqui", "em", "casa", "na", "no", "nas",
  "nos", "geladeira", "frigorifico", "cozinha", "despensa", "para", "pra",
  "pro", "com", "sem", "de", "do", "da", "dos", "das", "um", "uma", "uns",
  "umas", "meu", "minha", "meus", "minhas", "bebe", "bebê", "receita",
  "receitas", "fazer", "quero", "so", "só", "apenas", "alguns", "algumas",
  "pouco", "pedaco", "pedaço", "pedacos", "pedaços", "colher", "colheres",
]);

function normalizeIngredientToken(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  return INGREDIENT_NORMALIZATIONS[cleaned] || cleaned;
}

/**
 * Extracts real food ingredients from free-form sentences like:
 * "I have banana, otas and 9 eggs in my fridge" -> ["banana", "oats", "egg"]
 */
function extractIngredientsFromSentence(input: string): string[] {
  const sanitized = input
    .toLowerCase()
    .replace(/[!?()"'[\]{}:]/g, " ")
    // Strip common conversational clause starters so "I have ..." never leaks
    .replace(/\b(i've got|i have|we have|i got|there are|there is|here are|here is|in my fridge|in the fridge|in my pantry|in the pantry|in my kitchen|in the kitchen|at home|on hand|for my baby|for baby|eu tenho|na geladeira|na cozinha|em casa)\b/gi, ",");

  const rawSegments = sanitized
    .split(/[,;\n.+&/]+|\b(?:and|or|plus|with|then|e|ou|com)\b/gi)
    .map((seg) => seg.trim())
    .filter(Boolean);

  const extracted: string[] = [];

  for (const segment of rawSegments) {
    let working = segment;

    // 1. Pull out known multi-word food names first (e.g. "sweet potato", "peanut butter")
    for (const phrase of MULTI_WORD_FOODS) {
      const phraseRegex = new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
      if (phraseRegex.test(working)) {
        extracted.push(normalizeIngredientToken(phrase));
        working = working.replace(phraseRegex, " ").trim();
      }
    }

    // 2. Remove stopwords, numbers, and unit tokens from the remaining words
    const remainingWords = working
      .split(/\s+/)
      .map((w) => w.replace(/^[^a-zà-ÿ]+|[^a-zà-ÿ]+$/gi, ""))
      .filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !SENTENCE_STOPWORDS.has(w));

    if (remainingWords.length === 0) continue;

    // If user didn't put commas between 3+ foods (e.g. "banana oats avocado"), split individually
    if (remainingWords.length >= 3) {
      for (const word of remainingWords) {
        extracted.push(normalizeIngredientToken(word));
      }
    } else if (remainingWords.length === 2) {
      const joined = `${remainingWords[0]} ${remainingWords[1]}`;
      // If joined looks like a known phrase or two-word food keep it; otherwise normalize if separate foods
      const w1Known = Boolean(INGREDIENT_NORMALIZATIONS[remainingWords[0]]) || classifyIngredient(remainingWords[0]) !== "other";
      const w2Known = Boolean(INGREDIENT_NORMALIZATIONS[remainingWords[1]]) || classifyIngredient(remainingWords[1]) !== "other";
      if (w1Known && w2Known && !MULTI_WORD_FOODS.includes(joined)) {
        extracted.push(normalizeIngredientToken(remainingWords[0]));
        extracted.push(normalizeIngredientToken(remainingWords[1]));
      } else {
        extracted.push(normalizeIngredientToken(joined));
      }
    } else {
      extracted.push(normalizeIngredientToken(remainingWords[0]));
    }
  }

  return Array.from(new Set(extracted.filter((item) => item.length >= 2 && !SENTENCE_STOPWORDS.has(item))));
}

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
  const { recipes: appRecipes } = useAppRecipes();
  const recipes = useMemo(
    () => (appRecipes && appRecipes.length > 0 ? appRecipes : staticRecipes),
    [appRecipes]
  );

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

  // Handle adding ingredients from natural language sentence or list
  const handleAddFromInput = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;

    const extracted = extractIngredientsFromSentence(inputText);

    if (extracted.length === 0) {
      toast.error("Please type at least one food ingredient (e.g. \"I have banana and oats\").");
      return;
    }

    setActiveIngredients((prev) => Array.from(new Set([...prev, ...extracted])));
    setInputText("");
    setGeneratedRecipe(null);
    toast.success(`Recognized: ${extracted.map((i) => i.charAt(0).toUpperCase() + i.slice(1)).join(", ")}`);
  };

  const removeIngredient = (ing: string) => {
    setActiveIngredients((prev) => prev.filter((i) => i !== ing));
    setGeneratedRecipe(null);
  };

  const clearAll = () => {
    setActiveIngredients([]);
    setInputText("");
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
  }, [activeIngredients, selectedAge, recipes]);

  const scrollToGeneratedCard = () => {
    setTimeout(() => {
      generatedCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  // Generate Custom Recipe directly from selected ingredients OR typed sentence
  const handleTriggerGenerate = (variation: number = 0) => {
    let list = [...activeIngredients];

    // If user typed a sentence and clicked Create Recipe directly without tapping "+ Add", parse it seamlessly
    if (inputText.trim()) {
      const extracted = extractIngredientsFromSentence(inputText);
      if (extracted.length > 0) {
        list = Array.from(new Set([...list, ...extracted]));
        setActiveIngredients(list);
        setInputText("");
      }
    }

    if (list.length === 0) {
      toast.error("Please type what ingredients you have (e.g. \"I have banana and oats\").");
      return;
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
            {/* Step 1: Natural Language Sentence Input */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="pantry-input"
                  className="text-[11px] font-bold uppercase tracking-wider text-[#1E5E3A] dark:text-emerald-400"
                >
                  1. What Ingredients Do You Have?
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

              <form onSubmit={handleAddFromInput} className="space-y-2">
                <div className="relative">
                  <textarea
                    id="pantry-input"
                    rows={2}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleAddFromInput();
                      }
                    }}
                    placeholder={'Write freely, e.g. "I have banana, oats and avocado in my kitchen"'}
                    className="w-full p-3.5 pr-20 rounded-2xl border border-[#DFDBD0] dark:border-stone-700 bg-[#FAF9F5] dark:bg-stone-800/60 text-xs sm:text-sm text-stone-800 dark:text-stone-100 placeholder-stone-400 dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-[#1E5E3A]/30 focus:border-[#1E5E3A] focus:bg-white dark:focus:bg-stone-800 transition-all resize-none leading-relaxed"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1E5E3A] hover:bg-[#16482c] disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 px-0.5">
                  Write a sentence or list — we automatically detect only your food ingredients.
                </p>
              </form>
            </div>

            {/* Extracted Selected Ingredients */}
            {activeIngredients.length > 0 && (
              <div className="pt-2 border-t border-[#F3F0E8] dark:border-stone-800">
                <span className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400 mb-2">
                  Detected Ingredients ({activeIngredients.length}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {activeIngredients.map((ing) => (
                    <span
                      key={ing}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EAF5EE] dark:bg-emerald-950/70 text-[#1E5E3A] dark:text-emerald-300 border border-[#CCE0D2] dark:border-emerald-800/70 text-xs font-semibold animate-fade-in"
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
              </div>
            )}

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

            {/* Step 3: Clean Single CTA (Works directly with typed sentence or detected chips) */}
            {(activeIngredients.length > 0 || inputText.trim().length > 0) && (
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
                      : activeIngredients.length > 0
                        ? `Create Custom Recipe (${activeIngredients.length} ${
                            activeIngredients.length === 1 ? "ingredient" : "ingredients"
                          })`
                        : "Create Custom Recipe"}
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

          {/* MATCHED COOKBOOK RECIPES (Only shown once user enters ingredients) */}
          {activeIngredients.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3 px-1">
                <div>
                  <h2 className="text-base sm:text-lg font-serif font-bold text-[#1E5E3A] dark:text-emerald-400">
                    Cookbook Matches ({matchedRecipes.length})
                  </h2>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Recipes containing 2 or more of your ingredients.
                  </p>
                </div>
              </div>

              {matchedRecipes.length === 0 ? (
                <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 text-xs text-stone-600 dark:text-stone-300 flex items-center gap-2.5">
                  <Heart className="w-4 h-4 text-[#48B774] shrink-0" />
                  <span>
                    {generatedRecipe
                      ? "No exact cookbook match found for all ingredients, so we crafted the custom recipe above just for your kitchen."
                      : "Tap Create Custom Recipe above to generate a tailor-made baby recipe from your ingredients."}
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
