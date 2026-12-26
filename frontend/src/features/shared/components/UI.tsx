import { ReactNode } from 'react';
import { Link } from 'wouter';
import { Button as ButtonUI } from '@/features/shared/ui/button';
import { ShoppingBag, ArrowRight, Package, ArrowUpRight, X } from 'lucide-react';
import { cx } from '@/features/shared/lib/utils';

interface StateProps {
  loading?: boolean;
  error?: boolean;
  empty?: string;
  retry?: () => void;
}

export function State({ loading, error, empty, retry }: StateProps) {
  if (loading) return (
    <div className="skeleton-wrap">
      <div className="skeleton" /><div className="skeleton" /><div className="skeleton" />
    </div>
  );
  if (error) return (
    <div className="state">
      <div className="state-icon"><Package /></div>
      <h3>We hit a small snag.</h3>
      <p>That information didn't come through. Try once more.</p>
      <Button kind="line" onClick={retry}>Try again</Button>
    </div>
  );
  if (empty) return (
    <div className="state">
      <div className="state-icon"><ShoppingBag /></div>
      <h3>{empty}</h3>
      <p>There's nothing here just yet. A good place to start is the shop.</p>
      <Link className="text-link" href="/shop">Explore the shop <ArrowRight size={15} /></Link>
    </div>
  );
  return null;
}

interface NoticeProps {
  children: ReactNode;
  error?: boolean;
}

export function Notice({ children, error = false }: NoticeProps) {
  return (
    <div className={cx('notice', error && 'notice-error')} role={error ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

interface ButtonProps {
  children: ReactNode;
  onClick?: () => void;
  kind?: 'dark' | 'light' | 'line' | 'plain';
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function Button({ children, onClick, kind = 'dark', type = 'button', disabled = false, className = '', size = 'md' }: ButtonProps) {
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';
  return (
    <ButtonUI
      data-testid="button-action"
      type={type}
      disabled={disabled}
      onClick={onClick}
      variant={kind === 'dark' ? 'default' : kind === 'light' ? 'outline' : kind === 'line' ? 'outline' : 'ghost'}
      className={cx('btn', sizeClass, className)}
    >
      {children}
    </ButtonUI>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export function Input({ label, ...props }: InputProps) {
  return (
    <label className="field">
      {label && <span>{label}</span>}
      <input {...props} data-testid="input-field" />
    </label>
  );
}

interface SectionHeadProps {
  eyebrow?: string;
  title: string;
  note?: string;
  action?: React.ReactNode;
}

export function SectionHead({ eyebrow, title, note, action }: SectionHeadProps) {
  return (
    <div className="section-head">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2 className="display">{title}</h2>
        {note && <p>{note}</p>}
      </div>
      {action}
    </div>
  );
}