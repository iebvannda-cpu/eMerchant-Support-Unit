/*
 * From Uiverse.io by shokat_2650 - https://uiverse.io/shokat_2650/massive-snail-29
 * MIT License, Copyright (c) shokat_2650 (Shokat Javed)
 */
import type { ReactNode } from 'react';

interface LiquidGlassButtonProps {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  ariaLabel?: string;
  ariaCurrent?: 'page' | 'step' | 'location' | 'date' | 'time' | 'true' | 'false';
  ariaPressed?: boolean;
  title?: string;
  size?: 'sm' | 'md' | 'nav' | 'nav-collapsed';
  variant?: 'default' | 'nav';
  accent?: 'neutral' | 'lime';
  active?: boolean;
  block?: boolean;
  dataTestId?: string;
  className?: string;
  wrapClassName?: string;
}

export function LiquidGlassButton({
  children,
  onClick,
  type = 'button',
  disabled = false,
  ariaLabel,
  ariaCurrent,
  ariaPressed,
  title,
  size = 'md',
  variant = 'default',
  accent = 'neutral',
  active = false,
  block = false,
  dataTestId,
  className = '',
  wrapClassName = '',
}: LiquidGlassButtonProps) {
  return (
    <div
      data-block={block ? 'true' : undefined}
      data-variant={variant}
      data-active={active ? 'true' : undefined}
      className={`snail-btn-wrap ${wrapClassName}`.trim()}
    >
      <button
        type={type}
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-current={ariaCurrent}
        aria-pressed={ariaPressed}
        title={title}
        data-testid={dataTestId}
        data-size={size}
        data-variant={variant}
        data-accent={accent !== 'neutral' ? accent : undefined}
        data-active={active ? 'true' : undefined}
        className={`snail-btn ${className}`.trim()}
      >
        <span className="snail-btn-inner">{children}</span>
      </button>
      <div className="snail-btn-shadow" aria-hidden="true" />
    </div>
  );
}
