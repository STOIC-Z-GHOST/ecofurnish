function siteUrl() {
  const raw = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
  return /^https?:\/\//.test(raw) ? raw : "http://localhost:3000";
}

export const siteConfig = {
  name: "EcoFurnish",

  brand: {
    first: "Eco",
    second: "Furnish",
  },

  description:
    "Premium sustainable furniture crafted from recycled materials.",

  tagline: "Furniture built to last generations.",

  // Where the site is deployed. It comes from NEXT_PUBLIC_APP_URL, so there is
  // one place to change when the domain changes (also update BETTER_AUTH_URL).
  // This is what metadataBase resolves the manifest link, icons, and
  // OG/Twitter image URLs against.
  url: siteUrl(),

  links: {
    github: "",
    linkedin: "",
    instagram: "",
  },

  // The person who built this site — separate from `links` above, which
  // is EcoFurnish's own (storefront) social presence, not the
  // developer's. 
  developer: {
    name: "Muse",
    github: "https://github.com/STOIC-Z-GHOST",
  },
} as const;
export const HERO_IMAGE = {
  // Same photo as /products/eco-lounge-chair.jpg (also used in
  // db/seed.ts's demo data) — this is a separate copy because
  // components/auth/AuthSidePanel.tsx uses it too, and the two call
  // sites want independent files rather than sharing one. Both are now
  // genuine compressed JPEGs (~115KB) — they used to be lossless PNGs
  // wearing a .jpg extension, at ~1.8MB each, which is why the hero and
  // the sign-in split panel were both shipping an uncompressed PNG on
  // every load.
  src: "/images/products/eco-lounge-chair.jpg",
  alt: "Eco Lounge Chair, recycled-plastic shell, oak frame",
};