import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Indica si la persona con sesión abierta es superadmin. Solo sirve para decidir qué se muestra:
 * el servidor vuelve a verificar rol y sesión en cada acción de publicación.
 */
export function useIsSuperadmin(): boolean {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const uid = data.session?.user.id;
        if (!uid) return;
        const { data: row } = await supabase
          .from("admin_users")
          .select("role")
          .eq("id", uid)
          .eq("role", "superadmin")
          .maybeSingle();
        if (!cancelled && row) setAllowed(true);
      } catch {
        /* sin sesión: no se muestra */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return allowed;
}
