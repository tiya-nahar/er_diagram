import { create } from 'zustand';
import { postJson } from '../api';
import { applyOperations, type ModelOperation } from '../model';
import { NO_ANSWER } from './account';
import { useDesignStore } from './designStore';

export interface Proposal {
  /** The changes in words, and the same as operations. */
  changes: string[];
  operations: ModelOperation[];
  decision: 'open' | 'accepted' | 'discarded';
}

export interface Turn {
  role: 'user' | 'assistant';
  text: string;
  proposal?: Proposal;
}

interface Answer {
  reply: string;
  changes: string[];
  operations: ModelOperation[];
  questions_left: number;
}

interface AssistantState {
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
  /** What the user is writing, kept while they log in or look at another page. */
  draft: string;
  setDraft: (draft: string) => void;
  /** The conversation is about one design and starts again with another. */
  designId: string | null;
  turns: Turn[];
  waitingFor: string | null;
  problem: string | null;
  questionsLeft: number | null;
  /** Puts the question back into the draft when no answer came. */
  ask: (question: string) => Promise<void>;
  decide: (turn: Turn, decision: 'accepted' | 'discarded') => void;
}

const REMEMBERED_TURNS = 10;

/** The AI should also know what became of its proposals. */
const forTheAi = ({ role, text, proposal }: Turn) => ({
  role,
  text: (proposal
    ? `${text}\nProposed (${proposal.decision}): ${proposal.changes.join('; ')}`
    : text
  ).slice(0, 6000),
});

export const useAssistantStore = create<AssistantState>((set, get) => ({
  isOpen: false,
  setOpen: (isOpen) => set({ isOpen }),
  draft: '',
  setDraft: (draft) => set({ draft }),
  designId: null,
  turns: [],
  waitingFor: null,
  problem: null,
  questionsLeft: null,

  ask: async (question) => {
    const { model } = useDesignStore.getState();
    const before = get().designId === model.id ? get().turns : [];
    set({ designId: model.id, turns: before, waitingFor: question, problem: null, draft: '' });

    const result = await postJson<Answer>('/assistant', {
      message: question,
      design: model,
      history: before.slice(-REMEMBERED_TURNS).map(forTheAi),
    });
    if (get().designId !== model.id) return;
    if (result.status !== 'ok') {
      const problem =
        result.status === 'offline' ? NO_ANSWER : (result.message ?? 'Please ask something shorter.');
      set({ waitingFor: null, problem, draft: get().draft || question });
      return;
    }

    const { reply, changes, operations, questions_left } = result.data;
    // The same rules as for any other change decide whether this one is possible.
    const checked = applyOperations(useDesignStore.getState().model, operations);
    const answer: Turn = { role: 'assistant', text: reply };
    if (operations.length > 0 && checked.ok) {
      answer.proposal = { changes, operations, decision: 'open' };
    }
    set({
      turns: [...before, { role: 'user', text: question }, answer],
      waitingFor: null,
      questionsLeft: questions_left,
      problem: checked.ok
        ? null
        : `This proposal does not fit your design: ${checked.message} Please ask in other words.`,
    });
  },

  decide: (turn, decision) => {
    const { proposal } = turn;
    if (!proposal) return;
    // One step, so one Undo takes all of it back.
    if (decision === 'accepted' && !useDesignStore.getState().run(...proposal.operations)) return;
    set({
      turns: get().turns.map((t) => (t === turn ? { ...t, proposal: { ...proposal, decision } } : t)),
    });
  },
}));
