import { AuthForm } from "@/components/auth-form";
import { loginAction } from "@/app/(auth)/actions";

export default function LoginPage() {
  return (
    <AuthForm
      title="Log in"
      subtitle="Digital Pass Management"
      action={loginAction}
      submitLabel="Log in"
      fields={[
        { name: "email", label: "Email", type: "email", autoComplete: "email" },
        { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
      ]}
      footer={[
        { text: "Forgot your password?", href: "/forgot-password", label: "Reset it" },
        { text: "New organizer?", href: "/register", label: "Create an account" },
      ]}
    />
  );
}
