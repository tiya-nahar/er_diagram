import { Link } from './Link';

export function Logo() {
  return (
    <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 text-xl font-bold">
      <svg aria-hidden width="28" height="28" viewBox="0 0 30 30">
        <path d="M15 2 28 15 15 28 2 15z" fill="#f9b115" stroke="#10131a" strokeWidth="2" />
      </svg>
      ER Genie
    </Link>
  );
}
