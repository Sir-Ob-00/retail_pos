import { useSearchParams } from 'react-router'
import ForgotPasswordPage from './ForgotPasswordPage'

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() || undefined
  return <ForgotPasswordPage initialToken={token} />
}

export default ResetPasswordPage
