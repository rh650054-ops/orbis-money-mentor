-- Undo of 20270101033000: brings the two-argument version back (and with it the ambiguous call).
CREATE OR REPLACE FUNCTION public.check_signup_available(p_phone text, p_email text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_email text := lower(trim(coalesce(p_email, '')));
BEGIN
  IF v_phone <> '' AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE regexp_replace(coalesce(phone, ''), '\D', '', 'g') = v_phone
  ) THEN
    RETURN 'phone';
  END IF;

  IF v_email <> '' AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE lower(trim(coalesce(email, ''))) = v_email
  ) THEN
    RETURN 'email';
  END IF;

  RETURN NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_signup_available(text, text) TO anon, authenticated;
notify pgrst, 'reload schema';
