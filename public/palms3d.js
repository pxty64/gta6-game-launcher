/**
 * Silexia — Palmeras 3D Vice City con fondo transparente para fundirse sobre el sunburst morado
 */
(() => {
  function createPalm({ x, z, height, curveX, curveZ, scale, phase }) {
    const fronds = [];
    const count = 8;
    for (let i = 0; i < count; i++) {
      fronds.push({
        yaw: (i / count) * Math.PI * 2 + phase * 0.4,
        pitch: 0.24 + (i % 3) * 0.22,
        len: (2.0 + (i % 2) * 0.5) * scale,
        droop: 0.92 + (i % 3) * 0.16,
      });
    }
    return { x, z, height, curveX, curveZ, scale, phase, trunkSteps: 12, fronds };
  }

  function startPalms3D(canvas) {
    if (!canvas) return () => {};
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};

    let w = 0, h = 0, dpr = 1, rafId = 0, alive = true;
    let mx = 0, my = 0, sx = 0, sy = 0;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth || window.innerWidth;
      h = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });
    const onMove = (e) => {
      mx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      my = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    // Palmeras 3D enmarcando los bordes izquierdo y derecho sin tapar el centro
    const palms = [
      createPalm({ x: -8.6, z: 7.4, height: 6.4, curveX: 1.5, curveZ: -0.3, scale: 1.12, phase: 0.3 }),
      createPalm({ x: -12.0, z: 11.5, height: 7.6, curveX: 2.0, curveZ: 0.3, scale: 1.32, phase: 1.9 }),
      createPalm({ x: 8.8, z: 7.2, height: 6.5, curveX: -1.6, curveZ: -0.4, scale: 1.15, phase: 1.1 }),
      createPalm({ x: 12.2, z: 11.8, height: 7.8, curveX: -2.1, curveZ: 0.4, scale: 1.35, phase: 2.7 }),
    ].sort((a, b) => b.z - a.z);

    const dust = Array.from({ length: 42 }, (_, i) => ({
      x: Math.sin(i * 19.13) * 13,
      y: (Math.cos(i * 43.7) * 0.5 + 0.5) * 8 - 2,
      z: 5 + ((i * 7) % 14),
      r: 0.9 + (i % 3) * 0.65,
      col: i % 3 === 0 ? '167, 139, 250' : (i % 3 === 1 ? '247, 168, 184' : '103, 228, 255'),
      sp: 0.25 + (i % 4) * 0.12,
    }));

    function proj(px, py, pz, cx, cy) {
      const fov = Math.min(w, h) * 0.92;
      const s = fov / Math.max(1, pz);
      return { x: w * 0.5 + (px - cx) * s, y: h * 0.72 - (py - cy) * s, s };
    }

    function drawPalm(palm, t, cx, cy) {
      const wind = Math.sin(t * 1.1 + palm.phase) * 0.28 + Math.sin(t * 2.1 + palm.phase) * 0.08;
      const pts = [];
      for (let i = 0; i <= palm.trunkSteps; i++) {
        const u = i / palm.trunkSteps;
        const b = u * u;
        const px = palm.x + palm.curveX * b + wind * b * 0.6;
        const py = -2.4 + palm.height * u;
        const pz = palm.z + palm.curveZ * b;
        pts.push({ ...proj(px, py, pz, cx, cy), u, wx: px, wy: py, wz: pz });
      }

      const far = Math.min(1, Math.max(0, (palm.z - 7) / 8));
      const baseAlpha = 0.78 - far * 0.28;
      const trunk = `rgba(11, 8, 24, ${baseAlpha.toFixed(2)})`;
      const rim = `rgba(196, 152, 255, ${(0.42 - far * 0.16).toFixed(2)})`;

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const lw = Math.max(2, 0.3 * (1 - a.u * 0.55) * a.s * palm.scale);
        ctx.strokeStyle = trunk;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = rim;
        ctx.lineWidth = Math.max(1, lw * 0.16);
        ctx.beginPath();
        ctx.moveTo(a.x + (palm.x < 0 ? lw * 0.3 : -lw * 0.3), a.y);
        ctx.lineTo(b.x + (palm.x < 0 ? lw * 0.26 : -lw * 0.26), b.y);
        ctx.stroke();
      }

      const crown = pts[pts.length - 1];
      for (let f = 0; f < palm.fronds.length; f++) {
        const fr = palm.fronds[f];
        const sway = Math.sin(t * 1.55 + palm.phase + f * 0.85) * 0.11 + wind * 0.22;
        const yaw = fr.yaw + sway * 0.35;
        const dx = Math.cos(yaw), dz = Math.sin(yaw);
        let prev = crown;
        for (let s = 1; s <= 8; s++) {
          const u = s / 8;
          const r = fr.len * u;
          const fx = crown.wx + dx * r;
          const fz = crown.wz + dz * r * 0.82;
          const fy = crown.wy + Math.sin(fr.pitch + sway * 0.25) * r * 0.7 - u * u * fr.droop * 1.4 * palm.scale;
          const p = proj(fx, fy, fz, cx, cy);

          ctx.strokeStyle = trunk;
          ctx.lineWidth = Math.max(1.1, (1 - u * 0.75) * 3.8 * palm.scale);
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();

          const leaf = Math.sin(u * Math.PI) * 0.65 * p.s * palm.scale;
          if (leaf > 3) {
            ctx.strokeStyle = `rgba(18, 12, 42, ${(baseAlpha * 0.95).toFixed(2)})`;
            ctx.lineWidth = Math.max(1, (1 - u * 0.5) * 2.2);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + dx * leaf * 0.26, p.y + leaf * 0.9);
            ctx.stroke();

            if (s % 2 === 0) {
              ctx.strokeStyle = f % 2 === 0 ? 'rgba(247, 168, 184, 0.20)' : 'rgba(139, 92, 246, 0.22)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x + dx * leaf * 0.2, p.y + leaf * 0.7);
              ctx.stroke();
            }
          }
          prev = p;
        }
      }
    }

    function frame(now) {
      if (!alive) return;
      const t = now * 0.001;
      sx += (mx - sx) * 0.05;
      sy += (my - sy) * 0.05;
      const cx = sx * 0.75;
      const cy = 1.4 - sy * 0.28;

      ctx.clearRect(0, 0, w, h);

      // Polvo luminoso morado / rosa / cian en 3D
      for (const d of dust) {
        const py = d.y + Math.sin(t * d.sp + d.x) * 0.45;
        const p = proj(d.x, py, d.z, cx, cy);
        const a = 0.16 + 0.28 * Math.sin(t * 1.9 + d.x);
        ctx.fillStyle = `rgba(${d.col}, ${Math.max(0.05, a).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, d.r * (9 / d.z)), 0, Math.PI * 2);
        ctx.fill();
      }

      for (const palm of palms) drawPalm(palm, t, cx, cy);
      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
    };
  }

  window.SilexiaPalms3D = { start: startPalms3D };
})();
