import { requireAdminViewPage } from "@/lib/require-admin";
import { getDemo } from "@/lib/demo/sandbox";
import { getHomeContent } from "@/lib/site-content";
import HomepageEditor, { type EditorMode } from "@/components/admin/HomepageEditor";

// Who gets which editor:
//   the owner            -> edits the real homepage
//   anyone in demo mode  -> edits their own private copy (the owner included)
//   a guest, no demo     -> can try it, nothing is kept
// A guest only gets here when the owner has the Homepage switch on in
// Settings > Guest settings. Every save checks again on the server.
export default async function AdminHomepagePage() {
  const { isGuest } = await requireAdminViewPage("guestHomepage");
  const demo = await getDemo();
  const mode: EditorMode = demo ? "demo" : isGuest ? "local" : "real";

  const content = await getHomeContent();
  return (
    <div>
      <h2 className="mb-2 text-lg font-semibold">Homepage</h2>
      <p className="mb-8 max-w-2xl text-sm text-muted-foreground">
        Change the welcome banner and the customer reviews.
        {mode === "real" &&
          " Changes appear on the homepage within a moment of saving. Use Reset to go back to the built-in wording any time."}
      </p>
      <HomepageEditor
        key={mode}
        mode={mode}
        hero={content.hero}
        heroEdited={content.heroEdited}
        testimonials={content.testimonials}
        testimonialsEdited={content.testimonialsEdited}
        demoTag={content.testimonialsDemoTag}
      />
    </div>
  );
}
