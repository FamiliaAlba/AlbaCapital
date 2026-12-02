import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

interface PremiumSliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Nombre accesible del control. */
  label: string;
  /** Texto que anuncia el lector de pantalla, ya formateado (por ejemplo "USD 356,03"). */
  valueText?: string;
  className?: string;
  compact?: boolean;
  /** Versión más baja, para espacios reducidos. */
  slim?: boolean;
  disabled?: boolean;
}

/**
 * Control deslizante de pista ancha y perilla neutra: toma los colores del tema (en oscuro
 * la perilla es blanca; en claro, negra). Se maneja con teclado: flechas, Inicio, Fin y Re Pág / Av Pág.
 */
export function PremiumSlider({ value, min, max, step, onChange, label, valueText, className, compact, slim, disabled }: PremiumSliderProps) {
  const clamped = Math.min(max, Math.max(min, value));
  return (
    <SliderPrimitive.Root
      className={cn("relative flex w-full touch-none select-none items-center", slim ? "h-7" : compact ? "h-9" : "h-11", className)}
      value={[clamped]}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onValueChange={([v]) => onChange(v)}
    >
      <SliderPrimitive.Track
        className={cn("relative w-full grow overflow-hidden rounded-full bg-foreground/10", slim ? "h-7" : compact ? "h-9" : "h-11")}
      >
        <SliderPrimitive.Range className="absolute h-full bg-foreground/[0.08]" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={label}
        aria-valuetext={valueText}
        className={cn(
          "block rounded-full bg-foreground shadow-lg ring-offset-background transition-transform",
          "hover:scale-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95",
          "disabled:pointer-events-none disabled:opacity-50",
          slim ? "h-5 w-5" : compact ? "h-7 w-7" : "h-9 w-9",
        )}
      />
    </SliderPrimitive.Root>
  );
}
