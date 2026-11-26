import { supabase } from "@/integrations/supabase/client";

export async function generateRA(userId: string): Promise<string> {
  const { data, error } = await supabase.rpc("generate_ra" as any, { p_user_id: userId });
  if (error) throw error;
  return data as string;
}
