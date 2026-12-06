import Link from "next/link";
import { requireDispatcherView } from "@/lib/require-dispatcher";
import { AutoRefresh } from "@/components/AutoRefresh";
import { GlowNav, type GlowNavLink } from "@/components/GlowNav";

const DISPATCHER_LINKS: GlowNavLink[] = [
  { href: "/dispatcher", label: "Applications", exact: true },
  { href: "/dispatcher/deliveries", label: "Deliveries" },
  { href: "/dispatcher/claims", label: "Claims" },
];

export const dynamic = "force-dynamic";

export default async function DispatcherLayout({ children }: { children: React.ReactNode }) {
  const { isGuest } = await requireDispatcherView();

  return (
    <div className="container mx-auto max-w-6xl px-4 py-10">
      {/* A guest's rows are local to the page, so refreshing it from the server would add nothing. */}
      {!isGuest && <AutoRefresh />}
      {isGuest && (
        <p className="mb-6 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <strong>Guest view.</strong> Everything here is dummy data. Try approving a driver, assigning one to an order
          on the map, or reviewing a claim: nothing real is touched, no email is sent, and a reload puts it all back.{" "}
          <Link href="/admin" className="underline underline-offset-2">
            Back to the admin
          </Link>
        </p>
      )}
      <div className="mb-8 border-b border-border/60 pb-4">
        <h1 className="mb-3 text-xl font-bold tracking-tight">Dispatcher</h1>
        <GlowNav links={DISPATCHER_LINKS} />
      </div>
      {children}
    </div>
  );
}
