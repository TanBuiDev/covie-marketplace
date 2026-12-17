import { ActionPasswordForm } from '@/components/auth/ActionPasswordForm';

export default function ResetPasswordPage() {
  return (
    <ActionPasswordForm
      endpoint="/auth/password/reset-with-google"
      badge="Khôi phục tài khoản"
      title="Đặt lại mật khẩu"
      subtitle="Nhập mật khẩu mới cho tài khoản CoVie của bạn sau khi đã xác thực danh tính qua Google."
      submitLabel="Cập nhật mật khẩu"
      successToast="Đặt lại mật khẩu thành công!"
      restartIntent="PASSWORD_RESET"
      restartHint="Nếu phiên đặt lại mật khẩu đã hết hạn, hãy xác thực Google lại:"
    />
  );
}
