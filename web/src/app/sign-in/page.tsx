import { PageTitle } from "@/components/ui/primitives";
import { SignInForm } from "@/components/sign-in-form";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <PageTitle description="Sign in to save meals, keep your allergy profile and see your history.">
        Sign in
      </PageTitle>
      <SignInForm />
    </div>
  );
}
