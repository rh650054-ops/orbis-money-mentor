/* VANT Focus emblem, build 41 (Rick, 01/12): the same arrow + gold halo + thin rim as the iPhone shield,
   so the shield, the DEFCON seal and the reflection step read as one identity. */
export function FocoEmblema({ tamanho = 56 }: { tamanho?: number }) {
  return <img src="/vant-focus-emblema.png" alt="" aria-hidden width={tamanho} height={tamanho} className="block select-none" draggable={false} />;
}
