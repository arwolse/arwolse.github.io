/*
 * Site settings. Change anything here; no build step needed.
 */
window.SITE_CONFIG = {
  siteTitle: "Mielan's Newsletter",
  siteSubtitle: "For my sweet boy, Eli",

  // How each letter opens and closes. A letter's own front matter can
  // override these with `greeting:`, `closing:` and `signature:`.
  greeting: "Dear Eli,",
  closing: "Love,",
  signature: "Mielan <3",

  // The letter pressed into every wax seal (a letter can override with `sealInitial:`).
  sealInitial: "M",

  // How many of the newest letters lie on the desk. The rest go in the chest.
  deskCount: 7,

  // Seal colors. A letter picks one with `seal: red` in its front matter.
  // Add your own here: any name, with a light, base and dark shade.
  defaultSeal: "red",
  seals: {
    red:    { light: "#e0584a", base: "#a3201b", dark: "#5c0d0b" },
    gold:   { light: "#f3d27a", base: "#c0902f", dark: "#6e4a12" },
    green:  { light: "#6fae6a", base: "#2f6b33", dark: "#163a1a" },
    blue:   { light: "#6f93d6", base: "#2c4c94", dark: "#14254f" },
    black:  { light: "#6a6a6a", base: "#2a2522", dark: "#0c0a09" },
    purple: { light: "#a679c7", base: "#5d2f80", dark: "#2c1240" },
  },

  // Optional: give a tag its own seal color. A letter's `seal:` still wins.
  // Example: tagSeals: { travels: "green", kitchen: "gold" },
  tagSeals: {},
};
