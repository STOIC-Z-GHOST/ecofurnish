/** Link a driver opens to see and update their delivery. Kept free of any Node
 * imports so browser components can use it. */
export function driverPortalUrl(token: string): string {
  const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return `${base}/driver/${token}`;
}
