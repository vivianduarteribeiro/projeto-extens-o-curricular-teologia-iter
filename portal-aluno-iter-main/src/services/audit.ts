import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

interface AuditPayload {
  action: string;
  entity: string;
  entityId?: string;
  oldValue?: Json;
  newValue?: Json;
}

export async function logAdminAction(payload: AuditPayload) {
  // Audit rows can only be created through a server-side function that
  // validates the caller's staff role and stamps the acting user itself.
  await supabase.rpc("log_admin_action" as any, {
    p_action: payload.action,
    p_entity: payload.entity,
    p_entity_id: payload.entityId ?? null,
    p_old_value: (payload.oldValue ?? null) as Json,
    p_new_value: (payload.newValue ?? null) as Json,
  });
}
