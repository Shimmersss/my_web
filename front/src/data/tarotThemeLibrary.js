// App-side binding of the moonlit variant list; keeps utils/tarotThemes.js free of JSON imports.
import variants from "./moonlitVariants.json";
import { createThemeResolver } from "@/utils/tarotThemes";

export const moonlitVariantList = variants.cards;
export const resolveTheme = createThemeResolver(variants.cards);

/** A few distinct cards in random themes, for decorative use only. */
export function sampleThemedCards(count = 3) {
  const cardIds = [...new Set(variants.cards.map(card => card.cardId))].sort(() => Math.random() - 0.5).slice(0, count);
  return cardIds.map(cardId => {
    const options = variants.cards.filter(card => card.cardId === cardId);
    return options[Math.floor(Math.random() * options.length)];
  });
}

/** Warm covers first. Full-resolution line art is decorative and unused in still mode. */
export function preloadThemes(themes, { animate = true } = {}) {
  if (typeof Image === "undefined") return;
  const pending = new Set();
  const warmLineart = animate && !globalThis.navigator?.connection?.saveData;
  themes.filter(Boolean).forEach(theme => {
    [theme.cover, warmLineart && theme.lineart].filter(Boolean).forEach(src => {
      const image = new Image();
      image.decoding = "async";
      if (src === theme.lineart) image.fetchPriority = "low";
      pending.add(image);
      image.onload = image.onerror = () => pending.delete(image);
      image.src = src;
    });
  });
  return () => {
    for (const image of pending) {
      image.onload = image.onerror = null;
      image.removeAttribute("src");
    }
    pending.clear();
  };
}
