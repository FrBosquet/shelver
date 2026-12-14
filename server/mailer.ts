export type Mail = { to: string; subject: string; text: string; html: string }
export type Mailer = (mail: Mail) => Promise<void>

type MailerOptions = { resendApiKey?: string; from: string; production: boolean; fetch?: typeof fetch; log?: (message: string) => void }

/** Sends transactional email through Resend, or prints it to the console during development. */
export function createMailer({ resendApiKey, from, production, fetch: send = fetch, log = console.info }: MailerOptions): Mailer {
  if (!resendApiKey) {
    if (production) return async () => { throw new Error('Email delivery is not configured.') }
    return async (mail) => { log(`\n[auth] Email to ${mail.to}: ${mail.subject}\n${mail.text}\n`) }
  }
  return async (mail) => {
    const response = await send('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    })
    if (!response.ok) throw new Error(`Email delivery failed with status ${response.status}.`)
  }
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

function linkMail(to: string, subject: string, intro: string, action: string, url: string, outro: string): Mail {
  return {
    to,
    subject,
    text: `${intro}\n\n${action}: ${url}\n\n${outro}`,
    html: `<p>${escapeHtml(intro)}</p><p><a href="${escapeHtml(url)}">${escapeHtml(action)}</a></p><p>${escapeHtml(outro)}</p>`,
  }
}

export const verificationMail = (to: string, url: string) => linkMail(
  to, 'Confirm your Game Shelver account', 'Welcome to Game Shelver. Confirm your email address to finish creating your account.',
  'Confirm email', url, 'If you did not create an account, you can ignore this email.',
)

export const resetPasswordMail = (to: string, url: string) => linkMail(
  to, 'Reset your Game Shelver password', 'Someone asked to reset the password for your Game Shelver account.',
  'Choose a new password', url, 'The link expires in one hour. If you did not ask for it, you can ignore this email.',
)
