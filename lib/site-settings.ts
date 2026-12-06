// Server only: this file reaches the database. Importing it from a client
// component fails the build with a clear message instead of crashing the
// page in visitors' browsers.
import "server-only";
import { cache } from "react";
import { db } from "@/db";
import { siteSettings } from "@/db/schema";
import { getDemo } from "@/lib/demo/sandbox";

/**
 * Every on/off switch in Admin > Settings, in one list. To add a switch:
 * add a line here, then read it with getSiteSettings() where it matters.
 *
 * `default` is what a switch does until the owner changes it. The two store
 * mode switches fall back to the old environment variables, so a site that
 * already uses them keeps behaving the same.
 */
export const SETTING_DEFS = [
  {
    key: "realStock",
    group: "Store mode",
    label: "Real stock (live store)",
    description:
      "ON: every paid order lowers the real stock for everyone, and a product that sells out really shows as sold out. OFF (demo): the real number never moves, and each visitor only sees their own temporary \"bought it\" view.",
    default: process.env.DECREMENT_STOCK_ON_PAYMENT === "true",
  },
  {
    key: "autoRestock",
    group: "Store mode",
    label: "Automatic restock",
    description:
      "Sold-out products refill themselves after a few hours. Turn this off for a real store, where stock should only change when you change it.",
    default: process.env.AUTO_RESTOCK !== "off",
  },
  {
    key: "maintenance",
    group: "Visitors",
    label: "Maintenance mode",
    description:
      "Visitors see a \"back soon\" page instead of the shop. You stay able to use /admin and sign in. Customers returning from a payment still land on their order page.",
    default: false,
  },
  {
    key: "announcement",
    group: "Visitors",
    label: "Announcement bar",
    description: "A slim message bar at the top of every page, for a sale or a delay. Add the wording below.",
    default: false,
  },
  {
    key: "guestCheckout",
    group: "Checkout and accounts",
    label: "Guest checkout",
    description:
      "Let people order without an account. They give an email at checkout and can see their order in the same browser. Referral codes and store credit still need an account. OFF means everyone must sign in first.",
    default: false,
  },
  {
    key: "reviewsOpen",
    group: "Checkout and accounts",
    label: "Accept new reviews",
    description: "Turn off to pause new and edited reviews. Existing reviews stay visible.",
    default: true,
  },
  {
    key: "signUpsOpen",
    group: "Checkout and accounts",
    label: "Accept new accounts",
    description: "Turn off to pause sign-ups (email and Google/Microsoft). People who already have an account can still sign in.",
    default: true,
  },
  {
    key: "deliveryInfo",
    group: "Pages and links",
    label: "Delivery information",
    description:
      "A Delivery section on the About page, with the wording you write below. The support chatbot uses the same wording when asked about delivery. Nothing is shown until you turn this on and fill it in.",
    default: false,
  },
  {
    key: "guestDashboard",
    group: "Guest settings",
    label: "Dashboard",
    description:
      "The order, revenue and stock counts. Sample numbers only.",
    default: true,
  },
  {
    key: "guestProducts",
    group: "Guest settings",
    label: "Products",
    description:
      "Browse, add and edit products. Sample products; changes stay in their own browser.",
    default: true,
  },
  {
    key: "guestOrders",
    group: "Guest settings",
    label: "Orders",
    description:
      "See orders and try changing a status. Sample orders; changes stay in their own browser.",
    default: true,
  },
  {
    key: "guestInbox",
    group: "Guest settings",
    label: "Inbox",
    description:
      "Read, mark and delete emails. Sample emails; nothing real is shown.",
    default: false,
  },
  {
    key: "guestBroadcast",
    group: "Guest settings",
    label: "Broadcast",
    description:
      "Write a message and press Send. Nothing is ever sent.",
    default: false,
  },
  {
    key: "guestDispatchers",
    group: "Guest settings",
    label: "Dispatchers",
    description:
      "Promote and remove dispatchers. Sample people; nothing is changed.",
    default: false,
  },
  {
    key: "guestTelegram",
    group: "Guest settings",
    label: "Telegram Access",
    description:
      "Approve or reject bot access requests. Sample requests; nothing is changed.",
    default: false,
  },
  {
    key: "guestPages",
    group: "Guest settings",
    label: "Pages",
    description:
      "Open and edit the wording of the site pages. Nothing is saved.",
    default: false,
  },
  {
    key: "guestHomepage",
    group: "Guest settings",
    label: "Homepage",
    description:
      "Try the hero and reviews editor, photo upload included. Nothing real is changed; with demo mode on, the edits show on their own private copy of the site.",
    default: true,
  },
  {
    key: "guestDispatcherPanel",
    group: "Guest settings",
    label: "Dispatcher panel",
    description:
      "Open the dispatcher panel (driver applications, deliveries with the map, delivery claims) filled with dummy data. Nothing real is shown or changed.",
    default: true,
  },
  {
    key: "guestSettings",
    group: "Guest settings",
    label: "Settings",
    description:
      "Look at these switches and try them. Sample values; nothing is saved.",
    default: false,
  },
  {
    key: "guestGuests",
    group: "Guest settings",
    label: "Guests",
    description:
      "Invite and revoke guest access. Sample guests; nobody is really invited.",
    default: false,
  },
  {
    key: "chatbot",
    group: "Features",
    label: "Support chatbot",
    description: "The floating leaf assistant on every page.",
    default: true,
  },
  {
    key: "installBanner",
    group: "Features",
    label: "Install app bar",
    description: "The slim bar at the top that asks visitors to add the site to their home screen.",
    default: true,
  },
  {
    key: "adBanner",
    group: "Homepage sections",
    label: "Video ad",
    description: "The video banner between the products and Our impact.",
    default: true,
  },
  {
    key: "newsletter",
    group: "Homepage sections",
    label: "Newsletter sign-up",
    description: "The email sign-up section near the bottom of the homepage.",
    default: true,
  },
  {
    key: "testimonials",
    group: "Homepage sections",
    label: "Testimonials (sample data)",
    description: "The What customers say section. These are sample reviews, so you may want to hide them on a live store.",
    default: true,
  },
  {
    key: "aboutMaker",
    group: "Pages and links",
    label: "About the maker",
    description: "The page and its footer link. When off, the address shows Page not found.",
    default: true,
  },
  {
    key: "howItsMade",
    group: "Pages and links",
    label: "How it\u2019s made",
    description: "The page for recruiters and clients, and the button that links to it.",
    default: true,
  },
] as const;

/** The group name of the switches that decide what a guest may open. */
export const GUEST_GROUP = "Guest settings";

/** Wording the owner types in, shown next to a switch. */
export const TEXT_DEFS = [
  {
    key: "announcementText",
    forSwitch: "announcement",
    label: "Announcement wording",
    placeholder: "Free delivery in Addis Ababa this week",
    max: 160,
  },
  {
    key: "deliveryText",
    forSwitch: "deliveryInfo",
    label: "Delivery wording",
    placeholder: "Orders are packed within 1-2 business days. Delivery takes ... in Addis Ababa and ... elsewhere in Ethiopia.",
    max: 500,
  },
  {
    key: "maintenanceMessage",
    forSwitch: "maintenance",
    label: "Message on the maintenance page",
    placeholder: "We are updating the shop and will be back soon.",
    max: 300,
  },
] as const;

export type TextKey = (typeof TEXT_DEFS)[number]["key"];
export type SettingKey = (typeof SETTING_DEFS)[number]["key"];
export type SiteSettings = Record<SettingKey, boolean> & Record<TextKey, string>;

function defaults(): SiteSettings {
  const out = {} as SiteSettings;
  for (const d of SETTING_DEFS) out[d.key] = d.default;
  for (const t of TEXT_DEFS) out[t.key] = "";
  return out;
}

/**
 * The current switches. Read once per request. If the table doesn't exist
 * yet (batch-f-run-in-neon-first.sql not run) or the database hiccups, the
 * built-in defaults are used, so a missing table can never take the site down.
 */
async function loadRealSettings(): Promise<SiteSettings> {
  const result = defaults();
  try {
    const rows = await db.select().from(siteSettings);
    for (const row of rows) {
      const def = SETTING_DEFS.find((d) => d.key === row.key);
      if (def) {
        result[def.key] = row.value === "true";
        continue;
      }
      const text = TEXT_DEFS.find((t) => t.key === row.key);
      if (text) result[text.key] = row.value;
    }
  } catch (error) {
    console.error("Couldn't read the site settings, using defaults:", error);
  }
  return result;
}

/**
 * The REAL switches, ignoring demo mode. Used for the things that must not
 * depend on what a visitor does in their private demo, such as which admin
 * pages a guest is allowed to open.
 */
export const getRealSiteSettings = cache(loadRealSettings);

/**
 * The switches this visitor should see. Normally the real ones; in demo mode
 * (see lib/demo/sandbox.ts) their own private values instead.
 */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const demo = await getDemo();
  if (demo) {
    const result = defaults();
    for (const def of SETTING_DEFS) {
      const v = demo.state.settings[def.key];
      if (typeof v === "boolean") result[def.key] = v;
    }
    for (const t of TEXT_DEFS) {
      const v = demo.state.settings[t.key];
      if (typeof v === "string") result[t.key] = v;
    }
    return result;
  }
  return getRealSiteSettings();
});

/** The Settings screen for a guest outside demo mode: sample values, never the real ones. */
export function sampleSettings(): SiteSettings {
  const out = defaults();
  out.announcementText = "Free delivery in Addis Ababa this week (sample text)";
  out.maintenanceMessage = "We are updating the shop and will be back soon. (sample text)";
  return out;
}
