import { useState } from "react";
import { Button } from "@/components/ui/button";
import { 
  Search, 
  MessageCircle, 
  Menu, 
  Calendar, 
  BookOpen, 
  Heart, 
  Home,
  TrendingUp,
  Settings, 
  ShoppingCart, 
  Snowflake, 
  Refrigerator, 
  LogOut, 
  ShieldCheck, 
  Repeat, 
  Bookmark,
  Trophy,
  Download 
} from "lucide-react";
import { useFeatureRelease } from "@/hooks/useFeatureRelease";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";
import appLogo from "@/assets/logo.png";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useCommunityNotifications } from "@/hooks/useCommunityNotifications";

export const Header = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [sheetOpen, setSheetOpen] = useState(false);
  const { unreadCount } = useCommunityNotifications();
  const { isStagingEnabled } = useFeatureRelease();

  const handleLogout = async () => {
    setSheetOpen(false);
    await supabase.auth.signOut();
    navigate("/auth");
  };

  const stagedMenuLinks = [
    { to: "/", label: "Home", icon: Home },
    { to: "/recipes", label: "All Recipes", icon: BookOpen },
    { to: "/planner", label: "Meal Planner", icon: Calendar },
    { to: "/shopping", label: "Shopping List", icon: ShoppingCart },
    { to: "/pantry", label: "Pantry Helper", icon: Refrigerator },
    { to: "/ingredient-swap", label: "Ingredient Swap", icon: Repeat },
    { to: "/foods-tried", label: "100 Foods Tried", icon: Heart },
    { to: "/allergens", label: "Allergens", icon: ShieldCheck },
    { to: "/freezer", label: "Freezer Prep", icon: Snowflake },
    { to: "/community", label: "Community", icon: MessageCircle },
    { to: "/favorites", label: "Saved Recipes", icon: Bookmark },
    { to: "/achievements", label: "Achievements", icon: Trophy },
    { to: "/install", label: "Install App", icon: Download },
    { to: "/settings", label: "Settings", icon: Settings },
  ];

  const legacyMenuLinks = [
    { to: "/", label: "Home", icon: BookOpen },
    { to: "/recipes", label: "All Recipes Library", icon: BookOpen },
    { to: "/planner", label: "Weekly Meal Planner", icon: Calendar },
    { to: "/shopping", label: "Smart Shopping List", icon: ShoppingCart },
    { to: "/foods-tried", label: "100 Foods Tried Tracker", icon: Heart },
    { to: "/freezer", label: "Freezer Prep & Stash", icon: Snowflake },
    { to: "/allergens", label: "Allergen Safety Tracker", icon: ShieldCheck },
    { to: "/pantry", label: "Pantry Helper", icon: Refrigerator },
    { to: "/ingredient-swap", label: "Ingredient Swap", icon: Repeat },
    { to: "/community", label: "Parents Community", icon: MessageCircle },
    { to: "/favorites", label: "Saved Collections", icon: Bookmark },
    { to: "/achievements", label: "Achievements & Medals", icon: Trophy },
    { to: "/leaderboard", label: "Weekly Leaderboard", icon: Trophy },
    { to: "/growth", label: "Growth & Milestones", icon: TrendingUp },
    { to: "/install", label: "Install Mobile App (PWA)", icon: Download },
    { to: "/settings", label: "Settings", icon: Settings },
  ];

  const menuLinks = isStagingEnabled ? stagedMenuLinks : legacyMenuLinks;

  return (
    <header className="sticky top-0 z-40 w-full bg-[#FAF9F5]/90 dark:bg-[#121614]/90 backdrop-blur-md border-b border-[#EBE8DF] dark:border-stone-800 transition-colors">
      <div className="w-full px-2.5 sm:px-4 lg:px-6 h-14 sm:h-16 flex items-center justify-between gap-1">
        {/* Brand Logo - Compact on mobile to prevent overlapping */}
        <Link to="/" className="flex items-center gap-1.5 sm:gap-2.5 group shrink-0">
          <img
            src={appLogo}
            alt="BabyBites"
            className="w-7 h-7 sm:w-9 sm:h-9 rounded-full object-cover shadow-xs group-hover:scale-105 transition-transform shrink-0"
          />
          <span className="text-[15px] sm:text-xl font-serif font-bold text-forest dark:text-emerald-400 tracking-tight whitespace-nowrap">
            BabyBites
          </span>
        </Link>

        {/* Clean, uncrowded right action icons */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/recipes"
            className="w-9 h-9 rounded-full bg-white dark:bg-stone-800/90 border border-[#EBE8DF] dark:border-stone-700/60 flex items-center justify-center text-stone-600 dark:text-stone-300 hover:text-forest dark:hover:text-emerald-400 hover:border-emerald-500/40 transition-colors shadow-2xs"
            title="Search recipes"
          >
            <Search className="w-4 h-4" />
          </Link>

          {/* Quick Theme Toggle (Light / Dark) */}
          <ThemeToggle variant="icon" />

          {/* Side Drawer Menu for all extra features */}
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative w-9 h-9 rounded-full bg-white dark:bg-stone-800/90 border border-[#EBE8DF] dark:border-stone-700/60 hover:bg-white dark:hover:bg-stone-800 hover:text-forest dark:hover:text-emerald-400 transition-colors shadow-2xs"
                title="Menu"
              >
                <Menu className="w-4 h-4 text-stone-700 dark:text-stone-300" />
                {unreadCount > 0 && (
                  <span
                    aria-label={`${unreadCount} community notifications`}
                    className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold leading-none flex items-center justify-center ring-2 ring-[#FAF9F5] dark:ring-[#121614] shadow-xs"
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-80 max-w-[85vw] p-0 bg-[#FAF9F5] dark:bg-[#121614] border-l border-[#EBE8DF] dark:border-stone-800 text-stone-900 dark:text-stone-100">
              <div className="flex flex-col h-full">
                {/* Drawer Header */}
                <div className="p-6 pb-4 border-b border-[#EBE8DF] dark:border-stone-800 bg-white dark:bg-[#161c18]">
                  <div className="flex items-center gap-3">
                    <img
                      src={appLogo}
                      alt="BabyBites"
                      className="w-12 h-12 rounded-full object-cover shadow-xs border border-[#CCE0D2] dark:border-emerald-800/50"
                    />
                    <div>
                      <h3 className="font-serif font-bold text-forest dark:text-emerald-400 text-lg">
                        BabyBites
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-stone-400">
                        Nourishing meals & guidance
                      </p>
                    </div>
                  </div>
                </div>

                {isStagingEnabled ? (
                  <div className="flex-1 overflow-y-auto p-4">
                    <div className="grid grid-cols-2 gap-2">
                      {menuLinks.map((item) => {
                        const Icon = item.icon;
                        const isActive = location.pathname === item.to;
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={() => setSheetOpen(false)}
                            className={`relative flex flex-col items-start gap-2 p-3 rounded-2xl border text-left transition-all ${
                              isActive
                                ? "bg-forest dark:bg-emerald-600 text-white border-forest dark:border-emerald-500 shadow-xs"
                                : "bg-white dark:bg-stone-900/80 border-[#EBE8DF] dark:border-stone-800 text-gray-800 dark:text-stone-200 hover:border-[#48B774]/50 hover:bg-[#F5FAF7] dark:hover:bg-stone-800"
                            }`}
                          >
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                              isActive
                                ? "bg-white/20 text-white"
                                : "bg-[#EFF7F2] dark:bg-emerald-950/60 text-[#1E5E3A] dark:text-emerald-400"
                            }`}>
                              <Icon className="w-4 h-4 shrink-0" />
                            </div>
                            <span className="text-xs font-semibold leading-tight line-clamp-1 w-full">
                              {item.label}
                            </span>
                            {item.to === "/community" && unreadCount > 0 && (
                              <span className="absolute top-2.5 right-2.5 min-w-[19px] h-[19px] px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow-2xs">
                                {unreadCount > 99 ? "99+" : unreadCount}
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto p-4 space-y-1">
                    {menuLinks.map((item) => {
                      const Icon = item.icon;
                      const isActive = location.pathname === item.to;
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setSheetOpen(false)}
                          className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all ${
                            isActive
                              ? "bg-forest dark:bg-emerald-600 text-white shadow-xs"
                              : "text-gray-700 dark:text-stone-300 hover:bg-white dark:hover:bg-stone-800 hover:text-forest dark:hover:text-emerald-400"
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.to === "/community" && unreadCount > 0 && (
                            <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow-2xs">
                              {unreadCount > 99 ? "99+" : unreadCount}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}

                {/* Appearance & Logout */}
                <div className="p-4 border-t border-[#EBE8DF] dark:border-stone-800 bg-white dark:bg-[#161c18] space-y-2">
                  <ThemeToggle variant="menu-item" />
                  <Button
                    variant="ghost"
                    onClick={handleLogout}
                    className="w-full justify-start text-xs text-red-600 dark:text-red-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Sign Out
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
};

export default Header;
