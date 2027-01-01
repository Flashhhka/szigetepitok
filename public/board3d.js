'use strict';
/* Szigetépítők – valódi 3D játéktábla (Three.js / WebGL).
   A játékállapotot az app.js adja át update() hívással, a kattintásokat
   onPick(kind, id) callbackkel jelezzük vissza. Ha a WebGL nem elérhető,
   a ready=false marad, és az app.js az SVG táblát használja. */
(function () {
  var container = null;
  var renderer = null, scene = null, camera = null;
  var staticGroup = null, dynamicGroup = null, ghostGroup = null;
  var hitMeshes = [];
  var buildingGroups = [], hoveredBuilding = null;
  var pulseMeshes = [];
  var waterTex = null, foamGroup = null, robberGroup = null;
  var onPick = null, onZoomLabel = null;
  var ready = false, failed = false;
  var boardSig = '', dynamicSig = '';
  var lastData = null;
  var vertexPos = {}, edgeEnds = {}, tilePos = {};

  // kameraállapot
  var camTarget = null, camDist = 12, baseDist = 12;
  var CAM_ELEV = 50 * Math.PI / 180; // madártávlat, mint a prezentációs renderen

  function seededRandom(seedText) {
    var h = 2166136261, s = String(seedText);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h = Math.imul(h ^ (h >>> 15), 2246822519);
      h ^= h >>> 13;
      return ((h >>> 0) % 10000) / 10000;
    };
  }

  var TERRAIN = {
    wood:   { top: '#2f8f46', side: '#256b35', accent: '#1e6b34' },
    clay:   { top: '#c65f30', side: '#9c4c24', accent: '#b85a2e' },
    grain:  { top: '#dfae35', side: '#b8892a', accent: '#d9a62e' },
    wool:   { top: '#79bd45', side: '#5d9c34', accent: '#74b843' },
    ore:    { top: '#7c8a99', side: '#5b6875', accent: '#71808f' },
    desert: { top: '#e6cb8a', side: '#c9a85e', accent: '#dec07e' },
  };
  var PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

  function mat(color, opts) {
    var o = { color: color, roughness: 0.85, metalness: 0.0 };
    if (opts) for (var k in opts) o[k] = opts[k];
    return new THREE.MeshStandardMaterial(o);
  }
  function shadowed(mesh) { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }

  /* ---------- canvas textúrák ---------- */
  function makeCanvas(size) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    return [c, c.getContext('2d')];
  }
  function seaTexture() {
    var cv = makeCanvas(512), c = cv[0], g = cv[1];
    var grad = g.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#0ea8cc'); grad.addColorStop(0.55, '#0783b0'); grad.addColorStop(1, '#055f8a');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
    var rnd = seededRandom('sea');
    for (var i = 0; i < 130; i++) {
      var x = rnd() * 512, y = rnd() * 512, r = 14 + rnd() * 46;
      g.strokeStyle = 'rgba(255,255,255,' + (0.03 + rnd() * 0.07) + ')';
      g.lineWidth = 2 + rnd() * 3;
      g.beginPath(); g.arc(x, y, r, rnd() * 3, rnd() * 3 + 1.2 + rnd()); g.stroke();
    }
    for (var j = 0; j < 60; j++) {
      g.fillStyle = 'rgba(190,245,255,' + (0.05 + rnd() * 0.1) + ')';
      g.beginPath(); g.ellipse(rnd() * 512, rnd() * 512, 20 + rnd() * 50, 5 + rnd() * 9, rnd() * 3, 0, 7); g.fill();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(7, 7);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  function tileTopTexture(resource) {
    var cv = makeCanvas(256), c = cv[0], g = cv[1];
    var t = TERRAIN[resource] || TERRAIN.wool;
    g.fillStyle = t.top; g.fillRect(0, 0, 256, 256);
    var rnd = seededRandom('top:' + resource);
    var i, x, y;
    if (resource === 'grain') {
      g.strokeStyle = 'rgba(160,105,20,.35)'; g.lineWidth = 5;
      for (i = -6; i < 14; i++) { g.beginPath(); g.moveTo(i * 26, 256); g.lineTo(i * 26 + 70, 0); g.stroke(); }
    }
    if (resource === 'clay') {
      for (i = 0; i < 26; i++) {
        x = rnd() * 256; y = rnd() * 256;
        g.fillStyle = i % 2 ? 'rgba(140,62,28,.32)' : 'rgba(240,150,90,.28)';
        g.beginPath(); g.ellipse(x, y, 16 + rnd() * 30, 6 + rnd() * 11, rnd() * 3, 0, 7); g.fill();
      }
    }
    if (resource === 'desert') {
      g.strokeStyle = 'rgba(190,150,80,.5)'; g.lineWidth = 7;
      for (i = 0; i < 6; i++) {
        g.beginPath(); g.arc(30 + rnd() * 200, 40 + i * 38, 46 + rnd() * 30, 0.2, 2.6); g.stroke();
      }
    }
    for (i = 0; i < 420; i++) {
      x = rnd() * 256; y = rnd() * 256;
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.10)';
      g.beginPath(); g.arc(x, y, 1 + rnd() * 3.2, 0, 7); g.fill();
    }
    if (resource === 'ore') {
      for (i = 0; i < 46; i++) {
        x = rnd() * 256; y = rnd() * 256;
        g.fillStyle = 'rgba(60,72,86,.5)';
        g.beginPath();
        g.moveTo(x, y - 6 - rnd() * 8); g.lineTo(x + 7 + rnd() * 7, y + 5); g.lineTo(x - 7 - rnd() * 7, y + 5);
        g.closePath(); g.fill();
      }
    }
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }
  var tokenTexCache = {};
  function tokenTexture(number, round) {
    var key = number + (round ? 'r' : '');
    if (tokenTexCache[key]) return tokenTexCache[key];
    var cv = makeCanvas(256), c = cv[0], g = cv[1];
    var hot = number === 6 || number === 8;
    if (round) {
      g.beginPath(); g.arc(128, 128, 124, 0, 7);
      g.fillStyle = '#fdf6df'; g.fill();
    } else {
      g.fillStyle = '#fdf6df'; g.fillRect(0, 0, 256, 256);
    }
    var grad = g.createRadialGradient(108, 96, 20, 128, 128, 150);
    grad.addColorStop(0, 'rgba(255,255,255,.9)'); grad.addColorStop(1, 'rgba(214,178,110,.55)');
    g.fillStyle = grad;
    if (round) { g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); }
    else g.fillRect(0, 0, 256, 256);
    g.strokeStyle = hot ? '#d92c1e' : '#b98a3e'; g.lineWidth = 13;
    g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
    g.fillStyle = hot ? '#d92c1e' : '#4a2c08';
    g.font = '900 118px "Avenir Next","Segoe UI",system-ui,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(number), 128, 116);
    var pips = PIPS[number] || 1, spacing = 27, startX = 128 - (pips - 1) * spacing / 2;
    for (var i = 0; i < pips; i++) {
      g.beginPath(); g.arc(startX + i * spacing, 196, 9.5, 0, 7); g.fill();
    }
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8;
    tokenTexCache[key] = tex;
    return tex;
  }

  var PORT_ICONS = { wood: '🌲', clay: '🧱', grain: '🌾', wool: '🐑', ore: '⛰️' };
  function portTexture(port) {
    var cv = makeCanvas(256), c = cv[0], g = cv[1];
    g.fillStyle = '#fdf6df'; g.fillRect(0, 0, 256, 256);
    var grad = g.createRadialGradient(108, 96, 20, 128, 128, 150);
    grad.addColorStop(0, 'rgba(255,255,255,.95)'); grad.addColorStop(1, 'rgba(160,120,70,.5)');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 14;
    g.beginPath(); g.arc(128, 128, 110, 0, 7); g.stroke();
    g.fillStyle = '#5b3a12'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (port.resource) {
      g.font = '76px "Segoe UI Emoji","Apple Color Emoji",sans-serif';
      g.fillText(PORT_ICONS[port.resource] || '', 128, 84);
      g.font = '900 82px "Avenir Next","Segoe UI",system-ui,sans-serif';
      g.fillText(port.ratio + ':1', 128, 172);
    } else {
      g.font = '64px "Segoe UI Emoji","Apple Color Emoji",sans-serif';
      g.fillText('⚓', 128, 82);
      g.font = '900 82px "Avenir Next","Segoe UI",system-ui,sans-serif';
      g.fillText(port.ratio + ':1', 128, 172);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8;
    return tex;
  }

  /* ---------- terepelemek ---------- */
  function scatterInHex(rnd, count, maxR, minCenter, minDist) {
    var pts = [], guard = 0;
    while (pts.length < count && guard++ < count * 120) {
      var a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * maxR;
      var x = Math.cos(a) * r, z = Math.sin(a) * r;
      // Szigorúan a hatszögön belül, ráhagyással a dekor sugarára,
      // hogy semmi ne lógjon át a szomszéd mezőre.
      if (Math.abs(x) > 0.70) continue;
      if (Math.abs(z) + Math.abs(x) * 0.577 > 0.79) continue;
      // A középpont (számjelvény) környéke szabad marad.
      if (Math.hypot(x, z) < minCenter) continue;
      // Dekorelemek ne takarják egymást.
      var ok = true;
      if (minDist) {
        for (var i = 0; i < pts.length; i++) {
          if (Math.hypot(x - pts[i][0], z - pts[i][1]) < minDist) { ok = false; break; }
        }
      }
      if (!ok) continue;
      pts.push([x, z]);
    }
    return pts;
  }
  function instanced(geo, material, transforms, castShadow) {
    var mesh = new THREE.InstancedMesh(geo, material, transforms.length);
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    transforms.forEach(function (t, i) {
      e.set(t.rx || 0, t.ry || 0, t.rz || 0); q.setFromEuler(e);
      v.set(t.x, t.y, t.z); s.set(t.sx || t.s || 1, t.sy || t.s || 1, t.sz || t.s || 1);
      m.compose(v, q, s); mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = castShadow !== false; mesh.receiveShadow = true;
    return mesh;
  }
  var TOP_Y = 0.22;
  function buildDecor(tile) {
    var group = new THREE.Group();
    var rnd = seededRandom('decor3d:' + tile.id + ':' + tile.resource);
    var cx = tile.x, cz = tile.y;
    var pts, i;
    if (tile.resource === 'wood') {
      pts = scatterInHex(rnd, 11, 0.68, 0.48, 0.34);
      var trunks = [], lower = [], upper = [];
      pts.forEach(function (p) {
        var h = 0.42 + rnd() * 0.24, w = 0.125 + rnd() * 0.045;
        trunks.push({ x: cx + p[0], y: TOP_Y + 0.07, z: cz + p[1], sx: 1, sy: 1, sz: 1 });
        lower.push({ x: cx + p[0], y: TOP_Y + h * 0.52, z: cz + p[1], sx: w / 0.2, sy: h / 0.62, sz: w / 0.2, ry: rnd() * 3 });
        upper.push({ x: cx + p[0], y: TOP_Y + h * 0.82, z: cz + p[1], sx: w / 0.2 * 0.68, sy: h / 0.62 * 0.72, sz: w / 0.2 * 0.68, ry: rnd() * 3 });
      });
      group.add(instanced(new THREE.CylinderGeometry(0.035, 0.045, 0.16, 6), mat('#6b4423'), trunks));
      group.add(instanced(new THREE.ConeGeometry(0.2, 0.62, 8), mat('#176b31', { flatShading: true }), lower));
      group.add(instanced(new THREE.ConeGeometry(0.2, 0.62, 8), mat('#278a43', { flatShading: true }), upper));
    } else if (tile.resource === 'grain') {
      pts = scatterInHex(rnd, 64, 0.72, 0.44, 0.13);
      var stalks = [], heads = [];
      pts.forEach(function (p) {
        var h = 0.23 + rnd() * 0.1, lean = (rnd() - 0.5) * 0.22;
        stalks.push({ x: cx + p[0], y: TOP_Y + h / 2, z: cz + p[1], sy: h / 0.4, rz: lean });
        heads.push({ x: cx + p[0] - lean * h * 0.8, y: TOP_Y + h + 0.05, z: cz + p[1], sy: 0.9 + rnd() * 0.5, rz: lean });
      });
      group.add(instanced(new THREE.CylinderGeometry(0.012, 0.017, 0.4, 5), mat('#b57f14'), stalks, false));
      group.add(instanced(new THREE.ConeGeometry(0.055, 0.18, 6), mat('#e0a81e', { flatShading: true }), heads, false));
    } else if (tile.resource === 'wool') {
      pts = scatterInHex(rnd, 26, 0.72, 0.44, 0.2);
      group.add(instanced(new THREE.ConeGeometry(0.05, 0.14, 6), mat('#5da83c', { flatShading: true }),
        pts.map(function (p) { return { x: cx + p[0], y: TOP_Y + 0.06, z: cz + p[1], sy: 0.8 + rnd() * 0.9, ry: rnd() * 3 }; }), false));
      var sheepPts = scatterInHex(rnd, 4, 0.64, 0.5, 0.4);
      var bodies = [], heads2 = [];
      sheepPts.forEach(function (p) {
        var ry = rnd() * Math.PI * 2, s = 0.85 + rnd() * 0.4;
        bodies.push({ x: cx + p[0], y: TOP_Y + 0.13 * s, z: cz + p[1], sx: 1.25 * s, sy: 0.85 * s, sz: 0.9 * s, ry: ry });
        heads2.push({
          x: cx + p[0] + Math.sin(ry) * 0.16 * s, y: TOP_Y + 0.15 * s,
          z: cz + p[1] + Math.cos(ry) * 0.16 * s, s: s, ry: ry,
        });
      });
      group.add(instanced(new THREE.SphereGeometry(0.11, 10, 8), mat('#ffffff', { roughness: 1 }), bodies));
      group.add(instanced(new THREE.SphereGeometry(0.055, 8, 7), mat('#3a3a3a'), heads2));
    } else if (tile.resource === 'ore') {
      var peaks = [[-0.5, -0.34, 0.54], [0.5, -0.36, 0.44], [-0.52, 0.36, 0.4], [0.52, 0.34, 0.5]];
      peaks.forEach(function (p) {
        var h = p[2];
        var rock = shadowed(new THREE.Mesh(
          new THREE.ConeGeometry(0.23, h, 7), mat('#66727f', { flatShading: true })));
        rock.position.set(cx + p[0], TOP_Y + h / 2 - 0.03, cz + p[1]);
        rock.rotation.y = rnd() * 3;
        group.add(rock);
        var cap = shadowed(new THREE.Mesh(
          new THREE.ConeGeometry(0.1, h * 0.42, 7), mat('#ffffff', { flatShading: true })));
        cap.position.set(cx + p[0], TOP_Y + h - h * 0.21 - 0.03, cz + p[1]);
        cap.rotation.y = rock.rotation.y;
        group.add(cap);
      });
      pts = scatterInHex(rnd, 8, 0.7, 0.48, 0.24);
      group.add(instanced(new THREE.DodecahedronGeometry(0.055), mat('#5f6b78', { flatShading: true }),
        pts.map(function (p) { return { x: cx + p[0], y: TOP_Y + 0.035, z: cz + p[1], s: 0.6 + rnd(), ry: rnd() * 3 }; })));
      var crystal = shadowed(new THREE.Mesh(new THREE.OctahedronGeometry(0.09),
        mat('#37d5e8', { emissive: '#0e7d94', emissiveIntensity: 0.55, flatShading: true })));
      crystal.position.set(cx + 0.08, TOP_Y + 0.12, cz - 0.62); crystal.scale.y = 1.7;
      group.add(crystal);
    } else if (tile.resource === 'clay') {
      // Téglakupacok kör alakú gödör helyett, hogy ne legyen második „kör”.
      [[-0.42, 0.34], [0.44, -0.36], [-0.5, -0.3]].forEach(function (p) {
        for (var layer = 0; layer < 3; layer++) {
          var stack = shadowed(new THREE.Mesh(
            new THREE.BoxGeometry(0.3 - layer * 0.06, 0.07, 0.2 - layer * 0.03),
            mat(['#b34a28', '#a04422', '#8f3c1e'][layer])));
          stack.position.set(cx + p[0], TOP_Y + 0.04 + layer * 0.07, cz + p[1]);
          stack.rotation.y = rnd() * 0.8 - 0.4;
          group.add(stack);
        }
      });
      pts = scatterInHex(rnd, 7, 0.7, 0.5, 0.3);
      group.add(instanced(new THREE.BoxGeometry(0.17, 0.075, 0.09), mat('#b34a28'),
        pts.map(function (p) { return { x: cx + p[0], y: TOP_Y + 0.1, z: cz + p[1], ry: rnd() * 3 }; })));
    } else { // desert
      [[-0.48, -0.36, 0.36], [0.42, 0.42, 0.42], [0.52, -0.42, 0.3]].forEach(function (p) {
        var dune = shadowed(new THREE.Mesh(new THREE.SphereGeometry(p[2] * 0.82, 14, 10), mat('#e3c078')));
        dune.scale.y = 0.24; dune.position.set(cx + p[0], TOP_Y - 0.02, cz + p[1]);
        group.add(dune);
      });
      [[-0.58, 0.28], [0.6, -0.08], [-0.14, -0.64]].forEach(function (p) {
        var cactus = new THREE.Group();
        var trunk = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.42, 8), mat('#2e8b57')));
        trunk.position.y = 0.21; cactus.add(trunk);
        var arm = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.2, 8), mat('#2e8b57')));
        arm.position.set(0.1, 0.3, 0); cactus.add(arm);
        var armH = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.12, 8), mat('#2e8b57')));
        armH.rotation.z = Math.PI / 2; armH.position.set(0.06, 0.21, 0); cactus.add(armH);
        cactus.position.set(cx + p[0], TOP_Y, cz + p[1]);
        group.add(cactus);
      });
      var oasis = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20),
        mat('#1fb6d9', { roughness: 0.25 }));
      oasis.rotation.x = -Math.PI / 2; oasis.position.set(cx - 0.5, TOP_Y + 0.012, cz - 0.42);
      oasis.receiveShadow = true;
      group.add(oasis);
    }
    return group;
  }

  function deepColor(color) {
    var c = new THREE.Color(color);
    c.multiplyScalar(0.72);
    return '#' + c.getHexString();
  }

  /* ---------- épületek ---------- */
  function buildHouse(color, isCity, ghost) {
    var g = new THREE.Group();
    var wallMat = mat('#ffffff', ghost ? { transparent: true, opacity: 0.75 } : null);
    var roofMat = mat(deepColor(color), ghost
      ? { transparent: true, opacity: 0.85, emissive: color, emissiveIntensity: 0.35 }
      : { emissive: color, emissiveIntensity: 0.08, roughness: 0.5 });
    var s = isCity ? 1.5 : 1.18;
    if (!ghost) {
      // kontrasztos alapkorong: fehér külső gyűrű, sötét szegély, telített játékosszín
      var discR = (isCity ? 0.52 : 0.44);
      var whiteDisc = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR, 0.035, 28),
        mat('#ffffff', { roughness: 0.4 }));
      whiteDisc.position.y = 0.018; whiteDisc.receiveShadow = true; g.add(whiteDisc);
      var darkDisc = new THREE.Mesh(new THREE.CylinderGeometry(discR - 0.055, discR - 0.055, 0.045, 28),
        mat('#1f2937', { roughness: 0.5 }));
      darkDisc.position.y = 0.024; g.add(darkDisc);
      var colorDisc = new THREE.Mesh(new THREE.CylinderGeometry(discR - 0.11, discR - 0.11, 0.055, 28),
        mat(deepColor(color), { emissive: color, emissiveIntensity: 0.15, roughness: 0.45 }));
      colorDisc.position.y = 0.03; colorDisc.receiveShadow = true; g.add(colorDisc);
    }
    var base = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.36 * s, 0.3 * s, 0.36 * s), wallMat));
    base.position.y = 0.15 * s; g.add(base);
    var roof = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.32 * s, 0.26 * s, 4), roofMat));
    roof.position.y = 0.43 * s; roof.rotation.y = Math.PI / 4; g.add(roof);
    var towerPos = isCity ? [[-0.2, -0.2], [0.2, -0.2], [0, 0.22]] : [[0.17, 0.17]];
    towerPos.forEach(function (p, idx) {
      var th = (isCity ? 0.52 : 0.46) * s;
      var tower = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.095 * s, 0.11 * s, th, 10), wallMat));
      tower.position.set(p[0] * s, th / 2, p[1] * s); g.add(tower);
      var cone = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.15 * s, 0.24 * s, 10), roofMat));
      cone.position.set(p[0] * s, th + 0.12 * s, p[1] * s); g.add(cone);
      if (idx === 0 && !ghost) {
        var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), mat('#5b4632'));
        pole.position.set(p[0] * s, th + 0.3 * s, p[1] * s); g.add(pole);
        var flag = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 3), roofMat);
        flag.rotation.z = -Math.PI / 2;
        flag.position.set(p[0] * s + 0.08, th + 0.36 * s, p[1] * s); g.add(flag);
      }
    });
    if (!ghost) {
      var door = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.17 * s, 0.02), mat('#6b4423'));
      door.position.set(0, 0.09 * s, 0.185 * s); g.add(door);
      var winMat = mat('#ffd34d', { emissive: '#c98f12', emissiveIntensity: 0.7 });
      [[-0.1, 0.2], [0.1, 0.2]].forEach(function (p) {
        var win = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, 0.09 * s, 0.02), winMat);
        win.position.set(p[0] * s, p[1] * s, 0.185 * s); g.add(win);
      });
    }
    return g;
  }
  function buildRoad(a, b, color) {
    var g = new THREE.Group();
    var dx = b.x - a.x, dz = b.y - a.y;
    var len = Math.hypot(dx, dz);
    var angle = Math.atan2(dz, dx);
    var darkCasing = shadowed(new THREE.Mesh(new THREE.BoxGeometry(len - 0.06, 0.045, 0.42), mat('#1f2937', { roughness: 0.55 })));
    darkCasing.position.set((a.x + b.x) / 2, TOP_Y + 0.024, (a.y + b.y) / 2);
    darkCasing.rotation.y = -angle; g.add(darkCasing);
    var casing = shadowed(new THREE.Mesh(new THREE.BoxGeometry(len - 0.09, 0.06, 0.36), mat('#ffffff', { roughness: 0.45 })));
    casing.position.set((a.x + b.x) / 2, TOP_Y + 0.034, (a.y + b.y) / 2);
    casing.rotation.y = -angle; g.add(casing);
    var road = shadowed(new THREE.Mesh(new THREE.BoxGeometry(len - 0.13, 0.1, 0.27),
      mat(deepColor(color), { emissive: color, emissiveIntensity: 0.12, roughness: 0.45 })));
    road.position.set((a.x + b.x) / 2, TOP_Y + 0.06, (a.y + b.y) / 2);
    road.rotation.y = -angle; g.add(road);
    return g;
  }
  function buildRobber() {
    var g = new THREE.Group();
    g.scale.setScalar(1.28);
    // piros fénylő alapgyűrű fehér szegéllyel, hogy minden terepen észrevehető legyen
    var whiteRing = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 28), mat('#ffffff', { roughness: 0.4 }));
    whiteRing.position.y = 0.016; g.add(whiteRing);
    var redRing = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.045, 28),
      mat('#dc2626', { emissive: '#dc2626', emissiveIntensity: 0.55, roughness: 0.4 }));
    redRing.position.y = 0.026; g.add(redRing);
    var cloak = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.58, 12), mat('#111827', { flatShading: true })));
    cloak.position.y = 0.29; g.add(cloak);
    var head = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), mat('#f2c49b')));
    head.position.y = 0.62; g.add(head);
    var hood = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.3, 12), mat('#171c33', { flatShading: true })));
    hood.position.set(0, 0.74, -0.03); g.add(hood);
    var mask = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.05), mat('#11131f'));
    mask.position.set(0, 0.64, 0.11); g.add(mask);
    var sack = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mat('#a06a2c')));
    sack.position.set(0.22, 0.16, 0.08); sack.scale.y = 1.15; g.add(sack);
    var coin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14),
      mat('#ffd34d', { emissive: '#b8860b', emissiveIntensity: 0.4, metalness: 0.5, roughness: 0.35 }));
    coin.rotation.x = Math.PI / 2.4; coin.position.set(0.22, 0.3, 0.16); g.add(coin);
    return g;
  }

  /* ---------- jelenet felépítése ---------- */
  function disposeGroup(group) {
    if (!group) return;
    group.traverse(function (obj) {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(function (m) {
          if (m.map && !m.userData.keepMap) m.map.dispose();
          m.dispose();
        });
      }
    });
    if (group.parent) group.parent.remove(group);
  }
  function buildStatic(data) {
    disposeGroup(staticGroup);
    staticGroup = new THREE.Group();
    foamGroup = new THREE.Group();
    var sandMat = mat('#e8c987');
    var foamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.34, depthWrite: false });
    data.tiles.forEach(function (tile) {
      // hab + homoktalapzat (scalloped sziget, mint a referencián)
      var foam = new THREE.Mesh(new THREE.CylinderGeometry(1.21, 1.25, 0.05, 6), foamMat);
      foam.position.set(tile.x, -0.42, tile.y); foamGroup.add(foam);
      var sand = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.2, 0.52, 6), sandMat));
      sand.position.set(tile.x, -0.17, tile.y); staticGroup.add(sand);
      var t = TERRAIN[tile.resource] || TERRAIN.wool;
      var topMat = new THREE.MeshStandardMaterial({ map: tileTopTexture(tile.resource), roughness: 0.92 });
      topMat.userData.keepMap = false;
      var hex = shadowed(new THREE.Mesh(
        new THREE.CylinderGeometry(0.955, 0.995, 0.44, 6),
        [mat(t.side), topMat, mat(t.side)]));
      hex.position.set(tile.x, 0, tile.y);
      staticGroup.add(hex);
      staticGroup.add(buildDecor(tile));
      if (tile.number != null) {
        // Egyetlen számjelzés mezőnként: lebegő jelvény a pöttyökkel,
        // mindig olvasható, ház/fa nem takarhatja ki. (Földi érme nincs,
        // különben dupla kör látszana.)
        var badge = new THREE.Sprite(new THREE.SpriteMaterial({
          map: tokenTexture(tile.number, true), depthTest: false, transparent: true,
        }));
        badge.scale.set(0.47, 0.47, 1);
        badge.position.set(tile.x, TOP_Y + 0.3, tile.y);
        badge.renderOrder = 30;
        staticGroup.add(badge);
      }
    });
    // kikötők: móló a parttól a tábláig, jelölés a két használható csúcson
    (data.ports || []).forEach(function (port) {
      var ends = edgeEnds[port.edgeId];
      if (!ends) return;
      var a = ends[0], b = ends[1];
      var mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
      var mlen = Math.hypot(mx, mz) || 1;
      var sx = mx + (mx / mlen) * 0.66, sz = mz + (mz / mlen) * 0.66;
      var woodMat = mat('#8a5a2c');
      [a, b].forEach(function (v) {
        var dx = sx - v.x, dz = sz - v.y;
        var len = Math.hypot(dx, dz);
        var dock = shadowed(new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.17), woodMat));
        dock.position.set((v.x + sx) / 2, -0.14, (v.y + sz) / 2);
        dock.rotation.y = -Math.atan2(dz, dx);
        staticGroup.add(dock);
        var post = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.34, 8), mat('#6b4423')));
        post.position.set(v.x, 0.02, v.y);
        staticGroup.add(post);
        var cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mat('#ffd34d'));
        cap.position.set(v.x, 0.22, v.y);
        staticGroup.add(cap);
      });
      var signTop = new THREE.MeshStandardMaterial({ map: portTexture(port), roughness: 0.55 });
      var sign = shadowed(new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.35, 0.08, 28),
        [mat('#8a5a2b'), signTop, mat('#e8d9ae')]));
      sign.position.set(sx, -0.04, sz);
      sign.rotation.y = Math.PI / 2;
      staticGroup.add(sign);
      var signPost = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 8), mat('#6b4423')));
      signPost.position.set(sx, -0.28, sz);
      staticGroup.add(signPost);
    });
    // dísz: sziklák és vitorlás a tengerben
    [[-6.4, -3.4, 0.5], [6.8, -2.2, 0.38], [5.9, 4.6, 0.3]].forEach(function (p) {
      var rock = shadowed(new THREE.Mesh(new THREE.DodecahedronGeometry(p[2]), mat('#6b7a88', { flatShading: true })));
      rock.position.set(p[0], -0.32, p[1]); rock.scale.y = 0.75; rock.rotation.y = p[0];
      staticGroup.add(rock);
    });
    var boat = new THREE.Group();
    var hull = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.36), mat('#8a5a2c', { flatShading: true })));
    hull.position.y = 0.02; boat.add(hull);
    var bow = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.42, 4), mat('#8a5a2c', { flatShading: true })));
    bow.rotation.z = -Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.z = 0.95;
    bow.position.set(0.66, 0.02, 0); boat.add(bow);
    var deck = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.04, 0.28), mat('#c98f4e'));
    deck.position.y = 0.13; boat.add(deck);
    var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), mat('#5b4632'));
    mast.position.y = 0.5; boat.add(mast);
    var sail = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 3),
      new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.9 }));
    sail.scale.z = 0.12; sail.position.set(0.05, 0.55, 0); boat.add(sail);
    boat.position.set(-6.6, -0.36, 2.6); boat.rotation.y = 0.7;
    staticGroup.add(boat);
    scene.add(foamGroup);
    scene.add(staticGroup);
  }
  function buildDynamic(data) {
    disposeGroup(dynamicGroup);
    dynamicGroup = new THREE.Group();
    hitMeshes = []; pulseMeshes = []; robberGroup = null; buildingGroups = []; hoveredBuilding = null;
    var colors = data.colors || {};
    (data.roads || []).forEach(function (r) {
      var ends = edgeEnds[r.edgeId]; if (!ends) return;
      dynamicGroup.add(buildRoad(ends[0], ends[1], colors[r.playerId] || '#999999'));
    });
    (data.buildings || []).forEach(function (b) {
      var p = vertexPos[b.vertexId]; if (!p) return;
      var house = buildHouse(colors[b.playerId] || '#999999', b.type === 'city', false);
      house.position.set(p.x, TOP_Y, p.y);
      house.rotation.y = Math.atan2(p.x, p.y) * 0.35;
      house.traverse(function (o) { o.userData.buildingGroup = house; });
      buildingGroups.push(house);
      dynamicGroup.add(house);
    });
    var robberTile = tilePos[data.robberTileId];
    if (robberTile) {
      robberGroup = buildRobber();
      var hasToken = robberTile.number != null;
      robberGroup.position.set(robberTile.x + (hasToken ? 0.42 : 0), TOP_Y, robberTile.y + (hasToken ? 0.3 : 0));
      dynamicGroup.add(robberGroup);
    }
    (data.producing || []).forEach(function (id) {
      var t = tilePos[id]; if (!t) return;
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 10, 36),
        new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.95 }));
      ring.rotation.x = Math.PI / 2; ring.position.set(t.x, TOP_Y + 0.1, t.y);
      ring.userData.pulse = 'ring';
      pulseMeshes.push(ring); dynamicGroup.add(ring);
    });
    // legális ház/város helyek: kis világító pontok
    (data.legalVertices || []).forEach(function (id) {
      var p = vertexPos[id]; if (!p) return;
      var dot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12),
        new THREE.MeshBasicMaterial({ color: '#ffb300' }));
      dot.position.set(p.x, TOP_Y + 0.16, p.y); dot.userData.pulse = 'dot';
      pulseMeshes.push(dot); dynamicGroup.add(dot);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 24),
        new THREE.MeshBasicMaterial({ color: '#ffdf6b', transparent: true, opacity: 0.95 }));
      ring.rotation.x = Math.PI / 2; ring.position.set(p.x, TOP_Y + 0.04, p.y);
      ring.userData.pulse = 'ring';
      pulseMeshes.push(ring); dynamicGroup.add(ring);
      var hit = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(p.x, TOP_Y + 0.18, p.y);
      hit.userData.pick = { kind: 'vertex', id: id };
      hitMeshes.push(hit); dynamicGroup.add(hit);
    });
    // legális utak: világító sávok
    (data.legalEdges || []).forEach(function (id) {
      var ends = edgeEnds[id]; if (!ends) return;
      var a = ends[0], b = ends[1];
      var len = Math.hypot(b.x - a.x, b.y - a.y);
      var glow = new THREE.Mesh(new THREE.BoxGeometry(len - 0.16, 0.06, 0.2),
        new THREE.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.85 }));
      glow.position.set((a.x + b.x) / 2, TOP_Y + 0.05, (a.y + b.y) / 2);
      glow.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
      glow.userData.pulse = 'glow';
      pulseMeshes.push(glow); dynamicGroup.add(glow);
      var hit = new THREE.Mesh(new THREE.BoxGeometry(len - 0.05, 0.3, 0.42),
        new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.copy(glow.position); hit.rotation.y = glow.rotation.y;
      hit.userData.pick = { kind: 'edge', id: id };
      hitMeshes.push(hit); dynamicGroup.add(hit);
    });
    // rabló célmezők
    if (data.robberTargets) {
      (data.tiles || []).forEach(function (tile) {
        if (String(tile.id) === String(data.robberTileId)) return;
        var disc = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 6),
          new THREE.MeshBasicMaterial({ color: '#ff5a3c', transparent: true, opacity: 0.28, depthWrite: false }));
        disc.position.set(tile.x, TOP_Y + 0.06, tile.y);
        disc.userData.pulse = 'glow';
        pulseMeshes.push(disc); dynamicGroup.add(disc);
        var hit = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.7, 6),
          new THREE.MeshBasicMaterial({ visible: false }));
        hit.position.set(tile.x, TOP_Y + 0.3, tile.y);
        hit.userData.pick = { kind: 'tile', id: tile.id };
        hitMeshes.push(hit); dynamicGroup.add(hit);
      });
    }
    scene.add(dynamicGroup);
  }

  /* ---------- kamera / interakció ---------- */
  function fitDistance() {
    var w = container.clientWidth || 800, h = container.clientHeight || 500;
    var aspect = w / h;
    return Math.max(13.4, 16.8 / aspect);
  }
  function applyCamera() {
    if (!camera) return;
    var y = Math.sin(CAM_ELEV) * camDist;
    var z = Math.cos(CAM_ELEV) * camDist;
    camera.position.set(camTarget.x, y, camTarget.z + z);
    camera.lookAt(camTarget.x, 0, camTarget.z);
    if (onZoomLabel) onZoomLabel(Math.round(baseDist / camDist * 100));
  }
  function clampCamera() {
    camDist = Math.min(24, Math.max(6.2, camDist));
    camTarget.x = Math.min(2.8, Math.max(-2.8, camTarget.x));
    camTarget.z = Math.min(2.8, Math.max(-2.4, camTarget.z));
  }
  function resize() {
    if (!renderer || !container) return;
    var w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    var newBase = fitDistance();
    if (Math.abs(camDist - baseDist) < 0.01) camDist = newBase;
    baseDist = newBase;
    clampCamera(); applyCamera();
  }
  function pickAt(clientX, clientY) {
    var rect = renderer.domElement.getBoundingClientRect();
    var ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1);
    var ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    var hits = ray.intersectObjects(hitMeshes, false);
    return hits.length ? hits[0].object.userData.pick : null;
  }
  function setBuildingOpacity(group, opacity) {
    if (!group) return;
    group.traverse(function (o) {
      if (!o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
        m.transparent = opacity < 1;
        m.opacity = opacity;
        m.depthWrite = opacity >= 1;
      });
    });
  }
  function fadeHoveredBuilding(clientX, clientY) {
    var found = null;
    if (buildingGroups.length && renderer && camera) {
      var rect = renderer.domElement.getBoundingClientRect();
      var mouse = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1);
      var ray = new THREE.Raycaster();
      ray.setFromCamera(mouse, camera);
      var hits = ray.intersectObjects(buildingGroups, true);
      if (hits.length) found = hits[0].object.userData.buildingGroup || null;
    }
    if (found === hoveredBuilding) return;
    setBuildingOpacity(hoveredBuilding, 1);
    hoveredBuilding = found;
    setBuildingOpacity(hoveredBuilding, 0.35);
  }
  function showGhost(pick) {
    disposeGroup(ghostGroup); ghostGroup = null;
    if (!pick || pick.kind !== 'vertex' || !lastData) return;
    var p = vertexPos[pick.id]; if (!p) return;
    ghostGroup = buildHouse(lastData.myColor || '#ffd34d', lastData.ghostType === 'city', true);
    ghostGroup.position.set(p.x, TOP_Y, p.y);
    scene.add(ghostGroup);
  }
  function bindPointer() {
    var el = renderer.domElement;
    var pointers = new Map();
    var dragStart = null, pinchStart = null, moved = false, downAt = 0;
    el.style.touchAction = 'none';
    el.addEventListener('wheel', function (e) {
      e.preventDefault();
      camDist *= Math.exp(e.deltaY * 0.0014);
      clampCamera(); applyCamera();
    }, { passive: false });
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = false; downAt = Date.now();
      if (pointers.size === 1) {
        dragStart = { x: e.clientX, y: e.clientY, tx: camTarget.x, tz: camTarget.z };
        pinchStart = null;
      } else if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        pinchStart = {
          dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
          camDist: camDist,
        };
        dragStart = null; moved = true;
        pointers.forEach(function (_, id) { try { el.setPointerCapture(id); } catch (err) {} });
      }
    });
    el.addEventListener('pointermove', function (e) {
      if (!pointers.has(e.pointerId)) {
        if (e.pointerType === 'mouse') {
          if (hitMeshes.length) {
            var pick = pickAt(e.clientX, e.clientY);
            el.style.cursor = pick ? 'pointer' : 'grab';
            showGhost(pick);
          }
          fadeHoveredBuilding(e.clientX, e.clientY);
        }
        return;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && pinchStart) {
        var pts = Array.from(pointers.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        camDist = pinchStart.camDist * (pinchStart.dist / Math.max(20, d));
        clampCamera(); applyCamera(); moved = true;
        return;
      }
      if (pointers.size === 1 && dragStart) {
        var dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
        if (Math.hypot(dx, dy) > 7) {
          if (!moved) { try { el.setPointerCapture(e.pointerId); } catch (err) {} }
          moved = true;
          showGhost(null);
        }
        if (!moved) return;
        var scale = camDist / Math.max(300, container.clientHeight) * 1.55;
        camTarget.x = dragStart.tx - dx * scale;
        camTarget.z = dragStart.tz - dy * scale / Math.sin(CAM_ELEV);
        clampCamera(); applyCamera();
        el.style.cursor = 'grabbing';
      }
    });
    function finish(e) {
      if (!pointers.has(e.pointerId)) return;
      var wasTap = !moved && pointers.size === 1 && e.type === 'pointerup' && Date.now() - downAt < 700;
      pointers.delete(e.pointerId);
      el.style.cursor = 'grab';
      if (wasTap && onPick) {
        var pick = pickAt(e.clientX, e.clientY);
        if (pick) onPick(pick.kind, pick.id);
      }
      if (pointers.size === 0) { dragStart = null; pinchStart = null; moved = false; }
      else if (pointers.size === 1) {
        var rest = Array.from(pointers.values())[0];
        dragStart = { x: rest.x, y: rest.y, tx: camTarget.x, tz: camTarget.z };
        pinchStart = null;
      }
    }
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', finish);
    el.addEventListener('pointerleave', function () { showGhost(null); });
  }

  /* ---------- publikus API ---------- */
  function init(containerEl, pickCallback, zoomLabelCallback) {
    container = containerEl; onPick = pickCallback; onZoomLabel = zoomLabelCallback;
    if (typeof THREE === 'undefined') { failed = true; return false; }
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (err) { failed = true; return false; }
    if (!renderer || !renderer.getContext()) { failed = true; return false; }
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('aria-label', 'Szigetépítők 3D játéktábla. Görgővel vagy két ujjal zoomolható, húzással mozgatható.');
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color('#07779f');
    scene.fog = new THREE.Fog('#07779f', 30, 52);
    camera = new THREE.PerspectiveCamera(36, 1.6, 0.1, 80);
    camTarget = new THREE.Vector3(0, 0, 0);

    scene.add(new THREE.HemisphereLight('#cfefff', '#2e7d5b', 0.72));
    var sun = new THREE.DirectionalLight('#fff2d8', 1.05);
    sun.position.set(7, 12, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -8; sun.shadow.camera.right = 8;
    sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8;
    sun.shadow.camera.near = 2; sun.shadow.camera.far = 32;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    var fill = new THREE.DirectionalLight('#bfe6ff', 0.32);
    fill.position.set(-8, 6, -6); scene.add(fill);

    waterTex = seaTexture();
    var sea = new THREE.Mesh(new THREE.CircleGeometry(30, 48),
      new THREE.MeshPhongMaterial({ map: waterTex, shininess: 90, specular: '#9fe8ff' }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -0.46;
    sea.receiveShadow = true;
    scene.add(sea);

    bindPointer();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(container);
    window.addEventListener('resize', resize);
    resize();
    baseDist = fitDistance(); camDist = baseDist; applyCamera();
    ready = true;

    var clock = new THREE.Clock();
    (function animate() {
      requestAnimationFrame(animate);
      if (!container.offsetParent && container.clientHeight === 0) return;
      var t = clock.getElapsedTime();
      if (waterTex) { waterTex.offset.x = t * 0.006; waterTex.offset.y = t * 0.004; }
      if (foamGroup) {
        var s = 1 + Math.sin(t * 1.4) * 0.012;
        foamGroup.scale.set(s, 1, s);
      }
      pulseMeshes.forEach(function (m, i) {
        var ph = Math.sin(t * 3.4 + i * 0.35);
        if (m.userData.pulse === 'dot') m.position.y = TOP_Y + 0.16 + ph * 0.035;
        else if (m.userData.pulse === 'ring') { var rs = 1 + ph * 0.14; m.scale.set(rs, rs, 1); }
        else if (m.material) m.material.opacity = 0.62 + ph * 0.28;
      });
      if (robberGroup) robberGroup.position.y = TOP_Y + Math.abs(Math.sin(t * 2.2)) * 0.03;
      renderer.render(scene, camera);
    })();
    return true;
  }
  function update(data) {
    if (!ready || !data || !data.tiles || !data.tiles.length) return;
    lastData = data;
    vertexPos = {}; edgeEnds = {}; tilePos = {};
    (data.vertices || []).forEach(function (v) { vertexPos[v.id] = v; });
    (data.edges || []).forEach(function (e) {
      var a = vertexPos[e.vertexIds[0]], b = vertexPos[e.vertexIds[1]];
      if (a && b) edgeEnds[e.id] = [a, b];
    });
    (data.tiles || []).forEach(function (t) { tilePos[t.id] = t; });
    var sig = data.tiles.map(function (t) { return t.id + ':' + t.resource + ':' + t.number; }).join('|')
      + '#' + (data.ports || []).map(function (p) { return p.edgeId + ':' + p.ratio + ':' + p.resource; }).join('|');
    if (sig !== boardSig) { boardSig = sig; buildStatic(data); dynamicSig = ''; }
    var dsig = JSON.stringify([
      data.buildings, data.roads, data.robberTileId, data.legalVertices,
      data.legalEdges, data.producing, data.robberTargets, data.ghostType, data.myColor, data.colors,
    ]);
    if (dsig !== dynamicSig) { dynamicSig = dsig; buildDynamic(data); }
    resize();
  }

  window.Board3D = {
    init: init,
    update: update,
    get ready() { return ready; },
    get failed() { return failed; },
    zoomIn: function () { camDist /= 1.28; clampCamera(); applyCamera(); },
    zoomOut: function () { camDist *= 1.28; clampCamera(); applyCamera(); },
    _debug: function () { return { hits: hitMeshes.length, camDist: camDist, pickAt: pickAt }; },
    resetView: function () {
      camTarget.set(0, 0, 0); baseDist = fitDistance(); camDist = baseDist; applyCamera();
    },
  };
})();
