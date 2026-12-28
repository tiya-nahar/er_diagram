import { useEffect, useRef } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { useAccountStore } from '../../store/account';
import { useAssistantStore, type Turn } from '../../store/assistant';
import { useDesignStore } from '../../store/designStore';
import { Link } from '../Link';

const FOR_A_NEW_DESIGN = [
  'Make an ER diagram for a library',
  'Make an ER diagram for a hospital',
];
const FOR_ANY_DESIGN = ['Is anything missing in my design?', 'Explain my design in simple words'];

/** A chat about the open design. The AI only proposes; the user accepts or not. */
export function AssistantPanel({ onFirstAccepted }: { onFirstAccepted: () => void }) {
  const user = useAccountStore((state) => state.user);
  const { setOpen } = useAssistantStore.getState();

  return (
    <aside
      aria-label="AI assistant"
      className="flex min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white max-lg:fixed max-lg:inset-3 max-lg:z-40 max-lg:shadow-2xl lg:w-96 lg:shrink-0"
    >
      <div className="flex items-center gap-2 border-b border-slate-200 py-2 pl-5 pr-2">
        <Sparkles size={18} />
        <h2 className="flex-1 font-semibold">AI assistant</h2>
        <button
          type="button"
          aria-label="Close the assistant"
          onClick={() => setOpen(false)}
          className="rounded-xl p-2.5 text-slate-600 transition hover:bg-slate-100"
        >
          <X size={18} />
        </button>
      </div>
      {user ? (
        <Chat onFirstAccepted={onFirstAccepted} />
      ) : (
        <div className="space-y-4 p-5 text-sm">
          <p>
            Describe your database in your own words, and the assistant proposes the entities and
            relationships. It also answers questions about your design.
          </p>
          <p>It needs a free account, because there is a limit to the questions per day.</p>
          <Link
            to="/login"
            className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-4 font-semibold text-white transition hover:bg-slate-700"
          >
            Log in or register
          </Link>
        </div>
      )}
    </aside>
  );
}

function Chat({ onFirstAccepted }: { onFirstAccepted: () => void }) {
  const model = useDesignStore((state) => state.model);
  const assistant = useAssistantStore();
  const isThisDesign = assistant.designId === model.id;
  const turns = isThisDesign ? assistant.turns : [];
  const waitingFor = isThisDesign ? assistant.waitingFor : null;
  const problem = isThisDesign ? assistant.problem : null;
  const { draft, setDraft } = assistant;
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [turns.length, waitingFor, problem]);

  const send = (question: string) => {
    if (question.trim() && !waitingFor) void assistant.ask(question.trim());
  };

  return (
    <>
      <div aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-sm">
        {turns.length === 0 && !waitingFor && (
          <div className="space-y-3">
            <p>
              Tell me what you want to store, or ask about your design. Any language is fine. You
              see every change before it is made.
            </p>
            {(model.entities.length === 0 ? FOR_A_NEW_DESIGN : FOR_ANY_DESIGN).map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => send(example)}
                className="block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-left transition hover:border-slate-900 hover:bg-slate-50"
              >
                {example}
              </button>
            ))}
          </div>
        )}
        {turns.map((turn, i) =>
          turn.role === 'user' ? (
            <Question key={i} text={turn.text} />
          ) : (
            <Reply key={i} turn={turn} onFirstAccepted={onFirstAccepted} />
          )
        )}
        {waitingFor && (
          <>
            <Question text={waitingFor} />
            <p role="status" className="animate-pulse text-slate-600">
              Thinking… this can take up to half a minute.
            </p>
          </>
        )}
        {problem && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-red-800">
            {problem}
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        className="space-y-2 border-t border-slate-200 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          send(draft);
        }}
      >
        <textarea
          aria-label="Your message"
          placeholder="For example: a student can join many courses"
          rows={3}
          maxLength={4000}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // Enter also confirms a word while typing Hindi and other languages.
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            send(draft);
          }}
          className="block w-full resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-slate-600">
            {assistant.questionsLeft !== null && `${assistant.questionsLeft} questions left today`}
          </span>
          <button
            type="submit"
            disabled={!draft.trim() || waitingFor !== null}
            className="min-h-10 rounded-xl bg-slate-900 px-5 text-white transition hover:bg-slate-700 disabled:opacity-40"
          >
            <span className="text-sm font-semibold">Send</span>
          </button>
        </div>
        <p className="text-xs text-slate-600">
          Google Gemini reads your message and this design, and Google may use them to improve its
          products. Leave out private details. It can be wrong.
        </p>
      </form>
    </>
  );
}

function Question({ text }: { text: string }) {
  return (
    <p className="ml-8 whitespace-pre-wrap break-words rounded-2xl bg-amber-soft px-3.5 py-2.5">
      {text}
    </p>
  );
}

function Reply({ turn, onFirstAccepted }: { turn: Turn; onFirstAccepted: () => void }) {
  const isEmpty = useDesignStore((state) => state.model.entities.length === 0);
  const { decide } = useAssistantStore.getState();
  const { text, proposal } = turn;
  return (
    <div className="mr-4 space-y-3 rounded-2xl bg-slate-100 px-3.5 py-2.5">
      <p className="whitespace-pre-wrap break-words">{text}</p>
      {proposal && (
        <>
          <ul className="space-y-1.5 rounded-xl bg-white p-3">
            {proposal.changes.map((change, i) => (
              <li key={i} className="break-words border-slate-200 not-last:border-b not-last:pb-1.5">
                {change}
              </li>
            ))}
          </ul>
          {proposal.decision === 'open' ? (
            <div className="flex gap-2 pb-1">
              <button
                type="button"
                onClick={() => {
                  decide(turn, 'accepted');
                  if (isEmpty) onFirstAccepted();
                }}
                className="min-h-10 flex-1 rounded-xl border-2 border-slate-900 bg-amber-brand px-3 transition hover:bg-amber-soft"
              >
                <span className="text-sm font-semibold">Accept</span>
              </button>
              <button
                type="button"
                onClick={() => decide(turn, 'discarded')}
                className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 transition hover:bg-slate-50"
              >
                <span className="text-sm font-semibold">Discard</span>
              </button>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-slate-600">
              {proposal.decision === 'accepted' ? (
                <>
                  <Check size={15} /> Added to your design. Undo takes it back.
                </>
              ) : (
                'Discarded. Nothing was changed.'
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
}
