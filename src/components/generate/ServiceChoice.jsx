import { Cloud, Laptop, RefreshCw } from 'lucide-react';
import { Button } from '../common/Button';
import { Notice } from '../import/parts';

/** Which AI writes the test cases. Where the text goes is the most important thing to know here, so it is on the choice itself. */
export function ServiceChoice({ status, value, onChange, consent, onConsent, onRetry, error }) {
  if (!status) return <p className="text-muted" role="status">Checking what is available.</p>;
  if (!status.local && !status.claude) {
    return (
      <Notice level="review">
        No AI service is running. There are two ways to add one, and both are explained in README.md under “AI features”:
        <span className="mt-2 block"><strong>On this computer:</strong> install Ollama and download a model. The text never leaves the computer.</span>
        <span className="mt-1 block"><strong>Claude:</strong> sign in to Anthropic on the computer that runs TestDeck. Faster and more thorough, but the text is sent to Anthropic.</span>
        <span className="mt-3 block"><Button size="sm" icon={RefreshCw} onClick={onRetry}>Check again</Button></span>
      </Notice>
    );
  }
  const options = [
    status.local && { id: 'local', icon: Laptop, title: 'On this computer', note: `${status.local.model}. Nothing is sent to the internet. Slower: often a minute or more for each test case.` },
    status.claude && { id: 'claude', icon: Cloud, title: 'Claude', note: `${status.claude.model}. Faster and more thorough. The text is sent to Anthropic.` },
  ].filter(Boolean);
  return (
    <div>
      <div role="radiogroup" aria-label="AI service" className="grid gap-2">
        {options.map(({ id, icon: Icon, title, note }) => {
          const on = value === id;
          return (
            <button key={id} type="button" role="radio" aria-checked={on} onClick={() => onChange(id)} className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${on ? '!border-brand bg-tint' : '!border-line-strong hover:bg-sunken'}`}>
              <Icon size={18} className={`mt-0.5 shrink-0 ${on ? 'text-brand' : 'text-muted'}`} aria-hidden />
              <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-[0.8125rem] text-muted">{note}</span></span>
              <span className={`mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full border-[1.5px] ${on ? '!border-brand' : '!border-line-strong'}`} aria-hidden>{on && <span className="size-2.5 rounded-full bg-brand" />}</span>
            </button>
          );
        })}
      </div>
      {value === 'claude' && (
        <label className={`mt-2 flex cursor-pointer items-start gap-3 rounded-xl border bg-sunken px-3.5 py-3 ${error ? '!border-fail' : ''}`}>
          <input type="checkbox" className="mt-0.5" aria-invalid={!!error} aria-describedby={error ? 'consent-error' : undefined} checked={consent} onChange={(e) => onConsent(e.target.checked)} />
          <span className="text-[0.8125rem]">I may share this with Anthropic: the requirement, the module and enhancement names, and the names of up to 100 test cases of this module. Nothing else is sent.</span>
        </label>
      )}
      {error && <p id="consent-error" className="mt-1 text-fail">{error}</p>}
    </div>
  );
}
