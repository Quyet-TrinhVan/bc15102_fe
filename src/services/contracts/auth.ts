import type {
  AuthSession,
  ChangePasswordPayload,
  ForgotPasswordResult,
  LoginPayload,
  ProfileInput,
  ResetPasswordPayload,
  User,
} from '@/types'

/** POST /auth/login, POST /auth/logout, GET /auth/me, POST /auth/forgot-password, POST /auth/reset-password ... */
export interface AuthService {
  login(payload: LoginPayload): Promise<AuthSession>
  logout(): Promise<void>
  /** Kiểm tra phiên hiện tại với máy chủ; trả null nếu hết hạn */
  me(): Promise<AuthSession | null>
  forgotPassword(identifier: string): Promise<ForgotPasswordResult>
  resetPassword(payload: ResetPasswordPayload): Promise<void>
  changePassword(payload: ChangePasswordPayload): Promise<void>
  updateProfile(input: ProfileInput): Promise<User>
}
