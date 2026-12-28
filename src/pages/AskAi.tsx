import { Sparkles } from 'lucide-react';
import { go } from '../route';
import { useAccountStore } from '../store/account';
import { useAssistantStore } from '../store/assistant';
import { useDesignStore } from '../store/designStore';

/** Starts a new design from a few words. The assistant's proposal opens beside it. */
export function AskAi() {
  const isLoggedIn = useAccountStore((state) => state.user !== null);
  const draft = useAssistantStore((state) => state.draft);
  const { setDraft, setOpen, ask } = useAssistantStore.getState();

  const submit = () => {
    if (!draft.trim()) return;
    // What they wrote is still here when they come back.
    if (!isLoggedIn) return go('/login');
    useDesignStore.getState().openProject(null);
    setOpen(true);
    go('/design');
    void ask(draft.trim());
  };

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="ask-ai" className="flex items-center gap-2 text-lg font-bold">
        <Sparkles size={20} /> Make it with AI
      </label>
      <div className="flex gap-2 max-sm:flex-col">
        <input
          id="ask-ai"
          value={draft}
          maxLength={4000}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Make an ER diagram for a hotel"
          className="h-13 min-w-0 flex-1 rounded-xl border-2 border-ink px-4 outline-none focus:ring-2 focus:ring-amber-brand max-sm:flex-none"
        />
        <button
          type="submit"
          className="h-13 rounded-xl border-2 border-ink bg-ink px-6 text-white transition hover:bg-slate-700"
        >
          <b className="font-semibold">Make diagram</b>
        </button>
      </div>
      <p className="text-sm text-slate-600">
        {isLoggedIn
          ? 'You see the proposal first and decide. Google Gemini reads what you write, and Google may use it to improve its products.'
          : 'This needs a free account. What you write stays here while you log in.'}
      </p>
    </form>
  );
}
