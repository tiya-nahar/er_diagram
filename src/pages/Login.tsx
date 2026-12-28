import { useState, type ComponentProps } from 'react';
import { Link } from '../components/Link';
import { Logo } from '../components/Logo';
import { cameFrom, go } from '../route';
import { useAccountStore } from '../store/account';

type Mode = 'login' | 'register';

const TABS = [
  { id: 'login', label: 'Log in' },
  { id: 'register', label: 'Register' },
] as const;

/** Where to go afterwards: back to the design they were in, or to their designs. */
const next = () => (cameFrom() === '/design' ? '/design' : '/designs');

export function Login() {
  const user = useAccountStore((state) => state.user);
  const { login, register } = useAccountStore.getState();
  const [mode, setMode] = useState<Mode>('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [isVisible, setIsVisible] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isNew = mode === 'register';

  const fieldFor = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (event: { target: { value: string } }) =>
      setForm({ ...form, [key]: event.target.value }),
  });

  const submit = async () => {
    setIsBusy(true);
    setProblem(null);
    const failed = await (isNew ? register(form) : login(form));
    setIsBusy(false);
    if (failed) setProblem(failed);
    else go(next());
  };

  return (
    <div className="squared-paper flex min-h-screen flex-col items-center gap-6 bg-white px-4 py-8 text-ink">
      <Logo />
      <main className="w-full max-w-md space-y-5 rounded-2xl border-2 border-ink bg-white p-6 sm:p-8">
        <h1 className="font-hand text-4xl font-bold leading-tight">
          {isNew ? 'Keep your designs' : 'Welcome back'}
        </h1>
        {user && !isBusy ? (
          <p>
            You are logged in as <b>{user.name}</b>.{' '}
            <Link to="/designs" className="font-semibold underline underline-offset-4">
              Go to my designs
            </Link>
          </p>
        ) : (
          <>
            <p>
              {isNew
                ? 'With a free account your designs are there on every device, and you can ask the AI assistant.'
                : 'Log in to see your designs on this device.'}
            </p>
            <div className="flex rounded-xl border border-slate-400 p-1">
              {TABS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={mode === id}
                  onClick={() => {
                    setMode(id);
                    setProblem(null);
                  }}
                  className={`min-h-11 flex-1 rounded-lg transition ${
                    mode === id ? 'bg-amber-soft' : 'hover:bg-slate-100'
                  }`}
                >
                  <b className="font-semibold">{label}</b>
                </button>
              ))}
            </div>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              {isNew && (
                <Field label="Your name" autoComplete="name" maxLength={80} {...fieldFor('name')} />
              )}
              <Field label="Email" type="email" autoComplete="email" {...fieldFor('email')} />
              <div>
                <Field
                  label="Password"
                  type={isVisible ? 'text' : 'password'}
                  autoComplete={isNew ? 'new-password' : 'current-password'}
                  minLength={isNew ? 8 : undefined}
                  maxLength={200}
                  {...fieldFor('password')}
                />
                <label className="mt-2 inline-flex min-h-8 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isVisible}
                    onChange={(event) => setIsVisible(event.target.checked)}
                    className="size-4 accent-ink"
                  />
                  Show password
                </label>
              </div>
              {isNew && (
                <p className="text-sm text-slate-700">
                  At least 8 characters. It cannot be reset yet, so keep it somewhere safe.
                </p>
              )}
              {problem && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
                  {problem}
                </p>
              )}
              <button
                type="submit"
                disabled={isBusy}
                className="min-h-12 w-full rounded-xl border-2 border-ink bg-amber-brand transition hover:bg-amber-soft disabled:opacity-60"
              >
                <b className="font-semibold">
                  {isBusy ? 'One moment…' : isNew ? 'Create account' : 'Log in'}
                </b>
              </button>
            </form>
            {isNew && (
              <p className="text-sm text-slate-700">
                We keep your name, email and designs, and your password only in scrambled form.
                Deleting your account deletes all of it.
              </p>
            )}
          </>
        )}
      </main>
      {!user && (
        <Link
          to={next()}
          className="bg-white px-3 font-semibold leading-[44px] underline underline-offset-4"
        >
          Continue without an account
        </Link>
      )}
    </div>
  );
}

function Field({ label, ...input }: { label: string } & ComponentProps<'input'>) {
  return (
    <label className="block font-semibold">
      {label}
      <input
        required
        {...input}
        className="mt-1.5 block h-12 w-full rounded-xl border border-slate-500 px-4 font-normal outline-none focus:border-ink focus:ring-2 focus:ring-amber-brand"
      />
    </label>
  );
}
