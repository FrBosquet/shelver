import { useEffect, useState } from 'react'
import { accountCallbackURL, authClient, clearAccountLink, loadAuthMethods, readAccountLink, type AccountLink, type AuthMethods } from './authClient'
import { AccountDialog, type AccountDialogMode } from './AccountDialog'

type DialogState = { mode: AccountDialogMode; token?: string; message?: string }

// Read once per page load: the URL is cleaned right after so a reload cannot reuse a one-time token.
const initialLink = readAccountLink(new URL(window.location.href))

function dialogFromLink(link: AccountLink | null): DialogState | null {
  if (link?.kind === 'reset-password') return { mode: 'reset', token: link.token }
  if (link?.kind === 'error') return { mode: 'sign-in', message: link.message }
  return null
}

/** Optional account entry point in the sidebar. Hidden when the server has no accounts. */
export function AccountControl() {
  const [methods, setMethods] = useState<AuthMethods | null>(null)
  const [dialog, setDialog] = useState<DialogState | null>(() => dialogFromLink(initialLink))
  const [notice, setNotice] = useState<string | null>(initialLink?.kind === 'verified' ? 'Email confirmed. You are signed in.' : null)
  const [signingOut, setSigningOut] = useState(false)
  const session = authClient.useSession()
  const user = session.data?.user

  useEffect(() => {
    const controller = new AbortController()
    void loadAuthMethods(controller.signal).then((loaded) => { if (!controller.signal.aborted) setMethods(loaded) })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (initialLink) window.history.replaceState(window.history.state, '', clearAccountLink(new URL(window.location.href)))
  }, [])

  if (!methods?.accounts) return null

  async function signOut() {
    setSigningOut(true)
    try { await authClient.signOut() } finally { setSigningOut(false) }
  }

  return (
    <>
      {user ? <div className="account-panel">
        <span className="account-avatar" aria-hidden="true">{(user.name || user.email).trim().charAt(0).toUpperCase()}</span>
        <div className="account-identity"><strong title={user.name}>{user.name || 'Your account'}</strong><span title={user.email}>{user.email}</span></div>
        <button className="account-sign-out" disabled={signingOut} onClick={() => void signOut()}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
      </div> : <div className="account-panel signed-out">
        <p>Your covers stay in this browser. An account is optional.</p>
        <button disabled={session.isPending} onClick={() => setDialog({ mode: 'sign-in' })}>Sign in</button>
        <button className="account-link" disabled={session.isPending} onClick={() => setDialog({ mode: 'sign-up' })}>Create account</button>
      </div>}
      {notice && <div className="export-toast">
        <div role="status"><strong>Welcome to Game Shelver</strong><p>{notice}</p></div>
        <div className="export-toast-actions"><span /><button onClick={() => setNotice(null)}>Dismiss</button></div>
      </div>}
      {dialog && <AccountDialog key={`${dialog.mode}:${dialog.token ?? ''}`} initialMode={dialog.mode} token={dialog.token} initialMessage={dialog.message} google={methods.google}
        verificationCallbackURL={accountCallbackURL('verified')} resetCallbackURL={accountCallbackURL('reset-password')}
        onSignedIn={(message) => { setDialog(null); if (message) setNotice(message) }} onClose={() => setDialog(null)} />}
    </>
  )
}
