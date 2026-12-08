import { RequireSession } from "@/components/app-shell";
import { DeleteDataPanel } from "@/components/delete-data-panel";
import { PageTitle } from "@/components/ui/primitives";

export const metadata = { title: "Privacy and data" };

export default function PrivacyPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageTitle description="You can delete the FoodSnap data we hold for you. Deletion is permanent.">
        Privacy and your data
      </PageTitle>
      <RequireSession>
        <DeleteDataPanel />
      </RequireSession>
    </div>
  );
}
