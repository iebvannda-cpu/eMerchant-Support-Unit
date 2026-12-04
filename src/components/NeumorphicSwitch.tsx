/*
 * From Uiverse.io by mobinkakei - https://uiverse.io/mobinkakei/great-skunk-8
 * MIT License, Copyright (c) mobinkakei (Mobeen)
 */

interface NeumorphicSwitchProps {
  id?: string;
  name?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  labelText?: string;
  labelTextClassName?: string;
  disabled?: boolean;
  className?: string;
}

export function NeumorphicSwitch({
  id,
  name = 'check',
  checked,
  onChange,
  ariaLabel,
  labelText,
  labelTextClassName,
  disabled = false,
  className = '',
}: NeumorphicSwitchProps) {
  return (
    <label
      htmlFor={id}
      data-disabled={disabled ? 'true' : undefined}
      className={`skunk-label ${className}`.trim()}
    >
      <div className="skunk-toggle">
        <input
          id={id}
          name={name}
          type="checkbox"
          role="switch"
          aria-checked={checked}
          aria-label={ariaLabel}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="skunk-toggle-state"
        />
        <div className="skunk-indicator" aria-hidden="true" />
      </div>
      {labelText !== undefined && (
        <span
          className={
            labelTextClassName
              ? `skunk-label-text ${labelTextClassName}`
              : 'skunk-label-text'
          }
        >
          {labelText}
        </span>
      )}
    </label>
  );
}
