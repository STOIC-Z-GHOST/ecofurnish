import { requireAdminPage } from "@/lib/require-admin";
import { getDemo } from "@/lib/demo/sandbox";
import { getHomeContent } from "@/lib/site-content";
import HomepageEditor from "@/components/admin/HomepageEditor";

// Real admins only. Guests never reach this page (it is not in their menu and
// requireAdminPage turns them away), and demo mode can't change the real site.
export default async function AdminHomepagePage() {
  await requireAdminPage();

  if (await getDemo()) {
    return (
      <div>
        <h2 className="mb-2 text-lg font-semibold">Homepage</h2>
        <p className="max-w-2xl rounded-lg border border-border/60 bg-muted/20 p-4 text-sm text-muted-foreground">
          Demo mode is on, and it never changes the real site. Switch demo mode off with the toggle on the home
          page, then come back here to edit the hero and the testimonials.
        </p>
      </div>
    );
  }

  const content = await getHomeContent();
  return (
    <div>
      <h2 className="mb-2 text-lg font-semibold">Homepage</h2>
      <p className="mb-8 max-w-2xl text-sm text-muted-foreground">
        Change the welcome banner and the customer reviews. Changes appear on the homepage within a moment of saving.
        Use Reset to go back to the built-in wording any time.
      </p>
      <HomepageEditor
        hero={content.hero}
        heroEdited={content.heroEdited}
        testimonials={content.testimonials}
        testimonialsEdited={content.testimonialsEdited}
        demoTag={content.testimonialsDemoTag}
      />
    </div>
  );
}
