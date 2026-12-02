import i18n from "@/i18n";
import en from "./en.json";
import vi from "./vi.json";

/**
 * The texts of the milestone screens (payment approval, and the decision trace to come). They are
 * registered when a screen's chunk loads, not in the entry: `src/i18n` loads every file of
 * `src/locales/*` eagerly into the entry bundle, which has a 75 kB gzip budget. Only the menu
 * label (`approvals.json`) is needed before a screen opens.
 */
for (const [language, bundle] of [
  ["vi", vi],
  ["en", en],
] as const)
  i18n.addResourceBundle(language, "milestones", bundle, true, true);
