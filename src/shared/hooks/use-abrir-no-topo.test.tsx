import { act, cleanup, render } from "@testing-library/react";
import { MemoryRouter, useNavigate, type NavigateFunction } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { useAbrirNoTopo } from "./use-abrir-no-topo";

afterEach(cleanup);
it("tela nova abre no topo; voltar e mudar só o filtro da mesma tela não mexem na rolagem", () => {
  const rolar = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  let ir!: NavigateFunction;
  const T = () => { useAbrirNoTopo(); ir = useNavigate(); return null; };
  render(<MemoryRouter initialEntries={["/"]}><T /></MemoryRouter>);
  rolar.mockClear();
  act(() => ir("/cla")); expect(rolar).toHaveBeenCalledWith(0, 0);
  rolar.mockClear();
  act(() => ir("/cla?x=1")); act(() => ir(-1)); act(() => ir(-1));
  expect(rolar).not.toHaveBeenCalled();
});
