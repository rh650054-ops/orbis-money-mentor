// fake client: the test page never talks to any database
const q: any = new Proxy(() => q, { get: (_t, k) => k === "then" ? (ok: any) => Promise.resolve({ data: [], error: null }).then(ok) : q, apply: () => q });
export const supabase: any = q;
export const VANT_CLIENTE = "teste";
