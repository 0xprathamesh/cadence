import React, { useEffect, useRef } from "react";
export default function Orb({ active }) {
  const canvas = useRef();
  useEffect(() => {
    const c = canvas.current,
      ctx = c.getContext("2d");
    let frame,
      last = -100;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function paint(ms) {
      if (!reduced) frame = requestAnimationFrame(paint);
      if (ms - last < (active ? 33 : 78)) return;
      last = ms;
      const w = c.clientWidth,
        h = c.clientHeight,
        d = Math.min(2, devicePixelRatio);
      if (!w || !h) return;
      if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
        c.width = w * d;
        c.height = h * d;
      }
      ctx.setTransform(d, 0, 0, d, (w * d) / 2, h * d * 0.417);
      ctx.clearRect(-w / 2, -h / 2, w, h * 1.2);
      const t = ms * 0.00036,
        r =
          Math.min(h * 0.205, w * 0.237) *
          (active ? 1 + 0.032 * Math.sin(t * 17) : 1);
      ctx.globalCompositeOperation = "lighter";
      for (let j = 0; j < 46; j++) {
        const u = j / 45;
        ctx.beginPath();
        for (let x = -w / 2; x <= w / 2 + 2; x += 3) {
          const a = (x / w) * 7;
          const y =
            r *
            (0.26 * Math.sin(a * 1.7 + t + u * 2.4) +
              0.14 * Math.cos(a * 2 - t + u) +
              0.49 * (u - 0.5) * Math.cos(a * 1.4 + t) +
              0.07);
          ctx.lineTo(x, y);
        }
        ctx.lineWidth = 0.65;
        ctx.strokeStyle = "rgba(121,212,176,.19)";
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
      let g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.62);
      g.addColorStop(0, "#86d5a7");
      g.addColorStop(0.49, "#63cda555");
      g.addColorStop(1, "#98fbd100");
      ctx.fillStyle = g;
      ctx.fillRect(-2 * r, -2 * r, 4 * r, 4 * r);
      ctx.scale(r, r);
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, 7);
      g = ctx.createLinearGradient(-0.6, -1, 0.55, 1);
      ["#f3fbd4", "#b7d691", "#48a581", "#087062", "#b7e6bd"].forEach((v, i) =>
        g.addColorStop(i / 4, v),
      );
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.globalCompositeOperation = "screen";
      for (let j = 0; j < 165; j++) {
        let u = j / 164,
          lat = (u - 0.5) * Math.PI;
        ctx.beginPath();
        for (let i = 0; i <= 200; i++) {
          let a = (i * Math.PI) / 100;
          let X = Math.cos(lat) * Math.cos(a),
            Y = Math.sin(lat),
            Z = Math.cos(lat) * Math.sin(a);
          let b =
            0.85 * Math.sin(3 * X + 1.7 * Y + t) +
            0.55 * Math.cos(3 * Z + t) -
            0.4;
          let y = Y * Math.cos(b) - Z * Math.sin(b);
          ctx.lineTo(X, y);
        }
        ctx.lineWidth = 0.0048;
        ctx.strokeStyle =
          "hsla(" +
          (43 + u * 140) +
          ",100%,83%," +
          (0.12 + 0.36 * Math.pow(Math.cos(lat * 4 + t), 6)) +
          ")";
        ctx.stroke();
      }
      g = ctx.createRadialGradient(0, 0, 0.73, 0, 0, 1);
      g.addColorStop(0, "#ffffff00");
      g.addColorStop(0.9, "#abffcf44");
      g.addColorStop(1, "#ffffffcc");
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    const resize = new ResizeObserver(() => {
      last = -100;
      cancelAnimationFrame(frame);
      paint(performance.now());
    });
    resize.observe(c);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [active]);
  return <canvas ref={canvas} aria-hidden="true" />;
}
