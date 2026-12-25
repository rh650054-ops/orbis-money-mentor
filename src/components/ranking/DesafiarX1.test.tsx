import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const so = vi.hoisted(() => ({ x1: true }));
vi.mock("@/app/so-web", () => ({ get TEM_X1() { return so.x1; } }));

import { DesafiarX1 } from "./DesafiarX1";

const Onde = () => <p data-testid="onde">{useLocation().pathname}</p>;
const abrir = () => render(<MemoryRouter initialEntries={["/ranking"]}><Onde /><DesafiarX1 /></MemoryRouter>);

describe("DesafiarX1", () => {
  it("one tap from the ranking opens the X1 arena", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "DESAFIAR ALGUÉM PRO X1" }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/x1");
  });
  it("a build without the X1 has no button", () => {
    so.x1 = false;
    abrir();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
