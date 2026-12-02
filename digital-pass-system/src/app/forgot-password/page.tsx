import { AuthForm } from "@/components/auth-form";
import { forgotPasswordAction } from "@/app/(auth)/actions";

export default function ForgotPasswordPage() {
  return (
    <AuthForm
      title="Reset password"
      subtitle="We will email you a link to choose a new password."
      action={forgotPasswordAction}
      submitLabel="Send reset link"
      fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]}
      footer={[{ text: "Remembered it?", href: "/login", label: "Log in" }]}
    />
  );
}
