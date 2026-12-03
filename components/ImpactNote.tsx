import { IMPACT_NOTES } from "@/lib/impact-note";

// A small line under an impact figure that says how it was worked out.
// No hooks, so it works in both server and client components.
export function ImpactNote({ where, className = "" }: { where: keyof typeof IMPACT_NOTES; className?: string }) {
  return <p className={`text-xs leading-5 text-muted-foreground ${className}`}>{IMPACT_NOTES[where]}</p>;
}
