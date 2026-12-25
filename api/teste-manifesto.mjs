/* TEST ONLY: the web app manifest for the pinned "VANT teste" icon. Answers 404 in production. */
export default function handler(req, res) {
  const passe = String(req.query?.t ?? "");
  if (process.env.VERCEL_ENV === "production" || !/^[\w-]{10,80}$/.test(passe)) return res.status(404).end();
  res.setHeader("Content-Type", "application/manifest+json");
  res.setHeader("Cache-Control", "private, no-store");
  return res.status(200).send(JSON.stringify({
    id: "/teste-comeco",
    name: "VANT teste",
    short_name: "VANT teste",
    theme_color: "#000000",
    background_color: "#000000",
    display: "standalone",
    orientation: "portrait",
    scope: "/",
    start_url: `/teste-comeco?_vercel_share=${passe}`,
    icons: [192, 512].map((n) => ({ src: `/vant-icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png" })),
  }));
}
