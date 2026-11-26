import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

function unauthorized() {
  return new Response(JSON.stringify({ error: "Unauthorized" }), {
    status: 401,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const cronSecret = Deno.env.get("OVERDUE_CRON_SECRET");

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // --- Authorization: cron shared secret OR admin/finance user JWT ---
    const providedSecret = req.headers.get("x-cron-secret");
    let authorized = Boolean(cronSecret && providedSecret === cronSecret);

    if (!authorized) {
      const authHeader = req.headers.get("Authorization") ?? "";
      const token = authHeader.replace("Bearer ", "").trim();
      if (!token) return unauthorized();

      const { data: userData, error: userError } = await supabase.auth.getUser(token);
      if (userError || !userData?.user) return unauthorized();

      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userData.user.id);

      authorized = (roles ?? []).some((r: { role: string }) =>
        ["admin", "coordinator", "finance"].includes(r.role)
      );
    }

    if (!authorized) return unauthorized();

    // Update all pending installments where due_date < today to 'atrasado'
    const today = new Date().toISOString().split("T")[0];

    const { data, error } = await supabase
      .from("installments")
      .update({ status: "atrasado" })
      .eq("status", "pendente")
      .lt("due_date", today)
      .select("id");

    if (error) {
      console.error("Error updating overdue installments:", error);
      return new Response(
        JSON.stringify({ error: "Internal server error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const count = data?.length ?? 0;
    console.log(`Updated ${count} installments to 'atrasado'`);

    if (count > 0) {
      await supabase.from("audit_logs").insert({
        user_id: "00000000-0000-0000-0000-000000000000",
        action: "CRON_OVERDUE_UPDATE",
        entity: "installments",
        entity_id: null,
        new_value: { updated_count: count, updated_ids: data.map((r: { id: string }) => r.id) },
      });
    }

    return new Response(
      JSON.stringify({ success: true, updated: count }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Unexpected error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
