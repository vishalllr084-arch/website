import { Bot } from 'lucide-react';

/** Says that a script gave this result, and which. Nothing for results of a person. */
export function AutomatedBy({ result: { automated } }) {
  if (!automated) return null;
  return (
    <p className="flex items-start gap-1.5 text-muted">
      <Bot size={15} className="mt-0.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">Automated: {automated.names.join(', ')}{automated.seconds > 0 && `, ${automated.seconds} s`}, from {automated.file}</span>
    </p>
  );
}
