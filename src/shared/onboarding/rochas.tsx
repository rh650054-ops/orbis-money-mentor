/* Background "rocks" of the onboarding acts (same as the approved mocks). */
export function Rochas() {
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute -top-16 -left-10 w-[260px] h-[180px] rounded-full blur-[2px]"
        style={{ background: "radial-gradient(ellipse at 30% 20%, #1a1a1a, #000 70%)" }} />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 -right-14 w-[300px] h-[200px] rounded-full blur-[2px]"
        style={{ background: "radial-gradient(ellipse at 70% 80%, #151515, #000 70%)" }} />
    </>
  );
}
