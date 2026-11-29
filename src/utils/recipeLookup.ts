import { recipes } from '@/data/recipes';

// Fast lookup map
const recipeTitleMap = new Map<string, string>();

// Initialize map
recipes.forEach((r) => {
  recipeTitleMap.set(String(r.id), r.title);
  recipeTitleMap.set(`recipe-${r.id}`, r.title);
  recipeTitleMap.set(`recipe_${r.id}`, r.title);
  recipeTitleMap.set(r.title.toLowerCase().trim(), r.title);
});

/**
 * Returns a clean, human-readable recipe title for any recipe ID or slug.
 */
export function getRecipeTitle(recipeId: string | number | undefined | null): string {
  if (!recipeId) return 'Unknown Recipe';
  const idStr = String(recipeId).trim();

  // Direct lookup
  if (recipeTitleMap.has(idStr)) {
    return recipeTitleMap.get(idStr)!;
  }

  // Strip prefixes if present
  const cleaned = idStr.replace(/^(recipe[-_]|rec[-_])/i, '');
  if (recipeTitleMap.has(cleaned)) {
    return recipeTitleMap.get(cleaned)!;
  }

  // If numeric lookup
  const num = parseInt(cleaned, 10);
  if (!isNaN(num) && recipeTitleMap.has(String(num))) {
    return recipeTitleMap.get(String(num))!;
  }

  // If slug formatted like "sweet-potato-apple-porridge", capitalize words nicely
  if (idStr.includes('-') || idStr.includes('_')) {
    return idStr
      .split(/[-_]/)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  return `Recipe #${idStr}`;
}
