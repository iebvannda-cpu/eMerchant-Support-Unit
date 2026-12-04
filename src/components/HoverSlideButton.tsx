/*
 * From Uiverse.io by mobinkakei - https://uiverse.io/mobinkakei/ancient-goose-30
 * MIT License, Copyright (c) mobinkakei (Mobeen)
 */

interface HoverSlideButtonProps {
  type?: 'button' | 'submit' | 'reset';
  textOne: string;
  textTwo: string;
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function HoverSlideButton({
  type = 'button',
  textOne,
  textTwo,
  onClick,
  disabled = false,
  ariaLabel,
  className = '',
}: HoverSlideButtonProps) {
  const sizerText = textOne.length >= textTwo.length ? textOne : textTwo;

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel ?? textOne}
      className={`goose-btn ${className}`.trim()}
    >
      <span className="goose-btn-sizer" aria-hidden="true">
        {sizerText}
      </span>
      <span className="goose-btn-text-one">{textOne}</span>
      <span className="goose-btn-text-two" aria-hidden="true">
        {textTwo}
      </span>
    </button>
  );
}
