export type RespostaAviso = "liberado" | "negado" | "sem-suporte";

/** This phone can receive a notice with the app closed (on the iPhone, only from the home screen). */
export const temSuporte = () =>
  typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
