import { ArrowRight } from 'lucide-react';
import { DiagramPicture } from '../components/DiagramPicture';
import { Link } from '../components/Link';
import { Logo } from '../components/Logo';
import { examples, lendingModel } from '../model/examples';
import { go } from '../route';
import { useAccountStore } from '../store/account';
import { openExample } from '../store/openExample';

const WIDTH = 'mx-auto max-w-[1160px] px-6';
const HEADING = 'text-3xl font-bold leading-tight tracking-tight sm:text-[40px]';
const BUTTON =
  'inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl border-2 border-ink px-5 font-semibold transition';

const PARTS = [
  {
    shape: <rect x="2" y="8" width="116" height="60" />,
    title: 'Things',
    text: 'Add what you store, such as a book or a member, and what identifies each one.',
  },
  {
    shape: <path d="M60 2 118 38 60 74 2 38z" />,
    title: 'Links',
    text: 'Say how they connect and how many of each. The keys work themselves out.',
  },
  {
    shape: <ellipse cx="60" cy="38" rx="58" ry="30" />,
    title: 'Details',
    text: 'Titles, dates, phone numbers. They end up as columns in your SQL.',
  },
];

const RESULTS = [
  ['A neat diagram', "Chen or Crow's Foot, whichever your course uses. Download it as a picture or a PDF."],
  ['Checked for mistakes', 'Missing keys, entities joined to nothing, weak entities without an owner: each one is explained and opens where you fix it.'],
  ['The SQL as well', 'PostgreSQL tables with primary and foreign keys, made from the same design.'],
];

const SQL = `CREATE TABLE book (
  isbn     VARCHAR(13) PRIMARY KEY,
  title    VARCHAR(200) NOT NULL,
  card_no  INTEGER REFERENCES member
);`;

export function Landing() {
  const isLoggedIn = useAccountStore((state) => state.user !== null);
  return (
    <div className="bg-white text-[17px] text-ink">
      <header className="sticky top-0 z-20 border-b-2 border-ink bg-white">
        <div className={`${WIDTH} flex flex-wrap items-center gap-x-4 gap-y-2 py-3 font-semibold max-sm:text-[15px] sm:gap-x-7`}>
          <span className="mr-auto"><Logo /></span>
          <a href="#examples" className="leading-[44px]">Examples</a>
          <Link to="/designs" className="leading-[44px]">My designs</Link>
          {!isLoggedIn && <Link to="/login" className="leading-[44px]">Log in</Link>}
        </div>
      </header>

      <main>
        <section className="squared-paper">
          <div className={`${WIDTH} flex flex-col items-center gap-5 pb-12 pt-14 text-center`}>
            <h1 className="max-w-[13em] font-hand text-[clamp(40px,6vw,72px)] font-bold leading-[1.08]">
              The ER diagram your teacher asked for
            </h1>
            <p className="max-w-[34em] bg-white px-3 py-1 text-xl">
              Write down what you want to store. ER Genie draws it neatly, points out what is
              missing and gives you the SQL.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/designs" className={`${BUTTON} bg-amber-brand hover:bg-amber-soft`}>
                Start a diagram <ArrowRight size={20} />
              </Link>
              <a href="#examples" className={`${BUTTON} bg-white hover:bg-amber-pale`}>
                See examples
              </a>
            </div>
            <p className="bg-white px-3 font-medium">Free. No account needed.</p>
            <DiagramPicture model={lendingModel} words className="mt-4 w-full max-w-[860px]" />
          </div>
        </section>

        <section className="border-t-2 border-ink">
          <div className={`${WIDTH} py-16 sm:py-20`}>
            <h2 className={`${HEADING} max-w-[18em]`}>
              You describe the data. The drawing takes care of itself.
            </h2>
            <div className="mt-8 grid gap-9 sm:grid-cols-3">
              {PARTS.map(({ shape, title, text }) => (
                <div key={title}>
                  <svg aria-hidden width="120" height="76" fill="#ffd66b" stroke="#10131a" strokeWidth="2.5">
                    {shape}
                  </svg>
                  <h3 className="mb-2 mt-3 text-2xl font-bold">{title}</h3>
                  <p className="text-slate-700">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-amber-pale">
          <div className={`${WIDTH} py-16 sm:py-20`}>
            <h2 className={`${HEADING} mb-7`}>What you can hand in</h2>
            {RESULTS.map(([title, text]) => (
              <div key={title} className="grid gap-x-8 gap-y-1 border-t-2 border-ink py-5 sm:grid-cols-[1fr_2fr]">
                <h3 className="text-2xl font-bold">{title}</h3>
                <p className="text-lg">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-ink text-white">
          <div className={`${WIDTH} grid items-center gap-10 py-16 sm:py-20 md:grid-cols-2`}>
            <div>
              <h2 className={HEADING}>It works backwards too</h2>
              <p className="mb-4 mt-3 max-w-[28em] text-lg">
                Paste the SQL of a database you already have and see its diagram. It is only
                read, never run.
              </p>
              <Link to="/import" className="font-semibold leading-[44px] underline underline-offset-4">
                Import SQL
              </Link>
            </div>
            <pre className="min-w-0 overflow-x-auto rounded-xl bg-white p-6 text-[15px] leading-relaxed text-ink">
              {SQL}
            </pre>
          </div>
        </section>

        <section id="examples" className="squared-paper scroll-mt-16">
          <div className={`${WIDTH} py-16 sm:py-20`}>
            <h2 className={`${HEADING} mb-7`}>Questions you have probably been given</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {examples.map((example) => (
                <article
                  key={example.model.id}
                  className="flex flex-col gap-2 rounded-xl border-2 border-ink bg-white p-5"
                >
                  <h3 className="text-2xl font-bold">{example.model.name}</h3>
                  <p className="flex-1">{example.about}</p>
                  <button
                    type="button"
                    aria-label={`Open the ${example.model.name} diagram`}
                    onClick={() => {
                      openExample(example);
                      go('/design');
                    }}
                    className="min-h-11 self-start underline underline-offset-4"
                  >
                    <b className="font-semibold">Open this diagram</b>
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-amber-brand">
          <div className={`${WIDTH} flex flex-wrap items-center justify-between gap-6 py-16`}>
            <div>
              <h2 className={HEADING}>Your designs stay with you</h2>
              <p className="mt-2 text-lg">They are saved in your own browser. With a free account you have them on every device.</p>
            </div>
            <Link to="/designs" className={`${BUTTON} bg-ink text-white hover:bg-slate-700`}>
              Start a diagram <ArrowRight size={20} />
            </Link>
          </div>
        </section>
      </main>

      <footer className={`${WIDTH} py-6`}>ER Genie, a free ER diagram maker for PostgreSQL</footer>
    </div>
  );
}
