import { Suspense, lazy, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/I18nProvider";
import { COPY } from "./copy";
import { RentCalculatorCard } from "./components/RentCalculatorCard";
import type { SimulatorInput } from "./engine";
import { readSharedInput } from "./shareState";

// El simulador completo (con sus gráficos) se descarga recién cuando se abre.
const RentSimulator = lazy(() => import("./RentSimulator"));

/**
 * Calculadora compacta + simulador completo en una ventana. Si la dirección trae una simulación
 * compartida (?sim=…), abre directamente el simulador con esos datos.
 */
export default function RentSimulatorHero({ className }: { className?: string }) {
  const { locale } = useI18n();
  const c = COPY[locale];
  const shared = useMemo(() => (typeof window === "undefined" ? null : readSharedInput(window.location.search)), []);
  const [open, setOpen] = useState(shared !== null);
  const [initial, setInitial] = useState<SimulatorInput | undefined>(shared ?? undefined);

  return (
    <>
      <RentCalculatorCard
        className={className}
        onOpenFull={(input) => {
          setInitial(input);
          setOpen(true);
        }}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="h-[92vh] w-[96vw] max-w-[1280px] gap-0 overflow-y-auto p-0 sm:rounded-2xl">
          <DialogTitle className="sr-only">{c.title}</DialogTitle>
          <DialogDescription className="sr-only">{c.intro}</DialogDescription>
          {open && (
            <Suspense fallback={<div className="p-10 text-sm text-muted-foreground" role="status">…</div>}>
              <RentSimulator initialInput={initial} />
            </Suspense>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
