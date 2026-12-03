import { en, type Copy } from "./en";

export type Locale = "en"; // add "te" | "hi" later

const dictionaries: Record<Locale, Copy> = { en };

export function getCopy(locale: Locale = "en"): Copy {
  return dictionaries[locale];
}

/** Default copy for components. Replace with a locale-aware hook when Telugu/Hindi land. */
export const t = getCopy();
