CREATE OR REPLACE FUNCTION public.log_admin_action(
  p_action text,
  p_entity text,
  p_entity_id text DEFAULT NULL,
  p_old_value jsonb DEFAULT NULL,
  p_new_value jsonb DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  IF NOT (
    has_role(auth.uid(), 'admin')
    OR has_role(auth.uid(), 'coordinator')
    OR has_role(auth.uid(), 'finance')
  ) THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  IF p_action IS NULL OR length(trim(p_action)) = 0 OR length(p_action) > 100 THEN
    RAISE EXCEPTION 'Ação inválida';
  END IF;

  IF p_entity IS NULL OR length(trim(p_entity)) = 0 OR length(p_entity) > 100 THEN
    RAISE EXCEPTION 'Entidade inválida';
  END IF;

  INSERT INTO audit_logs (user_id, action, entity, entity_id, old_value, new_value)
  VALUES (auth.uid(), p_action, p_entity, p_entity_id, p_old_value, p_new_value)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.log_admin_action(text, text, text, jsonb, jsonb) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_admin_action(text, text, text, jsonb, jsonb) TO authenticated, service_role;