import { useState, type ReactNode } from 'react';

const INPUT =
  'min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-amber-400';

/**
 * Saves on Enter or when focus leaves, not on every key press, so half-typed
 * names are never checked. A refused value goes back to what it was.
 */
export function TextField({
  label,
  value,
  onSave,
  placeholder,
  className = '',
}: {
  label: string;
  value: string;
  onSave: (value: string) => boolean;
  placeholder?: string;
  className?: string;
}) {
  return (
    <input
      key={value}
      aria-label={label}
      title={label}
      defaultValue={value}
      placeholder={placeholder}
      className={`${INPUT} ${className}`}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          event.currentTarget.value = value;
          event.currentTarget.blur();
        }
      }}
      onBlur={(event) => {
        const input = event.currentTarget;
        if (input.value.trim() === value) input.value = value;
        else if (!onSave(input.value)) input.value = value;
      }}
    />
  );
}

/** One-line "type a name and press Enter" form that stays ready for the next. */
export function QuickAdd({
  placeholder,
  button,
  onAdd,
}: {
  placeholder: string;
  button: string;
  onAdd: (name: string) => boolean;
}) {
  const [name, setName] = useState('');

  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (onAdd(name)) setName('');
      }}
    >
      <input
        aria-label={placeholder}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={placeholder}
        className={`${INPUT} flex-1`}
      />
      <button
        type="submit"
        disabled={!name.trim()}
        className="shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-40"
      >
        {button}
      </button>
    </form>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  className = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <select
      aria-label={label}
      title={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${INPUT} ${className}`}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function CheckField({
  checked,
  onChange,
  disabled = false,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <label
      className={`flex items-center gap-2 text-sm text-slate-700 ${disabled ? 'opacity-40' : ''}`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 shrink-0 accent-amber-500"
      />
      <span>{children}</span>
    </label>
  );
}
