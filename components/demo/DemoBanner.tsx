"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { clearDemoTraces } from "@/lib/demo/clear-traces";
import { resetDemoMode, setDemoMode } from "@/app/actions/demo";

// Shown on every page while demo mode is on, so nobody forgets they are
// looking at sample data.
export default function DemoBanner() {
  const [pending, start] = useTransition();

  function run(action: () => ReturnType<typeof setDemoMode>, message: string) {
    start(async () => {
      const result = await action();
      if (!result.success) toast.error(result.error);
      else toast.success(message);
      clearDemoTraces();
      window.location.reload();
    });
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-amber-500 px-4 py-2 text-sm font-medium text-black">
      <span>Demo mode is ON: you are looking at sample data that only you can see.</span>
      <span className="flex gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(resetDemoMode, "Demo reset to the sample data")}
          className="underline underline-offset-2 disabled:opacity-60"
        >
          Reset demo
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => setDemoMode(false), "Demo mode is off")}
          className="underline underline-offset-2 disabled:opacity-60"
        >
          Turn off
        </button>
      </span>
    </div>
  );
}
