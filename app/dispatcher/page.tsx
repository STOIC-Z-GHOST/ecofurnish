import { getDriverApplications } from "@/app/dispatcher/actions";
import { requireDispatcherView } from "@/lib/require-dispatcher";
import { DEMO_APPLICATIONS } from "@/lib/demo-dispatcher";
import { DriverApplicationsList } from "@/components/dispatcher/DriverApplicationsList";

export default async function DispatcherApplicationsPage() {
  const { isGuest } = await requireDispatcherView();
  const applications = isGuest ? DEMO_APPLICATIONS : await getDriverApplications();

  return (
    <div>
      <h2 className="mb-1 text-lg font-semibold">Driver Applications</h2>
      <p className="mb-6 text-sm text-muted-foreground">
        Review applications submitted from the public{" "}
        <a href="/drive" target="_blank" className="underline underline-offset-2">
          driver sign-up form
        </a>
        . Approving or rejecting notifies the applicant by email, if they gave one.
      </p>
      <DriverApplicationsList applications={applications} demo={isGuest} />
    </div>
  );
}
