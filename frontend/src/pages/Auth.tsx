import { useMutation } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { api, ApiError } from '../api'
import { safeNext, setSession, useSession, type Session } from '../auth'

export function Login() {
  return (
    <AuthForm
      title="Log in"
      endpoint="login"
      switchTo={{ text: 'New here?', label: 'Create an account', path: '/register' }}
      showDemo
      fields={[
        { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
        { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password' },
      ]}
    />
  )
}

export function Register() {
  return (
    <AuthForm
      title="Create account"
      endpoint="register"
      switchTo={{ text: 'Already have an account?', label: 'Log in', path: '/login' }}
      fields={[
        { name: 'name', label: 'Name', type: 'text', autoComplete: 'name' },
        { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
        { name: 'password', label: 'Password (min. 8 characters)', type: 'password', autoComplete: 'new-password' },
        { name: 'password_confirmation', label: 'Repeat password', type: 'password', autoComplete: 'new-password' },
      ]}
    />
  )
}

type Field = { name: string; label: string; type: string; autoComplete: string }
type Props = { title: string; endpoint: string; fields: Field[]; switchTo: { text: string; label: string; path: string }; showDemo?: boolean }

/** One form for login and register. On success: save the session and go back to `next` (the page that sent us here). */
function AuthForm({ title, endpoint, fields, switchTo, showDemo }: Props) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const session = useSession()
  const next = safeNext(params.get('next'))

  // `path` is this form's endpoint, or 'demo' for the demo button (the server makes a throwaway account for this visitor).
  const submit = useMutation({
    mutationFn: ({ path, body }: { path: string; body: Record<string, FormDataEntryValue> }) => api<Session>(path, { method: 'POST', body }),
    onSuccess: (s) => {
      setSession(s)
      navigate(next, { replace: true })
    },
  })

  if (session && !submit.isPending) return <Navigate to={next} replace /> // already logged in

  const error = submit.error instanceof ApiError ? submit.error : null
  const fieldErrors = error?.errors ?? {}
  // Field errors (422) show under their input; anything else (429, 500, network down) gets one message above the button.
  const general = error?.status === 429 ? 'Too many attempts. Wait a minute and try again.'
    : submit.isError && Object.keys(fieldErrors).length === 0 ? 'Something went wrong. Try again.' : null
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    submit.mutate({ path: endpoint, body: Object.fromEntries(new FormData(e.currentTarget)) })
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <title>{`${title} | Kanban`}</title>
      <form onSubmit={onSubmit} noValidate className="rounded-lg bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mb-5 mt-1 text-sm text-slate-600">
          {switchTo.text}{' '}
          <Link to={`${switchTo.path}?next=${encodeURIComponent(next)}`} className="font-semibold text-blue-700 hover:underline">{switchTo.label}</Link>
        </p>

        {fields.map((f) => (
          <Labeled key={f.name} field={f} error={fieldErrors[f.name]?.[0]} />
        ))}
        {general && <p role="alert" className="mb-3 text-sm font-semibold text-red-700">{general}</p>}

        <button disabled={submit.isPending} className="mt-2 w-full rounded-md bg-blue-600 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
          {submit.isPending ? 'Please wait…' : title}
        </button>
        {showDemo && (
          <button type="button" disabled={submit.isPending} onClick={() => submit.mutate({ path: 'demo', body: {} })}
            className="mt-3 w-full rounded-md border border-slate-300 py-2.5 font-semibold hover:bg-slate-50 disabled:opacity-60">
            Use demo account
          </button>
        )}
      </form>
    </main>
  )
}

function Labeled({ field: f, error }: { field: Field; error?: string }) {
  const id = `field-${f.name}`
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{f.label}</label>
      <input id={id} name={f.name} type={f.type} autoComplete={f.autoComplete} required aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`w-full rounded-md border px-3 py-2 ${error ? 'border-red-600' : 'border-slate-300'}`} />
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  )
}
