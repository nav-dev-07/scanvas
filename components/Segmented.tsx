"use client";

type Props<T extends string | number> = {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

/** A row of choices with a chip that slides to the chosen one. */
export function Segmented<T extends string | number>({ label, options, value, onChange, className = "" }: Props<T>) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <div
      className={`segmented mono ${className}`}
      role="radiogroup"
      aria-label={label}
      style={{ "--n": options.length, "--index": index } as React.CSSProperties}
      onKeyDown={(e) => {
        const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!by) return;
        e.preventDefault();
        const next = (index + by + options.length) % options.length;
        onChange(options[next].value);
        (e.currentTarget.children[next] as HTMLElement).focus();
      }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
