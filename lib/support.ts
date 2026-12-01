import { getRealSiteSettings } from "@/lib/site-settings";
import { db } from "@/db";
import { products } from "@/db/schema";
import { count } from "drizzle-orm";
import { siteConfig } from "@/config/site";

/**
 * Everything the public support bot is allowed to know. Deliberately its
 * own module, not a reuse of lib/insights.ts's computeDailyDigest() — that
 * has real revenue and customer figures meant for the store owner over
 * Telegram, never for an anonymous website visitor. If a fact needs to be
 * business-sensitive, it does not belong in this file.
 */
export interface SupportFacts {
  companyName: string;
  tagline: string;
  productCount: number;
  deliveryEstimate: string;
  paymentSteps: string;
  missionStatement: string;
  links: { terms: string; privacy: string; returns: string; contact: string; orders: string };
}

export async function getSupportFacts(): Promise<SupportFacts> {
  const settings = await getRealSiteSettings();
  const delivery =
    settings.deliveryInfo && settings.deliveryText.trim()
      ? settings.deliveryText.trim()
      : "Delivery times have not been published yet. Please ask through the Contact page.";
  const [{ value: productCount }] = await db.select({ value: count() }).from(products);

  return {
    companyName: siteConfig.name,
    tagline: siteConfig.tagline,
    productCount,

    // The owner's own wording (Admin > Settings > Delivery information), the
    // same text the About page shows. Until it is filled in the bot says that
    // honestly instead of guessing.
    deliveryEstimate: delivery,

    paymentSteps:
      "Add items to your cart, go to checkout, sign in (or create a free account), enter your shipping details, then pay securely through Chapa, cards, Telebirr, CBE Birr, or bank transfer are all supported. We never see or store your card details.",

    // Sourced straight from app/about/page.tsx, so the bot's answer to
    // "what is EcoFurnish" matches the actual About page instead of the
    // old placeholder drafted from the site tagline. Keep these in sync
    // if the About page copy changes.
    missionStatement:
      "EcoFurnish turns the plastic waste piling up around Addis Ababa into furniture people actually want in their homes. We source reclaimed plastic and wood locally and work with small workshops to build pieces meant to last, not be replaced next season, and every product listing shows exactly how much plastic it diverted from landfills, no vague 'eco-friendly' claims.",

    links: {
      terms: `${siteConfig.url}/terms`,
      privacy: `${siteConfig.url}/privacy`,
      returns: `${siteConfig.url}/returns`,
      contact: `${siteConfig.url}/contact`,
      orders: `${siteConfig.url}/account/orders`,
    },
  };
}
