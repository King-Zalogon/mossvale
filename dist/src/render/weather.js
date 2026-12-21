import {rnd} from '../domain/world.js';

export function paintWeather(ctx, weather, time, reduced) {
  const {width: w, height: h} = ctx.canvas;
  const {climate, strength, dusk} = weather;
  ctx.save();
  ctx.fillStyle = '#443476';
  ctx.globalAlpha = dusk * 0.19;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = {mist: '#caede5', rain: '#305174', snow: '#d7efff', wind: '#ffce83'}[climate];
  ctx.globalAlpha = strength * (climate === 'mist' ? 0.18 : 0.1);
  ctx.fillRect(0, 0, w, h);
  if (!reduced && strength > 0.03) {
    const rain = climate === 'rain',
      snow = climate === 'snow',
      mist = climate === 'mist';
    const count = mist ? 5 : snow ? 46 : rain ? 64 : 19;
    ctx.globalAlpha = strength * (mist ? 0.11 : rain ? 0.46 : 0.8);
    ctx.fillStyle = mist ? '#effff8' : rain ? '#cae8ff' : snow ? '#fffefa' : '#ffe19f';
    for (let i = 0; i < count; i++) {
      const speed = 0.75 + rnd(i, 5, 1) * 0.5;
      const x = ((rnd(i, 2, 1) * (w + 120) + time * speed * (rain ? 58 : snow ? 12 : mist ? 9 : 160)) % (w + 120)) - 60;
      const y = (rnd(i, 3, 2) * h + time * speed * (rain ? 350 : snow ? 45 : 0)) % h;
      if (rain) {
        ctx.fillRect(x, y, 1, 5);
        ctx.fillRect(x + 1, y + 5, 1, 5);
      } else if (snow) ctx.fillRect(x + Math.sin(i + time) * 9, y, 3, 3);
      else if (mist) {
        ctx.beginPath();
        ctx.ellipse(x, y, w * 0.31, 19, 0, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(x, y + Math.sin(i + time * 3) * 7, 6, 2);
    }
  }
  ctx.restore();
}
