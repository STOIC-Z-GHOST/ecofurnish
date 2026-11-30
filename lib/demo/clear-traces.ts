"use client";

// Demo products can end up in this browser's saved lists (recently viewed,
// cart, wishlist). They don't exist outside demo mode, so when demo mode is
// switched on, off or reset, those entries are removed (and only those: the
// visitor's real items are left alone). The page is then reloaded so the
// lists on screen start from the cleaned data.

const DEMO_MARK = "demo-product-";

function clean(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((entry) => !JSON.stringify(entry).includes(DEMO_MARK));
  return value;
}

export function clearDemoTraces() {
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      const isList =
        key === "ecofurnish:recently-viewed" ||
        key.startsWith("ecofurnish:cart:") ||
        key.startsWith("ecofurnish:wishlist:");
      if (!isList) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw || !raw.includes(DEMO_MARK)) continue;
      window.localStorage.setItem(key, JSON.stringify(clean(JSON.parse(raw))));
    }
    // The "bought it" tallies are keyed by product id.
    const tallies = window.localStorage.getItem("ecofurnish-simulated-purchases");
    if (tallies && tallies.includes(DEMO_MARK)) {
      const parsed = JSON.parse(tallies);
      for (const group of ["items", "orders"]) {
        for (const id of Object.keys(parsed?.[group] ?? {})) {
          if (id.startsWith(DEMO_MARK)) delete parsed[group][id];
        }
      }
      window.localStorage.setItem("ecofurnish-simulated-purchases", JSON.stringify(parsed));
    }
  } catch {
    // Best effort: a failure here must never get in the way of the switch.
  }
}
