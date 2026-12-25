/* The "sell" button of the clan screens: the real one opens the Foco; in the test it makes a pretend sale, so
   nobody types a fake sale in the real account. */
import { useNavigate } from "react-router-dom";
import { toast } from "@/shared/hooks/use-toast";
import { testeLigado, vender } from "./simulador";

export function useVender() {
  const navigate = useNavigate();
  return () => {
    if (!testeLigado()) { navigate("/daily-goals"); return; }
    vender("eu", 40);
    toast({ title: "+R$ 40 de mentira", description: "Só no teste. Sua conta de verdade não muda." });
  };
}
