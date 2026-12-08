import { RequireSession } from "@/components/app-shell";
import { ProfileForm } from "@/components/profile-form";
import { PageTitle } from "@/components/ui/primitives";

export const metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageTitle description="Allergies, diet and whether your corrections may be used for training. Changes are saved only when you press Save.">
        Profile and preferences
      </PageTitle>
      <RequireSession>
        <ProfileForm />
      </RequireSession>
    </div>
  );
}
