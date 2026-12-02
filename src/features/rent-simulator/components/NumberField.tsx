import { useEffect, useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fmtNum, parseNumber, type SimLocale } from "../format";

interface NumberFieldProps {
  label: ReactNode;
  value: number;
  onCommit: (value: number) => void;
  locale: SimLocale;
  /** Decimales máximos que se muestran (los ingresados no se recortan al escribir). */
  maxDigits?: number;
  suffix?: string;
  hint?: ReactNode;
  error?: string;
  /** Marca el campo en rojo sin mostrar texto (el mensaje se muestra en otro lado). */
  invalid?: boolean;
  /** Deja el campo vacío (con `placeholder`) mientras no haya un valor cargado. */
  blank?: boolean;
  placeholder?: string;
  disabled?: boolean;
  /** Etiqueta a la izquierda y campo a la derecha, en una sola fila (ocupa menos alto). */
  inline?: boolean;
  className?: string;
  inputClassName?: string;
  /** Texto auxiliar que lee el lector de pantalla además de la etiqueta. */
  describedBy?: string;
}

/**
 * Campo numérico que entiende los separadores del idioma ("3.500.000", "356,03").
 * Actualiza el cálculo mientras se escribe y, al salir, vuelve a mostrar el valor formateado.
 */
export function NumberField({
  label,
  value,
  onCommit,
  locale,
  maxDigits = 2,
  suffix,
  hint,
  error,
  invalid: invalidProp,
  blank,
  placeholder,
  disabled,
  inline,
  className,
  inputClassName,
  describedBy,
}: NumberFieldProps) {
  const id = useId();
  const shown = (v: number) => (blank ? "" : fmtNum(v, locale, maxDigits, 0));
  const [text, setText] = useState(() => shown(value));
  const [focused, setFocused] = useState(false);
  const [unreadable, setUnreadable] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(shown(value));
      setUnreadable(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, locale, maxDigits, focused, blank]);

  const invalid = unreadable || !!error || !!invalidProp;
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className={cn(inline ? "flex items-center justify-between gap-3" : "space-y-1.5")}>
      <label htmlFor={id} className={cn("text-xs text-muted-foreground", inline ? "shrink-0" : "block")}>
        {label}
      </label>
      <div className={cn("relative", inline && "w-32 shrink-0")}>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={[error ? errId : null, hint ? hintId : null, describedBy].filter(Boolean).join(" ") || undefined}
          onFocus={(e) => {
            setFocused(true);
            e.currentTarget.select();
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            const raw = e.target.value;
            setText(raw);
            const parsed = parseNumber(raw, locale);
            if (parsed === null) {
              setUnreadable(true);
              return;
            }
            setUnreadable(false);
            onCommit(parsed);
          }}
          className={cn(
            "h-11 w-full rounded-xl border border-border/70 bg-background/60 px-4 text-base tabular-nums transition-colors",
            "placeholder:text-muted-foreground focus-visible:border-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
            "disabled:cursor-not-allowed disabled:opacity-50",
            invalid && "border-destructive/70 focus-visible:border-destructive focus-visible:ring-destructive/30",
            suffix && "pr-14",
            inputClassName,
          )}
        />
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-xs text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
      </div>
      {error && (
        <p id={errId} className="text-xs text-destructive">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-[11px] leading-snug text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
