import { z } from 'zod'

export const passwordSchema = z
  .string()
  .min(8, 'Mật khẩu tối thiểu 8 ký tự')
  .max(64, 'Tối đa 64 ký tự')
  .regex(/[a-z]/, 'Cần ít nhất một chữ thường')
  .regex(/[A-Z]/, 'Cần ít nhất một chữ hoa')
  .regex(/\d/, 'Cần ít nhất một chữ số')

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^(\+?84|0)[\d\s.]{8,12}$/, 'Số điện thoại không hợp lệ')
