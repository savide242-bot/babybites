export const MASTER_SUPER_ADMINS = [
  "octaviomoiane2007@gmail.com",
  "savide242@gmail.com",
];

const PLACEHOLDER_MOTHER_NAMES = new Set([
  "",
  "user",
  "parent",
  "mom",
  "mother",
  "loving mom",
  "loving mother",
  "you",
  "you (mom)",
]);

export const isPlaceholderMotherName = (name?: string | null): boolean => {
  if (!name) return true;
  return PLACEHOLDER_MOTHER_NAMES.has(name.trim().toLowerCase());
};

export const needsOnboarding = (
  profile?: {
    mother_name?: string | null;
    baby_name?: string | null;
    baby_birth_date?: string | null;
  } | null,
  email?: string | null
): boolean => {
  const cleanEmail = (email || "").toLowerCase().trim();
  if (cleanEmail && MASTER_SUPER_ADMINS.includes(cleanEmail)) {
    return false;
  }

  if (!profile) return true;
  if (isPlaceholderMotherName(profile.mother_name)) return true;
  if (!profile.baby_name || !profile.baby_name.trim() || profile.baby_name.trim().toLowerCase() === "my baby") {
    return true;
  }
  if (!profile.baby_birth_date) return true;

  return false;
};
