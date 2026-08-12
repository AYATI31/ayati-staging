"use client";

import { useEffect } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function SupabaseBrowserClientInitializer() {
  useEffect(() => {
    try {
      const supabase = createSupabaseBrowserClient();
      void supabase.auth.getSession().then(({ error }) => {
        if (error) {
          console.warn("Supabase browser client session check failed.", error.message);
        }
      });
    } catch (error) {
      console.warn(
        "Supabase browser client is not initialized.",
        error instanceof Error ? error.message : "Unknown error"
      );
    }
  }, []);

  return null;
}
