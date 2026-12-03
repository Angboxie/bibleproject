/* Every Word engine.
   - Loads verse text from a data file and never edits it: phrases are slices of the verse,
     and coloured words are wrapped where they already stand.
   - Draws one field of particles in three dimensions (WebGL). Water and land are surfaces
     with depth, trees and figures have volume, and a camera moves for each phrase.
   A passage file (see passages/) supplies the plan: which scene belongs to which phrase. */
(function () {
  "use strict";

  var VB = window.VB = {};
  var TAU = VB.TAU = Math.PI * 2;

  // ---------- particles ----------
  var N = VB.N = Math.min(window.innerWidth, window.innerHeight) < 700 ? 14000 : 32000;
  var U = VB.U = new Float32Array(N), V = VB.V = new Float32Array(N), R = VB.R = new Float32Array(N),
      Q = VB.Q = new Float32Array(N), G = VB.G = new Float32Array(N), T = VB.T = new Float32Array(N);
  var seed = 20261203;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  for (var i = 0; i < N; i++) {
    U[i] = rnd(); V[i] = rnd(); R[i] = rnd(); Q[i] = rnd(); T[i] = rnd();
    G[i] = (rnd() + rnd() + rnd() - 1.5) / 1.5;   // bell-shaped, -1..1
  }
  VB.asp = 1.6;   // screen width / height, kept current by resize()

  // Particle colours. Each matches a word colour in the stylesheet.
  var C = VB.C = {
    heaven: [118, 162, 255], earth: [226, 166, 112], dark: [128, 116, 250], water: [70, 216, 200],
    light: [255, 210, 98], plant: [120, 222, 110], creature: [255, 146, 72], man: [255, 160, 196], woman: [222, 140, 255],
    serpent: [208, 240, 60], knowtree: [255, 88, 92], lifetree: [176, 255, 214], sword: [255, 122, 50],
    moon: [222, 230, 255], white: [255, 255, 255]
  };
  function tint(o, c) { o.r = c[0]; o.g = c[1]; o.b = c[2]; }
  function mix(o, c1, c2, k) {
    o.r = c1[0] + (c2[0] - c1[0]) * k; o.g = c1[1] + (c2[1] - c1[1]) * k; o.b = c1[2] + (c2[2] - c1[2]) * k;
  }
  function frac(x) { return x - Math.floor(x); }
  function hash(k) { return frac(Math.sin(k * 127.1 + 311.7) * 43758.5453); }
  VB.tint = tint; VB.mix = mix; VB.frac = frac; VB.hash = hash;

  // ---------- the world ----------
  // x runs right, y up, z toward the viewer. The ground is near y = 0. The camera rests at
  // (0, EYE_Y, CAM_Z) looking level, so a thing standing at z = 0 is seen at its true size:
  // the screen is HV units tall there.
  var CAM_Z = 9, EYE_Y = 1.7, FOV = 40 * Math.PI / 180;
  var HV = 2 * CAM_Z * Math.tan(FOV / 2);
  function SX(x) { return (x - 0.5) * HV * VB.asp; }   // a 0..1 position across the screen -> world x at z = 0
  function SH(h) { return h * HV; }                    // a fraction of the screen height -> world height
  // Put a point where it will be seen at screen position (sx, sy), at depth z.
  function place(o, sx, sy, z) {
    var k = (CAM_Z - z) / CAM_Z;
    o.x = SX(sx) * k; o.y = EYE_Y + (0.5 - sy) * HV * k; o.z = z;
  }
  // Height of the land at a point.
  // Near the viewer it rolls gently, so figures and trees stand on even ground. Far off it rises
  // into mountains. The land only appears once the text has the dry land appear (1:9), so there
  // are no mountains while the earth is still "without form, and void".
  function gy(x, z) {
    var y = 0.14 * Math.sin(x * 0.8 + 1.2) + 0.09 * Math.sin(z * 0.6 + x * 0.35) + 0.05 * Math.sin(x * 2.1 + z * 1.3);
    if (z < -6) {
      var far = Math.min(1, (-z - 6) / 13);                     // 0 at the foothills, 1 at the far range
      var ridge = Math.abs(Math.sin(x * 0.33 + 0.7)) * 0.62 + Math.abs(Math.sin(x * 0.81 + z * 0.17 + 2.1)) * 0.28 +
                  Math.abs(Math.sin(x * 1.9 + z * 0.4)) * 0.1;
      y += far * far * (3 - 2 * far) * ridge * 5.2;
    }
    return y;
  }
  VB.place = place; VB.SX = SX; VB.SH = SH; VB.EYE_Y = EYE_Y;

  // ---------- layers: the things a scene can be made of ----------
  // Each returns a function (i, t, o) that places particle i at time t.
  // Positions across the screen are given 0..1, heights as a fraction of the screen height.
  var L = VB.L = {};

  function lo(x0) { return x0 <= 0 ? -16 : SX(x0); }   // an edge at 0 or 1 runs on out of sight
  function hi(x1) { return x1 >= 1 ? 16 : SX(x1); }
  function waveAt(x, z, t) {
    return 0.16 * Math.sin(x * 0.9 + t * 0.7 + z * 0.5) + 0.12 * Math.sin(x * 0.45 - t * 0.45 + z * 1.1) + 0.05 * Math.sin(x * 2.3 + z * 0.7 + t * 1.3);
  }
  // A surface of water reaching back to the horizon. x0..x1 limits it to part of the scene.
  L.waters = function (base, moving, lit, x0, x1) {
    if (x0 == null) x0 = 0;
    if (x1 == null) x1 = 1;
    return function (i, t, o) {
      var a0 = lo(x0), a1 = hi(x1);
      var gx = Math.round(U[i] * 170) / 170, gz = Math.round(V[i] * 80) / 80;
      var x = a0 + gx * (a1 - a0), z = -22 + gz * 29;
      var h = waveAt(x, z, t), a = base, k = 0;
      if (moving) {
        var bx = (frac(t * 0.07) * 1.5 - 0.75) * 30;
        k = Math.exp(-((x - bx) * (x - bx)) / 7);
        h += k * 0.32; a += k * 0.6;
      }
      o.x = x; o.y = -0.16 + h; o.z = z; o.a = a * (0.75 + 0.5 * h / 0.33);   // crests catch more light
      if (lit) mix(o, C.water, C.light, lit); else mix(o, C.water, C.white, k * 0.7);
    };
  };
  L.sea = function (x0, x1, y0, a) { return L.waters(a, false, 0, x0, x1); };
  // The same surface overhead: waters above.
  L.watersAbove = function (base) {
    var w = L.waters(base, false, 0);
    return function (i, t, o) { w(i, t, o); o.y = 5.7 - o.y; };
  };
  // A drifting haze filling a box of space.
  L.field = function (x0, x1, y0, y1, color, a) {
    return function (i, t, o) {
      place(o, x0 + U[i] * (x1 - x0) + 0.02 * Math.sin(t * 0.2 + Q[i] * TAU),
               y0 + V[i] * (y1 - y0) + 0.02 * Math.cos(t * 0.17 + G[i] * 5), (T[i] - 0.5) * 9 - 1);
      o.a = a * (0.45 + 0.55 * Q[i]);
      tint(o, color);
    };
  };
  // Flowing bands, one behind another.
  L.bands = function (y0, y1, n, color, a) {
    return function (i, t, o) {
      var b = Math.floor(Q[i] * n);
      var sx = frac(U[i] + t * 0.008 * (1 + b * 0.4));
      place(o, sx * 1.5 - 0.25, y0 + (b + 0.5) / n * (y1 - y0) + 0.04 * Math.sin(sx * 7 + b * 1.7 + t * 0.25) + G[i] * 0.014,
            -9 + b * 1.7 + (T[i] - 0.5) * 1.2);
      o.a = a * (0.35 + 0.65 * V[i]);
      tint(o, color);
    };
  };
  // Something rising from the ground.
  L.rise = function (x0, x1, height, color, a) {
    return function (i, t, o) {
      var s = frac(V[i] + t * 0.03), z = (T[i] - 0.5) * 6;
      var x = SX(x0 + U[i] * (x1 - x0)) + 0.14 * Math.sin(s * 9 + Q[i] * TAU);
      o.x = x; o.z = z; o.y = gy(x, z) + s * SH(height);
      o.a = a * 0.6 * Math.sin(Math.PI * s);
      tint(o, color);
    };
  };
  // Land: a terrain reaching back to the horizon.
  L.land = function (x0, x1, color, a) {
    return function (i, t, o) {
      var a0 = lo(x0), a1 = hi(x1);
      var gx = Math.round(U[i] * 170) / 170, gz = Math.round(V[i] * 80) / 80;
      var x = a0 + gx * (a1 - a0), z = -22 + gz * 29;
      o.x = x; o.z = z; o.y = gy(x, z);
      o.a = a * (0.65 + 0.6 * Q[i]) * (1 + 0.8 * Math.pow(Math.max(0, Math.sin(x * 0.3 + z * 0.25 - t * 0.45)), 8));   // light passing over
      tint(o, color);
    };
  };
  // Grass and herbs: many thin stalks, standing at different depths.
  function stalks(jagged) {
    return function (x0, x1, n, height, color, a) {
      return function (i, t, o) {
        var k = Math.floor(U[i] * n), hk = hash(k), s = V[i];
        var x = SX(x0 + (k + 0.5 + (hk - 0.5) * 0.7) / n * (x1 - x0)), z = (hash(k + 3) - 0.5) * 4.5;
        var off = jagged ? (Math.abs(frac(s * 4 + hk) - 0.5) - 0.25) * 0.5
                         : 0.09 * Math.sin(t * 0.8 + k) * s * s + G[i] * 0.02 * (1 + 3 * s * (Q[i] < 0.3 ? 1 : 0));
        o.x = x + off; o.z = z + G[i] * 0.03;
        o.y = gy(x, z) + s * SH(height) * (0.45 + 0.55 * hk);
        o.a = a * 0.45;
        tint(o, color);
      };
    };
  }
  L.stems = stalks(false);
  L.thorns = stalks(true);
  function treeAt(x, z, H, u, i, o, color, fruit, a) {
    var base = gy(x, z);
    if (u < 0.2) {                                   // trunk, forking near the top
      var s = u / 0.2, ang = T[i] * TAU, r = 0.035 * H * (1.3 - s);
      var fork = s > 0.62 ? (s - 0.62) * (T[i] < 0.5 ? -1 : 1) * 0.42 * H : 0;
      o.x = x + Math.cos(ang) * r + fork; o.z = z + Math.sin(ang) * r; o.y = base + s * H * 0.56;
    } else {                                         // crown: a rounded mass with depth
      var th = V[i] * TAU, cz = T[i] * 2 - 1, sr = Math.sqrt(1 - cz * cz);
      var rad = Math.pow((u - 0.2) / 0.8, 0.36) * (0.88 + 0.12 * Math.sin(th * 5 + x * 3));
      o.x = x + Math.cos(th) * sr * rad * H * 0.4;
      o.z = z + cz * rad * H * 0.36;
      o.y = base + H * 0.7 + Math.sin(th) * sr * rad * H * 0.3;
    }
    if (fruit && u >= 0.2 && Q[i] < 0.08) { o.a = 0.9; tint(o, fruit); }
    else { o.a = a * 0.6 * (0.5 + 0.5 * Q[i]); tint(o, color); }
  }
  function sway(o, x, z, H, t) {                     // a tree moves most at its top
    var up = (o.y - gy(x, z)) / H; up = up * up;
    o.x += up * H * 0.035 * Math.sin(t * 0.7 + x * 1.3); o.z += up * H * 0.02 * Math.sin(t * 0.53 + x);
  }
  // One tree; `fruit` is an optional colour for fruit in its crown.
  L.tree = function (cx, height, color, fruit, a) {
    return function (i, t, o) { var x = SX(cx), H = SH(height); treeAt(x, 0, H, U[i], i, o, color, fruit, a == null ? 0.75 : a); sway(o, x, 0, H, t); };
  };
  // Several trees, standing at different depths.
  L.grove = function (x0, x1, n, height, color, a, fruit) {
    return function (i, t, o) {
      var k = Math.floor(U[i] * n), u = frac(U[i] * n);
      var cx = x0 + (k + 0.5) / n * (x1 - x0) + (hash(k) - 0.5) * 0.02;
      var x = SX(cx), z = (hash(k + 13) - 0.5) * 5 - 0.6, H = SH(height) * (0.65 + 0.55 * hash(k + 7));
      treeAt(x, z, H, u, i, o, color, fruit || null, a); sway(o, x, z, H, t);
    };
  };
  // A light in the sky, drawn as a globe: dots on the surface of a slowly turning sphere, so its
  // round edge is clear. kind "sun" adds a bright body and rays streaming out; kind "moon" is lit
  // from one side, so it reads as a solid ball.
  L.disc = function (cx, cy, r, color, a, kind) {
    var sunlike = kind === true || kind === "sun", moonlike = kind === "moon";
    return function (i, t, o) {
      var z = -8, k = (CAM_Z - z) / CAM_Z, R0 = r * HV * k, q = Q[i];
      place(o, cx, cy, z);
      var ny = (Math.round(T[i] * 20) / 20 * 2 - 1) * 0.96, sr = Math.sqrt(Math.max(0, 1 - ny * ny));   // rings of latitude
      var phi = U[i] * TAU + t * 0.12, nx = sr * Math.cos(phi), nz = sr * Math.sin(phi), rad = R0;
      o.s = 1.25;
      if (q < (sunlike ? 0.5 : 0.8)) {                   // the surface
        if (moonlike) { var lit = Math.max(0, nx * -0.62 + ny * 0.32 + nz * 0.72); o.a = a * (0.1 + 0.9 * Math.pow(lit, 0.8)); }
        else o.a = a * 0.9;
        tint(o, color);
      } else if (q < (sunlike ? 0.72 : 1)) {             // the body within
        rad = R0 * Math.pow(V[i], 0.34);
        o.a = a * (moonlike ? 0.2 : sunlike ? 1 : 0.6);
        if (sunlike) mix(o, C.white, color, V[i]); else tint(o, color);
      } else {                                           // rays streaming outward
        var th = Math.round(U[i] * 20) / 20 * TAU, s = frac(V[i] + t * 0.05);
        nx = Math.cos(th); ny = Math.sin(th); nz = (T[i] - 0.5) * 0.1;
        rad = R0 * (1.18 + s * 2.6) + G[i] * 0.02;
        o.a = a * 0.75 * (1 - s);
        tint(o, color);
      }
      o.x += nx * rad; o.y += ny * rad; o.z += nz * rad;
    };
  };
  // Stars: separate points of different brightness, a few of them large.
  L.stars = function (y1, a) {
    return function (i, t, o) {
      place(o, U[i] * 1.5 - 0.25, V[i] * y1, -7 - T[i] * 7);
      var big = G[i] > 0.62;
      o.a = Q[i] < 0.5 ? a * (big ? 1 : 0.5 + 0.5 * Math.abs(Math.sin(t * 0.7 + G[i] * 9))) : 0;
      o.s = big ? 3.4 : 1.7;
      tint(o, C.white);
    };
  };
  // Living creatures. Each one is a form with depth, built from dots, and moves in its own way.
  // kind: "fish", "whale", "bird", or "herd" (cattle, beasts and creeping things together).
  // The text names kinds, not species; these are plain present-day forms: a fish, a whale,
  // a bird, a cow, a long-legged beast, a lizard.
  L.swarm = function (x0, x1, y0, y1, n, speed, color, kind, a) {
    return function (i, t, o) {
      var k = Math.floor(U[i] * n), u = frac(U[i] * n), s = V[i], ang = T[i] * TAU, q = Q[i];
      var h1 = hash(k), h2 = hash(k + 31), h3 = hash(k + 5), dir = hash(k + 77) < 0.5 ? 1 : -1;
      var p = frac(h1 + dir * t * speed * (0.5 + h2));
      var cx, cy, cz, yaw, sc, lx = 0, ly = 0, lz = 0, bright = 0.5, side;

      if (kind === "fish") {
        place(o, x0 + p * (x1 - x0), y0 + h2 * (y1 - y0) + 0.01 * Math.sin(t * 0.6 + k * 2), 0.5 + h3 * 4.5);
        cx = o.x; cy = o.y; cz = o.z; yaw = (h3 - 0.5) * 0.7; sc = 0.7 + h2 * 0.7;
        var Lf = 0.75 * sc, hf = 0.15 * sc;
        if (u < 0.7) {                                   // body
          var rf = hf * Math.sin(Math.PI * Math.pow(s, 0.7));
          lx = (s - 0.5) * Lf; ly = rf * Math.cos(ang); lz = rf * 0.5 * Math.sin(ang);
        } else if (u < 0.9) {                            // tail fin
          lx = -0.5 * Lf - s * 0.24 * Lf; ly = (T[i] * 2 - 1) * s * hf * 1.2;
        } else {                                         // back fin
          lx = (s - 0.4) * 0.3 * Lf; ly = hf * 0.85 + T[i] * hf * 0.8 * (1 - Math.abs(s - 0.5) * 2);
        }
        lz += 0.07 * sc * Math.sin(lx * 7 / sc - t * 5 - k) * (0.6 - lx / Lf);   // it swims
      } else if (kind === "whale") {
        cx = lo(x0) * 0.6 + p * (hi(x1) * 0.6 - lo(x0) * 0.6); cz = -4 + h3 * 5;
        cy = -0.3 + 0.12 * Math.sin(t * 0.5 + k); yaw = (h3 - 0.5) * 0.5; sc = 0.9 + h2 * 0.4;
        var Lw = 3.6 * sc, hw = 0.5 * sc;
        if (u < 0.72) {                                  // body: blunt head, tapering to the tail
          var rw = hw * (s < 0.7 ? Math.pow(s / 0.7, 0.55) : Math.sqrt(Math.max(0, 1 - Math.pow((s - 0.7) / 0.3, 2))));
          lx = (s - 0.45) * Lw; ly = rw * Math.cos(ang) * 0.85; lz = rw * Math.sin(ang) * 0.8;
        } else if (u < 0.88) {                           // tail flukes, lying flat
          lx = -0.45 * Lw - s * 0.16 * Lw; lz = (T[i] * 2 - 1) * s * hw * 1.7; ly = 0.04 * sc;
        } else {                                         // flippers
          side = T[i] < 0.5 ? -1 : 1;
          lx = 0.12 * Lw + (s - 0.5) * 0.2 * Lw; lz = side * (hw * 0.75 + q * hw * 0.9); ly = -hw * 0.45;
        }
        ly += 0.5 * sc * Math.sin(t * 1.1 + k) * Math.max(0, 0.2 - lx / Lw);     // the tail rises and falls
      } else if (kind === "bird") {
        place(o, x0 + p * (x1 - x0), y0 + h2 * (y1 - y0) + 0.015 * Math.sin(t * 0.6 + k * 2), -6 + h3 * 8);
        cx = o.x; cy = o.y; cz = o.z; yaw = (h3 - 0.5) * 1.4; sc = 0.9 + h2 * 0.7; bright = 0.6;
        var flap = Math.sin(t * 4.5 + k * 1.7) * 0.6;
        if (u < 0.28) {                                  // body
          var rb = 0.07 * sc * Math.sin(Math.PI * Math.pow(s, 0.8));
          lx = (s - 0.5) * 0.55 * sc; ly = rb * Math.cos(ang); lz = rb * Math.sin(ang);
        } else if (u < 0.86) {                           // two wings, beating
          side = T[i] < 0.5 ? -1 : 1;
          lx = 0.05 * sc + (q - 0.5) * 0.26 * sc * (1 - s * 0.7) - s * 0.1 * sc;
          lz = side * s * 0.75 * sc * Math.cos(flap); ly = s * 0.75 * sc * Math.sin(flap) + 0.02;
        } else {                                         // tail
          lx = -0.27 * sc - s * 0.18 * sc; lz = (T[i] * 2 - 1) * s * 0.12 * sc;
        }
      } else {
        cx = SX(x0 + p * (x1 - x0)); cz = (h3 - 0.5) * 4.5; cy = gy(cx, cz); yaw = (h2 - 0.5) * 0.6;
        var sort = hash(k + 9);
        if (sort < 0.3) {                                // a creeping thing: low body, long tail, legs out to the side
          sc = 0.75; bright = 0.14;
          if (u < 0.5) { var rc = 0.06 * sc * Math.sin(Math.PI * s); lx = (s - 0.3) * 0.7 * sc; ly = 0.07 * sc + rc * Math.cos(ang); lz = rc * 1.3 * Math.sin(ang); }
          else if (u < 0.8) { lx = -0.21 * sc - s * 0.6 * sc; ly = 0.05 * sc; lz = 0.08 * sc * Math.sin(s * 6 - t * 4 + k) * s; }
          else { var lg = Math.floor((u - 0.8) / 0.05); lx = (lg < 2 ? 0.25 : -0.1) * sc; lz = (lg % 2 ? 1 : -1) * (0.05 + s * 0.14) * sc; ly = 0.06 * sc * (1 - s); }
        } else {                                         // cattle (stocky, head low) or a beast (longer legs, head high)
          var cattle = sort < 0.65;
          sc = cattle ? 1.05 + h1 * 0.25 : 0.95 + h1 * 0.3;
          var Lb = (cattle ? 0.95 : 0.85) * sc, rq = (cattle ? 0.22 : 0.16) * sc, yb = (cattle ? 0.58 : 0.72) * sc;
          if (u < 0.42) {                                // body
            var r2 = rq * Math.pow(Math.sin(Math.PI * s), 0.5);
            lx = (s - 0.5) * Lb; ly = yb + r2 * Math.cos(ang) * 0.9; lz = r2 * Math.sin(ang);
          } else if (u < 0.7) {                          // four legs, walking
            var leg = Math.floor((u - 0.42) / 0.07);
            var swing = 0.1 * sc * Math.sin(t * 2.4 + leg * 1.57 + k);
            lx = (leg < 2 ? 0.36 : -0.36) * Lb + swing * s + Math.sin(ang) * 0.03 * sc;
            ly = (yb - rq * 0.4) * (1 - s);
            lz = (leg % 2 ? 1 : -1) * rq * 0.6 + Math.cos(ang) * 0.03 * sc;
          } else if (u < 0.9) {                          // neck and head
            var ex = (cattle ? 0.72 : 0.62) * Lb, ey = yb + (cattle ? 0.08 : 0.42) * sc, rn = 0.085 * sc * (s > 0.7 ? 1.5 : 1);
            lx = 0.42 * Lb + (ex - 0.42 * Lb) * s + (s > 0.7 ? (s - 0.7) * 0.5 * sc : 0) + Math.cos(ang) * rn * 0.5;
            ly = yb + (ey - yb) * s + Math.sin(ang) * rn; lz = Math.cos(ang) * rn;
          } else if (cattle && u < 0.94) {               // horns
            side = T[i] < 0.5 ? -1 : 1;
            lx = 0.74 * Lb + 0.12 * sc; ly = yb + 0.2 * sc + s * 0.14 * sc; lz = side * (0.07 + s * 0.1 * Math.sin(s * 2)) * sc;
          } else {                                       // tail
            lx = -0.5 * Lb - 0.05 * sc * s; ly = yb + 0.1 * sc - s * 0.4 * sc; lz = 0.04 * sc * Math.sin(t * 2 + k) * s;
          }
        }
      }
      var c = Math.cos(yaw), sn = Math.sin(yaw);
      o.x = cx + dir * (lx * c - lz * sn); o.y = cy + ly; o.z = cz + lx * sn + lz * c;
      o.a = (a == null ? 0.85 : a) * bright * Math.min(1, Math.sin(Math.PI * p) * 4);   // fade at the edges of its range
      tint(o, color);
    };
  };
  // A human figure standing on the ground, or lying on it. It is a plain form made of limbs:
  // [share of particles, x1, y1, x2, y2, half-width at start, half-width at end, paired],
  // in units of the figure's height. Each limb is round, so the figure has depth.
  var LIMBS = [
    [0.03, 0, 0.86, 0, 0.83, 0.022, 0.03, 0],            // neck
    [0.30, 0, 0.83, 0, 0.52, 0.1, 0.07, 0],              // torso, shoulders to waist
    [0.05, 0, 0.52, 0, 0.46, 0.075, 0.085, 0],           // hips
    [0.045, 0.112, 0.81, 0.15, 0.63, 0.026, 0.022, 1],   // upper arm
    [0.04, 0.15, 0.63, 0.142, 0.45, 0.021, 0.017, 1],    // forearm and hand
    [0.09, 0.048, 0.5, 0.06, 0.27, 0.042, 0.031, 1],     // thigh
    [0.07, 0.06, 0.27, 0.064, 0.03, 0.029, 0.021, 1],    // shin
    [0.015, 0.064, 0.015, 0.105, 0.008, 0.016, 0.012, 1] // foot
  ];
  var HEAD = 0.12;
  L.figure = function (cx, height, color, a, lying, wake, point) {
    var ph = cx * 37;
    return function (i, t, o) {
      var u = U[i], s = V[i], lx, ly, lz, ang = T[i] * TAU, li = -1, side = 1;
      var breath = Math.sin(t * 1.5 + ph);
      if (u < HEAD) {
        var cz = Q[i] * 2 - 1, sr = Math.sqrt(1 - cz * cz), rad = 0.062 * Math.pow(u / HEAD, 0.4);
        var turn = lying ? 0 : 0.5 * Math.sin(t * 0.37 + ph * 1.3);          // the head turns slowly
        var hx = Math.cos(ang) * sr * rad * 0.9, hz = cz * rad * 0.9;
        lx = hx * Math.cos(turn) - hz * Math.sin(turn); lz = hx * Math.sin(turn) + hz * Math.cos(turn);
        ly = 0.925 + Math.sin(ang) * sr * rad + 0.005 * breath;
      } else {
        var acc = HEAD, limb = LIMBS[LIMBS.length - 1];
        li = LIMBS.length - 1;
        for (var n = 0; n < LIMBS.length; n++) {
          var w = LIMBS[n][0] * (LIMBS[n][7] ? 2 : 1);
          if (u < acc + w) { limb = LIMBS[n]; li = n; if (limb[7] && u - acc < w / 2) side = -1; break; }
          acc += w;
        }
        var r = limb[5] + (limb[6] - limb[5]) * s;
        if (li === 1) r *= 1 + 0.1 * breath * (1 - s);                       // the chest rises and falls
        lx = side * (limb[1] + (limb[3] - limb[1]) * s) + Math.cos(ang) * r;
        ly = limb[2] + (limb[4] - limb[2]) * s;
        lz = Math.sin(ang) * r * 0.7;
        if (li <= 4) ly += 0.005 * breath;
        if (point && side === point && (li === 3 || li === 4)) {             // one arm held out, pointing, moving from one to the next
          var along = li === 3 ? s * 0.5 : 0.5 + s * 0.5, lift = 0.03 + 0.07 * Math.sin(t * 0.5 + ph), sweep = 0.16 * Math.sin(t * 0.33 + ph);
          lx = side * (0.112 + along * 0.36) + Math.cos(ang) * r * 0.3;
          ly = 0.8 + along * lift + Math.sin(ang) * r;
          lz = along * sweep + Math.cos(ang) * r * 0.7;
        } else if (!lying && (li === 3 || li === 4)) {                       // the arms swing from the shoulder
          var d = 0.81 - ly;
          lz += d * 0.3 * Math.sin(t * 0.8 + ph + (side > 0 ? 0 : 2.6));
          lx += side * d * 0.1 * (0.5 + 0.5 * Math.sin(t * 0.5 + ph * 2 + side));
        }
        if (!lying && li >= 5) {                                             // the knees give a little
          var kn = Math.sin(Math.PI * Math.min(1, ly / 0.5));
          lz += kn * 0.03 * Math.sin(t * 0.45 + ph + (side > 0 ? 0 : Math.PI));
        }
      }
      var glow = 0;
      if (wake) {                                    // a band of light passing down the body, from the face
        var band = frac(t * 0.2) * 1.4 - 0.2, dd = (0.98 - ly - band) * 7;
        glow = Math.exp(-dd * dd);
      }
      if (lying) { var tx = lx; lx = ly - 0.5; ly = 0.1 + tx; }
      else {                                         // the weight shifts from foot to foot
        lx += 0.035 * Math.sin(t * 0.45 + ph) * ly;
        lz += 0.02 * Math.sin(t * 0.31 + ph * 2) * ly;
      }
      var H = SH(height), x = SX(cx);
      o.x = x + lx * H; o.y = gy(x, 0) + ly * H; o.z = lz * H;
      o.a = (a == null ? 0.9 : a) * 0.3 * (1 + 2.2 * glow);
      if (glow > 0.01) mix(o, color, C.white, glow * 0.8); else tint(o, color);
    };
  };
  // Breath at a figure's nostrils. strong: a stream drawn in from the open air to the face
  // (no source is drawn). Otherwise: the small breath of a living figure, in and out.
  L.breath = function (cx, height, strong) {
    var ph = cx * 37;
    return function (i, t, o) {
      var H = SH(height), x = SX(cx);
      var nx = x, ny = gy(x, 0) + 0.915 * H, nz = 0.07 * H;
      if (strong) {
        var s = frac(V[i] + t * 0.14), w = (1 - s) * (1 - s);
        var th = U[i] * TAU + s * 6 + t * 0.4, rad = w * (0.25 + Q[i]) * 0.9 * H;
        o.x = nx + Math.cos(th) * rad + w * 0.35 * H;
        o.y = ny + Math.sin(th) * rad * 0.7 + w * 0.75 * H;
        o.z = nz + w * 2.2 * H + 0.03 * H * Math.sin(s * 20 + U[i] * 30);
        o.a = (0.1 + 0.75 * s * s) * Math.min(1, s * 8);
        o.s = 0.8 + 0.9 * s;
      } else {
        var out = 0.5 - 0.5 * Math.sin(t * 1.5 + ph), s2 = V[i];
        var dist = out * s2 * 0.34 * H;
        o.x = nx + G[i] * 0.012 * H * (1 + 5 * s2 * out); o.y = ny - dist * 0.25 + G[i] * 0.004; o.z = nz + dist;
        o.a = 0.5 * (1 - s2) * (0.3 + 0.7 * out);
      }
      tint(o, C.white);
    };
  };
  // A soft cloud at a place on the screen.
  L.blob = function (cx, cy, rx, ry, color, a, z) {
    return function (i, t, o) {
      place(o, cx, cy, z || 0);
      var th = U[i] * TAU, cz = T[i] * 2 - 1, sr = Math.sqrt(1 - cz * cz), rad = Math.pow(V[i], 0.4);
      o.x += Math.cos(th) * sr * rad * rx * HV * VB.asp; o.y += Math.sin(th) * sr * rad * ry * HV; o.z += cz * rad * ry * HV;
      o.a = a * (0.5 + 0.5 * Q[i]);
      tint(o, color);
    };
  };
  // Dust lying on the ground.
  L.dust = function (cx) {
    return function (i, t, o) {
      var x = SX(cx), th = U[i] * TAU, rad = Math.sqrt(V[i]);
      o.x = x + Math.cos(th) * rad * 0.75; o.z = Math.sin(th) * rad * 0.6;
      o.y = gy(o.x, o.z) + 0.02 + Q[i] * Q[i] * 0.1;
      o.a = 0.25 * (0.5 + 0.5 * Q[i]);
      tint(o, C.earth);
    };
  };
  // Something worn by a figure: a covering at a height on its body.
  L.cover = function (cx, height, ly, rx, ry, color) {
    return function (i, t, o) {
      var x = SX(cx), H = SH(height);
      var th = U[i] * TAU, cz = T[i] * 2 - 1, sr = Math.sqrt(1 - cz * cz), rad = Math.pow(V[i], 0.4);
      o.x = x + Math.cos(th) * sr * rad * rx * 11.6; o.y = gy(x, 0) + ly * H + Math.sin(th) * sr * rad * ry * HV; o.z = cz * rad * rx * 9;
      o.a = 0.4;
      tint(o, color);
    };
  };
  // A serpent: a moving curve along the ground. amp is how high it lifts.
  L.serpent = function (x0, len, amp, color) {
    return function (i, t, o) {
      var s = U[i], x = SX(x0 + s * len), z = 0.5 + 0.22 * Math.sin(s * 9 - t * 1.2), ang = T[i] * TAU, r = 0.045 * (1.3 - s);
      o.x = x; o.z = z + Math.cos(ang) * r;
      o.y = gy(x, z) + 0.07 + SH(amp) * (0.5 + 0.5 * Math.sin(s * 13 - t * 1.6)) * (0.3 + 0.7 * s) + Math.sin(ang) * r;
      o.a = 0.2;
      tint(o, color);
    };
  };
  // A river over the land, parting into four. Points are given as seen on the screen.
  function onLand(p, out) { var z = -12 + (p[1] - 0.45) * 34; out[0] = SX(p[0]) * (CAM_Z - z) / CAM_Z; out[1] = z; }
  var rv0 = [0, 0], rv1 = [0, 0];
  L.river = function (src, fork, ends, a, pick) {
    return function (i, t, o) {
      var u = U[i], shade = pick == null ? 1 : 0.55, width, bend, head = -1;
      if (u < 0.36) { onLand(src, rv0); onLand(fork, rv1); width = 0.42; bend = 0.6; }
      else {
        head = Math.min(3, Math.floor((u - 0.36) / 0.16));
        onLand(fork, rv0); onLand(ends[head], rv1); width = 0.3; bend = (head - 1.5) * 0.7;
        if (pick != null) shade = head === pick ? 1.25 : 0.2;
      }
      var w = T[i] * 2 - 1;                                        // where it is across the stream
      var s = frac(V[i] + t * 0.06 * (1.3 - 0.8 * w * w));         // the middle runs quicker than the banks
      var dx = rv1[0] - rv0[0], dz = rv1[1] - rv0[1], len = Math.sqrt(dx * dx + dz * dz) || 1;
      var px = -dz / len, pz = dx / len, taper = Math.sin(Math.PI * s);
      var course = (bend * len * 0.1 + 0.45 * Math.sin(s * len * 0.8 + (head + 1) * 1.7)) * taper;   // it winds
      var wd = width * (head < 0 ? 1 : 1 - 0.4 * s);
      var across = course + w * wd;
      o.x = rv0[0] + dx * s + px * across; o.z = rv0[1] + dz * s + pz * across;
      o.y = gy(o.x, o.z) + 0.03 + 0.02 * Math.sin(s * len * 6 - t * 2.5 + w * 3);
      var streak = 0.5 + 0.5 * Math.sin(s * len * 4 - t * 3 + Math.floor(Q[i] * 7) * 1.3);
      o.a = a * shade * 0.42 * (0.35 + 0.65 * streak) * (Math.abs(w) > 0.86 ? 1.6 : 1);
      if (Q[i] < 0.05) { mix(o, C.water, C.white, 0.7); o.a *= 1.5; } else tint(o, C.water);
    };
  };
  // Everything seen from high above, drawn as a relief map: lines of equal height on the land,
  // a grid on the seas, and specks for plants, living creatures, man and the two lights.
  // The land is an invented shape, not a real place.
  L.map = function () {
    var SEA = -0.45, W = 50, D = 38, Z0 = -30;
    function h(x, z) {
      return 1.5 * Math.sin(x * 0.2 + 1) * Math.cos(z * 0.17 + 0.4) + 0.8 * Math.sin(x * 0.43 + z * 0.3 + 2) +
             0.4 * Math.sin(x * 0.9 - z * 0.75) + 0.2 * Math.sin(x * 1.9 + z * 1.6);
    }
    var mx = new Float32Array(N), my = new Float32Array(N), mz = new Float32Array(N), mk = new Uint8Array(N);
    var ready = false, home = [4, 0.3, -3];
    function prep() {
      ready = true;
      for (var i = 0; i < N; i++) {
        var x = (U[i] - 0.5) * W, z = Z0 + V[i] * D, y = h(x, z), k;
        if (y >= SEA && Q[i] < 0.66) {                             // a line of equal height
          var lev = Math.round(y / 0.3), ly = Math.max(SEA, lev * 0.3);
          for (var n = 0; n < 3; n++) {
            var gx = (h(x + 0.05, z) - y) / 0.05, gz = (h(x, z + 0.05) - y) / 0.05, g2 = gx * gx + gz * gz + 1e-4;
            var st = (ly - y) / g2, mv = Math.sqrt(g2) * Math.abs(st);
            if (mv > 0.5) st *= 0.5 / mv;
            x += gx * st; z += gz * st; y = h(x, z);
          }
          k = ly <= SEA ? 5 : ((lev % 4) + 4) % 4 === 0 ? 4 : 1;
        } else if (y >= SEA && Q[i] < 0.84 && y < 0.9) k = 2;      // plants on the lower land
        else {                                                     // a survey grid
          x = Math.round(x / 0.65) * 0.65; z = Math.round(z / 0.65) * 0.65; y = h(x, z);
          if (y < SEA) { k = 0; y = SEA; } else k = 3;
        }
        mx[i] = x; my[i] = y; mz[i] = z; mk[i] = k;
      }
      for (var c = 0; c < 400; c++) {                              // a place on low land for man
        var hx2 = 2 + hash(c) * 10, hz2 = -7 + hash(c + 0.5) * 7, hy = h(hx2, hz2);
        if (hy > 0 && hy < 0.6) { home = [hx2, hy, hz2]; break; }
      }
    }
    function terrain(i, t, o) {
      if (!ready) prep();
      var x = mx[i], z = mz[i], k = mk[i];
      o.x = x; o.y = my[i]; o.z = z; o.s = 2.6;
      if (k === 0) {
        o.y += 0.05 * Math.sin(x * 1.3 + z + t * 1.2);
        o.a = 0.7 * (0.55 + 0.45 * Math.sin(x * 0.8 - z * 0.6 + t * 0.9)); tint(o, C.water);
      } else if (k === 2) { o.a = 0.8; tint(o, C.plant); }
      else if (k === 3) { o.a = 0.3; tint(o, C.earth); }
      else {
        o.a = k === 1 ? 0.75 : 1;
        var up = (o.y - 0.6) / 2.4; mix(o, C.earth, C.white, up < 0 ? 0 : up > 0.7 ? 0.7 : up);
      }
      o.a *= 1 + 0.9 * Math.pow(Math.max(0, Math.sin(x * 0.25 + z * 0.2 - t * 0.5)), 8);   // light passing over
    }
    function life(i, t, o) {
      if (!ready) prep();
      var u = U[i], th, cz, sr;
      o.s = 3;
      if (u < 0.2 || u < 0.3) {                                    // the greater light and the lesser light
        var big = u < 0.2;
        th = V[i] * TAU + t * 0.1; cz = (Math.round(T[i] * 16) / 16 * 2 - 1) * 0.96; sr = Math.sqrt(1 - cz * cz);
        var r = big ? 2 : 1.2, glowing = big && Q[i] > 0.7 ? 1 + Q[i] * G[i] * G[i] * 1.5 : 1;
        o.x = (big ? 10 : 21) + Math.cos(th) * sr * r * glowing; o.y = (big ? 12.6 : 12.2) + cz * r * glowing; o.z = -40 + Math.sin(th) * sr * r;
        o.s = big ? 6 : 5;
        if (big) { o.a = 1; tint(o, C.light); } else { o.a = 0.35 + 0.65 * Math.max(0, -Math.cos(th - t * 0.1) * sr); tint(o, C.moon); }
      } else if (u < 0.38) {                                       // the man and the woman, standing together
        var one = T[i] < 0.5 ? -1 : 1, hgt = V[i], who = one < 0 ? C.man : C.woman;
        o.x = home[0] + one * 0.3 + G[i] * 0.05 * (hgt > 0.85 ? 1.4 : 1); o.z = home[2] + (Q[i] - 0.5) * 0.14;
        o.y = home[1] + hgt * 0.95; o.a = 0.3; o.s = 1.8; tint(o, who);
      } else {                                                     // living creatures, in their groups
        var kk = Math.floor((u - 0.38) / 0.62 * 46), hk = hash(kk);
        var cx = (hash(kk + 3) - 0.5) * W * 0.8, cz2 = Z0 + 6 + hash(kk + 5) * (D - 10);
        if (hk < 0.4) {                                            // fowl, crossing above
          cx = frac((cx + t * 0.9 * (0.5 + hash(kk + 8))) / W + 0.5) * W - W / 2;
          o.x = cx + G[i] * 0.6; o.z = cz2 + (Q[i] - 0.5) * 1.6 + Math.abs(G[i]) * 0.5;
          o.y = Math.max(SEA, h(cx, cz2)) + 1.7 + 0.15 * Math.sin(t * 5 + Q[i] * 30);
        } else {                                                   // on the land, or in the seas
          var ang = t * 0.12 * (hash(kk + 9) < 0.5 ? 1 : -1) + hk * TAU;
          o.x = cx + Math.cos(ang) * 1.6 + (V[i] - 0.5) * 1.3; o.z = cz2 + Math.sin(ang) * 1.6 + (T[i] - 0.5) * 1.3;
          var hh = h(o.x, o.z);
          o.y = hh < SEA ? SEA + 0.06 * Math.sin(t * 2 + Q[i] * 20) : hh + 0.1;
        }
        o.a = 1; tint(o, C.creature);
      }
    }
    return { terrain: terrain, life: life };
  };
  // A blade of flame that turns every way.
  L.sword = function (cx, cy, len) {
    return function (i, t, o) {
      var a1 = t * 1.3, a2 = t * 0.7, s = (U[i] - 0.5) * len * HV;
      var w = G[i] * 0.09 * (1 - 2 * Math.abs(U[i] - 0.5));
      place(o, cx, cy, 0.6);
      o.x += Math.cos(a1) * Math.cos(a2) * s - Math.sin(a1) * w;
      o.y += Math.sin(a1) * s + Math.cos(a1) * w;
      o.z += Math.cos(a1) * Math.sin(a2) * s + (T[i] - 0.5) * 0.08;
      o.a = 0.5;
      mix(o, C.sword, C.light, Q[i]);
    };
  };

  // A scene is a set of layers; each takes a share of the particles.
  VB.scene = function (layers) {
    var total = 0, cuts = [], fns = [];
    layers.forEach(function (l) { total += l[0]; });
    var acc = 0;
    layers.forEach(function (l) { acc += l[0] / total; cuts.push(acc); fns.push(l[1]); });
    var last = fns.length - 1;
    return function (i, t, o) {
      var r = R[i], n = 0;
      while (n < last && r >= cuts[n]) n++;
      fns[n](i, t, o);
    };
  };
  // The same scene with its motion stopped.
  VB.still = function (fn, at) { var s = function (i, t, o) { fn(i, at, o); }; s.still = true; return s; };

  // Opening screen: a slow tilted ring in the colours used for the words.
  var RING = [C.heaven, C.dark, C.water, C.plant, C.light, C.creature, C.man, C.earth];
  function homeScene(i, t, o) {
    var turn = U[i] + t * 0.006;
    var ang = turn * TAU, rad = 1 + G[i] * 0.1 + 0.03 * Math.sin(ang * 3 + t * 0.2);
    var w = Math.min(5.6, HV * VB.asp * 0.46);
    o.x = Math.cos(ang) * rad * w;
    o.y = EYE_Y - 0.2 + Math.sin(ang) * rad * 2.5 + (T[i] - 0.5) * 0.12;
    o.z = -2 + Math.sin(ang) * rad * 2.2;
    o.a = 0.2 * (0.3 + 0.7 * Q[i]);
    var seg = frac(turn) * RING.length, n = Math.floor(seg);
    mix(o, RING[n % RING.length], RING[(n + 1) % RING.length], seg - n);
  }

  // ---------- text ----------
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // Cut a verse into phrases without changing a character: at ; : . ? ! and at any
  // extra starting words the plan names. Joining the phrases with a space gives the verse back.
  function phrases(text, extra) {
    var cuts = [];
    var re = /[;:.?!] /g, m;
    while ((m = re.exec(text))) cuts.push(m.index + 1);
    (extra || []).forEach(function (w) { var at = text.indexOf(" " + w); if (at > 0) cuts.push(at); });
    cuts = cuts.filter(function (c, n, a) { return a.indexOf(c) === n; }).sort(function (a, b) { return a - b; });
    var out = [], from = 0;
    cuts.forEach(function (c) { out.push(text.slice(from, c)); from = c + 1; });
    out.push(text.slice(from));
    for (var n = out.length - 1; n > 0; n--) {          // fold very short pieces into the one before
      if (out[n].length < 16) { out[n - 1] += " " + out[n]; out.splice(n, 1); }
    }
    if (out.length > 1 && out[0].length < 16) { out[1] = out[0] + " " + out[1]; out.shift(); }
    return out.join(" ") === text ? out : [text];
  }

  // Wrap the words the rules name. Text is copied piece by piece, never rewritten.
  function colourWords(span, text, rules) {
    var hits = [];
    rules.forEach(function (rule, order) {
      var re = new RegExp(rule[0].source, "g"), m;
      while ((m = re.exec(text))) hits.push({ s: m.index, e: m.index + m[0].length, cls: rule[1], order: order });
    });
    hits.sort(function (a, b) { return a.order - b.order || a.s - b.s; });
    var kept = [];
    hits.forEach(function (h) {
      if (!kept.some(function (k) { return h.s < k.e && k.s < h.e; })) kept.push(h);
    });
    kept.sort(function (a, b) { return a.s - b.s; });
    var at = 0;
    kept.forEach(function (h) {
      if (h.s > at) span.appendChild(document.createTextNode(text.slice(at, h.s)));
      span.appendChild(el("b", h.cls, text.slice(h.s, h.e)));
      at = h.e;
    });
    if (at < text.length) span.appendChild(document.createTextNode(text.slice(at)));
  }

  // ---------- page ----------
  var sections = [], beatScene = [], beatSide = [];
  var canvas, gl, calm, whereEl = null, menuEl = null, menuBtn = null, verseLinks = {};
  var shown = { section: -1, beat: -1 };

  function build(data, passage) {
    var main = document.querySelector("main");
    var plan = passage.plan, k = 0;
    var home = document.getElementById("home");
    if (home) {
      beatScene.push(homeScene); beatSide.push(0);
      sections.push({ el: home, hold: home.querySelector(".hold"), spans: [], beats: 1, start: 0, chapter: 0, verse: 0, ref: "", home: true, top: 0, unit: 1, vh: 1 });
      k = 1;
    }
    passage.chapters.forEach(function (c) {
      data.chapters[c].forEach(function (text, n) {
        var v = n + 1, p = plan[c + ":" + v] || {};
        var parts = phrases(text, p.split);
        var sec = el("section", "verse");
        sec.id = "g" + c + "-" + v;
        sec.style.setProperty("--beats", parts.length);
        var hold = el("div", "hold");
        var at = p.at || "L";
        var block = el("div", "block at-" + at + (text.length > 200 ? " long" : text.length > 120 ? " mid" : ""));
        block.appendChild(el("p", "ref", data.book + " " + c + ":" + v));
        var para = el("p", "text");
        var spans = parts.map(function (part, b) {
          if (b) para.appendChild(document.createTextNode(" "));
          var span = el("span", "ph");
          colourWords(span, part, passage.words);
          para.appendChild(span);
          var list = p.scenes || [];
          beatScene.push(list[Math.min(b, list.length - 1)] || passage.fallback);
          beatSide.push(at === "L" ? 1 : at === "R" ? -1 : 0);   // which way the picture lies from the text
          return span;
        });
        block.appendChild(para);
        hold.appendChild(block);
        sec.appendChild(hold);
        main.appendChild(sec);
        sections.push({ el: sec, hold: hold, spans: spans, beats: parts.length, start: k, chapter: c, verse: v, ref: data.book + " " + c + ":" + v, top: 0, unit: 1, vh: 1 });
        k += parts.length;
      });
    });
  }

  var stops = [];   // the scroll position where each phrase rests, in order
  function measure() {
    stops = [];
    sections.forEach(function (s) {
      s.top = s.el.offsetTop;
      s.vh = s.hold.offsetHeight;
      s.unit = (s.el.offsetHeight - s.vh) / s.beats;
      s.stop0 = stops.length;
      for (var b = 0; b < s.beats; b++) stops.push(Math.round(s.home ? s.top : s.top + (b + 0.2) * s.unit));
    });
  }

  // ---------- moving between phrases ----------
  // The page never rests half way between two phrases: when scrolling stops it settles on the
  // nearest one. Arrow keys, space and Page Up/Down step one phrase at a time.
  var glideFrame = 0, gliding = false, glideTo = 0, settleTimer = 0, touching = false;
  function scrollTop() { return window.scrollY || window.pageYOffset || 0; }
  function nearestStop(y) {
    var best = 0;
    for (var n = 1; n < stops.length; n++) if (Math.abs(stops[n] - y) < Math.abs(stops[best] - y)) best = n;
    return best;
  }
  function stopGlide() { cancelAnimationFrame(glideFrame); gliding = false; }
  function glide(to, ms) {
    stopGlide();
    var from = scrollTop();
    if (Math.abs(to - from) < 2) return;
    if (calm) { window.scrollTo(0, to); return; }
    var t0 = performance.now();
    gliding = true; glideTo = to;
    (function tick(now) {
      var p = Math.min(1, (now - t0) / ms);
      var e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      window.scrollTo(0, from + (to - from) * e);
      if (p < 1) glideFrame = requestAnimationFrame(tick); else gliding = false;
    })(t0);
  }
  function step(dir) {
    var at = nearestStop(gliding ? glideTo : scrollTop());
    var next = Math.max(0, Math.min(stops.length - 1, at + dir));
    glide(stops[next], 2600);
  }
  function settle() {
    clearTimeout(settleTimer);
    if (gliding || touching) return;
    settleTimer = setTimeout(function () {
      if (!gliding && !touching) glide(stops[nearestStop(scrollTop())], 1100);
    }, 170);
  }
  var pointer = { x: 0, y: 0 };
  function controls() {
    window.addEventListener("scroll", settle, { passive: true });
    window.addEventListener("wheel", stopGlide, { passive: true });
    window.addEventListener("touchstart", function () { touching = true; stopGlide(); }, { passive: true });
    window.addEventListener("touchend", function () { touching = false; settle(); }, { passive: true });
    window.addEventListener("pointermove", function (e) {
      pointer.x = e.clientX / window.innerWidth * 2 - 1; pointer.y = e.clientY / window.innerHeight * 2 - 1;
    }, { passive: true });
    window.addEventListener("keydown", function (e) {
      if (menuEl && !menuEl.hidden) { if (e.key === "Escape") closeMenu(); return; }
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var tag = e.target && e.target.tagName;
      if (e.key === " " && (tag === "BUTTON" || tag === "A")) return;   // space on a focused control presses it
      var k = e.key, dir = 0;
      if (k === "ArrowDown" || k === "ArrowRight" || k === "PageDown" || (k === " " && !e.shiftKey)) dir = 1;
      else if (k === "ArrowUp" || k === "ArrowLeft" || k === "PageUp" || (k === " " && e.shiftKey)) dir = -1;
      else if (k === "Home") { e.preventDefault(); glide(stops[0], 950); return; }
      else if (k === "End") { e.preventDefault(); glide(stops[stops.length - 1], 950); return; }
      if (!dir) return;
      e.preventDefault();
      step(dir);
    });
  }

  // ---------- menu ----------
  function jumpTo(j) {
    closeMenu();
    stopGlide();
    window.scrollTo(0, stops[sections[j].stop0]);
  }
  function openMenu() {
    menuEl.hidden = false;
    menuBtn.setAttribute("aria-expanded", "true");
    (verseLinks[shown.section] || document.getElementById("menu-close")).focus();
  }
  function closeMenu() {
    if (!menuEl || menuEl.hidden) return;
    menuEl.hidden = true;
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.focus();
  }
  function buildMenu(data, passage) {
    menuEl = document.getElementById("menu");
    menuBtn = document.getElementById("menu-open");
    var list = document.getElementById("menu-chapters");
    passage.chapters.forEach(function (c) {
      var row = el("div", "chapter");
      row.appendChild(el("h3", null, data.book + " " + c));
      var grid = el("div", "grid");
      sections.forEach(function (s, j) {
        if (s.chapter !== c) return;
        var b = el("button", null, String(s.verse));
        b.type = "button";
        b.setAttribute("aria-label", s.ref);
        b.addEventListener("click", function () { jumpTo(j); });
        grid.appendChild(b);
        verseLinks[j] = b;
      });
      row.appendChild(grid);
      list.appendChild(row);
    });
    menuBtn.addEventListener("click", openMenu);
    document.getElementById("menu-close").addEventListener("click", closeMenu);
    document.getElementById("menu-home").addEventListener("click", function () { jumpTo(0); });
    document.getElementById("brand").addEventListener("click", function (ev) { ev.preventDefault(); jumpTo(0); });
    var begin = document.getElementById("begin");
    begin.textContent = "Begin at " + sections[1].ref;
    begin.disabled = false;
    begin.addEventListener("click", function () { step(1); });
  }

  function ease(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }

  // Where the reader is: which two scenes to blend, and which phrase is in focus.
  function locate() {
    var y = scrollTop();
    var a = 0, b2 = sections.length - 1;
    while (a < b2) { var mid = (a + b2 + 1) >> 1; if (sections[mid].top <= y) a = mid; else b2 = mid - 1; }
    var s = sections[a];
    var l = Math.max(0, (y - s.top) / s.unit);
    var out = { section: a, beat: 0, k0: s.start, k1: s.start, f: 0 };
    if (l < s.beats) {
      var b = Math.floor(l), fr = l - b;
      out.k0 = s.start + b; out.beat = b;
      if (b < s.beats - 1) {
        out.k1 = out.k0 + 1;
        out.f = Math.max(0, (fr - 0.45) / 0.55);
        if (fr > 0.7) out.beat = b + 1;
      }
    } else {
      out.k0 = s.start + s.beats - 1; out.beat = s.beats - 1;
      out.k1 = out.k0 + 1;
      out.f = Math.min(1, Math.max(0, (y - s.top - s.beats * s.unit) / s.vh));
    }
    if (out.k1 > beatScene.length - 1) { out.k1 = out.k0; out.f = 0; }
    return out;
  }

  function focus(j, cur, beat) {
    var s = sections[j];
    if (!s) return;
    var b = j === cur ? beat : j < cur ? s.beats - 1 : 0;
    for (var n = 0; n < s.spans.length; n++) s.spans[n].classList.toggle("rest", n !== b);
  }
  function showWords(at) {
    if (at.section === shown.section && at.beat === shown.beat) return;
    var old = shown.section;
    shown.section = at.section; shown.beat = at.beat;
    [old - 1, old, old + 1, at.section - 1, at.section, at.section + 1].forEach(function (j) { focus(j, at.section, at.beat); });
    if (whereEl) whereEl.textContent = sections[at.section].ref;
    if (verseLinks[old]) verseLinks[old].removeAttribute("aria-current");
    if (verseLinks[at.section]) verseLinks[at.section].setAttribute("aria-current", "true");
  }

  // ---------- drawing (WebGL) ----------
  var VERT = "attribute vec3 aPos; attribute vec3 aCol; attribute float aSize;" +
    "uniform mat4 uView; uniform float uScale; uniform float uFog; varying vec3 vCol;" +
    "void main(){ gl_Position = uView * vec4(aPos, 1.0); float d = max(gl_Position.w, 0.1);" +
    " float s = aSize * uScale / d; float fog = clamp(1.3 - d / uFog, 0.12, 1.0);" +
    " float thin = min(1.0, s * s / 2.2);" +               // a point smaller than a pixel dims instead of vanishing
    " gl_PointSize = clamp(s, 1.5, 60.0); vCol = aCol * fog * thin; }";
  var FRAG = "precision mediump float; varying vec3 vCol;" +
    "void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float m = clamp(1.0 - r, 0.0, 1.0);" +
    " gl_FragColor = vec4(vCol * m * m * 1.15, 1.0); }";

  var prog, bufPos, bufCol, bufSize, locView, locScale, locFog, aPos, aCol, aSize;
  var pos = new Float32Array(N * 3), col = new Float32Array(N * 3), siz = new Float32Array(N);
  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function setupGL() {
    gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("this browser cannot draw in 3D: WebGL is unavailable");
    prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    aPos = gl.getAttribLocation(prog, "aPos"); aCol = gl.getAttribLocation(prog, "aCol"); aSize = gl.getAttribLocation(prog, "aSize");
    locView = gl.getUniformLocation(prog, "uView"); locScale = gl.getUniformLocation(prog, "uScale"); locFog = gl.getUniformLocation(prog, "uFog");
    bufPos = gl.createBuffer(); bufCol = gl.createBuffer(); bufSize = gl.createBuffer();
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);        // light adds to light
    gl.clearColor(0, 0, 0, 1);
  }
  var bw = 1, bh = 1;
  function resize() {
    var w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    bw = Math.max(1, Math.round(w * dpr)); bh = Math.max(1, Math.round(h * dpr));
    canvas.width = bw; canvas.height = bh;
    gl.viewport(0, 0, bw, bh);
    VB.asp = w / h;
    measure();
  }

  // camera matrix: perspective * lookAt, written out (column-major)
  var view = new Float32Array(16);
  function camera(ex, ey, ez, tx, ty, tz) {
    var fx = tx - ex, fy = ty - ey, fz = tz - ez, fl = Math.sqrt(fx * fx + fy * fy + fz * fz);
    fx /= fl; fy /= fl; fz /= fl;
    var sx = -fz, sz = fx, sl = Math.sqrt(sx * sx + sz * sz);      // side = forward x up(0,1,0)
    sx /= sl; sz /= sl;
    var ux = -sz * fy, uy = sz * fx - sx * fz, uz = sx * fy;       // up = side x forward
    var f = 1 / Math.tan(FOV / 2), near = 0.1, far = 120;
    var a = f / VB.asp, c = (far + near) / (near - far), d = 2 * far * near / (near - far);
    var dS = -(sx * ex + sz * ez), dU = -(ux * ex + uy * ey + uz * ez), dF = fx * ex + fy * ey + fz * ez;
    view[0] = a * sx;  view[1] = f * ux;  view[2] = -c * fx;  view[3] = fx;
    view[4] = 0;       view[5] = f * uy;  view[6] = -c * fy;  view[7] = fy;
    view[8] = a * sz;  view[9] = f * uz;  view[10] = -c * fz; view[11] = fz;
    view[12] = a * dS; view[13] = f * dU; view[14] = c * dF + d; view[15] = -dF;
  }
  // Each phrase is seen from its own vantage: a little to one side, higher or lower, nearer or farther.
  function vantage(k, out) {
    var sc = beatScene[k], side = beatSide[k] || 0;
    if (sc && sc.view) {
      out.x = sc.view.x; out.y = sc.view.y; out.z = sc.view.z; out.tx = sc.view.tx; out.ty = sc.view.ty; out.tz = sc.view.tz; out.fog = sc.view.fog || 30;
      return;
    }
    out.x = side * 0.5 + (hash(k * 3 + 1) - 0.5) * 1.5;
    out.y = EYE_Y + hash(k * 3 + 2) * 0.9 - 0.1;
    out.z = CAM_Z + (hash(k * 3 + 3) - 0.5) * 1.8;
    out.tx = 0; out.ty = EYE_Y; out.tz = 0; out.fog = 30;
  }

  var A = { x: 0, y: 0, z: 0, a: 0, r: 0, g: 0, b: 0, s: 1 }, B = { x: 0, y: 0, z: 0, a: 0, r: 0, g: 0, b: 0, s: 1 };
  var v0 = { x: 0, y: 0, z: 0 }, v1 = { x: 0, y: 0, z: 0 };
  var shownAt = -1, lastMs = 0;
  var PACE = 0.38;   // the fastest a scene may change, in phrases per second: one change takes about 2.6 s

  function draw(ms) {
    var t = calm ? 8 : ms / 1000;
    var dt = Math.min(0.1, Math.max(0, (ms - lastMs) / 1000));
    lastMs = ms;
    var at = locate();
    showWords(at);

    // The words follow the scroll at once. The particles and the camera follow at their own
    // unhurried pace, so a scene never snaps into place however fast the page is moved.
    var goal = at.k0 + (at.k1 > at.k0 ? at.f : 0);
    if (calm || shownAt < 0) shownAt = goal;
    else {
      if (Math.abs(goal - shownAt) > 1.5) shownAt = goal - (goal > shownAt ? 1 : -1);   // a long jump still shows one change
      var move = goal - shownAt, most = PACE * dt;
      shownAt += move > most ? most : move < -most ? -most : move;
    }
    var last = beatScene.length - 1;
    var kA = Math.min(last, Math.floor(shownAt)), kB = Math.min(last, kA + 1);
    var from = beatScene[kA], to = beatScene[kB];
    var raw = shownAt - kA, f = from === to ? 0 : raw;

    for (var i = 0; i < N; i++) {
      A.s = 1;
      from(i, t, A);
      var x = A.x, y = A.y, z = A.z, a = A.a, r = A.r, g = A.g, b = A.b, sc = A.s;
      if (f > 0) {
        B.s = 1;
        to(i, t, B);
        // Each particle leaves at its own moment and travels on a curve through space, glinting on the way.
        var p = f * 1.7 - 0.7 * T[i];
        p = p < 0 ? 0 : p > 1 ? 1 : p;
        p = p * p * (3 - 2 * p);
        var dx = B.x - x, dy = B.y - y, dz = B.z - z;
        var arc = Math.sin(Math.PI * p), bend = arc * 0.22 * G[i];
        var far = Math.min(1, (Math.abs(dx) + Math.abs(dy) + Math.abs(dz)) * 0.6);
        x += dx * p - dy * bend + arc * far * 0.1 * Math.sin(t * 1.7 + T[i] * 40);
        y += dy * p + dx * bend + arc * far * 0.1 * Math.cos(t * 1.3 + Q[i] * 40);
        z += dz * p + arc * far * (Q[i] - 0.5) * 3;
        a += (B.a - a) * p + arc * far * 0.3 * Math.max(a, B.a);
        r += (B.r - r) * p; g += (B.g - g) * p; b += (B.b - b) * p;
        sc += (B.s - sc) * p;
      }
      a *= 0.86 + 0.14 * Math.sin(t * 1.6 + T[i] * 50);        // a slow shimmer
      var size = (0.036 + Q[i] * 0.034) * sc;
      if (T[i] > 0.985) { size *= 2.1; a *= 1.4; }             // a few larger, brighter ones
      if (a > 1) a = 1;
      var n3 = i * 3, k = a / 255;
      pos[n3] = x; pos[n3 + 1] = y; pos[n3 + 2] = z;
      col[n3] = r * k; col[n3 + 1] = g * k; col[n3 + 2] = b * k;
      siz[i] = a < 0.012 ? 0 : size;
    }

    // camera: drifts slowly, leans with the pointer, and moves to a new vantage for each phrase
    vantage(kA, v0); vantage(kB, v1);
    var e = ease(raw), sway = calm || (from.still && f === 0) ? 0 : 1;
    var ex = v0.x + (v1.x - v0.x) * e + sway * (0.45 * Math.sin(t * 0.13) + pointer.x * 0.8);
    var ey = v0.y + (v1.y - v0.y) * e + sway * (0.14 * Math.sin(t * 0.1) - pointer.y * 0.35);
    var ez = v0.z + (v1.z - v0.z) * e - 0.9 * Math.sin(Math.PI * e);
    camera(ex, ey, ez, v0.tx + (v1.tx - v0.tx) * e, v0.ty + (v1.ty - v0.ty) * e, v0.tz + (v1.tz - v0.tz) * e);

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix4fv(locView, false, view);
    gl.uniform1f(locScale, bh / (2 * Math.tan(FOV / 2)));
    gl.uniform1f(locFog, v0.fog + (v1.fog - v0.fog) * e);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufPos); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufCol); gl.bufferData(gl.ARRAY_BUFFER, col, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aCol); gl.vertexAttribPointer(aCol, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufSize); gl.bufferData(gl.ARRAY_BUFFER, siz, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aSize); gl.vertexAttribPointer(aSize, 1, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, N);

    if (!calm) requestAnimationFrame(draw);
  }

  function fail(message) {
    document.querySelector("main").appendChild(el("p", "failed", message));
    var begin = document.getElementById("begin");
    if (begin) begin.textContent = "Could not load";
  }

  VB.start = function (passage) {
    canvas = document.getElementById("field");
    calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    whereEl = document.getElementById("where");

    fetch(passage.data).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).then(function (data) {
      Array.prototype.forEach.call(document.querySelectorAll(".translation"), function (n) { n.textContent = data.translation; });
      build(data, passage);
      buildMenu(data, passage);
      setupGL();
      resize();
      window.addEventListener("resize", function () { resize(); if (calm) draw(0); });
      window.addEventListener("load", measure);
      controls();
      if (location.hash.length > 1) {                       // the verses did not exist when the page first looked for the link
        var target = document.getElementById(location.hash.slice(1));
        if (target) target.scrollIntoView();
      }
      if (calm) {
        window.addEventListener("scroll", function () { draw(0); }, { passive: true });
        draw(0);
      } else {
        requestAnimationFrame(draw);
      }
    }).catch(function (err) {
      fail("This page could not start: " + err.message + ". If the verse text did not load, open the page through the local server: run “node serve.js” in this folder, then go to http://localhost:5173.");
    });
  };
})();
