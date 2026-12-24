import { type FormEvent, useState } from 'react'
import { errorMessage } from '../lib/errors.ts'
import { pb } from '../lib/pocketbase.ts'

type Props = {
  onAuthenticated: (userId: string) => void
}

const fieldClass =
  'w-full rounded-xl border border-line bg-panel px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/15'
const labelClass = 'mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-muted'

const LoginForm = ({ onAuthenticated }: Props) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !email.trim() || !password) return
    setBusy(true)
    setError('')
    try {
      await pb.collection('users').authWithPassword(email.trim(), password)
      const userId = pb.authStore.record?.id
      if (!userId) throw new Error('Brak użytkownika w odpowiedzi logowania.')
      onAuthenticated(userId)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10 text-ink">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-forest text-sm font-bold text-cream">03</span>
          <div>
            <p className="text-lg font-semibold tracking-tight">03_Tasks</p>
            <p className="text-sm text-muted">Twoje zadania, także offline.</p>
          </div>
        </div>
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-line bg-panel p-6 shadow-[0_8px_30px_rgba(28,25,23,0.06)] sm:p-7"
        >
          <h1 className="text-2xl font-semibold tracking-tight">Zaloguj się</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Konto tworzy się w panelu PocketBase. Po zalogowaniu capture działa też bez sieci.
          </p>
          <div className="mt-6 space-y-4">
            <label className="block">
              <span className={labelClass}>Email</span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="block">
              <span className={labelClass}>Hasło</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={fieldClass}
              />
            </label>
            {error ? (
              <p className="rounded-xl border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
            ) : null}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Logowanie...' : 'Zaloguj się'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export { LoginForm }
