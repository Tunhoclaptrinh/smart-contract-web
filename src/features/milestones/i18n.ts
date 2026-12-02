import i18n from "@/i18n";
import vi from "./locales/vi.json";
import en from "./locales/en.json";

/** Route-owned translations travel with the restored screens instead of the app entry. */
for (const [language, resources] of Object.entries({ vi, en })) {
  i18n.addResourceBundle(language, "milestones", resources, true, false);
}
