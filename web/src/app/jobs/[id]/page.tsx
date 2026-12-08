import { RequireSession } from "@/components/app-shell";
import { JobView } from "@/components/job-view";

export const metadata = { title: "Analysis" };

export default async function JobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <RequireSession>
      <JobView key={id} id={id} />
    </RequireSession>
  );
}
