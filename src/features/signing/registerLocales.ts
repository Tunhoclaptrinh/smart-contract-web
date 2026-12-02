import i18n from "@/i18n";
import en from "./locales/en.json";
import vi from "./locales/vi.json";

let registered = false;

/** Registers the full signing translations lazily when the signing chunk loads. */
export function ensureSigningLocales() {
  if (registered) return;
  registered = true;
  i18n.addResourceBundle("vi", "signing", vi, true, true);
  i18n.addResourceBundle("en", "signing", en, true, true);
}

ensureSigningLocales();
