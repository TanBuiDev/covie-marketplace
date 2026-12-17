import { ActionPasswordForm } from '@/components/auth/ActionPasswordForm';

export default function OnboardingPasswordPage() {
  return (
    <ActionPasswordForm
      endpoint="/auth/onboarding/set-password"
      badge="Bước 2/2 · Hoàn tất tài khoản"
      title="Đặt mật khẩu CoVie"
      subtitle="Tạo mật khẩu riêng để sau này bạn có thể đăng nhập linh hoạt bằng Google hoặc bằng email & mật khẩu."
      submitLabel="Lưu mật khẩu & bắt đầu"
      successToast="Kích hoạt tài khoản CoVie thành công!"
      restartIntent="LOGIN"
      restartHint="Nếu phiên kích hoạt đã hết hạn, vui lòng xác thực lại bằng Google:"
    />
  );
}
