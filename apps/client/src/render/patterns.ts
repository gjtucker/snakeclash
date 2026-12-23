/**
 * Pattern library. Each pattern gets p.x = distance along the body in body radii, p.y = -1..1 around it (0 = top),
 * t = time, s = per-snake seed 0..1, and returns masks: x = how much color b, y = how much color c, z = how much the c parts glow, w = roughness change.
 *
 * House rules, so every pattern works with every palette:
 * - a covers about half the skin, b about a third, c is the small bright accent. Edges are crisp: soft blends turn to mud from the game camera.
 * - Shapes are at least a quarter of a body radius wide, so they survive a 40 px wide snake.
 * - Everything around the body is counted in whole cells (`n`), so v = -1 and v = 1 meet.
 * - Distances are in body radii (one unit of v is PI radii). `gW` is the pixel footprint, measured once before any branch.
 */
export const PATTERN_GLSL = /* glsl */ `
#define TAU_ 6.2831853
float gW;
float h11(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float aa(float d) { float w = fwidth(d) * 0.75 + 1e-4; return smoothstep(-w, w, d); }
float A(float d) { return smoothstep(-gW, gW, d); }
float tri(float x) { return abs(fract(x) - 0.5) * 2.0; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
// Cells: n around the body, len radii long, every second ring shifted by half a cell when stag is 1. f = offset from the middle in radii.
void cells(vec2 p, float n, float len, float stag, out vec2 id, out vec2 f) {
  float x = p.x / len; id.x = floor(x); float y = p.y * 0.5 * n + 0.5 + stag * 0.5 * mod(id.x, 2.0);
  id.y = mod(floor(y), n); f = (vec2(x - id.x, fract(y)) - 0.5) * vec2(len, TAU_ / n);
}
float vn(vec2 p, float per) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); float y0 = mod(i.y, per), y1 = mod(i.y + 1.0, per);
  return mix(mix(h21(vec2(i.x, y0)), h21(vec2(i.x + 1.0, y0)), f.x), mix(h21(vec2(i.x, y1)), h21(vec2(i.x + 1.0, y1)), f.x), f.y);
}
// nearest and second nearest cell point (in cells), and the id of the nearest
vec4 voro(vec2 p, float per, float t) {
  vec2 i = floor(p), f = p - i, id = vec2(0.0); float a = 9.0, b = 9.0;
  for (int k = 0; k < 9; k++) {
    vec2 o = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0), c = vec2(i.x + o.x, mod(i.y + o.y, per));
    float h = h21(c) * TAU_, d = length(o + 0.5 + 0.33 * vec2(sin(h + t), cos(h * 3.0 + t)) - f);
    if (d < a) { b = a; a = d; id = c; } else if (d < b) b = d;
  }
  return vec4(a, b, id);
}
float star5(vec2 p, float r, float rf) {
  const vec2 k1 = vec2(0.809017, -0.587785), k2 = vec2(-0.809017, -0.587785);
  p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2; p.x = abs(p.x); p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0); float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return -length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
float heart(vec2 p, float r) {
  p = p / r + vec2(0.0, 0.55); p.x = abs(p.x); vec2 q = p - vec2(0.25, 0.75);
  if (p.y + p.x > 1.0) return (0.35355 - length(q)) * r;
  vec2 a = p - vec2(0.0, 1.0), b = p - 0.5 * max(p.x + p.y, 0.0); return -sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y) * r;
}
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
// Roof tiles, the one nearer the head on top. x = distance to its rim, yz = offset from its root in radii, w = a random number per tile
vec4 tile(vec2 p, float n, float gap, float r, float stretch) {
  float h = TAU_ / n, k = floor(p.x / gap);
  for (int i = 4; i >= 0; i--) {
    float row = k - float(i), y = p.y * 0.5 * n + 0.5 + 0.5 * mod(row, 2.0); vec2 d = vec2(p.x - row * gap, (fract(y) - 0.5) * h);
    float e = r - length(vec2(d.x / stretch, d.y)); if (e > 0.0) return vec4(e, d, h21(vec2(row, mod(floor(y), n))));
  }
  return vec4(0.0, 0.0, 0.0, 0.0);
}
vec4 patBase(int id, vec2 p, float t, float s) {
  float u = p.x, v = p.y, y = v * 3.14159265, b = 0.0, c = 0.0, g = 0.0; vec2 i, f;
  if (id == 0) { // Hoops: fat rings with a pinstripe on each side, rolling slowly toward the tail
    float d = abs(fract(u / 3.2 - t * 0.05) - 0.5) * 3.2; b = A(0.72 - d); c = A(0.15 - abs(d - 1.0)); return vec4(b, c, c, 0.0);
  }
  if (id == 1) { // Buttons: dots that breathe one after the other
    cells(p, 5.0, 1.3, 1.0, i, f); float d = length(f), k = 0.5 + 0.5 * sin(t * 1.6 - i.x * 0.9);
    b = A(0.47 + 0.05 * k - d); c = A(0.17 + 0.09 * k - d); return vec4(b, c, k, 0.0);
  }
  if (id == 2) { // Scales: roof tiles, a glint travels down the body
    vec4 q = tile(p, 7.0, 0.5, 0.62, 1.15); float k = smoothstep(0.55, 1.0, sin(u * 0.55 - t * 1.1 + q.w * 1.2));
    b = A(q.x - 0.13) * step(0.42, q.w + k * 0.5); c = 1.0 - A(q.x - 0.13); c *= 0.55 + 0.45 * k; return vec4(b, c, k, -0.1 * k);
  }
  if (id == 3) { // Chevron: arrows marching to the head
    float d = abs(fract((u - abs(y) * 0.8) / 2.6 + t * 0.09) - 0.5) * 2.6; d *= 0.78; b = A(0.62 - d); c = A(0.24 - d); return vec4(b, c, 1.0, 0.0);
  }
  if (id == 4) { // Harlequin: diamonds with studs where they meet
    vec2 q = vec2(u / 1.9, v * 2.0); float m = q.x + q.y, n = q.x - q.y; vec2 w = (vec2(tri(m), tri(n)) - 0.0) * 0.5;
    float d = min(0.5 - abs(w.x - 0.0) , 0.5); vec2 e = abs(fract(vec2(m, n)) - 0.5) - 0.5; float near = max(e.x, e.y); // 0 on a seam
    float odd = mod(floor(m) + floor(n), 2.0); b = odd * A(-near * 1.35 - 0.03); d = length(fract(vec2(m, n) + 0.5) - 0.5) * 1.35;
    float k = 0.5 + 0.5 * sin(t * 1.5 + floor(m + 0.5) * 1.7 + floor(n + 0.5) * 2.3); c = A(0.24 + 0.05 * k - d); return vec4(b, c, k, 0.0);
  }
  if (id == 5) { // Lattice: crossed bars, light runs along the knots
    vec2 q = vec2(u / 1.75, v * 2.0); vec2 m = vec2(q.x + q.y, q.x - q.y); vec2 d = abs(fract(m) - 0.5) * 1.24;
    b = max(A(0.17 - d.x), A(0.17 - d.y)); vec2 k = fract(m) - 0.5; float e = max(abs(k.x), abs(k.y)) * 1.24, w = 0.5 + 0.5 * sin(u * 0.8 - t * 1.4); c = A(0.27 - e); return vec4(b, c, w, 0.0);
  }
  if (id == 6) { // Tide: rolling waves with a foam line
    float z = u / 2.7 - t * 0.07 + 0.16 * sin(v * TAU_ * 1.5 * 2.0 + t * 0.6) * 0.6 + 0.12 * sin(v * TAU_ - t * 0.5); float d = fract(z) * 2.7;
    b = A(d - 0.05) * A(1.35 - d); c = A(d - 0.05) * A(0.32 - d); float r = abs(d - 0.75); c = max(c, A(0.09 - r)); return vec4(b, c, 0.6, -0.1);
  }
  if (id == 7) { // Tortoise: plates with a lit heart
    vec4 q = voro(vec2(u * 0.86, v * 2.5 + 0.5), 5.0, t * 0.25); float e = (q.y - q.x) * 0.58, k = h21(q.zw), w = 0.5 + 0.5 * sin(t * 1.1 + k * TAU_);
    b = A(e - 0.1); c = A(0.2 + 0.08 * w - q.x * 1.16) * step(0.25, k); return vec4(b, c, w, 0.0);
  }
  if (id == 8) { // Stars: outlined, slowly rocking
    cells(p, 4.0, 1.75, 1.0, i, f); float k = h21(i), w = 0.5 + 0.5 * sin(t * 1.5 + k * TAU_); f = rot(k * 6.0 + 0.35 * sin(t * 0.7 + k * 9.0)) * f;
    float d = star5(f, 0.6 + 0.08 * w, 0.5); b = A(d + 0.17); c = A(d); return vec4(b, c, w, 0.0);
  }
  if (id == 9) { // Hearts: a soft beat runs along the body
    cells(p, 4.0, 1.7, 1.0, i, f); float w = pow(0.5 + 0.5 * sin(t * 2.4 - i.x * 0.8), 6.0), d = heart(vec2(f.y, -f.x), 1.0 + 0.14 * w); b = A(d + 0.15); c = A(d - 0.03); return vec4(b, c, 0.3 + w, 0.0);
  }
  if (id == 10) { // Inlay: looping tracks with solder dots and a travelling pulse
    cells(p, 5.0, 1.2566, 0.0, i, f); float r = 0.6283, k = step(0.5, h21(i + 3.7)); vec2 q = k > 0.5 ? f : vec2(-f.x, f.y); q = q.x + q.y > 0.0 ? q : -q;
    float d = abs(length(q - r) - r); b = A(0.2 - d); float e = length(vec2(abs(f.x) - r, f.y));
    float w = smoothstep(0.5, 1.0, sin(u * 0.9 - t * 1.6)); c = max(A(0.21 - e), A(0.075 - d) * step(0.02, w)); b = max(b, A(0.32 - e)); return vec4(b, c, 0.3 + w, 0.0);
  }
  if (id == 11) { // Flame: licks that reach for the tail
    float z = u / 3.4, k = floor(z), x = fract(z), w = v * 2.5 + 0.5 * mod(k, 2.0), n = fract(w) - 0.5, r = h21(vec2(k, mod(floor(w), 5.0)));
    float bend = 0.1 * sin(x * 5.0 + t * 2.0 + r * 6.0), h = 1.0 - abs(n + bend * x) * 2.0; float tip = 0.62 + 0.25 * r + 0.07 * sin(t * 2.6 + r * 20.0);
    float d = (h * 1.05 - x / tip * 0.85) * 0.7, foot = (x - 0.13 * (1.0 - h)) * 3.4; b = A(min(d + 0.06, foot)); c = A(min(d - 0.2 - x * 0.1, foot - 0.22)); return vec4(b, c, 1.0, 0.0);
  }
  // Marble: slow veins in polished stone
  vec2 q = vec2(u * 0.55, v * 2.0 + 2.0); float n = vn(q + vec2(t * 0.05, 0.0), 4.0), m = vn(q * 2.0 + vec2(n * 2.6, 0.0) - vec2(t * 0.04, 0.0), 8.0), z = n * 0.62 + m * 0.38;
  b = smoothstep(0.47, 0.5 + gW * 0.4, z); float w = abs(z - 0.485) ; c = smoothstep(0.03 + gW * 0.2, 0.012, w * (0.55 + m * 0.6)); c = max(c, smoothstep(0.02 + gW * 0.2, 0.006, abs(z - 0.69)));
  return vec4(b, c, 0.5, -0.1);
}
vec4 patMore(int id, vec2 p, float t, float s) {
  float u = p.x, v = p.y, y = v * 3.14159265, b = 0.0, c = 0.0, g = 0.0; vec2 i, f;
  if (id == 13) { // Plume: long feathers with a quill and a bright tip
    vec4 q = tile(p, 5.0, 0.86, 0.66, 1.9); float w = 0.5 + 0.5 * sin(t * 1.2 - u * 0.6); float quill = A(0.07 - abs(q.z)) * step(0.0, q.y), rim = 1.0 - A(q.x - 0.1), tip = smoothstep(0.72 - 0.08 * w, 0.76 - 0.08 * w, q.y);
    b = max(tip, step(0.5, q.w) * 0.0); c = max(rim, quill * (1.0 - tip)); return vec4(b, c, w * 0.8, 0.0);
  }
  if (id == 14) { // Wicker: over, under, with one lit strand
    cells(p, 6.0, 1.0472, 0.0, i, f); float o = mod(i.x + i.y, 2.0); vec2 q = o > 0.5 ? f : f.yx; float d = abs(q.y), e = 0.5236 - abs(q.x);
    float strand = A(0.4 - d); float w = smoothstep(0.75, 1.0, sin(i.x * 0.7 - t * 1.2)); b = o > 0.5 ? strand : 0.0; c = A(0.11 - d) * A(e - 0.12); if (o < 0.5) { b = 1.0 - strand; c = 0.0; } return vec4(b, c, 0.25 + w, 0.1);
  }
  if (id == 15) { // Checker: every light square holds a turning tile
    cells(p, 6.0, 1.0472, 0.0, i, f); float o = mod(i.x + i.y, 2.0), h = h21(i); b = mod(floor(u / 1.0472) + 0.0, 2.0); vec2 e = 0.5236 - abs(f); float ed = min(e.x, e.y); b = o > 0.5 ? A(ed) : 1.0 - A(ed); b = o;
    vec2 q = abs(rot(0.7854 * (1.0 + sin(t * 0.8 + i.x * 0.7))) * f); c = o * A(0.22 - max(q.x, q.y)); return vec4(b, c, 0.6, 0.0);
  }
  if (id == 16) { // Ribbon: a candy twist, winding forever
    float d = abs(fract(u / 2.8 + v - t * 0.08) - 0.5) * 2.1; b = A(0.5 - d); c = A(0.12 - abs(d - 0.74)); return vec4(b, c, 0.7, 0.0);
  }
  if (id == 17) { // Zigzag: toothed rings
    float z = u + (tri(v * 3.0) - 0.5) * 0.85, d = abs(fract(z / 2.5 - t * 0.05) - 0.5) * 2.5 * 0.78; b = A(0.5 - d); c = A(0.17 - d) + A(0.09 - abs(d - 0.76)); return vec4(b, min(c, 1.0), 0.7, 0.0);
  }
  if (id == 18) { // Petal: turning flowers
    cells(p, 4.0, 1.7, 1.0, i, f); float h = h21(i), a = atan(f.y, f.x) + t * (h > 0.5 ? 0.35 : -0.35) + h * 6.0, r = length(f); float d = 0.43 + 0.2 * abs(cos(a * 2.5)) - r;
    b = A(d); float w = 0.5 + 0.5 * sin(t * 1.3 + h * TAU_); c = A(0.2 + 0.03 * w - r); return vec4(b, c, w, 0.0);
  }
  if (id == 19) { // Bubble: they rise toward the head
    for (int k = 0; k < 2; k++) {
      float n = k == 0 ? 4.0 : 6.0, l = k == 0 ? 1.9 : 1.35, sp = k == 0 ? 0.42 : 0.7; cells(vec2(u + t * sp + float(k) * 3.7, v), n, l, 1.0, i, f); float h = h21(i + float(k) * 17.0);
      if (h > (k == 0 ? 0.82 : 0.5)) continue; f += (vec2(h21(i + 5.1), h21(i + 9.3)) - 0.5) * vec2(0.45, 0.3); float r = (k == 0 ? 0.52 : 0.26) * (0.75 + h * 0.4), d = length(f);
      float in_ = A(r - d); b = max(b, in_); c = max(c * (1.0 - in_), max(in_ * (1.0 - A(r - 0.1 - d)) * (k == 0 ? 1.0 : 0.0), A(r * 0.3 - length(f - vec2(-0.3, 0.32) * r)))); }
    return vec4(b, c, 0.35, -0.12);
  }
  if (id == 20) { // Aurora: curtains of light along the back
    float z = y + 0.62 * sin(u * 0.55 - t * 0.45) + 0.24 * sin(u * 1.25 + t * 0.6), z2 = -y + 0.55 * sin(u * 0.47 + t * 0.38 + 2.0); float d = abs(z) - 0.42, e = abs(z2 - 1.35) - 0.28;
    b = max(A(-d), A(-e)); float ray = 0.5 + 0.5 * sin(u * 5.0 + 2.0 * sin(u * 0.9 + t * 0.5)); c = max(A(0.11 - abs(z - 0.42)), A(0.08 - abs(z2 - 1.07))); b *= step(abs(v), 0.97); return vec4(b, c, 0.5 + 0.5 * ray, 0.0);
  }
  if (id == 21) { // Rain: beads on strings of light
    float n = 9.0, k = v * 0.5 * n + 0.5, col = mod(floor(k), n), h = h11(col + 1.7), x = u / 4.2 + h * 7.0 - t * (0.12 + 0.1 * h), q = fract(x) * 4.2, r = (fract(k) - 0.5) * TAU_ / n;
    float d = length(vec2(max(0.0, 0.0), r)); float trail = A(0.05 + 0.17 * q / 2.6 - d) * A(q - 0.15) * A(2.6 - q); float bead = A(0.27 - length(vec2(q - 2.6, r))); b = max(trail, A(0.36 - length(vec2(q - 2.6, r)))); c = bead; return vec4(b, c, 0.8, -0.1);
  }
  if (id == 22) { // Embers: cooling coal with sparks drifting up
    vec4 q = voro(vec2(u * 0.7, v * 2.0 + 0.5), 4.0, 0.0); float e = (q.y - q.x) * 0.72, h = h21(q.zw), w = 0.5 + 0.5 * sin(t * 0.9 + h * TAU_ + u * 0.4); b = (1.0 - A(e - 0.11)); b = max(b, A(0.32 * w - q.x * 1.4 + 0.12));
    cells(vec2(u + t * 0.5, v), 5.0, 1.5, 1.0, i, f); float k = h21(i); f += (vec2(k, h21(i + 4.0)) - 0.5) * 0.7; c = A(0.09 + 0.1 * k - length(f)) * step(0.3, k); return vec4(b, c, 1.0, 0.1);
  }
  if (id == 23) { // Constellation: jointed star lines over a night haze
    cells(p, 3.0, 1.9, 0.0, i, f); vec2 j0 = (vec2(h21(i), h21(i + 31.0)) - 0.5) * vec2(0.8, 1.1); float d = 9.0;
    for (int k = -1; k <= 1; k += 2) { vec2 o = i + vec2(float(k), 0.0); vec2 j = (vec2(h21(o), h21(o + 31.0)) - 0.5) * vec2(0.8, 1.1) + vec2(float(k) * 1.9, 0.0); d = min(d, seg(f, j0, j)); }
    float w = 0.5 + 0.5 * sin(t * 1.3 + h21(i) * TAU_), r = length(f - j0); vec2 q = abs(f - j0); float four = max(0.2 - r, 0.15 - sqrt(q.x * q.y) - r * 0.22); b = max(A(0.13 - d), A(0.64 - r));
    cells(p + vec2(4.0, 0.0), 6.0, 0.95, 1.0, i, f); f += (vec2(h21(i), h21(i + 2.0)) - 0.5) * 0.5; float dust = A(0.1 - length(f)) * step(0.5, h21(i + 8.0)) * A(d - 0.3); c = max(A(four), dust); return vec4(b, c, w, 0.0);
  }
  // Cogs: a quiet gear train
  cells(p, 3.0, 2.0944, 0.0, i, f); float o = mod(i.x, 2.0), a = atan(f.y, f.x) + (o > 0.5 ? 1.0 : -1.0) * t * 0.4 + o * 0.3142, r = length(f);
  float teeth = smoothstep(-0.3, 0.3, cos(a * 10.0)); b = A(0.78 + 0.2 * teeth - r); b *= 1.0 - A(0.13 - abs(r - 0.49)) * smoothstep(0.0, 0.14, cos(a * 5.0) + 0.35); c = max(A(0.2 - r), A(0.055 - abs(r - 0.72))); return vec4(b, c, 0.6, 0.0);
}
vec4 patSolo(int id, vec2 p, float t, float s) {
  float u = p.x, v = p.y, y = v * 3.14159265, b = 0.0, c = 0.0, g = 0.0; vec2 i, f;
  if (id == 25) { float d = abs(y); return vec4(A(0.46 - d), A(0.11 - abs(d - 0.74)), 0.0, 0.0); } // Racer: one wide stripe, two thin ones
  if (id == 26) { // Saddle: rounded patches across the back with a light rim
    float x = (fract(u / 2.7) - 0.5) * 2.7; float d = 0.98 - length(vec2(x * 1.15, y * 0.72)); b = A(d); c = A(d + 0.16) - b; return vec4(b, c, 0.0, 0.0);
  }
  if (id == 27) { // Icing: a glaze over the back that drips down both sides, with sprinkles
    float k = u * 0.9 + (y > 0.0 ? 3.0 : 0.0), e = 0.95 + 0.42 * sin(k) * sin(k * 0.53 + 1.0) + 0.18 * sin(k * 2.3), d = e - abs(y); b = A(d);
    cells(p, 7.0, 0.95, 1.0, i, f); float h = h21(i); f = rot(h * 6.2) * f; c = A(0.075 - seg(f, vec2(-0.13, 0.0), vec2(0.13, 0.0))) * step(0.3, h) * A(d - 0.25); return vec4(b, c, 0.3, 0.0);
  }
  if (id == 28) { // Rosettes: broken rings with a warm middle
    vec4 q = voro(vec2(u * 0.82, v * 2.5 + 0.5), 5.0, 0.0); float h = h21(q.zw), r = q.x * 1.25, z = vn(vec2(u * 3.0, v * 9.0 + 9.0), 18.0); b = A(0.13 + 0.08 * (z - 0.5) - abs(r - 0.36)) * step(0.26, z); c = A(0.24 - r); return vec4(b, c, 0.0, 0.0);
  }
  if (id == 29) { // Bumble: two fat fuzzy bands and a thin one
    float z = u + 0.12 * (tri(v * 9.0) - 0.5), x = fract(z / 3.6) * 3.6; b = A(0.62 - abs(x - 0.95)); c = A(0.17 - abs(x - 2.45)); return vec4(b, c, 0.0, 0.0);
  }
  if (id == 30) { // Melon: wavy stripes along the body
    float z = v * 4.0 + 0.16 * sin(u * 2.1) + 0.1 * sin(u * 3.7 + 1.0), d = abs(fract(z + 0.5) - 0.5) * 0.785; float w = 0.2 + 0.05 * sin(u * 1.7); b = A(w - d); c = A(0.055 - abs(d - 0.36)); return vec4(b, c, 0.0, 0.0);
  }
  if (id == 31) { // Argyle: big diamonds, thin crossing stitches
    vec2 q = vec2(u / 2.6, v * 2.0); vec2 m = vec2(q.x + q.y, q.x - q.y); vec2 e = 0.5 - abs(fract(m) - 0.5); b = mod(floor(m.x) + floor(m.y), 2.0) * A(min(e.x, e.y) * 1.1);
    vec2 l = abs(fract(m) - 0.5) * 1.2; float dash = step(0.35, fract(u * 2.2)); c = max(A(0.055 - l.x), A(0.055 - l.y)) * dash; return vec4(b, c, 0.0, 0.0);
  }
  if (id == 32) { // Quilt: patches, some dotted, sewn together
    cells(p, 5.0, 1.2566, 0.0, i, f); float h = h21(i + 2.0); vec2 e = 0.6283 - abs(f); float m = min(e.x, e.y), run = e.x < e.y ? f.y : f.x; b = step(0.5, h); vec2 q = abs(fract(f * 2.4) - 0.5) / 2.4; float dots = A(0.085 - length(q));
    if (h21(i + 7.0) > 0.6) b = abs(b - dots); c = A(0.05 - abs(m - 0.13)) * step(0.4, fract(run * 3.6)); return vec4(b, c, 0.0, 0.0);
  }
  if (id == 33) { // Honeycomb: wax walls, honey filling up and draining
    vec2 q = vec2(u * 0.86, v * 3.0); vec2 r = vec2(1.0, 1.0); vec2 k = q; float len = 1.4; cells(p, 5.0, 1.09, 1.0, i, f); vec2 a = abs(f); float d = 0.6 - max(a.y, a.x * 0.866 + a.y * 0.5) ; float w = 0.5 + 0.5 * sin(t * 0.9 - i.x * 0.7 + h21(i) * 2.0);
    b = 1.0 - A(d - 0.09); c = A(d - 0.2) * smoothstep(0.45, 0.6, w); return vec4(b, c, w, -0.1);
  }
  if (id == 34) { // Volt: forked veins, light creeping through them
    float n = vn(vec2(u * 1.5, v * 3.0 + 3.0), 6.0) - 0.5, m = vn(vec2(u * 3.4 + 9.0, v * 6.0 + 6.0), 12.0) - 0.5; float a = abs(y + n * 1.9 + m * 0.7), w = abs(y - 1.1 + n * 1.5 - m * 1.1), z = abs(y + 1.1 - n * 1.6 + m); float d = min(a, min(w, z));
    float k = 0.55 + 0.45 * sin(u * 0.7 - t * 2.0); b = A(0.3 - d); c = A(0.1 + 0.03 * k - d); return vec4(b, c, k, 0.0);
  }
  if (id == 35) { // Moons: a full month along the back
    cells(p, 4.0, 1.9, 1.0, i, f); float d = length(f), k = fract((i.x + t * 0.12) / 8.0) * 2.0 - 1.0; float disc = A(0.56 - d); float lit = A(length(f - vec2(0.0, k * 1.3)) - 0.56); b = disc; c = disc * lit * A(0.5 - d); return vec4(b, c, 0.7, 0.0);
  }
  if (id == 36) { // Swirl: rolled sweets
    cells(p, 4.0, 1.72, 1.0, i, f); float r = length(f), a = atan(f.y, f.x), h = h21(i), k = fract(a / TAU_ * 2.0 + r * 1.5 - t * 0.14 * (h > 0.5 ? 1.0 : -1.0)); float d = A(0.72 - r); b = d * (1.0 - A(0.62 - r)); float arm = smoothstep(0.0, gW * 2.0 + 0.02, 0.25 - abs(k - 0.5)); c = A(0.62 - r) * arm; b = max(b, A(0.62 - r) * (1.0 - arm)); return vec4(b, c, 0.4, 0.0);
  }
  if (id == 37) { // Magma: dark crust, bright seams
    vec4 q = voro(vec2(u * 0.75, v * 2.0 + 0.5), 4.0, t * 0.18); float e = (q.y - q.x) * 0.72, w = 0.6 + 0.4 * sin(t * 1.1 + u * 0.7); b = 1.0 - A(e - 0.2); c = 1.0 - A(e - 0.09 * w - 0.02); return vec4(b, c, w, 0.35 * (1.0 - b));
  }
  // Eyespots: tail-feather eyes looking back at you
  cells(p, 4.0, 1.75, 1.0, i, f); float r = length(vec2(f.x * (f.x < 0.0 ? 0.72 : 1.0), f.y)), w = 0.5 + 0.5 * sin(t * 1.1 - i.x); vec2 q = f - vec2(0.12, 0.0); b = A(0.7 - r) - A(0.56 - r) + A(0.23 - length(q)); c = A(0.45 - r) * (1.0 - A(0.25 - length(q))); c *= 1.0; return vec4(b, c, w * 0.7, -0.1);
}
vec4 patRare(int id, vec2 p, float t, float s) {
  float u = p.x, v = p.y, y = v * 3.14159265, b = 0.0, c = 0.0, g = 0.0; vec2 i, f;
  if (id == 39) { // Dials: little clocks, each with its own idea of the time
    cells(p, 4.0, 1.8, 1.0, i, f); float r = length(f), h = h21(i), a = atan(f.y, f.x); b = A(0.7 - r); float ticks = A(0.07 - abs(r - 0.52)) * smoothstep(0.2, 0.5, cos(a * 8.0)); vec2 m = vec2(cos(t * 0.5 + h * 6.0), sin(t * 0.5 + h * 6.0)), n = vec2(cos(t * 0.06 + h * 17.0), sin(t * 0.06 + h * 17.0));
    c = max(ticks, max(A(0.05 - seg(f, vec2(0.0), m * 0.42)), A(0.07 - seg(f, vec2(0.0), n * 0.26)))); c = max(c, A(0.05 - abs(r - 0.7))); return vec4(b, c, 0.5, 0.0);
  }
  if (id == 40) { // Leaded glass: a is the lead, panes light up in turn
    vec4 q = voro(vec2(u * 0.72, v * 2.0 + 0.5), 4.0, 0.0); float e = (q.y - q.x) * 0.72, h = h21(q.zw + 3.0), w = 0.5 + 0.5 * sin(t * 0.8 + h * 30.0), pane = A(e - 0.11); b = pane; c = pane * step(0.55, h); return vec4(b, c, 0.35 + 0.65 * w, -0.15);
  }
  if (id == 41) { // Koi: big brush patches with a second color on top, drifting like water
    vec2 q = vec2(u * 0.42, v * 1.5 + 1.5); float w = 0.1 * sin(u * 0.8 + t * 0.7), n = vn(q + vec2(s * 40.0, w), 3.0) * 0.7 + vn(q * 2.0 + 5.0, 6.0) * 0.3, m = vn(q * 1.0 + vec2(s * 23.0 + 50.0, w), 3.0) * 0.75 + vn(q * 3.0, 9.0) * 0.25; b = smoothstep(0.5 - gW * 0.3, 0.5 + gW * 0.3, n); c = smoothstep(0.62 - gW * 0.3, 0.62 + gW * 0.3, m); return vec4(b, c, 0.3, -0.05);
  }
  if (id == 42) { // Windows: a sleepy town, lamps go on and off
    cells(p, 6.0, 1.3, 1.0, i, f); vec2 q = abs(f) - vec2(0.4, 0.27); float d = -max(q.x, q.y), h = h21(i), on = smoothstep(0.35, 0.5, 0.5 + 0.5 * sin(t * 0.35 + h * 40.0)); float bars = max(A(0.035 - abs(f.x)), A(0.035 - abs(f.y))); b = A(d + 0.11); c = A(d) * on * (1.0 - bars); return vec4(b, c, 1.0, 0.0);
  }
  if (id == 43) { // Galaxy: long arms and slow stars
    float z = u * 0.42 + v * 1.0 - t * 0.05, n = vn(vec2(u * 0.9 + t * 0.06, v * 3.0 + 3.0), 6.0), d = abs(fract(z + (n - 0.5) * 0.45) - 0.5) * 2.0; b = smoothstep(0.62, 0.62 - gW - 0.03, d + (n - 0.5) * 0.5); c = smoothstep(0.17, 0.17 - gW - 0.02, d + (n - 0.5) * 0.3);
    cells(p, 7.0, 0.9, 1.0, i, f); float h = h21(i), w = 0.5 + 0.5 * sin(t * 1.4 + h * 40.0); f += (vec2(h, h21(i + 3.0)) - 0.5) * 0.5; vec2 q = abs(f); c = max(c, A((0.2 + 0.07 * w - q.x - q.y) * 0.7) * step(0.45, h)); return vec4(b, c, w, 0.0);
  }
  if (id == 44) { // Mended: porcelain with gold seams and a painted band
    vec4 q = voro(vec2(u * 0.42, v * 1.0 + 0.5) + 0.0, 2.0, 0.0); float n = vn(vec2(u * 2.0, v * 5.0 + 5.0), 10.0) - 0.5, e = (q.y - q.x) * 1.2 + n * 0.16, w = 0.5 + 0.5 * sin(u * 0.6 - t * 1.0); c = A(0.1 - abs(e - 0.02)); cells(p, 5.0, 1.4, 1.0, i, f); float r = length(f), a = atan(f.y, f.x), k = h21(i); b = A(0.3 + 0.12 * cos(a * 5.0) - r) * step(0.4, k) * (1.0 - A(0.11 - r)); return vec4(b, c, 0.35 + 0.65 * w * w, -0.1);
  }
  if (id == 45) { // Keys: a keyboard along the back, playing itself
    float k = u / 0.72, n = floor(k), x = (fract(k) - 0.5) * 0.72; float m = mod(n, 7.0), black = (m == 2.0 || m == 6.0) ? 0.0 : 1.0; float line = A(0.045 - (0.36 - abs(x))); float kb = floor(k - 0.5), xb = (fract(k - 0.5) - 0.5) * 0.72, mb = mod(kb, 7.0); float bl = (mb == 2.0 || mb == 6.0) ? 0.0 : 1.0; b = max(line, bl * A(0.21 - abs(xb)) * A(1.5 - abs(y - 1.55)));
    float press = smoothstep(0.8, 1.0, sin(n * 2.4 + floor(t * 0.0) + t * 1.2)); c = press * (1.0 - b); c = max(c, A(0.1 - abs(abs(v) * 3.14159 - 2.7))); return vec4(b, c, 0.7, 0.0);
  }
  if (id == 46) { // Contour: a mountain map
    float n = vn(vec2(u * 0.5 + t * 0.03, v * 1.5 + 1.5), 3.0) * 0.72 + vn(vec2(u, v * 3.0 + 3.0), 6.0) * 0.28, z = n * 6.5, d = abs(fract(z) - 0.5), fl = floor(z + 0.5); float w = gW * 1.4 + 0.02; b = step(4.0, z + 0.0) ; b = smoothstep(3.5 - w, 3.5 + w, z); c = smoothstep(0.17 + w, 0.17, abs(fract(z) - 0.5)); float hop = smoothstep(0.6, 1.0, sin(fl * 1.3 - t * 1.0)); return vec4(b, c, hop, 0.0);
  }
  if (id == 47) { // Facets: cut ice, planes catching light in turn
    vec2 q = vec2(u / 1.5, v * 2.5 + 0.5); q.y += 0.5 * mod(floor(q.x), 2.0) * 0.0; vec2 k = floor(q), r = q - k; float up = step(r.x + r.y * 0.0, 0.0); float o = mod(k.x + k.y, 2.0), e = o > 0.5 ? r.x - r.y : r.x + r.y - 1.0; float side = step(0.0, e), h = h21(vec2(k.x, mod(k.y, 5.0)) * 2.0 + side), w = 0.5 + 0.5 * sin(t * 0.8 + h * 40.0);
    b = step(0.45, h) * 0.85 + 0.15 * w; vec2 ed = min(r, 1.0 - r) * 1.3; float m = min(min(ed.x, ed.y), abs(e) * 0.92); c = max(A(0.055 - m), step(0.86, h)); return vec4(b, c, w, -0.15);
  }
  if (id == 48) { // Marquee: awning stripes, scalloped edge, bulbs taking turns
    float k = v * 6.0, st = abs(fract(k * 0.5 + 0.25) - 0.5) * 2.0 * 1.047, x = fract(u / 4.4) * 4.4; float scal = 3.0 + 0.3 * abs(sin(k * 1.5708)); float in_ = A(scal - x); b = in_ * A(st - 0.5236) ; float n = 9.0, q = v * 0.5 * n + 0.5, h = mod(floor(q), n), r = length(vec2(x - 3.85, (fract(q) - 0.5) * TAU_ / n)); float w = 0.35 + 0.65 * smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(t * 2.2 - h * 2.0944)); c = max(A(0.21 - r), A(0.08 - abs(x - scal))); return vec4(b, c, w, 0.0);
  }
  if (id == 49) { // Fireworks: slow bursts, always the same calm rhythm
    cells(p, 3.0, 2.2, 1.0, i, f); float h = h21(i), r = length(f), a = atan(f.y, f.x) + h * 3.0, k = fract(t * 0.16 + h), R = 0.95 * (1.0 - (1.0 - k) * (1.0 - k)); float ray = cos(a * 5.0) * 0.5 + 0.5, w = 0.5 * smoothstep(0.0, 1.0, r * 1.2) + 0.06; float arc = abs(fract(a / TAU_ * 10.0) - 0.5) * TAU_ / 10.0 * r; float fade = 1.0 - smoothstep(0.7, 1.0, k);
    b = A(0.09 - arc) * A(R - 0.12 - r) * A(r - max(0.0, R - 0.6)) * step(0.05, fade); c = A((0.15 * fade + 0.02) - length(vec2(r - R, arc))); c = max(c, A(0.12 * (1.0 - k) - r)); b = max(b, A(0.24 - length(vec2(r - R, arc))) * step(0.25, fade)); return vec4(b, c, fade, 0.0);
  }
  if (id == 50) { // Tartan: woven bands with a fine bright thread
    float k = v * 3.0, d = abs(fract(k + 0.5) - 0.5) * 1.047, x = abs(fract(u / 2.1) - 0.5) * 2.1; float tw = step(0.5, fract((u + y) * 3.2)); float h = A(0.36 - x), w = A(0.22 - d); b = max(h * w, max(h, w) * mix(0.35, 0.8, tw)); c = max(A(0.05 - abs(x - 0.72)), A(0.045 - abs(d - 0.42))); return vec4(b, c, 0.0, 0.2);
  }
  // Vine: a painted stem with leaves and berries
  float cy = 0.62 * sin(u * 0.9), sgn = 1.0; float d = abs(y - cy); b = A(0.11 - d); float q = u / 1.15, k = floor(q); sgn = mod(k, 2.0) * 2.0 - 1.0; vec2 o = vec2((fract(q) - 0.5) * 1.15, (y - 0.62 * sin((k + 0.5) * 1.15 * 0.9)) * sgn - 0.52); o = rot(0.6 + 0.08 * sin(t * 1.4 + k)) * o;
  float leaf = 0.62 - length(vec2(o.x, abs(o.y) + 0.36)); leaf = 0.5 - length(vec2(abs(o.x) + 0.28, o.y)); b = max(b, A(leaf)); vec2 e = vec2((fract(q) - 0.5) * 1.15, (y - 0.62 * sin((k + 0.5) * 1.15 * 0.9)) * -sgn - 0.42); float w = 0.5 + 0.5 * sin(t * 1.2 + k * 1.3); c = A(0.17 + 0.03 * w - length(e)); cells(p, 5.0, 1.15, 1.0, i, f); c = max(c, A(0.07 - length(f)) * step(0.6, abs(v))); return vec4(b, c, w, 0.0);
}
vec4 pattern(int id, vec2 p, float t, float s) {
  vec2 m = vec2(p.x, p.y * 3.14159265); vec2 a = dFdx(m), b = dFdy(m); gW = 0.62 * sqrt(max(dot(a, a), dot(b, b))) + 1e-4; gW = min(gW, 0.6);
  if (id < 13) return patBase(id, p, t, s);
  if (id < 25) return patMore(id, p, t, s);
  if (id < 39) return patSolo(id, p, t, s);
  if (id < 52) return patRare(id, p, t, s);
  return vec4(0.0); // 99 = plain
}
`;
/** ids 0..PATTERN_COUNT-1 exist; anything above is plain. */
export const PATTERN_COUNT = 52;
