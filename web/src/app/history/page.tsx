import { RequireSession } from "@/components/app-shell";
import { HistoryView } from "@/components/history-view";
import { PageTitle } from "@/components/ui/primitives";

export const metadata = { title: "History" };

export default function HistoryPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageTitle description="Your saved meals and daily totals.">
        History
      </PageTitle>
      <RequireSession>
        <HistoryView />
      </RequireSession>
    </div>
  );
}
