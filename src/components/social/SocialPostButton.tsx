import { Suspense, lazy, useState } from "react";
import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIsSuperadmin } from "./useIsSuperadmin";

const SocialPostEditor = lazy(() => import("./SocialPostEditor"));

/**
 * Botón “Crear publicación”. Solo se muestra a administradores (la verificación de interfaz
 * usa RLS sobre admin_users; el servidor vuelve a verificar rol y sesión en cada acción).
 */
const SocialPostButton = ({ opportunityId, className }: { opportunityId: string; className?: string }) => {
  const allowed = useIsSuperadmin();
  const [open, setOpen] = useState(false);

  if (!allowed) return null;
  return (
    <>
      <Button variant="outline" size="sm" className={className} onClick={() => setOpen(true)}>
        <Megaphone className="mr-2 h-4 w-4" /> Crear publicación
      </Button>
      {open && (
        <Suspense fallback={null}>
          <SocialPostEditor opportunityId={opportunityId} open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  );
};

export default SocialPostButton;
