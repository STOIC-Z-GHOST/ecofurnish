import { getRealSiteSettings } from "@/lib/site-settings";
import { isChapaTestMode } from "@/lib/payments";
import CheckoutClient from "./checkout-client";

// A thin server wrapper: it reads the Admin > Settings switch for guest
// checkout, and whether Chapa is on a test key, and hands both to the checkout
// form (which runs in the browser and cannot see the secret key itself).
export default async function CheckoutPage() {
  const settings = await getRealSiteSettings();
  return <CheckoutClient guestCheckout={settings.guestCheckout} testMode={isChapaTestMode()} />;
}
