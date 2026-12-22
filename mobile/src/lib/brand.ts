// The app's look in one place: espresso + gold, and the Roumdoul kbach images.
// Plain values (not Tailwind classes) because SVG, `style` and `tintColor` need real colours.

export const ESPRESSO_TOP = '#1F1410';
export const ESPRESSO_BOTTOM = '#3A2418';
export const GOLD = '#C8924A'; // fills: buttons, bars, progress
export const GOLD_TEXT = '#8C6426'; // darker gold so small text and icons stay readable on the light page
export const GOLD_KBACH = '#D4A35A'; // kbach lines on the dark header
export const CREAM = '#F5E9D8'; // text on the espresso header

// Copied from the web app (frontend/public/Images). Lines on a see-through background,
// so `tintColor` can paint them any colour.
export const KBACH_FLOWER = require('../../assets/images/brand/roumdolkbach.png');
export const KBACH_PATTERN = require('../../assets/images/brand/kbach-pattern.webp');
