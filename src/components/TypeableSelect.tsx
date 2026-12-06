import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface TypeableSelectOption {
  value: string;
  label: string;
  keywords?: string;
  disabled?: boolean;
}

export interface TypeableSelectProps {
  id?: string;
  name?: string;
  value: string;
  options: Array<string | TypeableSelectOption>;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  allowCustom?: boolean;
  className?: string;
  containerClassName?: string;
  emptyMessage?: string;
}

function normalizeOptions(
  options: Array<string | TypeableSelectOption>,
): TypeableSelectOption[] {
  return options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt,
  );
}

function highlightMatches(text: string, query: string): ReactNode {
  const q = query.trim();
  if (!q) return text;
  const tokens = q
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (tokens.length === 0) return text;
  const regex = new RegExp(`(${tokens.join('|')})`, 'ig');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="bg-[#9be92b]/25 text-[var(--text-primary)] font-bold rounded-xs px-0.5"
      >
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    ),
  );
}

export function TypeableSelect({
  id,
  name,
  value,
  options,
  onChange,
  placeholder = 'Type to search...',
  ariaLabel,
  disabled = false,
  allowCustom = false,
  className = '',
  containerClassName = '',
  emptyMessage = 'No matching options',
}: TypeableSelectProps) {
  const generatedId = useId();
  const listboxId = `${id ?? generatedId}-listbox`;

  const normalized = useMemo(() => normalizeOptions(options), [options]);
  const selectedOption = useMemo(
    () => normalized.find((opt) => opt.value === value),
    [normalized, value],
  );
  const committedLabel = selectedOption ? selectedOption.label : value;

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const filtered = useMemo(() => {
    const trimmed = isTyping ? query.trim().toLowerCase() : '';
    if (!trimmed) return normalized;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const scored = normalized
      .map((opt) => {
        const labelLower = opt.label.toLowerCase();
        const valueLower = opt.value.toLowerCase();
        const keywordsLower = (opt.keywords ?? '').toLowerCase();
        const haystack = `${labelLower} ${valueLower} ${keywordsLower}`;
        const matchesAll = tokens.every((token) => haystack.includes(token));
        if (!matchesAll) return null;
        let score = 0;
        if (labelLower === trimmed || valueLower === trimmed) score += 100;
        else if (labelLower.startsWith(trimmed) || valueLower.startsWith(trimmed))
          score += 50;
        else if (tokens.every((t) => labelLower.includes(t))) score += 20;
        return { opt, score };
      })
      .filter((entry): entry is { opt: TypeableSelectOption; score: number } =>
        entry !== null,
      );

    scored.sort((a, b) => b.score - a.score);
    return scored.map((entry) => entry.opt);
  }, [normalized, query, isTyping]);

  const updateMenuPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const estimatedHeight = Math.min(272, Math.max(100, filtered.length * 34 + 40));
    const spaceBelow = viewportHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const desiredWidth = Math.min(viewportWidth - 16, Math.max(rect.width, 190));
    const left = Math.max(
      8,
      Math.min(rect.left, viewportWidth - desiredWidth - 8),
    );
    const top = openUpward
      ? Math.max(8, rect.top - 6)
      : Math.min(viewportHeight - 8, rect.bottom + 6);

    setMenuStyle({
      top,
      left,
      width: desiredWidth,
      openUpward,
    });
  }, [filtered.length]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleReposition = () => updateMenuPosition();
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        !containerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setIsOpen(false);
        setIsTyping(false);
        setQuery('');
      }
    };
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;
    if (isTyping) {
      const firstEnabled = filtered.findIndex((opt) => !opt.disabled);
      setActiveIndex(firstEnabled >= 0 ? firstEnabled : 0);
    } else {
      const selectedIdx = filtered.findIndex(
        (opt) => opt.value === value && !opt.disabled,
      );
      setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
    }
  }, [isOpen, isTyping, filtered, value]);

  useEffect(() => {
    if (!isOpen) return;
    const activeEl = itemRefs.current[activeIndex];
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, isOpen]);

  const commitOption = useCallback(
    (option: TypeableSelectOption) => {
      if (option.disabled) return;
      onChange(option.value);
      setIsOpen(false);
      setIsTyping(false);
      setQuery('');
    },
    [onChange],
  );

  const commitTypedOrHighlighted = useCallback(() => {
    const highlighted = filtered[activeIndex];
    if (highlighted && !highlighted.disabled) {
      commitOption(highlighted);
      return;
    }
    const firstEnabled = filtered.find((opt) => !opt.disabled);
    if (firstEnabled) {
      commitOption(firstEnabled);
      return;
    }
    const trimmed = query.trim();
    if (allowCustom && trimmed) {
      onChange(trimmed);
      setIsOpen(false);
      setIsTyping(false);
      setQuery('');
      return;
    }
    setIsOpen(false);
    setIsTyping(false);
    setQuery('');
  }, [activeIndex, allowCustom, commitOption, filtered, onChange, query]);

  const moveHighlight = (direction: 1 | -1) => {
    if (filtered.length === 0) return;
    let next = activeIndex;
    for (let step = 0; step < filtered.length; step++) {
      next = (next + direction + filtered.length) % filtered.length;
      if (!filtered[next]?.disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else {
        moveHighlight(1);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else {
        moveHighlight(-1);
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (!isOpen && !isTyping) {
        setIsOpen(true);
        return;
      }
      commitTypedOrHighlighted();
      return;
    }

    if (e.key === 'Escape') {
      if (isOpen || isTyping) {
        e.preventDefault();
        setIsOpen(false);
        setIsTyping(false);
        setQuery('');
      }
      return;
    }

    if (e.key === 'Tab') {
      if (isOpen && isTyping && query.trim()) {
        const exact = filtered.find(
          (opt) =>
            !opt.disabled &&
            (opt.label.toLowerCase() === query.trim().toLowerCase() ||
              opt.value.toLowerCase() === query.trim().toLowerCase()),
        );
        if (exact) {
          onChange(exact.value);
        } else if (allowCustom) {
          onChange(query.trim());
        }
      }
      setIsOpen(false);
      setIsTyping(false);
      setQuery('');
    }
  };

  const displayValue = isTyping ? query : committedLabel;

  const baseInputClasses =
    className ||
    'w-full px-3 py-2 text-xs bg-[var(--bg-input)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:border-[#9be92b]/70';

  const portalMenu =
    isOpen && menuStyle && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              left: `${menuStyle.left}px`,
              top: `${menuStyle.top}px`,
              width: `${menuStyle.width}px`,
              transform: menuStyle.openUpward ? 'translateY(-100%)' : undefined,
            }}
            className="z-[90] rounded-2xl border border-[var(--glass-border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-2xl shadow-2xl overflow-hidden"
          >
            <div className="max-h-60 overflow-y-auto py-1">
              {filtered.length === 0 ? (
                <div className="px-3 py-2.5 text-xs text-[var(--text-muted)]">
                  {allowCustom && query.trim()
                    ? `Press Enter to use "${query.trim()}"`
                    : emptyMessage}
                </div>
              ) : (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        commitOption(opt);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors ${
                        opt.disabled
                          ? 'opacity-45 cursor-not-allowed text-[var(--text-muted)]'
                          : isHighlighted
                            ? 'bg-[#9be92b]/18 text-[var(--text-primary)]'
                            : isSelected
                              ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--hover-row)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="truncate">
                        {isTyping
                          ? highlightMatches(opt.label, query)
                          : opt.label}
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[var(--accent-lime-ink)] shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
            <div className="px-3 py-1.5 border-t border-[var(--border-default)] bg-[var(--bg-subtle)]/70 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>Type to suggest</span>
              <span className="font-mono">↑↓ · Enter</span>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center min-w-0 ${containerClassName || 'w-full'}`}
    >
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        value={displayValue}
        placeholder={placeholder}
        onFocus={() => {
          if (disabled) return;
          setIsOpen(true);
          window.requestAnimationFrame(() => {
            inputRef.current?.select();
          });
        }}
        onClick={() => {
          if (disabled) return;
          if (!isOpen) setIsOpen(true);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setIsTyping(true);
          if (!isOpen) setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        className={`${baseInputClasses} pr-7 truncate`}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label="Toggle suggestions"
        onMouseDown={(e) => {
          e.preventDefault();
          if (disabled) return;
          if (isOpen) {
            setIsOpen(false);
            setIsTyping(false);
            setQuery('');
          } else {
            setIsOpen(true);
            inputRef.current?.focus();
          }
        }}
        className="absolute right-2 top-1/2 -translate-y-1/2 z-10 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40 p-0.5"
      >
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[var(--accent-lime-ink)]' : ''
          }`}
        />
      </button>
      {portalMenu}
    </div>
  );
}
