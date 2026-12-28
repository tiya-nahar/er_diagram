import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Link } from '../components/Link';
import { go } from '../route';
import { useAccountStore } from '../store/account';

/** Where the designs are kept, and logging in or out. */
export function AccountBox() {
  const { user, problem, logout, deleteAccount } = useAccountStore();
  const [failed, setFailed] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  if (!user) {
    return (
      <div className="rounded-xl bg-slate-100 p-4 text-sm">
        <b className="block">Saved in this browser</b>
        <p className="max-md:hidden">
          Clearing its site data deletes your designs. With a free account you keep them.
        </p>
        <Link to="/login" className="font-semibold leading-[44px] underline underline-offset-4">
          Log in or register
        </Link>
      </div>
    );
  }

  const leave = async (action: () => Promise<string | null>) => {
    setIsBusy(true);
    const message = await action();
    setIsBusy(false);
    setFailed(message);
    if (!message) go('/login');
  };

  return (
    <div className="space-y-2 rounded-xl bg-slate-100 p-4 text-sm">
      <div>
        <b className="block truncate">{user.name}</b>
        <span className="block truncate text-slate-600" title={user.email}>
          {user.email}
        </span>
      </div>
      <p role={failed || problem ? 'alert' : undefined}>
        {failed ??
          (problem
            ? `Not everything is in your account yet: ${problem}`
            : 'Your designs are saved in your account.')}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void leave(logout)}
          className="inline-flex min-h-11 items-center gap-2 underline-offset-4 hover:underline disabled:opacity-60"
        >
          <LogOut size={16} /> <b className="font-semibold">Log out</b>
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => {
            if (
              window.confirm(
                `Delete the account of ${user.email} for good?\n\nThe designs in this browser stay here. Everything in the account is deleted.`
              )
            ) {
              void leave(deleteAccount);
            }
          }}
          className="min-h-11 text-slate-600 underline-offset-4 hover:underline disabled:opacity-60"
        >
          Delete account
        </button>
      </div>
    </div>
  );
}
