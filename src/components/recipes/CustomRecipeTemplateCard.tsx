import React from "react";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Clock,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import customRecipeBgBaby from "@/assets/custom-recipe-bg-baby.webp";

export interface CustomRecipeData {
  id: string;
  title: string;
  description: string;
  ageGroup: string;
  category: string;
  prepTime: string;
  cookTime: string;
  servings: string;
  ingredients: string[];
  instructions: string[];
  safetyTip: string;
  selectedIngredients: string[];
  unusedIngredients: string[];
  pairingExplanation: string;
  createdAt: string;
}

export interface NutritionalBenefitRow {
  nutrient: string;
  source: string;
  benefit: string;
}

interface CustomRecipeTemplateCardProps {
  recipe: CustomRecipeData;
  nutritionalBenefits: NutritionalBenefitRow[];
  isSaved?: boolean;
  onSave?: (recipe: CustomRecipeData) => void;
  onTryAnother?: () => void;
  canTryAnother?: boolean;
  onClose?: () => void;
  closeLabel?: string;
  onDelete?: () => void;
  topBadgeRight?: string;
}

export const CustomRecipeTemplateCard: React.FC<CustomRecipeTemplateCardProps> = ({
  recipe,
  nutritionalBenefits,
  isSaved = false,
  onSave,
  onTryAnother,
  canTryAnother = false,
  onClose,
  closeLabel = "Back to list",
  onDelete,
  topBadgeRight,
}) => {
  return (
    <div className="space-y-3 animate-fade-in font-sans">
      {(onClose || onDelete) && (
        <div className="flex items-center justify-between gap-2">
          {onClose ? (
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              className="rounded-full text-xs h-8 gap-1.5 border-stone-300 dark:border-stone-700 text-[#1E5E3A] dark:text-emerald-400 bg-white dark:bg-stone-900 shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{closeLabel}</span>
            </Button>
          ) : (
            <div />
          )}

          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-300 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      )}

      {/* Signature Smiling Baby Watermark Card with Solid Orange, Blue & Green Section Bars */}
      <div className="p-5 sm:p-7 rounded-[24px] sm:rounded-[30px] bg-white dark:bg-[#161a18] border border-[#EBE3D5] dark:border-stone-800 shadow-[0_12px_40px_-10px_rgba(30,94,58,0.1)] relative overflow-hidden text-stone-900 dark:text-stone-100">
        {/* Crisp smiling baby background without milky blur */}
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden select-none"
          aria-hidden="true"
        >
          <img
            src={customRecipeBgBaby}
            alt=""
            className="w-full h-full object-cover object-center opacity-25 dark:opacity-15 pointer-events-none"
          />
        </div>

        <div className="relative z-10">
          {/* Category, Age & Prep Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-stone-200/70 dark:border-stone-800">
            <span className="text-[10px] sm:text-[11px] uppercase tracking-wider font-semibold text-[#1E5E3A] dark:text-emerald-400">
              {recipe.category || "Custom Recipe"} &bull; {recipe.ageGroup}
            </span>
            <span className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1 font-medium">
              {topBadgeRight ? (
                topBadgeRight
              ) : (
                <>
                  <Clock className="w-3 h-3 text-[#1E5E3A] dark:text-emerald-400" />
                  {recipe.prepTime} prep &bull; {recipe.cookTime} cook
                </>
              )}
            </span>
          </div>

          {/* Centered Modern Sans-Serif Title */}
          <h2 className="text-xl sm:text-2xl font-bold text-center text-[#262626] dark:text-stone-100 mb-5 font-sans tracking-tight">
            {recipe.title}
          </h2>

          {/* SOLID ORANGE BAR: INGREDIENTS */}
          <div className="w-full bg-[#E89234] text-white font-bold text-xs sm:text-sm uppercase tracking-wider px-4 py-2.5 rounded-md mb-3 font-sans shadow-2xs">
            INGREDIENTS
          </div>
          <div className="bg-white/75 dark:bg-stone-900/65 backdrop-blur-xs rounded-xl p-3 sm:p-3.5 mb-5 border border-stone-200/60 dark:border-stone-800/60">
            <ul className="space-y-2 px-0.5">
              {recipe.ingredients.map((ing, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-[#303030] dark:text-stone-200 font-sans leading-relaxed"
                >
                  <span className="text-[#E89234] text-base leading-none select-none font-bold">
                    •
                  </span>
                  <span>{ing}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* SOLID VIBRANT BLUE BAR: INSTRUCTIONS */}
          <div className="w-full bg-[#3B82F6] text-white font-bold text-xs sm:text-sm uppercase tracking-wider px-4 py-2.5 rounded-md mb-3 font-sans shadow-2xs">
            INSTRUCTIONS
          </div>
          <div className="bg-white/75 dark:bg-stone-900/65 backdrop-blur-xs rounded-xl p-3 sm:p-3.5 mb-5 border border-stone-200/60 dark:border-stone-800/60">
            <ol className="space-y-3 px-0.5">
              {recipe.instructions.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-[#303030] dark:text-stone-200 font-sans leading-relaxed"
                >
                  <span className="font-bold text-[#3B82F6] shrink-0 font-sans select-none min-w-[1.25rem]">
                    {idx + 1}.
                  </span>
                  <span className="flex-1">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* SOLID GREEN BAR: NUTRITIONAL BENEFITS */}
          <div className="w-full bg-[#48B774] text-white font-bold text-xs sm:text-sm uppercase tracking-wider px-4 py-2.5 rounded-md mb-3.5 font-sans shadow-2xs">
            NUTRITIONAL BENEFITS
          </div>
          <div className="overflow-x-auto mb-6 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white/95 dark:bg-stone-900/90 shadow-2xs">
            <table className="w-full text-left text-xs sm:text-sm font-sans">
              <thead>
                <tr className="bg-emerald-50/70 dark:bg-emerald-950/50 text-[#1E5E3A] dark:text-emerald-300 border-b border-emerald-100 dark:border-emerald-900/40">
                  <th className="py-2.5 px-3 sm:px-4 font-bold uppercase tracking-wider text-[10px] sm:text-xs">
                    Key Nutrient
                  </th>
                  <th className="py-2.5 px-3 sm:px-4 font-bold uppercase tracking-wider text-[10px] sm:text-xs">
                    Primary Source
                  </th>
                  <th className="py-2.5 px-3 sm:px-4 font-bold uppercase tracking-wider text-[10px] sm:text-xs">
                    Pediatric Benefit
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {nutritionalBenefits.map((row, idx) => (
                  <tr
                    key={idx}
                    className="hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 transition-colors"
                  >
                    <td className="py-2.5 px-3 sm:px-4 font-semibold text-stone-800 dark:text-stone-200 text-xs sm:text-sm whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="text-[#48B774] font-bold">✓</span>
                        <span>{row.nutrient}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-stone-600 dark:text-stone-400 font-medium text-xs sm:text-sm">
                      {row.source}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-stone-600 dark:text-stone-300 text-xs sm:text-sm leading-snug">
                      {row.benefit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* CREAM CALLOUT BOX WITH DASHED BORDER: Precision Note */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-[#FFFDF5] dark:bg-amber-950/25 border border-dashed border-[#F3C98B] dark:border-amber-800/60 text-xs sm:text-sm text-stone-700 dark:text-stone-300 font-sans mb-6">
            <span className="font-bold text-[#C06014] dark:text-amber-400 not-italic mr-1.5 font-sans">
              Precision Note:
            </span>
            <span className="italic leading-relaxed">{recipe.safetyTip}</span>
          </div>

          {/* Bottom Actions */}
          {(onTryAnother || onSave || onClose) && (
            <div className="pt-1 flex flex-col sm:flex-row items-center justify-end gap-2.5 font-sans">
              {canTryAnother && onTryAnother && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onTryAnother}
                  className="w-full sm:w-auto rounded-full text-xs h-10 px-4 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:text-[#1E5E3A] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                  Try Another Variation
                </Button>
              )}

              {onSave && (
                <Button
                  type="button"
                  onClick={() => onSave(recipe)}
                  className={`w-full sm:w-auto rounded-full text-xs font-bold uppercase tracking-wider px-6 h-10 shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    isSaved
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 hover:bg-emerald-200 cursor-default"
                      : "bg-[#1E5E3A] hover:bg-[#16482c] text-white"
                  }`}
                >
                  {isSaved ? (
                    <>
                      <BookmarkCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>Saved to Book ✓</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-4 h-4" />
                      <span>Save to Recipe Book</span>
                    </>
                  )}
                </Button>
              )}

              {onClose && !onSave && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  className="w-full sm:w-auto rounded-full text-xs px-6 h-9 border-[#EBE8DF] text-[#1E5E3A] hover:bg-gray-50 cursor-pointer"
                >
                  Close and return to list
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CustomRecipeTemplateCard;
