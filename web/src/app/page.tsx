import { CaptureForm } from "@/components/capture-form";
import { RequireSession } from "@/components/app-shell";
import { PageTitle } from "@/components/ui/primitives";

export const metadata = { title: "Snap a meal" };

export default function CapturePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageTitle description="Photograph or upload a meal. FoodSnap estimates each item, its weight and its nutrition, then shows what it is unsure about.">
        Snap a meal
      </PageTitle>
      <RequireSession>
        <CaptureForm />
      </RequireSession>
    </div>
  );
}
