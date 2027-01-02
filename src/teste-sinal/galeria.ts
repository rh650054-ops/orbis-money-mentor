/* ?t=antes.resultado,depois.resultado&s=2&y=0&h=844 : phones side by side, 390 wide, scaled by s, moved up y px */
const q = new URLSearchParams(location.search);
const s = Number(q.get("s") ?? 2), ys = (q.get("y") ?? "0").split(",").map(Number), h = Number(q.get("h") ?? 844);
document.body.style.cssText = "margin:0;background:#26262a;overflow:hidden";
(q.get("t") ?? "antes.resultado,depois.resultado").split(",").forEach((t, i) => {
  const [v, e, extra = ""] = t.split(".");
  const y = ys[i] ?? ys[0]!;
  const f = document.createElement("iframe");
  f.title = t;
  f.src = `/teste-sinal.html?v=${v}&e=${e}${extra ? `&${extra.replace(/_/g, "=").replace(/-/g, "&")}` : ""}`;
  f.style.cssText = `position:absolute;border:0;width:390px;height:${h}px;transform-origin:0 0;transform:scale(${s});left:${i * (390 * s + 16)}px;top:${-y * s}px;background:#000`;
  document.body.append(f);
});
