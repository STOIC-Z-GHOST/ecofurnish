// Who our emails come from. Set EMAIL_FROM in your environment to an address on a
// domain you have verified in Resend, for example:
//   EMAIL_FROM="EcoFurnish <hello@your-domain.com>"
//
// Without it we fall back to Resend's shared test sender. That works for trying
// things out, but Resend only delivers it to the email your own Resend account
// is registered with, so customers would not receive anything. In production
// the warning below shows up in the logs if EMAIL_FROM is missing.
const TEST_SENDER = "EcoFurnish <onboarding@resend.dev>";

export const FROM_ADDRESS = process.env.EMAIL_FROM?.trim() || TEST_SENDER;

if (!process.env.EMAIL_FROM?.trim() && process.env.NODE_ENV === "production") {
  console.warn(
    "EMAIL_FROM is not set: emails are sent from Resend's shared test address and will not reach customers. Set EMAIL_FROM to an address on your verified Resend domain."
  );
}

/** Just the address (no display name), for showing to people. */
export function senderEmail(): string {
  const match = FROM_ADDRESS.match(/<([^>]+)>/);
  return (match ? match[1] : FROM_ADDRESS).trim();
}
