import { AuthForm } from "@/components/auth-form";
import { registerAction } from "@/app/(auth)/actions";

export default function RegisterPage() {
  return (
    <AuthForm
      title="Create organizer account"
      subtitle="Set up events and passes for your gatherings."
      action={registerAction}
      submitLabel="Create account"
      fields={[
        { name: "full_name", label: "Full name", autoComplete: "name" },
        { name: "email", label: "Email", type: "email", autoComplete: "email" },
        { name: "mobile_number", label: "Mobile number", type: "tel", autoComplete: "tel" },
        { name: "password", label: "Password (min 8 characters)", type: "password", autoComplete: "new-password" },
      ]}
      footer={[{ text: "Already registered?", href: "/login", label: "Log in" }]}
    />
  );
}
