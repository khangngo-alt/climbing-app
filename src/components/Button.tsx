import type { ReactNode } from 'react';

import { Icon, type IconName } from './Icon';

const KINDS = {
  primary: 'bg-accent text-on-accent',
  secondary: 'bg-raised text-chalk',
  ghost: 'text-chalk',
  danger: 'border border-danger text-danger',
  send: 'bg-send text-on-accent',
};

export type ButtonKind = keyof typeof KINDS;

export function Button({
  children,
  onClick,
  kind = 'secondary',
  icon,
  disabled,
  type = 'button',
  className = '',
  'aria-label': ariaLabel,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  'aria-label'?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      // 44px is Apple's minimum comfortable tap size
      className={`flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-bold active:opacity-70 disabled:opacity-40 ${KINDS[kind]} ${className}`}
    >
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  onClick,
  className = 'text-chalk',
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`flex size-11 shrink-0 items-center justify-center active:opacity-60 ${className}`}
    >
      <Icon name={icon} />
    </button>
  );
}
