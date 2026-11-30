"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { clearDemoTraces } from "@/lib/demo/clear-traces";
import { setDemoMode } from "@/app/actions/demo";

// The small "Demo mode" switch on the home page for signed-in guests and
// admins. On: the whole site shows a private copy made of sample data that
// can be edited freely. Off: the real site again.
export default function DemoModeToggle({ on }: { on: boolean }) {
  const [pending, start] = useTransition();

  function toggle() {
    start(async () => {
      const result = await setDemoMode(!on);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(on ? "Demo mode is off. You are seeing the real site." : "Demo mode is on. Everything is sample data only you can see.");
      // Leftover demo items in this browser's saved lists are removed, then
      // the page reloads so everything starts clean.
      clearDemoTraces();
      window.location.reload();
    });
  }

  return (
    <div className="border-b border-border/60 bg-muted/40">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Demo mode.</span>{" "}
          <span className="hidden sm:inline">
            Turn it on to play with sample products, pages and settings. Only you see it.
          </span>
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Demo mode"
          disabled={pending}
          onClick={toggle}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
            on ? "bg-emerald-700" : "bg-muted-foreground/30"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform ${
              on ? "translate-x-5" : ""
            }`}
          />
        </button>
      </div>
    </div>
  );
}
