import { useEffect, useRef, useState, type FormEvent } from 'react'
import { authClient } from './authClient'

export type AccountDialogMode = 'sign-in' | 'sign-up' | 'forgot' | 'reset' | 'sent'

type Props = {
  initialMode: AccountDialogMode
  token?: string
  initialMessage?: string
  google: boolean
  verificationCallbackURL: string
  resetCallbackURL: string
  onSignedIn: (message?: string) => void
  onClose: () => void
}

type AuthError = { code?: string; message?: string; status?: number } | null

const titles: Record<AccountDialogMode, string> = {
  'sign-in': 'Sign in',
  'sign-up': 'Create your account',
  forgot: 'Reset your password',
  reset: 'Choose a new password',
  sent: 'Check your email',
}

function describeError(error: AuthError): string {
  if (!error) return 'Something went wrong. Try again.'
  if (error.status === 429) return 'Too many attempts. Wait a moment and try again.'
  if (error.code === 'INVALID_EMAIL_OR_PASSWORD') return 'The email or password is not correct.'
  if (error.code === 'PASSWORD_TOO_SHORT') return 'Use at least 8 characters for your password.'
  if (error.code === 'INVALID_TOKEN') return 'This link is invalid or has expired. Request a new one.'
  return error.message || 'Something went wrong. Try again.'
}

const field = (form: FormData, name: string) => String(form.get(name) ?? '')

export function AccountDialog({ initialMode, token, initialMessage, google, verificationCallbackURL, resetCallbackURL, onSignedIn, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState(initialMode)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(initialMessage ?? null)
  const [sentMessage, setSentMessage] = useState('')
  const [email, setEmail] = useState('')

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  function switchMode(next: AccountDialogMode) {
    setMode(next)
    setError(null)
    setSentMessage('')
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try { await action() } catch { setError('Unable to reach the server. Check your connection and try again.') } finally { setBusy(false) }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const address = field(form, 'email').trim()
    if (address) setEmail(address)
    void run(async () => {
      if (mode === 'sign-in') {
        const result = await authClient.signIn.email({ email: address, password: field(form, 'password') })
        if (!result.error) { onSignedIn(); return }
        if (result.error.code === 'EMAIL_NOT_VERIFIED') {
          setSentMessage(`Confirm your email address first. We sent a new confirmation link to ${address}.`)
          setMode('sent')
          return
        }
        setError(describeError(result.error))
      } else if (mode === 'sign-up') {
        const password = field(form, 'password')
        if (password !== field(form, 'confirm')) { setError('The passwords do not match.'); return }
        const result = await authClient.signUp.email({ name: field(form, 'name').trim(), email: address, password, callbackURL: verificationCallbackURL })
        if (result.error) { setError(describeError(result.error)); return }
        setSentMessage(`We sent a confirmation link to ${address}. Open it to finish creating your account.`)
        setMode('sent')
      } else if (mode === 'forgot') {
        const result = await authClient.requestPasswordReset({ email: address, redirectTo: resetCallbackURL })
        if (result.error) { setError(describeError(result.error)); return }
        setSentMessage(`If an account exists for ${address}, we sent it a link to choose a new password.`)
        setMode('sent')
      } else if (mode === 'reset' && token) {
        const password = field(form, 'password')
        if (password !== field(form, 'confirm')) { setError('The passwords do not match.'); return }
        const result = await authClient.resetPassword({ newPassword: password, token })
        if (result.error) { setError(describeError(result.error)); return }
        setSentMessage('Your password has been changed. Sign in with your new password.')
        setMode('sign-in')
      }
    })
  }

  function signInWithGoogle() {
    void run(async () => {
      const origin = window.location.origin
      const result = await authClient.signIn.social({ provider: 'google', callbackURL: `${origin}/`, errorCallbackURL: `${origin}/?account=google` })
      if (result.error) setError(describeError(result.error))
    })
  }

  const passwordFields = (autoComplete: 'current-password' | 'new-password', label = 'Password') => <>
    <label>{label}<input name="password" type="password" required minLength={autoComplete === 'new-password' ? 8 : undefined} maxLength={128} autoComplete={autoComplete} /></label>
    {autoComplete === 'new-password' && <label>Repeat password<input name="confirm" type="password" required minLength={8} maxLength={128} autoComplete="new-password" /></label>}
  </>

  return (
    <dialog ref={dialog} className="account-dialog" aria-labelledby="account-dialog-title" onClose={onClose}>
      <div className="account-dialog-heading">
        <h2 id="account-dialog-title">{titles[mode]}</h2>
        <button type="button" className="account-close" aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
      </div>
      {mode === 'sent' ? <>
        <p className="account-message" role="status">{sentMessage}</p>
        <p className="account-hint">The link expires in one hour. Check your spam folder if it does not arrive.</p>
        <div className="account-actions"><button type="button" className="primary" onClick={() => switchMode('sign-in')}>Back to sign in</button></div>
      </> : <>
        {mode === 'sign-in' && sentMessage && <p className="account-message" role="status">{sentMessage}</p>}
        {(mode === 'sign-in' || mode === 'sign-up') && google && <>
          <button type="button" className="account-google" disabled={busy} onClick={signInWithGoogle}><GoogleMark />Continue with Google</button>
          <p className="account-divider"><span>or with email</span></p>
        </>}
        {mode === 'forgot' && <p className="account-hint">Enter the email address of your account and we will send you a link to choose a new password.</p>}
        <form className="account-form" onSubmit={submit}>
          {mode === 'sign-up' && <label>Name<input name="name" required maxLength={80} autoComplete="name" /></label>}
          {mode !== 'reset' && <label>Email<input name="email" type="email" required defaultValue={email} autoComplete="email" /></label>}
          {mode === 'sign-in' && passwordFields('current-password')}
          {mode === 'sign-up' && passwordFields('new-password')}
          {mode === 'reset' && passwordFields('new-password', 'New password')}
          {error && <p className="account-error" role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Please wait…' : { 'sign-in': 'Sign in', 'sign-up': 'Create account', forgot: 'Send reset link', reset: 'Change password' }[mode]}</button>
        </form>
        <div className="account-switch">
          {mode === 'sign-in' && <><button type="button" className="account-link" onClick={() => switchMode('forgot')}>Forgot your password?</button><button type="button" className="account-link" onClick={() => switchMode('sign-up')}>Create an account</button></>}
          {mode === 'sign-up' && <button type="button" className="account-link" onClick={() => switchMode('sign-in')}>Already have an account? Sign in</button>}
          {(mode === 'forgot' || mode === 'reset') && <button type="button" className="account-link" onClick={() => switchMode('sign-in')}>Back to sign in</button>}
        </div>
      </>}
    </dialog>
  )
}

function GoogleMark() {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 48 48">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
}
