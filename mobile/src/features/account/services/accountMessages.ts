import type { ApiError } from '../../../data/api/contracts';
import { validNewPassword } from '../../../data/auth/validation';

export function newPasswordError(value: string): string | undefined {
  if ([...value].length < 8) return 'Mật khẩu cần ít nhất 8 ký tự';
  if (!validNewPassword(value)) return 'Mật khẩu quá dài.';
}

export function accountErrorMessage(error: ApiError): string {
  switch (error.details?.reason) {
    case 'email_exists':
    case 'user_already_exists': return 'Email này đã được dùng.';
    case 'email_not_confirmed': return 'Email chưa được xác minh.';
    case 'otp_expired': return 'Mã sai hoặc đã hết hạn.';
    case 'email_provider_disabled':
    case 'signup_disabled': return 'Máy chủ chưa bật đăng ký bằng email.';
    case 'invalid_credentials': return 'Email hoặc mật khẩu chưa đúng.';
    case 'current_password_invalid': return 'Mật khẩu hiện tại chưa đúng.';
    case 'weak_password': return 'Mật khẩu chưa đủ mạnh.';
    case 'same_password': return 'Hãy chọn mật khẩu khác với mật khẩu hiện tại.';
    case 'reauthentication_needed': return 'Hãy đăng nhập lại trước khi đổi mật khẩu.';
    case 'google_failed': return 'Chưa đăng nhập được bằng Google. Hãy thử lại.';
  }
  switch (error.messageKey) {
    case 'RATE_LIMITED': return 'Bạn thử quá nhiều lần. Hãy chờ một lát.';
    case 'NETWORK_ERROR':
    case 'TIMEOUT': return 'Chưa nhận được phản hồi. Kiểm tra mạng rồi thử lại.';
    case 'AUTH_REQUIRED': return 'Phiên hoặc mã xác minh đã hết hạn. Hãy bắt đầu lại.';
    case 'VERSION_CONFLICT': return 'Tài khoản vừa thay đổi. Hãy mở lại thao tác.';
    case 'INVALID_INPUT': return 'Thông tin chưa hợp lệ. Hãy kiểm tra lại.';
    case 'MALFORMED_RESPONSE': return 'Phản hồi từ máy chủ không hợp lệ. Hãy thử lại.';
    default: return 'Chưa thể hoàn tất. Hãy thử lại.';
  }
}

/** Rejections the person fixes by editing the form: they are written under a field, never shown as a toast. */
export type AccountFieldReason = 'credentials' | 'email_taken' | 'unconfirmed' | 'code' | 'new_password' | 'current_password';

export function accountFieldReason(error: ApiError): AccountFieldReason | undefined {
  switch (error.details?.reason) {
    case 'invalid_credentials': return 'credentials';
    case 'email_exists':
    case 'user_already_exists': return 'email_taken';
    case 'email_not_confirmed': return 'unconfirmed';
    case 'otp_expired': return 'code';
    case 'weak_password':
    case 'same_password': return 'new_password';
    case 'current_password_invalid': return 'current_password';
    default: return undefined;
  }
}

/** Toast copy for everything else: a short result is one line; a system failure adds the next step. */
export function accountToast(error: ApiError): { title: string; message?: string } {
  const reason = error.details?.reason;
  if (reason === 'email_provider_disabled' || reason === 'signup_disabled' || reason === 'reauthentication_needed') {
    return { title: accountErrorMessage(error) };
  }
  switch (error.messageKey) {
    case 'RATE_LIMITED':
    case 'INVALID_INPUT':
    case 'VERSION_CONFLICT': return { title: accountErrorMessage(error) };
    case 'NETWORK_ERROR':
    case 'TIMEOUT': return { title: 'Mất kết nối', message: 'Kiểm tra mạng rồi thử lại.' };
    case 'AUTH_REQUIRED': return { title: 'Phiên đã hết hạn', message: 'Hãy bắt đầu lại.' };
    default: return { title: 'Có lỗi xảy ra', message: 'Hãy thử lại.' };
  }
}
