import { AuthForm } from "@/components/auth-form";
import { resetPasswordAction } from "@/app/(auth)/actions";

export default function ResetPasswordPage() {
  return (
    <AuthForm
      title="Choose a new password"
      action={resetPasswordAction}
      submitLabel="Update password"
      fields={[{ name: "password", label: "New password (min 8 characters)", type: "password", autoComplete: "new-password" }]}
    />
  );
}
