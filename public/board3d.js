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
    wood:   { top: '#3b8a4e', side: '#2c6b3c', accent: '#2b7040' },
    clay:   { top: '#bd6a42', side: '#94502f', accent: '#a95f3a' },
    grain:  { top: '#d6ab45', side: '#ad8432', accent: '#c49a3c' },
    wool:   { top: '#7cae58', side: '#5f8c42', accent: '#6f9d4e' },
    ore:    { top: '#828f9b', side: '#626f7a', accent: '#75828e' },
    desert: { top: '#e6cb8a', side: '#c9a85e', accent: '#dec07e' },
  };
  var PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

  function mat(color, opts) {
    var o = { color: color, roughness: 0.85, metalness: 0.0 };
    if (opts) for (var k in opts) o[k] = opts[k];
    return new THREE.MeshStandardMaterial(o);
  }
  function shadowed(mesh) { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }
  // A tulajdonos-színjelölések nem kapnak jelenetfényt: különben a narancs
  // sárgává, a lila magentává, a piros rózsaszínné mosódna teljes nézetben.
  function colorMatBasic(color, ghost, side) {
    var c = new THREE.Color(color);
    if (c.convertSRGBToLinear) c.convertSRGBToLinear();
    var o = { color: c };
    if (side) o.side = side;
    if (ghost) { o.transparent = true; o.opacity = 0.8; }
    return new THREE.MeshBasicMaterial(o);
  }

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
      group.add(instanced(new THREE.ConeGeometry(0.2, 0.62, 8), mat('#2c7440', { flatShading: true }), lower));
      group.add(instanced(new THREE.ConeGeometry(0.2, 0.62, 8), mat('#3b8a50', { flatShading: true }), upper));
    } else if (tile.resource === 'grain') {
      pts = scatterInHex(rnd, 64, 0.72, 0.44, 0.13);
      var stalks = [], heads = [];
      pts.forEach(function (p) {
        var h = 0.23 + rnd() * 0.1, lean = (rnd() - 0.5) * 0.22;
        stalks.push({ x: cx + p[0], y: TOP_Y + h / 2, z: cz + p[1], sy: h / 0.4, rz: lean });
        heads.push({ x: cx + p[0] - lean * h * 0.8, y: TOP_Y + h + 0.05, z: cz + p[1], sy: 0.9 + rnd() * 0.5, rz: lean });
      });
      group.add(instanced(new THREE.CylinderGeometry(0.012, 0.017, 0.4, 5), mat('#aa7d24'), stalks, false));
      group.add(instanced(new THREE.ConeGeometry(0.055, 0.18, 6), mat('#d3a83a', { flatShading: true }), heads, false));
    } else if (tile.resource === 'wool') {
      pts = scatterInHex(rnd, 26, 0.72, 0.44, 0.2);
      group.add(instanced(new THREE.ConeGeometry(0.05, 0.14, 6), mat('#699c4d', { flatShading: true }),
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
    return '#' + c.getHexString(THREE.SRGBColorSpace);
  }
  // A játékelemek színe szándékosan túl van telítve a terephez képest:
  // a régi, tárolt játékosszínek is azonnal elkülönülnek minden mezőtől.
  function vividColor(color) {
    var c = new THREE.Color(color || '#999999');
    var hsl = {};
    c.getHSL(hsl, THREE.SRGBColorSpace);
    c.setHSL(hsl.h, Math.max(0.96, hsl.s), Math.min(0.42, Math.max(0.37, hsl.l)), THREE.SRGBColorSpace);
    return '#' + c.getHexString(THREE.SRGBColorSpace);
  }
  function mixColor(color, other, amount) {
    var c = new THREE.Color(color);
    c.lerp(new THREE.Color(other), amount);
    return '#' + c.getHexString(THREE.SRGBColorSpace);
  }

  /* ---------- épületek (Age of Empires-stílus) ---------- */
  var buildingTexCache = {};
  function stoneTexture() {
    if (buildingTexCache.stone) return buildingTexCache.stone;
    var cv = makeCanvas(256), c = cv[0], g = cv[1];
    g.fillStyle = '#a79d8d'; g.fillRect(0, 0, 256, 256);
    var rnd = seededRandom('stonewall');
    var rowH = 36;
    for (var row = 0; row * rowH < 256; row++) {
      var off = (row % 2) * 42;
      for (var x = -1; x < 4; x++) {
        var bx = x * 84 + off, by = row * rowH;
        var tone = 145 + Math.floor(rnd() * 36);
        g.fillStyle = 'rgb(' + tone + ',' + (tone - 6) + ',' + (tone - 18) + ')';
        g.fillRect(bx + 3, by + 3, 78, rowH - 6);
        g.fillStyle = 'rgba(255,255,255,.14)';
        g.fillRect(bx + 3, by + 3, 78, 5);
        g.fillStyle = 'rgba(0,0,0,.16)';
        g.fillRect(bx + 3, by + rowH - 9, 78, 6);
      }
    }
    for (var i = 0; i < 500; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.12)';
      g.fillRect(rnd() * 256, rnd() * 256, 2.5, 2.5);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    buildingTexCache.stone = tex;
    return tex;
  }
  function plasterTexture() {
    if (buildingTexCache.plaster) return buildingTexCache.plaster;
    var cv = makeCanvas(256), c = cv[0], g = cv[1];
    g.fillStyle = '#fff1d2'; g.fillRect(0, 0, 256, 256);
    var rnd = seededRandom('plaster');
    for (var i = 0; i < 46; i++) {
      g.fillStyle = i % 2 ? 'rgba(205,170,115,.20)' : 'rgba(255,250,235,.28)';
      g.beginPath();
      g.ellipse(rnd() * 256, rnd() * 256, 18 + rnd() * 42, 8 + rnd() * 18, rnd() * 3, 0, 7);
      g.fill();
    }
    for (var j = 0; j < 700; j++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(160,120,70,.12)' : 'rgba(255,255,255,.14)';
      g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    buildingTexCache.plaster = tex;
    return tex;
  }
  function roofTexture(color) {
    var key = 'roof:' + color;
    if (buildingTexCache[key]) return buildingTexCache[key];
    var cv = makeCanvas(256), c = cv[0], g = cv[1];
    g.fillStyle = vividColor(color); g.fillRect(0, 0, 256, 256);
    var rnd = seededRandom(key);
    var rowH = 32;
    for (var row = 0; row * rowH < 256 + rowH; row++) {
      var off = (row % 2) * 21;
      for (var x = -1; x < 8; x++) {
        var bx = x * 42 + off, by = row * rowH;
        g.fillStyle = 'rgba(255,255,255,' + (0.04 + rnd() * 0.09) + ')';
        g.beginPath(); g.arc(bx + 21, by + rowH, 20, Math.PI, 0); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.30)'; g.lineWidth = 3;
        g.beginPath(); g.arc(bx + 21, by + rowH, 20, Math.PI, 0); g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,.22)';
      g.fillRect(0, row * rowH + rowH - 3, 256, 3);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1.4);
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    buildingTexCache[key] = tex;
    return tex;
  }
  function texMat(tex, ghost, opts) {
    var o = { map: tex, roughness: 0.9, side: THREE.DoubleSide };
    if (ghost) { o.transparent = true; o.opacity = 0.8; }
    if (opts) for (var k in opts) o[k] = opts[k];
    var m = new THREE.MeshStandardMaterial(o);
    m.userData.keepMap = true; // cache-elt textúra, ne dobja el a dispose
    return m;
  }
  function addBox(g, w, h, d, material, x, y, z, rx, ry, rz) {
    var m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material));
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    g.add(m);
    return m;
  }
  function addCyl(g, rTop, rBot, h, seg, material, x, y, z, rx, rz) {
    var m = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), material));
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (rz) m.rotation.z = rz;
    g.add(m);
    return m;
  }
  function addWindow(g, x, y, z, ry, frameMat, glowMat, w, h) {
    var win = new THREE.Group();
    addBox(win, w + 0.035, h + 0.035, 0.025, frameMat, 0, 0, 0);
    var glow = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), glowMat);
    glow.position.z = 0.004; win.add(glow);
    addBox(win, 0.018, h, 0.034, frameMat, 0, 0, 0.006);
    addBox(win, w, 0.018, 0.034, frameMat, 0, 0, 0.006);
    win.position.set(x, y, z);
    win.rotation.y = ry || 0;
    g.add(win);
  }
  function addGableRoof(g, width, depth, wallTop, rise, roofMat, gableMat, trimMat) {
    var halfD = depth / 2;
    var slopeLen = Math.hypot(halfD, rise) + 0.11;
    var ang = Math.atan2(rise, halfD);
    var outlineMat = mat('#ffffff', { roughness: 0.38 });
    // két tetősík (elöl-hátul), gerinc x irányban
    [1, -1].forEach(function (side) {
      // Fehér körvonal-lap a színes tető alatt: teljes táblanézetben is
      // elválasztja a tető sziluettjét erdőtől, gabonától és agyagtól.
      addBox(g, width + 0.2, 0.028, slopeLen + 0.055, outlineMat,
        0, wallTop + rise / 2 - 0.018, side * (halfD / 2 + 0.018), side * ang, 0, 0);
      var slab = addBox(g, width + 0.14, 0.055, slopeLen, roofMat,
        0, wallTop + rise / 2 + 0.018, side * halfD / 2, side * ang, 0, 0);
      slab.castShadow = true;
      // cserépsorok kiemelése vékony lécekkel
      for (var i = 1; i <= 3; i++) {
        var t = i / 4;
        addBox(g, width + 0.14, 0.016, 0.03, trimMat,
          0, wallTop + rise * (1 - t) + 0.038, side * (halfD * t + 0.012), side * ang, 0, 0);
      }
      // ereszdeszka
      addBox(g, width + 0.2, 0.045, 0.055, outlineMat, 0, wallTop - 0.012, side * (halfD + 0.065));
    });
    // oromfalak háromszögei
    var shape = new THREE.Shape();
    shape.moveTo(-halfD, 0); shape.lineTo(halfD, 0); shape.lineTo(0, rise); shape.closePath();
    [1, -1].forEach(function (side) {
      var tri = new THREE.Mesh(new THREE.ShapeGeometry(shape),
        gableMat.clone ? gableMat : gableMat);
      tri.material = gableMat;
      tri.rotation.y = side * Math.PI / 2;
      tri.position.set(side * width / 2, wallTop, 0);
      tri.castShadow = true; tri.receiveShadow = true;
      g.add(tri);
    });
    // gerincgerenda
    addBox(g, width + 0.2, 0.055, 0.075, outlineMat, 0, wallTop + rise + 0.025, 0);
  }
  function buildHouse(color, isCity, ghost) {
    color = vividColor(color);
    var g = new THREE.Group();
    function M(c, opts) {
      var o = opts || {};
      if (ghost) { o.transparent = true; o.opacity = o.opacity != null ? o.opacity : 0.8; }
      return mat(c, o);
    }
    var stoneMat = texMat(stoneTexture(), ghost);
    var plasterMat = texMat(plasterTexture(), ghost);
    var roofMat = texMat(roofTexture(color), ghost,
      { emissive: color, emissiveIntensity: ghost ? 0.3 : 0.1, roughness: 0.58 });
    var timberMat = M('#5d3d22', { roughness: 0.9 });
    var darkWoodMat = M('#4a2f1a', { roughness: 0.9 });
    var glowMat = M('#ffd34d', { emissive: '#e09a10', emissiveIntensity: 0.85, roughness: 0.4 });
    var colorMat = colorMatBasic(color, ghost);

    if (!ghost) {
      // Erős, rétegelt alap: sötét külső körvonal, vastag fehér gyűrű,
      // belül nagy telített játékosszínű korong. Ez adja az első ránézésre
      // is egyértelmű tulajdonosjelölést, az AoE-részletek fölötte maradnak.
      var discR = isCity ? 0.59 : 0.53;
      var shadowDisc = new THREE.Mesh(new THREE.CylinderGeometry(discR + 0.035, discR + 0.045, 0.035, 36),
        mat('#17202b', { roughness: 0.8 }));
      shadowDisc.position.set(0.035, 0.012, 0.045); shadowDisc.receiveShadow = true; g.add(shadowDisc);
      var whiteDisc = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR, 0.045, 36),
        mat('#ffffff', { roughness: 0.38 }));
      whiteDisc.position.y = 0.026; whiteDisc.receiveShadow = true; g.add(whiteDisc);
      var colorDisc = new THREE.Mesh(new THREE.CylinderGeometry(discR - 0.075, discR - 0.075, 0.06, 36),
        colorMatBasic(color, false));
      colorDisc.position.y = 0.036; colorDisc.receiveShadow = true; g.add(colorDisc);
    }

    if (!isCity) {
      /* ----- falusi ház: kőtalapzat, gerendavázas fal, nyeregtető ----- */
      addBox(g, 0.5, 0.13, 0.44, stoneMat, 0, 0.085, 0);            // kőtalapzat
      addBox(g, 0.46, 0.3, 0.4, plasterMat, 0, 0.3, 0);             // fal
      // gerendaváz: sarkok + vízszintes gerendák elöl/hátul/oldalt
      [[-0.215, -0.185], [0.215, -0.185], [-0.215, 0.185], [0.215, 0.185]].forEach(function (p) {
        addBox(g, 0.045, 0.31, 0.045, timberMat, p[0], 0.3, p[1]);
      });
      [0.155, 0.445].forEach(function (y) {
        addBox(g, 0.47, 0.04, 0.03, timberMat, 0, y, 0.2);
        addBox(g, 0.47, 0.04, 0.03, timberMat, 0, y, -0.2);
        addBox(g, 0.03, 0.04, 0.41, timberMat, 0.23, y, 0);
        addBox(g, 0.03, 0.04, 0.41, timberMat, -0.23, y, 0);
      });
      addBox(g, 0.04, 0.3, 0.03, timberMat, 0.02, 0.3, 0.2);        // közbenső oszlop
      addBox(g, 0.035, 0.24, 0.028, timberMat, -0.17, 0.3, 0.2, 0, 0, 0.5);  // ferde támasz
      addBox(g, 0.035, 0.24, 0.028, timberMat, 0.19, 0.3, 0.2, 0, 0, -0.5);
      // nyeregtető játékosszínű cseréppel
      addGableRoof(g, 0.46, 0.44, 0.45, 0.25, roofMat, plasterMat, timberMat);
      // kémény kőből, sapkával
      addBox(g, 0.09, 0.26, 0.09, stoneMat, 0.14, 0.66, -0.05);
      addBox(g, 0.13, 0.035, 0.13, stoneMat, 0.14, 0.8, -0.05);
      // ajtó: deszkás, íves tetejű, kilinccsel és lépcsővel
      addBox(g, 0.13, 0.24, 0.03, darkWoodMat, -0.11, 0.24, 0.205);
      addCyl(g, 0.065, 0.065, 0.03, 12, darkWoodMat, -0.11, 0.36, 0.205, Math.PI / 2);
      addBox(g, 0.15, 0.03, 0.035, timberMat, -0.11, 0.3, 0.21);
      var knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), M('#c9a227', { metalness: 0.6, roughness: 0.35 }));
      knob.position.set(-0.065, 0.24, 0.23); g.add(knob);
      addBox(g, 0.18, 0.04, 0.1, stoneMat, -0.11, 0.06, 0.26);
      // világító ablakok kerettel
      addWindow(g, 0.13, 0.31, 0.205, 0, timberMat, glowMat, 0.1, 0.12);
      addWindow(g, 0.235, 0.31, 0, Math.PI / 2, timberMat, glowMat, 0.1, 0.12);
      addWindow(g, -0.235, 0.31, -0.05, -Math.PI / 2, timberMat, glowMat, 0.09, 0.11);
      // Nagy játékosszínű homlokzati zászló fehér emblémával és tetőlobogó:
      // a tető mellett ez a második, távolról is olvasható színfolt.
      addBox(g, 0.19, 0.25, 0.022, colorMat, 0.02, 0.31, 0.218);
      var houseEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.024, 18),
        M('#ffffff', { roughness: 0.35 }));
      houseEmblem.rotation.x = Math.PI / 2;
      houseEmblem.position.set(0.02, 0.35, 0.238); g.add(houseEmblem);
      addBox(g, 0.19, 0.04, 0.024, M('#ffffff', { roughness: 0.35 }), 0.02, 0.215, 0.24);
      addCyl(g, 0.013, 0.013, 0.3, 6, timberMat, -0.12, 0.82, 0);
      var houseFlagShape = new THREE.Shape();
      houseFlagShape.moveTo(0, 0); houseFlagShape.lineTo(0.23, -0.055); houseFlagShape.lineTo(0, -0.125); houseFlagShape.closePath();
      var houseFlag = new THREE.Mesh(new THREE.ShapeGeometry(houseFlagShape),
        colorMatBasic(color, ghost, THREE.DoubleSide));
      houseFlag.position.set(-0.105, 0.965, 0);
      houseFlag.castShadow = true;
      g.add(houseFlag);
      if (!ghost) {
        // hordó, láda, farakás, kerítés – falusi részletek
        var barrel = addCyl(g, 0.055, 0.055, 0.13, 10, M('#7a5230'), -0.29, 0.105, 0.2);
        barrel.scale.x = barrel.scale.z = 1.12;
        addCyl(g, 0.064, 0.064, 0.02, 10, M('#3f3a36'), -0.29, 0.13, 0.2);
        addCyl(g, 0.064, 0.064, 0.02, 10, M('#3f3a36'), -0.29, 0.07, 0.2);
        addBox(g, 0.11, 0.11, 0.11, M('#96683a'), 0.29, 0.095, 0.18, 0, 0.4, 0);
        addBox(g, 0.115, 0.03, 0.115, timberMat, 0.29, 0.13, 0.18, 0, 0.4, 0);
        [[0.3, 0.05, -0.12], [0.3, 0.05, -0.02], [0.3, 0.13, -0.07]].forEach(function (p) {
          addCyl(g, 0.04, 0.04, 0.2, 8, M('#8a5a2c'), p[0], p[1], p[2], 0, Math.PI / 2);
        });
        [0.08, 0.19, 0.3].forEach(function (x) {
          addBox(g, 0.03, 0.16, 0.03, timberMat, x, 0.12, 0.33);
        });
        addBox(g, 0.3, 0.03, 0.025, M('#7a5230'), 0.19, 0.16, 0.33);
        addBox(g, 0.3, 0.03, 0.025, M('#7a5230'), 0.19, 0.09, 0.33);
      }
    } else {
      /* ----- város: kőfalas erőd tornyokkal, kapuval, zászlóval ----- */
      addBox(g, 0.56, 0.14, 0.5, stoneMat, 0, 0.09, 0);             // alap
      addBox(g, 0.5, 0.44, 0.44, stoneMat, 0, 0.38, -0.02);         // öregtorony (keep)
      // saroktornyok játékosszínű kúptetővel
      [[-0.27, 0.18], [0.27, 0.18]].forEach(function (p) {
        addCyl(g, 0.105, 0.12, 0.66, 12, stoneMat, p[0], 0.37, p[1]);
        addCyl(g, 0.13, 0.13, 0.05, 12, stoneMat, p[0], 0.72, p[1]);
        var coneOutline = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.31, 12),
          mat('#ffffff', { roughness: 0.38 })));
        coneOutline.position.set(p[0], 0.865, p[1]); g.add(coneOutline);
        var cone = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.165, 0.3, 12), roofMat));
        cone.position.set(p[0], 0.895, p[1]); g.add(cone);
        var finial = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6),
          M('#ffd34d', { emissive: '#b8860b', emissiveIntensity: 0.4, metalness: 0.5, roughness: 0.35 }));
        finial.position.set(p[0], 1.06, p[1]); g.add(finial);
        addWindow(g, p[0], 0.52, p[1] + 0.11, 0, timberMat, glowMat, 0.045, 0.09);
      });
      // oldalfalak lőrésekkel és pártázattal
      [-1, 1].forEach(function (side) {
        addBox(g, 0.16, 0.3, 0.4, stoneMat, side * 0.32, 0.29, -0.06);
        for (var i = 0; i < 3; i++) {
          addBox(g, 0.15, 0.07, 0.08, stoneMat, side * 0.32, 0.475, -0.2 + i * 0.14);
        }
      });
      // keep teteje: pártázat + nyeregtető
      for (var j = -2; j <= 2; j++) {
        addBox(g, 0.08, 0.08, 0.06, stoneMat, j * 0.11, 0.64, 0.2);
      }
      addGableRoof(g, 0.42, 0.38, 0.6, 0.2, roofMat, stoneMat, timberMat);
      // kapu: sötét nyílás, ív, rács, kőlépcső
      addBox(g, 0.19, 0.3, 0.04, M('#241a12'), 0, 0.23, 0.205);
      addCyl(g, 0.095, 0.095, 0.04, 14, M('#241a12'), 0, 0.38, 0.205, Math.PI / 2);
      addBox(g, 0.25, 0.05, 0.05, stoneMat, 0, 0.42, 0.21);
      [-0.06, -0.02, 0.02, 0.06].forEach(function (x) {
        addBox(g, 0.014, 0.3, 0.02, M('#9aa3ad', { metalness: 0.55, roughness: 0.4 }), x, 0.24, 0.23);
      });
      addBox(g, 0.17, 0.016, 0.02, M('#9aa3ad', { metalness: 0.55, roughness: 0.4 }), 0, 0.3, 0.23);
      addBox(g, 0.26, 0.045, 0.12, stoneMat, 0, 0.06, 0.28);
      // lőrésablakok + játékosszínű zászló a kapu fölött
      addWindow(g, -0.15, 0.5, 0.205, 0, timberMat, glowMat, 0.05, 0.1);
      addWindow(g, 0.15, 0.5, 0.205, 0, timberMat, glowMat, 0.05, 0.1);
      addBox(g, 0.17, 0.27, 0.018, colorMat, 0, 0.62, 0.225);
      var emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 16),
        M('#ffffff', { roughness: 0.4 }));
      emblem.rotation.x = Math.PI / 2;
      emblem.position.set(0, 0.66, 0.24); g.add(emblem);
      addBox(g, 0.17, 0.035, 0.02, M('#ffffff', { roughness: 0.4 }), 0, 0.5, 0.235);
      // zászlórúd a tetőn, nagy játékosszínű lobogóval
      addCyl(g, 0.014, 0.014, 0.34, 6, timberMat, 0, 0.95, -0.02);
      var flagShape = new THREE.Shape();
      flagShape.moveTo(0, 0); flagShape.lineTo(0.24, -0.055); flagShape.lineTo(0, -0.13); flagShape.closePath();
      var flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape),
        colorMatBasic(color, ghost, THREE.DoubleSide));
      flag.position.set(0.015, 1.11, -0.02);
      flag.castShadow = true;
      g.add(flag);
      if (!ghost) {
        // hordók és láda a kapu mellett
        addCyl(g, 0.055, 0.055, 0.13, 10, M('#7a5230'), -0.34, 0.105, 0.26);
        addCyl(g, 0.064, 0.064, 0.02, 10, M('#3f3a36'), -0.34, 0.13, 0.26);
        addBox(g, 0.11, 0.11, 0.11, M('#96683a'), 0.35, 0.095, 0.25, 0, -0.3, 0);
      }
    }
    return g;
  }
  function buildRoad(a, b, color) {
    color = vividColor(color);
    var g = new THREE.Group();
    var dx = b.x - a.x, dz = b.y - a.y;
    var len = Math.hypot(dx, dz);
    var angle = Math.atan2(dz, dx);
    var inner = new THREE.Group();
    inner.position.set((a.x + b.x) / 2, TOP_Y, (a.y + b.y) / 2);
    inner.rotation.y = -angle;
    g.add(inner);
    var roadLen = len - 0.04;

    // Az út olvashatósága rétegekből áll össze, mint egy társasjáték-bábué:
    // sötét árnyékalap -> vastag fehér szegély -> telített játékosszínű
    // kövezet. Így nem a vékony oldalsáv, hanem maga az úttest hordozza a
    // tulajdonos színét, erdőn/gabonán/agyagon is követhető hálózatként.
    addBox(inner, roadLen + 0.05, 0.045, 0.58, mat('#17202b', { roughness: 0.9 }), 0.025, 0.018, 0.035);
    addBox(inner, roadLen + 0.03, 0.065, 0.52, mat('#ffffff', { roughness: 0.42 }), 0, 0.038, 0);
    addBox(inner, roadLen, 0.085, 0.43, colorMatBasic(color, false), 0, 0.058, 0);

    // Macskakövek a játékos színére festve, világosabb/sötétebb árnyalatokkal.
    // A kövezet textúrája megmarad, de a színfolt már nem szürke-barna.
    var cobbles = [], rnd = seededRandom('cobble:' + a.x + ',' + a.y + ':' + b.x + ',' + b.y);
    [-0.145, -0.05, 0.05, 0.145].forEach(function (z, row) {
      for (var x = -roadLen / 2 + 0.055 + (row % 2) * 0.045; x < roadLen / 2 - 0.025; x += 0.095) {
        cobbles.push({
          x: x + (rnd() - 0.5) * 0.016, y: 0.108, z: z + (rnd() - 0.5) * 0.014,
          sx: 0.034 + rnd() * 0.009, sy: 0.018, sz: 0.032 + rnd() * 0.008, ry: rnd() * 3,
        });
      }
    });
    var cobbleMesh = instanced(new THREE.SphereGeometry(1, 9, 7),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }), cobbles, false);
    cobbles.forEach(function (t, i) {
      var shade = rnd();
      var c = shade < 0.38
        ? new THREE.Color(mixColor(color, '#ffffff', 0.05 + rnd() * 0.13))
        : new THREE.Color(mixColor(color, '#111827', 0.05 + rnd() * 0.24));
      if (c.convertSRGBToLinear) c.convertSRGBToLinear();
      cobbleMesh.setColorAt(i, c);
    });
    if (cobbleMesh.instanceColor) cobbleMesh.instanceColor.needsUpdate = true;
    inner.add(cobbleMesh);

    // Világos középvonal-kövek: irányt adnak, de nem veszik el a szín dominanciáját.
    var centerStones = [];
    for (var cx = -roadLen / 2 + 0.08; cx < roadLen / 2 - 0.03; cx += 0.16) {
      centerStones.push({ x: cx, y: 0.118, z: 0, sx: 0.04, sy: 0.015, sz: 0.024, ry: rnd() * 0.5 });
    }
    inner.add(instanced(new THREE.SphereGeometry(1, 9, 7),
      colorMatBasic('#fff3cf', false), centerStones, false));

    // Szegélykövek a fehér peremen, sötét kontraszttal.
    var edges = [];
    [-0.235, 0.235].forEach(function (z) {
      for (var x = -roadLen / 2 + 0.045; x < roadLen / 2; x += 0.125) {
        edges.push({ x: x, y: 0.082, z: z, s: 0.72 + rnd() * 0.42, ry: rnd() * 3 });
      }
    });
    inner.add(instanced(new THREE.DodecahedronGeometry(0.042),
      mat('#334155', { roughness: 0.9, flatShading: true }), edges, false));

    // Végpont-korongok összekötik a szakaszokat csomópontokká, ház alatt is
    // látszik a hálózat folytonossága.
    [-roadLen / 2, roadLen / 2].forEach(function (x) {
      var endWhite = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.075, 24),
        mat('#ffffff', { roughness: 0.42 }));
      endWhite.position.set(x, 0.045, 0); endWhite.receiveShadow = true; inner.add(endWhite);
      var endColor = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.095, 24),
        colorMatBasic(color, false));
      endColor.position.set(x, 0.06, 0); endColor.castShadow = true; endColor.receiveShadow = true; inner.add(endColor);
    });

    // Nagyobb játékosszínű zászlócskák váltott oldalon.
    [[-0.25, 0.3], [0.25, -0.3]].forEach(function (p) {
      addCyl(inner, 0.013, 0.015, 0.28, 6, mat('#3f2a18'), p[0], 0.17, p[1]);
      var shape = new THREE.Shape();
      shape.moveTo(0, 0); shape.lineTo(0.17, -0.045); shape.lineTo(0, -0.105); shape.closePath();
      var flag = new THREE.Mesh(new THREE.ShapeGeometry(shape),
        colorMatBasic(color, false, THREE.DoubleSide));
      flag.position.set(p[0] + 0.014, 0.31, p[1]);
      flag.castShadow = true;
      inner.add(flag);
    });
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
