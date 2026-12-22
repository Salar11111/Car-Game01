export function createMinimap(canvas, city) {
  const ctx = canvas.getContext("2d");
  const size = 196;
  const view = 168;
  const scale = size / view;

  function toScreen(x, z, pose) {
    const dx = x - pose.x;
    const dz = z - pose.z;
    const fx = Math.sin(pose.yaw);
    const fz = Math.cos(pose.yaw);
    const localRight = dx * fz + dz * -fx;
    const localForward = dx * fx + dz * fz;
    return [size / 2 + localRight * scale, size / 2 - localForward * scale];
  }

  return {
    draw(pose, traffic, destination) {
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#1a1e24";
      ctx.fillRect(0, 0, size, size);

      ctx.fillStyle = "#2a3038";
      for (const lot of city.blockRects) {
        const corners = [
          [lot.x - lot.w / 2, lot.z - lot.d / 2],
          [lot.x + lot.w / 2, lot.z - lot.d / 2],
          [lot.x + lot.w / 2, lot.z + lot.d / 2],
          [lot.x - lot.w / 2, lot.z + lot.d / 2],
        ];
        ctx.beginPath();
        corners.forEach(([x, z], index) => {
          const [sx, sy] = toScreen(x, z, pose);
          if (index === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = "#8d97a3";
      ctx.lineWidth = Math.max(2, city.road * scale * 0.55);
      ctx.lineCap = "butt";
      for (const seg of city.roadSegments) {
        const [x1, y1] = toScreen(seg.ax, seg.az, pose);
        const [x2, y2] = toScreen(seg.bx, seg.bz, pose);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      for (const route of city.routes || []) {
        ctx.strokeStyle = route.color;
        ctx.lineWidth = Math.max(3, route.half * 2 * scale * 0.62);
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        route.points.forEach((point, index) => {
          const [sx, sy] = toScreen(point.x, point.z, pose);
          if (index === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        if (route.closed) ctx.closePath();
        ctx.stroke();
      }

      if (city.venues) {
        const venueColors = { race: "#e15b48", drift: "#f0a03a" };
        for (const [name, venue] of Object.entries(city.venues)) {
          const [vx, vy] = toScreen(venue.x, venue.z, pose);
          ctx.fillStyle = venueColors[name] || "#ffffff";
          ctx.beginPath();
          ctx.arc(vx, vy, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const [dx, dy] = toScreen(destination.x, destination.z, pose);
      const cx = size / 2;
      const cy = size / 2;
      let px = dx;
      let py = dy;
      const vx = dx - cx;
      const vy = dy - cy;
      const mag = Math.hypot(vx, vy);
      const maxR = size / 2 - 12;
      if (mag > maxR) {
        px = cx + (vx / mag) * maxR;
        py = cy + (vy / mag) * maxR;
      }
      ctx.fillStyle = "#6dffe0";
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f0c14a";
      for (const car of traffic) {
        const [tx, ty] = toScreen(car.x, car.z, pose);
        ctx.beginPath();
        ctx.arc(tx, ty, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      ctx.fillStyle = "#ff5a3c";
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx - 6, cy + 7);
      ctx.lineTo(cx + 6, cy + 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    },
  };
}
