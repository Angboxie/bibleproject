/* Genesis 1-3: which words are coloured, and which scene belongs to which phrase.
   The verse text itself is not here; it is read from data/genesis-kjv.json.

   Rules kept in every scene:
   - Draw only what the phrase names. Nothing appears before the text names it
     (no sun, moon or stars before the fourth day; no plants before the third).
   - God is never drawn. Neither are the Cherubims of 3:24.
   - Every verse that names something to see has its own scene.
   - A verse that names nothing to see (2:3, 2:4, 2:12, 3:5) gets the one plain scene.
   - The refrain "the evening and the morning were the ... day" always gets the same scene. */
(function () {
  "use strict";
  var VB = window.VB, L = VB.L, C = VB.C, S = VB.scene;
  var U = VB.U, V = VB.V, R = VB.R, Q = VB.Q, G = VB.G, T = VB.T, TAU = VB.TAU;
  var tint = VB.tint, mix = VB.mix, frac = VB.frac, place = VB.place;

  // Words that take a colour, wherever they stand in the text. Earlier rules win.
  var words = [
    [/tree of life/, "lifetree"],
    [/tree of (?:the )?knowledge of good and evil/, "knowtree"],
    [/flaming sword/, "sword"],
    [/\bserpent\b/, "serpent"],
    [/\b(?:darkness|Night|night|evening)\b/, "dark"],
    [/\b(?:lights?|Day|morning)\b/, "light"],
    [/\b(?:heavens?|Heaven|firmament)\b/, "heaven"],
    [/\b(?:the deep|waters|Seas|seas?|rivers?|mist)\b/, "water"],
    [/\b(?:earth|Earth|dry land|ground|dust)\b/, "earth"],
    [/\b(?:grass|herbs?|fruit trees?|trees?|plant|garden|Thorns|thorns|thistles|fig leaves|fruit)\b/, "plant"],
    [/\b(?:whales|fowl|cattle|creeping things?|beasts?|fish|living creatures?|moving creature)\b/, "creature"],
    [/\b(?:female|woman|Woman|Eve|wife)\b/, "woman"],
    [/\b(?:man|Man|male|Adam|husband)\b/, "man"]
  ];

  // ---------- the first day (1:1-5): hand-made scenes ----------
  // Odd and even particles are two groups, so two things named together can be told apart.
  // place(o, sx, sy, z) puts a particle where it is seen at screen position (sx, sy), at depth z.
  var deepDim = L.waters(0.34, false, 0), deepMoved = L.waters(0.4, true, 0), deepStill = L.waters(0.3, false, 0),
      deepLit = L.waters(0.95, false, 0.7);
  var darkOver = L.field(-0.2, 1.2, 0, 0.6, C.dark, 0.5), darkAll = L.field(-0.2, 1.2, 0, 1, C.dark, 0.75);
  function wide(i) { return U[i] * 1.5 - 0.25; }          // across the screen and a little beyond
  function deep(i, d) { return (T[i] - 0.5) * d; }        // spread through depth

  function beginning(i, t, o) { o.x = 0; o.y = VB.EYE_Y; o.z = 0; o.a = 0; tint(o, C.white); }

  function heavenEarth(i, t, o) {
    if (i & 1) {                               // the earth, below: the top of a great globe
      var az = U[i] * TAU, pol = Math.acos(1 - V[i] * 0.2), rr = 9;
      o.x = rr * Math.sin(pol) * Math.cos(az);
      o.z = -3 + rr * Math.sin(pol) * Math.sin(az);
      o.y = -8.6 + rr * Math.cos(pol);
      o.a = 0.6 * (0.35 + 0.65 * Q[i]);
      tint(o, C.earth);
    } else {                                   // the heaven, above: bands one behind another
      var band = Math.floor(R[i] * 5);
      var sx = frac(U[i] + t * 0.008 * (1 + band * 0.4));
      place(o, sx * 1.5 - 0.25, 0.07 + band * 0.075 + 0.04 * Math.sin(sx * 7 + band * 1.7 + t * 0.25) + G[i] * 0.014, -9 + band * 1.8 + deep(i, 1.2));
      o.a = 0.22 + 0.5 * Q[i];
      tint(o, C.heaven);
    }
  }

  function formless(i, t, o) {
    place(o, 0.5 + (U[i] - 0.5) * 1.15 + 0.09 * Math.sin(t * 0.3 + R[i] * TAU + V[i] * 5),
             0.56 + G[i] * 0.3 + 0.09 * Math.cos(t * 0.25 + Q[i] * TAU + U[i] * 7), deep(i, 9));
    o.a = (i & 1) ? 0.4 * (0.4 + 0.6 * Q[i]) : 0;
    tint(o, C.earth);
  }

  function darkDeep(i, t, o) { if (i & 1) deepDim(i, t, o); else darkOver(i, t, o); }

  function spiritWaters(i, t, o) {
    if (i & 1) { deepMoved(i, t, o); return; }
    // a movement passing over the surface; no figure is drawn
    var sx = frac(U[i] + t * 0.05 * (0.5 + Q[i]));
    place(o, sx * 1.4 - 0.2, 0.52 + G[i] * 0.07 + 0.03 * Math.sin(sx * 10 + R[i] * TAU + t), deep(i, 10) - 2);
    o.a = 0.34 * Math.sin(Math.PI * sx);
    tint(o, C.white);
  }

  function godSaid(i, t, o) { if (i & 1) deepStill(i, t, o); else darkOver(i, t, o); }

  function light(i, t, o) {
    if (i & 1) { deepLit(i, t, o); return; }
    // rays leaving one point in every direction
    var th = Math.round(R[i] * 40) / 40 * TAU, cz = Math.round(U[i] * 14) / 14 * 2 - 1, sr = Math.sqrt(1 - cz * cz);
    var dist = frac(V[i] + t * 0.04), rad = dist * 11;
    o.x = Math.cos(th) * sr * rad; o.y = 2.6 + Math.sin(th) * sr * rad; o.z = -3 + cz * rad;
    o.a = 1.3 * Math.pow(1 - dist, 1.3) + 0.14;
    mix(o, C.white, C.light, Math.min(1, dist * 2.2));
  }

  function lightGood(i, t, o) {
    if (i & 1) { place(o, wide(i), V[i], deep(i, 10)); o.a = 0.16; tint(o, C.dark); return; }
    var rb = Math.floor(Q[i] * 6);
    place(o, wide(i), 0.14 + rb * 0.135 + 0.055 * Math.sin(U[i] * 8 + rb * 2 + t * 0.5) + G[i] * 0.016, -7 + rb * 1.7);
    o.a = 0.6 + 0.3 * Math.sin(t * 0.8 + R[i] * TAU);
    tint(o, C.light);
  }

  function divided(i, t, o) {
    var x = U[i], y = V[i];
    var side = (x - 0.5) + (y - 0.5) * 0.35;      // which side of the dividing line
    var want = (i & 1) ? 1 : -1;                  // darkness to one side, light to the other
    if (side * want < 0) { x = 1 - x; y = 1 - y; side = -side; }
    place(o, x * 1.3 - 0.15, y, deep(i, 8));
    o.a = Math.abs(side) < 0.04 ? 0 : ((i & 1) ? 0.34 : 0.75);
    tint(o, (i & 1) ? C.dark : C.light);
  }

  function day(i, t, o) {
    if (i & 1) { place(o, wide(i), V[i], deep(i, 8)); o.a = 0; tint(o, C.dark); return; }
    place(o, wide(i) + 0.02 * Math.sin(t * 0.3 + R[i] * TAU), V[i] + 0.03 * Math.sin(U[i] * 6 + t * 0.4 + Q[i] * TAU), deep(i, 12));
    o.a = 0.55 + 0.35 * Math.sin(t * 0.7 + R[i] * TAU);
    tint(o, C.light);
  }

  function night(i, t, o) {
    if (i & 1) { darkAll(i, t, o); return; }
    place(o, wide(i), V[i], deep(i, 12)); o.a = 0; tint(o, C.light);
  }

  // The refrain: the evening and the morning.
  function evening(i, t, o) {
    place(o, wide(i), V[i], deep(i, 12));
    var s = Math.sin(TAU * (U[i] * 0.9 - t * 0.04));   // light gives way to darkness, then returns
    if (i & 1) { o.a = Math.max(0, -s) * 0.45; tint(o, C.dark); }
    else { o.a = Math.max(0, s) * 0.8; tint(o, C.light); }
  }

  // The one scene for verses that name nothing to see: a single quiet line.
  function plain(i, t, o) {
    place(o, wide(i), 0.88 + G[i] * 0.012 + 0.006 * Math.sin(U[i] * 20 + t * 0.3), deep(i, 3));
    o.a = 0.22 * (0.4 + 0.6 * Q[i]);
    tint(o, C.white);
  }

  // ---------- helpers for scenes built from layers ----------
  // The picture keeps to the side the text is not on. A kit places things by a 0..1
  // position across that side: 0 is its left edge, 1 its right.
  function kit(at) {
    var x0 = at === "L" ? 0.48 : at === "R" ? 0.02 : 0.1, w = at === "C" ? 0.8 : 0.5;
    var X = function (u) { return x0 + w * u; };
    return {
      x: X,
      man: function (u, h, a, lying, point) { return L.figure(X(u), h, C.man, a, lying, false, point); },
      woman: function (u, h, a, lying) { return L.figure(X(u), h, C.woman, a, lying); },
      clay: function (u, h) { return L.figure(X(u), h, C.earth, 0.9); },
      grove: function (u0, u1, n, h, a, fruit) { return L.grove(X(u0), X(u1), n, h, C.plant, a, fruit); },
      tree: function (u, h, color, fruit, a) { return L.tree(X(u), h, color, fruit, a); },
      stems: function (u0, u1, n, h, a) { return L.stems(X(u0), X(u1), n, h, C.plant, a); },
      thorns: function (u0, u1, n, h, a) { return L.thorns(X(u0), X(u1), n, h, C.plant, a); },
      herd: function (u0, u1, n, a) { return L.swarm(X(u0), X(u1), 0, 0, n, 0.008, C.creature, "herd", a); },
      birds: function (u0, u1, n, a) { return L.swarm(X(u0), X(u1), 0.1, 0.42, n, 0.04, C.creature, "bird", a); },
      serpent: function (u, len, amp) { return L.serpent(X(u), len * w, amp, C.serpent); },
      dust: function (u) { return L.dust(X(u)); },
      cover: function (u, h, ly, rx, ry, color) { return L.cover(X(u), h, ly, rx, ry, color); },
      river: function (pick) {
        return L.river([X(0.95), 0.6], [X(0.62), 0.66], [[X(0.04), 0.5], [X(0.02), 0.68], [X(0.16), 0.86], [X(0.48), 0.97]], 0.85, pick);
      }
    };
  }
  var kl = kit("L"), kr = kit("R");
  var land = function (a) { return L.land(0, 1, C.earth, a); };
  var fishes = function (n) { return L.swarm(0, 1, 0.74, 0.95, n, 0.03, C.creature, "fish"); };
  var birdsAll = function (n) { return L.swarm(0, 1, 0.1, 0.42, n, 0.04, C.creature, "bird"); };
  var sun = L.disc(0.7, 0.3, 0.13, C.light, 1, true), moon = L.disc(0.9, 0.6, 0.075, C.moon, 1, "moon");
  var sky = L.bands(0.06, 0.52, 5, C.heaven, 0.85);

  // ---------- the plan ----------
  // verse(chapter, verse, where the text sits, one scene per phrase, extra phrase starts)
  // The text stays put for the whole verse. If a verse has more phrases than scenes, the last scene holds.
  var plan = {};
  function verse(c, v, at, scenes, split) { plan[c + ":" + v] = { at: at, scenes: scenes, split: split }; }

  // The first day
  verse(1, 1, "L", [beginning, heavenEarth], ["God created"]);
  verse(1, 2, "L", [formless, darkDeep, spiritWaters]);
  verse(1, 3, "L", [godSaid, light]);
  verse(1, 4, "L", [lightGood, divided]);
  verse(1, 5, "L", [day, night, evening], ["and the darkness he called Night"]);

  // The second day: a firmament in the midst of the waters
  verse(1, 6, "R", [S([[0.42, L.watersAbove(0.5)], [0.1, L.bands(0.42, 0.5, 1, C.heaven, 0.5)], [0.48, L.waters(0.5, false, 0)]])]);
  verse(1, 7, "R", [S([[0.3, L.watersAbove(0.5)], [0.25, L.bands(0.36, 0.56, 3, C.heaven, 0.7)], [0.45, L.waters(0.5, false, 0)]])]);
  verse(1, 8, "R", [S([[0.15, L.watersAbove(0.25)], [0.65, L.bands(0.2, 0.58, 6, C.heaven, 0.9)], [0.2, L.waters(0.25, false, 0)]]), evening]);

  // The third day: seas, dry land, and what the earth brings forth
  var seaSide = L.sea(0.6, 1, 0.8, 0.6), landSide = L.land(0, 0.62, C.earth, 0.7);
  verse(1, 9, "R", [S([[0.35, L.land(0, 0.4, C.earth, 0.35)], [0.65, L.sea(0.38, 1, 0.79, 0.6)]])]);
  verse(1, 10, "R", [S([[1, L.land(0, 0.62, C.earth, 0.8)]]), S([[1, L.sea(0.6, 1, 0.8, 0.7)]]), S([[0.6, landSide], [0.4, seaSide]])]);
  verse(1, 11, "R", [S([[0.4, landSide], [0.2, seaSide], [0.25, L.stems(0.03, 0.34, 40, 0.035, C.plant, 0.8)], [0.15, L.grove(0.36, 0.6, 3, 0.12, C.plant, 0.7)]])]);
  verse(1, 12, "R", [S([[0.3, landSide], [0.15, seaSide], [0.25, L.stems(0.03, 0.34, 40, 0.09, C.plant, 0.8)], [0.3, L.grove(0.36, 0.6, 3, 0.3, C.plant, 0.75, C.white)]])]);
  verse(1, 13, "R", [evening]);

  // The fourth day: lights in the firmament
  // 1:14-15 speak of "lights" before 1:16 tells what they are: the greater light, the lesser light,
  // and the stars. The two lights are shown from 1:14; the stars wait for "he made the stars also".
  verse(1, 14, "L", [S([[0.4, sun], [0.2, moon], [0.4, sky]])]);
  verse(1, 15, "L", [S([[0.3, sun], [0.15, moon], [0.55, L.land(0, 1, C.light, 0.8)]])]);
  var twoLights = S([[0.65, sun], [0.35, moon]]);
  verse(1, 16, "L", [twoLights, twoLights, S([[0.3, sun], [0.14, moon], [0.34, L.stars(0.72, 1)], [0.22, land(0.5)]])]);
  verse(1, 17, "L", [S([[0.3, sun], [0.14, moon], [0.26, sky], [0.3, L.land(0, 1, C.light, 0.75)]])]);
  verse(1, 18, "L", [S([[0.25, L.field(0.45, 0.72, 0, 1, C.light, 0.7)], [0.2, L.disc(0.6, 0.3, 0.1, C.light, 1, true)],
                        [0.25, L.field(0.74, 1, 0, 1, C.dark, 0.8)], [0.12, L.disc(0.87, 0.3, 0.07, C.moon, 1, "moon")], [0.18, land(0.5)]])]);
  verse(1, 19, "L", [evening]);

  // The fifth day: the waters and the fowl
  var seaAll = L.waters(0.4, false, 0);
  verse(1, 20, "R", [S([[0.5, seaAll], [0.25, fishes(5)], [0.25, birdsAll(4)]])]);
  verse(1, 21, "R", [S([[0.3, seaAll], [0.2, L.swarm(0, 0.7, 0.8, 0.92, 3, 0.012, C.creature, "whale")], [0.25, fishes(12)], [0.25, birdsAll(10)]])]);
  verse(1, 22, "R", [S([[0.2, seaAll], [0.45, fishes(34)], [0.35, birdsAll(26)]])]);
  verse(1, 23, "R", [evening]);

  // The sixth day: the beasts of the earth, and man
  verse(1, 24, "L", [S([[0.5, land(0.6)], [0.5, kl.herd(0.1, 1, 4)]])]);
  verse(1, 25, "L", [S([[0.3, land(0.6)], [0.15, kl.stems(0.2, 1, 40, 0.07, 0.6)], [0.15, kl.grove(0.75, 1, 2, 0.28, 0.6)], [0.4, kl.herd(0, 1, 9)]])]);
  verse(1, 26, "R", [S([[0.3, land(0.5)], [0.2, kr.man(0.5, 0.34, 0.35)], [0.28, kr.herd(0, 0.95, 4)], [0.22, birdsAll(7)]])]);
  verse(1, 27, "R", [S([[0.3, land(0.5)], [0.35, kr.man(0.36, 0.36)], [0.35, kr.woman(0.62, 0.34)]])]);
  verse(1, 28, "R", [S([[0.2, land(0.5)], [0.2, kr.man(0.36, 0.34)], [0.2, kr.woman(0.6, 0.32)], [0.15, kr.herd(0, 1, 4)],
                        [0.15, birdsAll(8)], [0.1, kr.stems(0, 1, 40, 0.05, 0.6)]])]);
  verse(1, 29, "L", [S([[0.2, land(0.5)], [0.2, kl.man(0.2, 0.3)], [0.2, kl.woman(0.38, 0.29)], [0.15, kl.stems(0.5, 1, 30, 0.08, 0.8)],
                        [0.25, kl.tree(0.8, 0.34, C.plant, C.white, 0.8)]])]);
  verse(1, 30, "L", [S([[0.25, land(0.5)], [0.3, kl.stems(0, 1, 60, 0.08, 0.9)], [0.3, kl.herd(0, 1, 6)], [0.15, kl.birds(0.3, 1, 5)]])]);
  // "every thing that he had made": at "and, behold" the view rises high above, and all of it is
  // seen at once as a relief map (an invented land, not a real place).
  var relief = L.map(), fromAbove = S([[0.72, relief.terrain], [0.28, relief.life]]);
  fromAbove.view = { x: -3, y: 12, z: 16, tx: -3, ty: 3.5, tz: -10, fog: 200 };
  verse(1, 31, "L", [S([[0.2, land(0.6)], [0.12, kl.stems(0, 1, 45, 0.07, 0.6)], [0.14, kl.grove(0.74, 1, 2, 0.3, 0.7)], [0.14, kl.man(0.25, 0.3)],
                        [0.14, kl.woman(0.45, 0.29)], [0.1, kl.herd(0, 1, 5, 0.6)], [0.08, kl.birds(0, 1, 5, 0.6)], [0.08, L.disc(0.86, 0.16, 0.07, C.light, 0.8)]]), fromAbove, evening], ["and, behold"]);

  // The seventh day: finished, then at rest (the same picture, its motion stopped)
  verse(2, 1, "C", [heavenEarth]);
  verse(2, 2, "C", [VB.still(heavenEarth, 0)]);
  verse(2, 3, "C", [plain]);
  verse(2, 4, "C", [plain]);

  // No plant, no rain; the mist; man formed of the dust
  verse(2, 5, "R", [S([[1, land(0.7)]])]);
  verse(2, 6, "R", [S([[0.6, land(0.65)], [0.4, L.rise(0.02, 0.52, 0.3, C.water, 0.45)]])]);
  var formed = S([[0.5, land(0.6)], [0.35, kl.clay(0.5, 0.36)], [0.15, kl.dust(0.5)]]);
  // "breathed into his nostrils the breath of life": a stream drawn in to the face of the figure of dust.
  // Then the living man, breathing.
  var breathed = S([[0.36, land(0.6)], [0.3, L.figure(kl.x(0.5), 0.36, C.earth, 0.9, false, true)], [0.34, L.breath(kl.x(0.5), 0.36, true)]]);
  var living = S([[0.42, land(0.6)], [0.48, kl.man(0.5, 0.36, 1)], [0.1, L.breath(kl.x(0.5), 0.36, false)]]);
  verse(2, 7, "L", [formed, breathed, living], ["and breathed into"]);

  // The garden and its trees
  verse(2, 8, "R", [S([[0.3, land(0.6)], [0.5, kr.grove(0, 0.8, 6, 0.3, 0.75)], [0.2, kr.man(0.9, 0.24)]])]);
  verse(2, 9, "R", [S([[0.3, land(0.6)], [0.7, kr.grove(0, 1, 6, 0.3, 0.8, C.white)]]),
                    S([[0.25, land(0.6)], [0.3, kr.grove(0, 1, 5, 0.24, 0.35)], [0.22, kr.tree(0.35, 0.4, C.lifetree, null, 0.9)],
                       [0.23, kr.tree(0.68, 0.4, C.knowtree, null, 0.9)]])]);

  // The river and its four heads
  var gardenEdge = kl.grove(0.84, 1, 2, 0.26, 0.6);
  verse(2, 10, "L", [S([[0.3, land(0.35)], [0.15, gardenEdge], [0.55, kl.river(null)]])]);
  verse(2, 11, "L", [S([[0.3, land(0.35)], [0.6, kl.river(0)], [0.1, L.blob(kl.x(0.08), 0.5, 0.03, 0.012, C.light, 0.9, -10)]])]);
  verse(2, 12, "L", [plain]);
  verse(2, 13, "L", [S([[0.35, land(0.35)], [0.65, kl.river(1)]])]);
  var hiddekel = S([[0.35, land(0.35)], [0.65, kl.river(2)]]);
  verse(2, 14, "L", [hiddekel, hiddekel, S([[0.35, land(0.35)], [0.65, kl.river(3)]])]);

  // The man in the garden, and the command
  verse(2, 15, "R", [S([[0.25, land(0.6)], [0.45, kr.grove(0, 1, 6, 0.3, 0.6)], [0.3, kr.man(0.5, 0.34)]])]);
  verse(2, 16, "R", [S([[0.25, land(0.6)], [0.55, kr.grove(0, 1, 6, 0.3, 0.85, C.white)], [0.2, kr.man(0.52, 0.26)]])]);
  verse(2, 17, "R", [S([[0.25, land(0.6)], [0.15, kr.grove(0, 1, 5, 0.26, 0.2)], [0.4, kr.tree(0.5, 0.46, C.knowtree, null, 1)], [0.2, kr.man(0.85, 0.26)]])]);

  // Alone; the creatures named; the woman
  var alone = S([[0.6, land(0.5)], [0.4, kl.man(0.5, 0.34)]]);
  verse(2, 18, "L", [alone]);
  var brought = S([[0.25, land(0.6)], [0.2, kl.man(0.15, 0.3)], [0.35, kl.herd(0.3, 1, 6)], [0.2, kl.birds(0.2, 1, 6)]]);
  // The text says Adam called them by name; the outstretched arm is a way of showing that, not something the text states.
  var naming = S([[0.25, land(0.6)], [0.2, kl.man(0.15, 0.3, null, false, 1)], [0.35, kl.herd(0.3, 1, 6)], [0.2, kl.birds(0.2, 1, 6)]]);
  verse(2, 19, "L", [brought, brought, naming]);
  verse(2, 20, "L", [S([[0.2, land(0.6)], [0.15, kl.man(0.12, 0.3, null, false, 1)], [0.4, kl.herd(0.26, 1, 10)], [0.25, kl.birds(0.2, 1, 10)]]),
                     S([[0.6, land(0.5)], [0.4, kl.man(0.5, 0.3)]])]);
  verse(2, 21, "R", [S([[0.35, land(0.6)], [0.35, kr.man(0.5, 0.32, 0.9, true)], [0.3, kr.grove(0, 1, 5, 0.26, 0.25)]])]);
  verse(2, 22, "R", [S([[0.3, land(0.6)], [0.35, kr.man(0.25, 0.33)], [0.35, kr.woman(0.75, 0.32)]])]);
  verse(2, 23, "R", [S([[0.25, land(0.6)], [0.28, kr.man(0.4, 0.33)], [0.28, kr.woman(0.6, 0.32)], [0.19, kr.grove(0, 1, 5, 0.26, 0.25)]])]);
  verse(2, 24, "R", [S([[0.3, land(0.6)], [0.35, kr.man(0.46, 0.34)], [0.35, kr.woman(0.56, 0.33)]])]);
  verse(2, 25, "R", [S([[0.2, land(0.6)], [0.4, kr.man(0.34, 0.38, 1)], [0.4, kr.woman(0.66, 0.37, 1)]])]);

  // The serpent, the tree, the fruit
  var theTree = kl.tree(0.82, 0.44, C.knowtree, C.white, 0.9);
  verse(3, 1, "L", [S([[0.25, land(0.5)], [0.3, theTree], [0.2, kl.woman(0.2, 0.3)], [0.25, kl.serpent(0.36, 0.28, 0.03)]])]);
  verse(3, 2, "L", [S([[0.25, land(0.5)], [0.45, kl.grove(0.42, 1, 4, 0.3, 0.8, C.white)], [0.2, kl.woman(0.2, 0.3)], [0.1, kl.serpent(0.3, 0.16, 0.015)]])]);
  verse(3, 3, "L", [S([[0.25, land(0.5)], [0.15, kl.grove(0.42, 1, 4, 0.26, 0.2)], [0.3, kl.tree(0.7, 0.44, C.knowtree, C.white, 1)],
                       [0.2, kl.woman(0.2, 0.3)], [0.1, kl.serpent(0.3, 0.16, 0.015)]])]);
  verse(3, 4, "L", [S([[0.3, land(0.5)], [0.3, kl.woman(0.22, 0.3)], [0.4, kl.serpent(0.4, 0.4, 0.08)]])]);
  verse(3, 5, "L", [plain]);
  verse(3, 6, "L", [S([[0.25, land(0.5)], [0.4, theTree], [0.35, kl.woman(0.56, 0.3)]]),
                    S([[0.2, land(0.5)], [0.34, theTree], [0.23, kl.woman(0.56, 0.3)], [0.23, kl.man(0.34, 0.31)]])], ["she took of the fruit"]);
  verse(3, 7, "L", [S([[0.3, land(0.5)], [0.35, kl.man(0.36, 0.34)], [0.35, kl.woman(0.62, 0.33)]]),
                    S([[0.2, land(0.5)], [0.3, kl.man(0.36, 0.34)], [0.3, kl.woman(0.62, 0.33)],
                       [0.1, kl.cover(0.36, 0.34, 0.5, 0.02, 0.03, C.plant)], [0.1, kl.cover(0.62, 0.33, 0.5, 0.02, 0.03, C.plant)]])]);

  // Hiding, and the questions
  verse(3, 8, "R", [S([[0.25, land(0.5)], [0.45, kr.grove(0, 1, 7, 0.34, 0.6)], [0.15, kr.man(0.42, 0.24)], [0.15, kr.woman(0.58, 0.24)]]),
                    S([[0.25, land(0.5)], [0.55, kr.grove(0, 1, 7, 0.34, 0.85)], [0.1, kr.man(0.42, 0.2, 0.25)], [0.1, kr.woman(0.54, 0.2, 0.25)]])]);
  verse(3, 9, "R", [S([[0.3, land(0.5)], [0.7, kr.grove(0, 1, 7, 0.34, 0.8)]])]);
  verse(3, 10, "R", [S([[0.3, land(0.5)], [0.5, kr.grove(0, 1, 7, 0.34, 0.5)], [0.2, kr.man(0.5, 0.22, 0.45)]])]);
  verse(3, 11, "R", [S([[0.3, land(0.5)], [0.5, kr.tree(0.45, 0.46, C.knowtree, C.white, 1)], [0.2, kr.man(0.9, 0.26, 0.5)]])]);
  verse(3, 12, "R", [S([[0.25, land(0.5)], [0.25, kr.tree(0.15, 0.4, C.knowtree, C.white, 0.6)], [0.25, kr.man(0.55, 0.3)], [0.25, kr.woman(0.82, 0.3)]])]);
  verse(3, 13, "R", [S([[0.3, land(0.5)], [0.4, kr.woman(0.3, 0.32)], [0.3, kr.serpent(0.52, 0.4, 0.02)]])]);

  // What is said to the serpent, to the woman, and to Adam
  verse(3, 14, "L", [S([[0.5, land(0.7)], [0.2, L.field(kl.x(0.1), kl.x(0.9), 0.72, 0.78, C.earth, 0.5)], [0.3, kl.serpent(0.15, 0.68, 0.004)]])]);
  verse(3, 15, "L", [S([[0.3, land(0.5)], [0.35, kl.serpent(0, 0.32, 0.02)], [0.35, kl.woman(0.85, 0.32)]])]);
  verse(3, 16, "L", [S([[0.55, land(0.45)], [0.45, kl.woman(0.5, 0.36)]])]);
  var cursed = S([[0.75, land(0.95)], [0.25, kr.man(0.5, 0.3)]]);
  verse(3, 17, "R", [S([[0.3, land(0.5)], [0.4, kr.man(0.6, 0.32)], [0.3, kr.tree(0.2, 0.4, C.knowtree, C.white, 0.5)]]), cursed, cursed]);
  verse(3, 18, "R", [S([[0.35, land(0.7)], [0.65, kr.thorns(0, 1, 26, 0.12, 0.8)]]),
                     S([[0.3, land(0.7)], [0.35, kr.thorns(0, 1, 26, 0.12, 0.8)], [0.35, kr.stems(0, 1, 40, 0.06, 0.7)]])]);
  var field = [[0.3, land(0.7)], [0.25, kr.thorns(0, 1, 26, 0.12, 0.7)], [0.1, kr.stems(0, 1, 40, 0.06, 0.6)]];
  verse(3, 19, "R", [S(field.concat([[0.35, kr.man(0.6, 0.3)]])), S(field.concat([[0.35, kr.clay(0.6, 0.3)]])), S(field.concat([[0.35, kr.dust(0.6)]]))]);

  // Eve; the coats of skins; sent out of the garden
  verse(3, 20, "L", [S([[0.3, land(0.5)], [0.35, kl.man(0.3, 0.32)], [0.35, kl.woman(0.6, 0.31)]])]);
  verse(3, 21, "L", [S([[0.25, land(0.5)], [0.25, kl.man(0.3, 0.32)], [0.25, kl.woman(0.6, 0.31)],
                        [0.125, kl.cover(0.3, 0.32, 0.66, 0.024, 0.07, C.earth)], [0.125, kl.cover(0.6, 0.31, 0.66, 0.024, 0.07, C.earth)]])]);
  verse(3, 22, "L", [S([[0.25, land(0.5)], [0.4, kl.tree(0.75, 0.46, C.lifetree, null, 1)], [0.35, kl.man(0.2, 0.3)]])]);
  verse(3, 23, "L", [S([[0.3, land(0.5)], [0.25, kl.grove(0.55, 1, 4, 0.3, 0.7)], [0.15, kl.tree(0.85, 0.4, C.lifetree, null, 0.9)], [0.3, kl.man(0.1, 0.28)]])]);
  verse(3, 24, "L", [S([[0.35, land(0.5)], [0.35, kl.grove(0.5, 1, 4, 0.3, 0.7)], [0.3, kl.tree(0.82, 0.42, C.lifetree, null, 1)]]),
                     S([[0.3, land(0.5)], [0.22, kl.grove(0.55, 1, 3, 0.3, 0.6)], [0.2, kl.tree(0.82, 0.42, C.lifetree, null, 1)],
                        [0.28, L.sword(kl.x(0.3), 0.55, 0.32)]])]);

  VB.start({
    data: "data/genesis-kjv.json",
    chapters: [1, 2, 3],
    words: words,
    fallback: plain,
    plan: plan
  });
})();
