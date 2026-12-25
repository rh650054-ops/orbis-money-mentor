export const usePixDoBanco = () => ({ pix: { temBanco: new URLSearchParams(location.search).get("pix") === "1", total: 215, ultimaSync: null } });
export const horaDaLeitura = () => "14:00";
