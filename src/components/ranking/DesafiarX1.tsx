/* Ranking -> Arena X1 (Rick, 25/12/2026: "vai ter o botão escrito desafiar alguém pro X1"): the way in that
   used to be the "Competição" row of the Home. Not part of the iPhone app. */
import { Swords } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { TEM_X1 } from "@/app/so-web";
import "@/components/x1/x1.css";

export function DesafiarX1() {
  const navigate = useNavigate();
  if (!TEM_X1) return null;
  return <button type="button" className="x1-btn vermelho" onClick={() => navigate("/x1")}><Swords className="w-5 h-5" strokeWidth={2.6} />DESAFIAR ALGUÉM PRO X1</button>;
}
