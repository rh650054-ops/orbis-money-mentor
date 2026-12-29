import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const video = vi.hoisted(() => ({ tem: true }));
vi.mock("../lib/som-do-video", () => ({ carregarSomDoVideo: () => Promise.resolve(video.tem), tocarSomDoVideo: vi.fn() }));
import TesteSomPage from "./teste-som-page";

beforeEach(() => { localStorage.clear(); video.tem = true; });

it("mostra os dois sons e troca o que fica em uso no app do link", async () => {
  render(<TesteSomPage />);
  const usar = await screen.findByRole("button", { name: "Usar no app deste link" });
  await waitFor(() => expect(usar).toBeEnabled());
  fireEvent.click(usar);
  await waitFor(() => expect(localStorage.getItem("vant_teste_som_escolha")).toBe("video"));
});

it("sem a chave do link, o som do vídeo fica desligado e o da VANT continua", async () => {
  video.tem = false;
  render(<TesteSomPage />);
  expect(await screen.findByText(/link completo/)).toBeInTheDocument();
  const [doVideo, daVant] = screen.getAllByRole("button", { name: "Ouvir" });
  expect(doVideo).toBeDisabled();
  expect(daVant).toBeEnabled();
});
