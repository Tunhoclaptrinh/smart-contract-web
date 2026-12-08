import i18n from "@/i18n";
import en from "./locales/en.json";
import vi from "./locales/vi.json";

let registered = false;

/**
 * Registers the contract screens' own texts (drafting, review, catalog…) into the `contracts`
 * namespace when a contract chunk loads, as signing does, so they stay out of the app entry
 * bundle. The texts other features share (`contractUpload`, `status`, `errors`…) stay in
 * `src/locales/<language>/contracts.json`.
 */
export function ensureContractsLocales() {
  if (registered) return;
  registered = true;
  i18n.addResourceBundle("vi", "contracts", vi, true, true);
  i18n.addResourceBundle("en", "contracts", en, true, true);
}

ensureContractsLocales();
