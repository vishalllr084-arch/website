import { Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';

const VARIANTS = {
  primary: 'bg-brand text-on-brand shadow-card hover:bg-brand-hover',
  secondary: 'border !border-line-strong bg-surface shadow-card hover:bg-sunken',
  danger: 'bg-fail text-white shadow-card hover:brightness-90',
  ghost: 'text-muted hover:bg-ink/6 hover:text-ink',
};
const SIZES = { sm: 'h-7 px-2.5 text-xs', md: 'h-9 px-3.5' };

/** Pass `to` to render a link that looks like a button. */
export function Button({ variant = 'secondary', size = 'md', icon: Icon, busy, to, className = '', children, disabled, ...props }) {
  const classes = `inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:opacity-50 ${SIZES[size]} ${VARIANTS[variant]} ${className}`;
  const content = <>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : Icon && <Icon size={size === 'sm' ? 14 : 16} aria-hidden />}{children}</>;
  if (to) return <Link to={to} className={classes} {...props}>{content}</Link>;
  return <button type="button" className={classes} disabled={disabled || busy} {...props}>{content}</button>;
}

export function IconButton({ icon: Icon, label, className = '', size = 16, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} className={`inline-grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-ink/6 hover:text-ink disabled:opacity-40 ${className}`} {...props}>
      <Icon size={size} aria-hidden />
    </button>
  );
}
