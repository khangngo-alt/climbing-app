import { TAKEN_USERNAMES } from '../data/seed';
import { useAccount } from '../lib/account';
import { usernameProblem } from '../lib/logic';

/** Username input that says right away what's wrong. Capitals become lowercase as you type. */
export function UsernameField({ value, onChange }: { value: string; onChange: (username: string) => void }) {
  const demo = useAccount().mode === 'demo'; // with accounts, the server knows which ones are taken
  const problem = value ? usernameProblem(value, demo ? TAKEN_USERNAMES : []) : null;
  return (
    <>
      <div className="flex min-h-11 items-center rounded-lg bg-raised px-3 text-base">
        <span className="text-muted">@</span>
        <input
          className="min-h-11 min-w-0 flex-1 bg-transparent"
          value={value}
          onChange={(e) => onChange(e.target.value.trim().toLowerCase())}
          maxLength={20}
          aria-label="Username"
          aria-invalid={problem !== null}
          aria-describedby="username-help"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </div>
      <p id="username-help" role="status" className={`text-[13px] ${problem ? 'text-danger' : 'text-muted'}`}>
        {problem ?? (demo ? 'Letters, numbers, _ and . only. Checked against climbers in this app for now.' : 'Letters, numbers, _ and . only.')}
      </p>
    </>
  );
}
