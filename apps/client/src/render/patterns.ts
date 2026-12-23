/**
 * Pattern library. Each pattern gets p.x = distance along the body in body radii, p.y = -1..1 around it (0 = top),
 * t = time, s = per-snake seed 0..1, and returns masks: x = how much color b, y = how much color c, z = glow, w = roughness change.
 */
export const PATTERN_GLSL = /* glsl */ `
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float aa(float d) { float w = fwidth(d) * 0.75 + 1e-4; return smoothstep(-w, w, d); }
float band(float x, float width) { return aa(width * 0.5 - abs(fract(x) - 0.5)); }
vec4 pattern(int id, vec2 p, float t, float s) {
  float u = p.x, v = p.y;
  if (id == 1) { float b = band(u * 0.32, 0.5); return vec4(b, band(u * 0.32, 0.6) - b, 0.0, 0.0); }
  if (id == 2) { vec2 q = vec2(u * 0.55, v * 2.2); float row = floor(q.y); q.x += mod(row, 2.0) * 0.5; vec2 f = fract(q) - 0.5; float d = length(f); return vec4(aa(0.34 - d), aa(0.16 - d), 0.0, 0.0); }
  if (id == 3) { float z = abs(fract(u * 0.28) - 0.5) * 1.6; float d = z - abs(v) * 0.9; return vec4(aa(0.18 - abs(d - 0.05)), aa(d - 0.42), 0.0, 0.0); }
  if (id == 4) { float d = abs(v); return vec4(aa(0.3 - d), aa(0.12 - d), 0.0, 0.0); }
  if (id == 5) { vec2 q = vec2(u * 0.36, v * 1.4); vec2 f = abs(fract(q) - 0.5); float d = f.x + f.y; return vec4(aa(0.4 - d), aa(0.2 - d), 0.0, 0.0); }
  return vec4(0.0);
}
`;
