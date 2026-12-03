"use strict";

const byId = (id) => document.getElementById(id);
const canvas = byId("field");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;
const face = new Image();
face.src = "assets/rosto.png";
const ground = 196;
const width = canvas.width;
const stageCards = [...document.querySelectorAll(".stages [data-stage]")];
const playButton = byId("action");
const overlay = byId("overlay");
const pauseButton = byId("pause");
const soundButton = byId("sound");
const progress = byId("progress");
const keys = new Map();
const pointers = new Map();
const pointsText = (n) => String(n).padStart(5, "0");
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const warningDistance = 272;
const warningDuration = 1.03;
const crossingDuration = 1.42;
const mascotHitX = 655;
const throwRange = 270;
const throwDuration = 1.05;
const bonusDuration = 45;

const stages = [
  {
    name: "Estrada de chão",
    briefing: "Segure → para acelerar o Focus preto e Espaço para frear. Deixe os sete tatus atravessarem e chegue à faixa final.",
    objective: "Deixe os sete tatus passarem.",
    length: 5360,
    crossings: [520, 1160, 1840, 2625, 3240, 3975, 4780],
    obstacles: [],
    palette: ["#2b2235", "#543044", "#a35349", "#e08a56", "#f6b969", "#ffdb91", "#5d3d4b", "#393044", "#3d574d", "#66825b", "#6e534c"]
  },
  {
    name: "O pasto das tocas",
    briefing: "Persiga o tatu pelo pasto. Quando ele sumir, aproxime-se da toca que levantou poeira e aperte X para procurar.",
    objective: "Siga o tatu e procure a toca marcada pela poeira.",
    length: 5280,
    burrows: [730, 1660, 2590, 3660, 5020],
    decoys: [1110, 2070, 3070, 4300],
    obstacles: [[315, "log"], [507, "rock"], [942, "crate"], [1302, "log"], [1880, "rock"], [2280, "log"],
      [2790, "crate"], [3280, "rock"], [3450, "log"], [3970, "log"], [4580, "rock"], [4830, "crate"]],
    palette: ["#25253c", "#39354c", "#635060", "#bc7960", "#e8a565", "#ffcf88", "#494455", "#35384e", "#385c51", "#729368", "#50463a"]
  },
  {
    name: "Confusão no circo",
    briefing: "Serginho voltou para o Focus. Segure → para seguir pela estrada. Depois que a viatura aparecer, corra a pé e aperte X quando o jogo indicar.",
    objective: "Acelere o Focus e siga pela estrada.",
    length: 4190,
    obstacles: [[920, "log"], [1250, "crate"], [1540, "rock"], [1900, "log"],
      [2230, "rock"], [2440, "crate"], [2810, "log"], [3170, "rock"], [3410, "log"], [3780, "crate"]],
    palette: ["#151927", "#252632", "#39354a", "#655067", "#986b75", "#ffc991", "#43394f", "#302b42", "#30474b", "#577371", "#514456"]
  },
  {
    name: "A vingança dos tatus",
    briefing: "O circo montou uma pista para o Focus! Acelere e acerte o máximo de tatus em 45 segundos. Eles levantam e voltam correndo para o picadeiro.",
    objective: "Acerte os tatus em sequência para fazer combos.",
    palette: ["#26203f", "#4a2c5a", "#65406e", "#ae5e72", "#e8876e", "#ffe08f", "#583854", "#3e3152", "#47666a", "#8f996f", "#72515b"]
  }
];

let mode = "intro";
let phase = 0;
let player;
let armadilloX;
let camera;
let lives = 3;
let score = 0;
let phaseScore = 0;
let best = 0;
let muted = false;
let audio;
let mixer;
let engine;
let noiseBuffer;
let skidding = false;
let musicBeat = 0;
let nextBeat = 0;
let notice = "";
let noticeTime = 0;
let clock = 0;
let actionHandler;
let accent = 0;
let crossings;
let savedTatus;
let crashTime;
let impact;
let dialogueTime;
let irritation;
let burrowIndex;
let hiddenInBurrow;
let celebrationTime;
let patrolX;
let chaseDelay;
let finaleTime;
let thirdBeat;
let pickupTime;
let throwStart;
let throwTarget;
let bonus;
let bonusBest = 0;
let unlocked = 0;
try {
  best = Math.max(0, Number(localStorage.getItem("pega-tatu-recorde")) || 0);
  muted = localStorage.getItem("pega-tatu-mudo") === "true";
  bonusBest = Math.max(0, Number(localStorage.getItem("pega-tatu-recorde-bonus")) || 0);
  const lastStage = localStorage.getItem("pega-tatu-fase-liberada");
  unlocked = lastStage === null && best >= 2900 ? 3 : clamp(parseInt(lastStage, 10) || 0, 0, 3);
} catch {}
byId("best").textContent = pointsText(best);
byId("bonusBest").textContent = String(bonusBest);

function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function poly(color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function terrain(palette, offset, scene, title = false) {
  const [sky, dusk, cloud, horizon, glow, sun, far, near, grass, edge, dirt] = palette;
  const gradient = ctx.createLinearGradient(0, 0, 0, 152);
  [sky, dusk, cloud, horizon, glow].forEach((color, i) => gradient.addColorStop(i / 4, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, ground);
  for (let i = 0; i < 43; i++) {
    const x = (i * 101 + 9) % 480;
    const y = (i * 37 + 11) % 99;
    rect(x, y, i % 7 ? 1 : 2, 1, i % 3 ? "#f4bd9a85" : "#ffd995");
  }

  const sunX = title ? 385 : 355;
  const sunY = title ? 83 : 75;
  const radius = title ? 50 : 32;
  for (let y = -radius; y <= radius; y += 2) {
    const half = Math.floor(Math.sqrt(radius * radius - y * y));
    if (y < 7 || y % 6 !== 2) rect(sunX - half, sunY + y, half * 2, 2, y < -10 ? sun : glow);
  }
  for (let i = 0; i < 9; i++) {
    const x = (i * 63 + 19 - offset * .04) % 540;
    const y = 73 + (i * 23) % 60;
    rect(x, y, 28 + (i % 4) * 13, 2, "#50324766");
    rect(x + 10, y - 2, 21, 2, "#ffad7050");
  }

  for (let row = 0; row < 2; row++) {
    const shift = (offset * (.11 + row * .09)) % 192;
    for (let tile = -1; tile < 4; tile++) {
      const x = tile * 192 - shift + row * 48;
      const y = 132 + row * 16;
      poly(row ? near : far, [[x,y],[x+19,y-16],[x+44,y-16],[x+63,y-34],[x+90,y-34],[x+116,y-19],[x+131,y-19],[x+155,y-6],[x+173,y-9],[x+192,y],[x+192,206],[x,206]]);
    }
  }

  rect(0, 173, width, 29, grass);
  for (let i = 0; i < 16; i++) {
    const x = ((i * 37 - offset * .59) % 556 + 556) % 556 - 30;
    const y = 172 + (i * 9) % 13;
    if (i % 4 === 0) tree(x, y, scene === 2 ? "#252e39" : "#2b4343");
    rect(x, y + 5, 13, 2, edge);
    rect(x + 3, y + 2, 2, 4, edge);
  }
  if (scene !== 2) {
    rect(0, 177, width, 2, "#ae836b");
    rect(0, 181, width, 1, "#ae836b");
    for (let x = -(offset * .75) % 37; x < width; x += 37) {
      rect(x, 172, 2, 16, "#e0a377");
      rect(x + 2, 172, 2, 16, "#654b4f");
    }
  }

  rect(0, 188, width, 52, dirt);
  rect(0, 188, width, 2, "#ba8b67");
  rect(0, 202, width, 38, "#16152340");
  rect(0, 215, width, 25, "#15111d75");
  for (let i = 0; i < 38; i++) {
    const x = ((i * 47 - offset) % 523 + 523) % 523 - 15;
    rect(x, 192 + (i * 7) % 27, 2 + i % 8, 1, i % 3 ? "#f5bf8238" : "#211e2e82");
  }
  if (scene === 0) {
    for (let x = -offset % 64; x < width; x += 64) rect(x, 211, 26, 2, "#e5ae7188");
  }
}

function tree(x, y, color) {
  rect(x + 8, y - 19, 3, 19, color);
  rect(x + 1, y - 21, 23, 8, color);
  rect(x + 4, y - 27, 15, 6, color);
  rect(x + 8, y - 31, 7, 5, color);
}

function mouth(x, y, opening) {
  const height = Math.max(2, Math.round(opening * 5));
  poly("#a75d60", [[x-5,y],[x-2,y-1],[x+3,y-1],[x+6,y+1],[x+4,y+height],[x-3,y+height]]);
  rect(x-3, y, 7, height, "#351d29");
  rect(x-2, y, 5, 1, "#ffe0ba");
  if (height > 3) rect(x-1, y + height - 1, 4, 1, "#ac5965");
}

function tintedFace(x, y, w, h, redness) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (redness) ctx.filter = "sepia(.48) saturate(2.9) hue-rotate(-29deg)";
  ctx.drawImage(face, x, y, w, h);
  ctx.restore();
}

function actor(x, y, scale, direction, step, reaching, angry = false, carrying = false, jumping = false) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(direction * scale, scale);
  rect(-12, -1, 26, 3, "#1b192988");
  const swing = Math.round(step * 5);
  poly("#182c49", [[-9,-22],[-1,-22],[-1-swing,-5],[-7-swing,-5],[-9,-14]]);
  poly("#29466e", [[-1,-22],[8,-22],[8+swing,-6],[1+swing,-6],[0,-13]]);
  rect(-9-swing, -6, 8, 5, "#aeafb5");
  rect(1+swing, -6, 10, 5, "#ece1c5");
  rect(3+swing, -2, 9, 2, "#fff1d6");
  poly("#182843", [[-11,-43],[-6,-46],[6,-46],[12,-40],[10,-22],[-10,-22]]);
  rect(-13, -40, 5, 9, "#2c4868");
  rect(-14, -31, 5, 8, "#b97958");
  rect(8, -40, 5, 8, "#355377");
  if (carrying) {
    poly("#db996f", [[9,-40],[13,-42],[20,-59],[25,-58],[21,-43],[13,-34]]);
    rect(21, -61, 7, 5, "#edb887");
    poly("#bc805e", [[-13,-42],[-8,-43],[-6,-54],[-2,-53],[-5,-38],[-12,-35]]);
    tatu(15, -60, .48, 0);
  } else if (reaching) {
    rect(11, -33, 13, 5, "#df9d6b");
  } else {
    rect(10 + swing / 2, -32, 5, 10, "#df9d6b");
  }
  poly("#f7713d", [[-10,-43],[-6,-46],[7,-26],[8,-45],[12,-40],[10,-23],[-9,-23],[-10,-26],[3,-27]]);
  poly("#ffd0a1", [[-8,-42],[-6,-43],[3,-29],[1,-29]]);
  poly("#ffd0a1", [[9,-42],[10,-39],[9,-28],[7,-28]]);
  rect(-8, -25, 17, 1, "#ffd0a1");
  if (face.complete && face.naturalWidth) {
    const shake = angry ? Math.round(Math.sin(clock * 58) * 1.5) : 0;
    tintedFace(-13 + shake, -74, 26, 33, angry);
    if (angry) {
      poly("#572e2d", [[-9+shake,-64],[-2+shake,-62],[-2+shake,-60],[-9+shake,-62]]);
      poly("#572e2d", [[2+shake,-62],[8+shake,-64],[8+shake,-62],[2+shake,-60]]);
    }
    if (angry || jumping) {
      const opening = jumping ? 1 : .55 + Math.abs(Math.sin(clock * 19)) * .60;
      mouth(shake, -51, opening);
    }
  } else {
    rect(-9, -70, 19, 21, "#d69669");
    rect(-10, -72, 20, 6, "#5b4b46");
    rect(-9, -62, 19, 3, "#252238");
    rect(-7, -54, 15, 5, "#bbb0a3");
  }
  ctx.restore();
}

function wheel(x, y, rolling) {
  poly("#10131c", [[x-7,y-10],[x+7,y-10],[x+10,y-6],[x+10,y+6],[x+6,y+10],[x-6,y+10],[x-10,y+6],[x-10,y-6]]);
  rect(x-6, y-6, 12, 12, "#74717f");
  rect(x-4, y-4, 8, 8, "#b93140");
  rect(x-3, y-3, 6, 6, "#f2594b");
  rect(x+(rolling ? 0 : -2), y-2, 2, 4, "#f9a08a");
  rect(x-1, y-1, 2, 2, "#3f3341");
}

function car(x, y, scale, rolling, braking = false, surprise = 0) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);
  rect(-46, -3, 98, 5, "#171621aa");
  poly("#13151f", [[-47,-20],[-42,-39],[-34,-51],[-4,-55],[14,-50],[32,-33],[43,-29],[52,-23],[53,-10],[44,-6],[-44,-6],[-49,-10]]);
  poly("#292b3a", [[-44,-21],[-40,-38],[-33,-49],[-3,-53],[13,-48],[30,-31],[42,-27],[49,-22],[49,-17],[-43,-16]]);
  poly("#526776", [[-39,-32],[-31,-48],[-13,-50],[-14,-32]]);
  const windshield = [[-10,-50],[10,-49],[28,-30],[-12,-30]];
  poly("#809aaa", windshield);
  if (face.complete && face.naturalWidth) {
    ctx.save();
    ctx.beginPath();
    windshield.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    ctx.closePath();
    ctx.clip();
    const shake = surprise ? Math.round(Math.sin(clock * 63) * 2.3) : 0;
    const bounce = surprise ? Math.round(Math.sin(clock * 46) * 1.4) : 0;
    tintedFace(-8 + shake, -52 + bounce, 20, 24, Boolean(surprise));
    if (surprise) {
      poly("#76372d", [[-4+shake,-42+bounce],[1+shake,-40+bounce],[1+shake,-39+bounce],[-4+shake,-41+bounce]]);
      poly("#76372d", [[4+shake,-40+bounce],[9+shake,-42+bounce],[9+shake,-41+bounce],[4+shake,-39+bounce]]);
      mouth(2 + shake, -35 + bounce, surprise * (.65 + .35 * Math.abs(Math.sin(clock * 18))));
    }
    ctx.restore();
  }
  rect(12, -43, 3, 1, "#bbcdd2");
  poly("#151922", [[-38,-34],[-33,-34],[-29,-20],[-35,-21]]);
  rect(-10, -30, 1, 13, "#4f5363");
  rect(23, -29, 1, 10, "#4f5363");
  rect(-26, -28, 7, 2, "#77717e");
  rect(4, -28, 7, 2, "#77717e");
  rect(-44, -32, 4, 11, "#d74649");
  rect(-43, -29, 2, 4, braking ? "#fff2c6" : "#ff8a65");
  if (braking) rect(-47, -30, 4, 6, "#ff5547");
  poly("#ffe3ae", [[35,-26],[48,-24],[48,-21],[42,-21]]);
  rect(44, -17, 8, 3, "#080d16");
  rect(-44, -14, 91, 2, "#545466");
  wheel(-27, -9, rolling);
  wheel(33, -9, !rolling);
  ctx.restore();
}

function tatu(x, y, scale, step) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);
  rect(-31, -1, 66, 3, "#20182590");
  poly("#694640", [[-20,-17],[-31,-13],[-39,-9],[-52,-8],[-48,-5],[-36,-5],[-22,-10]]);
  rect(-47, -8, 11, 2, "#a96a4e");
  const leg = Math.round(step * 4);
  rect(-23 + leg, -13, 8, 12, "#4c3540");
  rect(-24 + leg, -3, 13, 3, "#e29663");
  rect(8 - leg, -13, 8, 12, "#4c3540");
  rect(8 - leg, -3, 13, 3, "#e29663");
  poly("#3b2939", [[-33,-13],[-31,-23],[-24,-33],[-15,-40],[4,-40],[16,-34],[24,-26],[27,-13],[21,-8],[-26,-8]]);
  poly("#a36150", [[-29,-15],[-27,-24],[-20,-33],[-11,-37],[4,-37],[15,-31],[21,-24],[24,-14],[17,-11],[-25,-11]]);
  poly("#df9968", [[-26,-24],[-19,-32],[-10,-36],[4,-36],[15,-30],[17,-26],[7,-30],[-9,-32],[-18,-28]]);
  poly("#bf795a", [[-28,-21],[-22,-22],[-17,-16],[6,-14],[22,-17],[24,-13],[17,-11],[-25,-11]]);
  for (let i = 0; i < 5; i++) {
    const k = i * 6;
    const top = 3 + Math.abs(2 - i) * 2;
    poly("#663f45", [[-20+k,-33+top],[-17+k,-35+top],[-11+k,-15],[-13+k,-11],[-16+k,-13]]);
  }
  poly("#a36b57", [[19,-19],[21,-26],[28,-29],[34,-27],[39,-22],[44,-18],[45,-14],[38,-12],[28,-14]]);
  poly("#c28260", [[24,-25],[22,-36],[26,-37],[31,-29],[34,-35],[37,-34],[36,-25]]);
  rect(25, -34, 2, 5, "#74475a");
  rect(31, -27, 5, 4, "#eaa06d");
  rect(32, -24, 3, 3, "#281f2b");
  rect(33, -24, 1, 1, "#fff2be");
  rect(43, -18, 4, 4, "#382736");
  ctx.restore();
}

function burrow(x, active) {
  poly("#382d3a", [[x-29,196],[x-21,190],[x-14,182],[x+10,182],[x+19,187],[x+28,194],[x+22,200],[x-21,200]]);
  poly("#aa7659", [[x-24,195],[x-17,188],[x-10,184],[x+9,184],[x+19,190],[x+22,195],[x+14,193],[x+6,189],[x-8,189],[x-16,194]]);
  rect(x-15, 197, 32, 3, "#242231");
  rect(x-25, 193, 3, 2, "#ce9967");
  rect(x+17, 191, 4, 2, "#c28159");
  if (active) {
    for (let i = 0; i < 6; i++) {
      const drift = (clock * 17 + i * 7) % 29;
      rect(x - 10 + i * 4 + Math.sin(i + clock) * drift * .24, 185 - drift, 2, 2, "#ecd08a");
    }
  }
}

function circus(x) {
  const y = 187;
  const flags = ["#f9ce76", "#f97c7e", "#9dd8c1"];
  for (let i = 0; i < 12; i++) {
    const px = x - 126 + i * 22;
    const py = y - 83 + Math.sin(i * Math.PI / 11) * 14;
    rect(px, py, 24, 1, "#edc483");
    poly(flags[i % flags.length], [[px+2,py],[px+11,py],[px+7,py+8]]);
  }
  rect(x-71, y-38, 142, 38, "#ffe0a0");
  for (let i = 0; i < 6; i++) rect(x-66 + i*24, y-38, 11, 37, "#b64b65");
  poly("#f6ddab", [[x-84,y-36],[x-36,y-51],[x,y-99],[x+37,y-51],[x+84,y-36]]);
  poly("#d45a6e", [[x,y-99],[x-36,y-51],[x-84,y-36],[x-39,y-36]]);
  poly("#d45a6e", [[x,y-99],[x+36,y-51],[x+84,y-36],[x+39,y-36]]);
  rect(x-82, y-36, 164, 3, "#ffbd63");
  rect(x-18, y-29, 36, 29, "#2b2034");
  poly("#694058", [[x-17,y-29],[x-2,y-29],[x-16,y],[x-21,y]]);
  poly("#694058", [[x+17,y-29],[x+2,y-29],[x+16,y],[x+21,y]]);
  rect(x-22, y-43, 44, 12, "#47263d");
  ctx.fillStyle = "#fff0b5";
  ctx.font = "bold 8px monospace";
  ctx.fillText("CIRCO", x-12, y-34);
}

function patrolCar(x, rolling, braking) {
  const y = 204;
  rect(x-34, y-2, 69, 4, "#171621aa");
  poly("#24334c", [[x-36,y-6],[x-36,y-20],[x-23,y-24],[x-15,y-38],[x+12,y-38],[x+24,y-23],[x+34,y-20],[x+38,y-6]]);
  poly("#7a9eae", [[x-17,y-25],[x-13,y-35],[x-2,y-35],[x-1,y-25]]);
  poly("#93b7c5", [[x+2,y-35],[x+10,y-35],[x+20,y-25],[x+2,y-25]]);
  rect(x-33, y-21, 66, 7, "#dae5cb");
  rect(x-9, y-42, 19, 3, "#282d46");
  rect(x-8, y-44, 8, 4, Math.sin(clock * 11) > 0 ? "#ff9e91" : "#b74255");
  rect(x+2, y-44, 8, 4, Math.sin(clock * 11) > 0 ? "#4c72b2" : "#92e5ff");
  rect(x+31, y-18, 6, 3, "#ffe9af");
  rect(x-36, y-17, 4, 3, braking ? "#ffb599" : "#b84251");
  for (const offset of [-23, 24]) {
    ctx.save();
    ctx.translate(x + offset, y - 7);
    ctx.scale(.67, .67);
    wheel(0, 0, rolling);
    ctx.restore();
  }
}

const obstacleSizes = {
  cone: { w: 11, h: 15 },
  rock: { w: 18, h: 15 },
  log: { w: 24, h: 12 },
  crate: { w: 17, h: 23 }
};

function obstacle(x, kind) {
  const y = ground;
  if (kind === "cone") {
    poly("#ff824a", [[x-6,y-2],[x-2,y-15],[x+2,y-15],[x+6,y-2]]);
    rect(x-4, y-7, 8, 2, "#fff1b5");
    rect(x-8, y-2, 16, 3, "#573342");
  } else if (kind === "rock") {
    poly("#5f5264", [[x-11,y],[x-10,y-8],[x-4,y-15],[x+6,y-13],[x+12,y-5],[x+12,y]]);
    poly("#9e8387", [[x-10,y-6],[x-4,y-15],[x+6,y-13],[x+3,y-8],[x-4,y-6]]);
  } else if (kind === "log") {
    rect(x-13,y-12,26,11,"#794636");
    rect(x-11,y-10,19,2,"#bd8054");
    rect(x+7,y-11,7,10,"#e5ab73");
    rect(x+9,y-8,3,4,"#a96e49");
  } else {
    rect(x-9,y-23,18,23,"#8a553d");
    rect(x-8,y-22,16,3,"#d9975e");
    rect(x-7,y-18,14,12,"#a66d48");
    poly("#db9b64", [[x-7,y-3],[x+8,y-20],[x+8,y-16],[x-5,y-3]]);
    rect(x-9,y-3,18,3,"#684236");
  }
}

function say(line, time = 2.3) {
  dialogueTime = time;
  byId("line").textContent = line;
  byId("dialogue").hidden = false;
  byId("announcement").textContent = "Serginho: " + line;
}

function drawFinish(x) {
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 2; col++) {
      rect(x + col * 5, 188 + row * 7, 5, 7, (row + col) % 2 ? "#f5dfad" : "#292534");
    }
  }
  rect(x - 5, 156, 2, 32, "#302935");
  rect(x + 15, 156, 2, 32, "#302935");
  rect(x - 9, 153, 29, 13, "#242132");
  rect(x - 8, 153, 27, 1, "#eecb81");
  ctx.fillStyle = "#ffe1a0";
  ctx.font = "bold 6px monospace";
  ctx.fillText("CHEGADA", x - 7, 162);
}

function drawCrossingSign(x, active) {
  const y = 161;
  rect(x - 1, y + 6, 2, 20, "#ddbc87");
  poly("#302636", [[x,y-13],[x+13,y],[x,y+13],[x-13,y]]);
  poly(active ? "#ffcf6f" : "#a78459", [[x,y-10],[x+10,y],[x,y+10],[x-10,y]]);
  rect(x - 1, y - 5, 2, 7, "#433342");
  rect(x - 1, y + 4, 2, 2, "#433342");
}

function drawImpact(showAnimal = true) {
  const x = impact.bumperX - camera;
  const y = impact.y;
  const skidLength = Math.min(24, crashTime * 86);
  rect(impact.carX - camera - 28, 214, skidLength, 2, "#292333");
  rect(impact.carX - camera + 29, 214, skidLength, 2, "#292333");

  if (crashTime < .55) {
    const radius = 9 + Math.min(1, crashTime * 9) * 15;
    const burst = Array.from({length: 18}, (_, i) => {
      const angle = i * Math.PI / 9;
      const spike = i % 2 ? radius * .41 : radius;
      return [x + Math.cos(angle) * spike, y + Math.sin(angle) * spike];
    });
    poly(crashTime < .21 ? "#ff964d" : "#f77b46aa", burst);
    if (crashTime < .26) {
      rect(x - 5, y - 5, 10, 10, "#ffe49c");
      rect(x - 2, y - 8, 4, 16, "#fff8cf");
    }
    for (let i = 0; i < 7; i++) {
      const angle = i * .91;
      const distance = radius + crashTime * (21 + i * 2);
      rect(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, 2, 2, "#ffcc76");
    }
  }

  if (!showAnimal) return;
  const flip = clamp(crashTime / .32, 0, 1);
  ctx.save();
  ctx.translate(impact.animalX - camera + flip * 17, impact.animalY - 14 - Math.sin(flip * Math.PI) * 12);
  ctx.rotate(impact.direction * Math.PI * flip);
  ctx.scale(impact.direction, 1);
  tatu(0, 15, .66, 0);
  ctx.restore();
}

function drawRoad(stage) {
  const x = player.x - camera;
  const braking = held("jump") || held("left") || held("brake") || mode === "crash";
  drawFinish(stage.length - camera);
  const crossing = crossings[savedTatus];
  const active = crossing && (crossing.status === "warning" || crossing.status === "crossing");
  const animal = active ? animalPosition(crossing) : null;
  if (crossing && crossing.x - camera < width + 14) {
    drawCrossingSign(crossing.x - camera, active);
  }
  if (animal && animal.y <= 206) drawCrossing(crossing, animal);
  const rolling = player.speed > 12 && Math.sin(clock * 24) > 0;
  const surprise = mode === "crash" ? Math.min(1, crashTime * 18) : 0;
  car(x, 215, 1.08, rolling, braking, surprise);
  if (mode === "crash" || mode === "over" && impact) drawImpact();
  if (animal && animal.y > 206) drawCrossing(crossing, animal);
}

function animalPosition(crossing) {
  const amount = clamp((crossing.elapsed - warningDuration) / crossingDuration, 0, 1);
  return {
    x: crossing.x + (amount - .5) * 44 * crossing.direction,
    y: crossing.direction === 1 ? 169 + amount * 66 : 234 - amount * 67
  };
}

function drawCrossing(crossing, animal) {
  ctx.save();
  ctx.translate(Math.round(animal.x - camera), Math.round(animal.y));
  ctx.scale(crossing.direction, 1);
  const step = crossing.status === "crossing" ? Math.sin(crossing.elapsed * 27) : 0;
  tatu(0, 0, .66, step);
  ctx.restore();
}

function drawThirdOpening() {
  const pickup = mode === "pickup";
  const x = pickup ? impact.carX : player.x;
  car(x - camera, 215, 1.08, player.speed > 8 && Math.sin(clock * 24) > 0,
    pickup || held("jump") || held("left") || held("brake"), pickup && pickupTime < .65 ? 1 : 0);
  if (!pickup) {
    const animalY = 169 + clamp((player.x - mascotHitX + 205) / 150, 0, 1) * 40;
    tatu(mascotHitX - camera, animalY, .82, Math.sin(clock * 22));
    return;
  }

  drawImpact(pickupTime < 1.38);
  if (pickupTime >= .62) {
    const approach = clamp((pickupTime - .62) / .72, 0, 1);
    const characterX = x + 19 + approach * 43;
    actor(characterX - camera, 215 - approach * 19, .79, 1,
      approach < 1 ? Math.sin(clock * 19) : 0, approach > .78, false, pickupTime >= 1.38);
  }
  if (pickupTime >= 1.25) patrolCar(patrolX - camera, Math.sin(clock * 22) > 0, false);
}

function drawFinaleAnimal() {
  const flight = clamp(finaleTime / throwDuration, 0, 1);
  const rebound = clamp((finaleTime - throwDuration) / .64, 0, 1);
  const trot = Math.max(0, finaleTime - throwDuration - .64);
  const x = Math.min(stages[2].length + 52, throwStart + (throwTarget - throwStart) * flight + rebound * 60 + trot * 139);
  const y = 145 + flight * 41 - Math.sin(flight * Math.PI) * 85
    + rebound * 10 - Math.sin(rebound * Math.PI) * 29;
  ctx.save();
  ctx.translate(x - camera, y);
  if (flight < 1) ctx.rotate(flight * Math.PI * 4);
  tatu(0, 0, .8, trot > 0 ? Math.sin(clock * 22) : 0);
  ctx.restore();
  const hitTime = finaleTime - throwDuration;
  if (hitTime >= 0 && hitTime < .38) {
    for (let i = 0; i < 8; i++) {
      const radius = 7 + hitTime * 56;
      rect(throwTarget - camera + Math.cos(i * .78) * radius, 187 + Math.sin(i * .78) * radius,
        i % 2 ? 2 : 4, 3, i % 2 ? "#fff1aa" : "#ffac62");
    }
  }
}

function drawBonus() {
  const carX = player.x - camera;
  const tentX = 346 - camera % 900;
  if (tentX > -90) circus(tentX);
  const step = Math.sin(clock * 24);
  car(carX, 215, 1.08, player.speed > 8 && step > 0, held("jump"), bonus.combo && bonus.elapsed - bonus.lastHit < .72 ? 1 : 0);
  for (const animal of bonus.animals) {
    const x = animal.x - camera;
    if (animal.hitAge >= 0) {
      const spin = clamp(animal.hitAge / .44, 0, 1);
      ctx.save();
      ctx.translate(x + spin * 31 + Math.max(0, animal.hitAge - .48) * 64,
        animal.y - Math.sin(spin * Math.PI) * 41);
      ctx.rotate(spin * Math.PI * 4);
      tatu(0, 0, .71, spin >= 1 ? step : 0);
      ctx.restore();
      if (animal.hitAge < .30) {
        const radius = 6 + 35 * animal.hitAge;
        rect(x - radius, animal.y - 17, radius * 2, 2, "#fff0aa");
        rect(x - 1, animal.y - 17 - radius, 2, radius * 2, "#ffaa58");
      }
    } else {
      drawCrossing(animal, animal);
    }
  }
  if (mode === "victory") {
    circus(371);
    tatu(332, 203, .94, 0);
    if (bonus.hits) drawCup(383, 169);
  }
}

function drawCup(x, y) {
  rect(x - 24, y - 31, 48, 23, "#aa693b");
  rect(x - 20, y - 27, 40, 15, "#f4aa52");
  rect(x - 16, y - 25, 32, 10, "#573d50");
  poly("#ffcf64", [[x-16,y-34],[x+16,y-34],[x+12,y-14],[x+4,y-8],[x+4,y],[x-4,y],[x-4,y-8],[x-12,y-14]]);
  rect(x-12,y-31,4,14,"#fff1a5");
  rect(x-15,y,30,5,"#b2764b");
  rect(x-12,y-2,24,2,"#ffe18a");
}

function draw() {
  const stage = stages[phase];
  if (mode === "intro") {
    terrain(stages[0].palette, 0, 0, true);
    car(391, 181, 1.42, false);
    actor(306, 191, 1.77, 1, 0, false);
    tatu(402, 219 + Math.round(Math.sin(clock * 3) * 1.5), 1.36, Math.sin(clock * 3) * .3);
    return;
  }

  terrain(stage.palette, camera, phase);
  if (phase === 0) {
    drawRoad(stage);
    return;
  }
  if (phase === 3) {
    drawBonus();
    return;
  }
  if (phase === 2 && thirdBeat === "drive") {
    drawThirdOpening();
    return;
  }
  const step = Math.sin(clock * 19);
  const running = Math.abs(player.speed) > 15 && mode === "play";
  const celebrating = mode === "celebrate";
  const jump = celebrating ? Math.abs(Math.sin(celebrationTime * 8.5)) * 24 : player.height;
  if (phase === 1) {
    if (camera < 105) car(18 - camera, ground, .75, false);
    for (const x of [...stage.burrows, ...stage.decoys]) {
      if (x > camera - 45 && x < camera + width + 45) {
        burrow(x - camera, mode === "play" && hiddenInBurrow && x === stage.burrows[burrowIndex]);
      }
    }
    if (!hiddenInBurrow && !celebrating && mode !== "clear") {
      tatu(armadilloX - camera, ground, .80, mode === "play" ? step : 0);
    }
  } else {
    const tentX = stage.length - camera + 75;
    if ((mode === "clear" || mode === "finale" && finaleTime >= throwDuration) && tentX < width + 140) circus(tentX);
    if (impact && impact.carX - camera > -65) car(impact.carX - camera, 215, 1.08, false, true);
    const patrol = patrolX - camera;
    if (patrol > -50 && patrol < width + 50) patrolCar(patrol, mode === "play" && step > 0, mode === "finale" || mode === "victory");
    if (mode === "finale" || mode === "clear") drawFinaleAnimal();
  }
  for (const [x, kind] of stage.obstacles) {
    if (x > camera - 30 && x < camera + width + 30) obstacle(x - camera, kind);
  }
  const visible = player.invulnerable <= 0 || Math.floor(clock * 19) % 2 === 0 || mode !== "play";
  if (visible) {
    const x = player.x - camera;
    const carrying = celebrating || phase === 1 && mode === "clear" || phase === 2 && thirdBeat === "chase";
    actor(x, ground - jump, .79, player.direction, running || celebrating ? step : 0,
      player.reach > 0, irritation > 0, carrying, jump > 2);
  }
  if (accent > 0) {
    const x = player.x - camera;
    for (let i = 0; i < 7; i++) {
      rect(x + Math.cos(i * .9) * (1 - accent) * 40, 164 + Math.sin(i * .9) * (1 - accent) * 28, 2, 2, "#ffe793");
    }
  }
}

function unlockAudio() {
  if (muted) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    if (!audio) {
      audio = new Audio();
      mixer = audio.createGain();
      mixer.connect(audio.destination);
    }
    mixer.gain.setValueAtTime(1, audio.currentTime);
    if (audio.state === "suspended") audio.resume().catch(() => {});
  } catch {}
}

function note(frequency, when, length, volume, shape = "square") {
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = shape;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, when);
  gain.gain.exponentialRampToValueAtTime(.001, when + length);
  oscillator.connect(gain).connect(mixer);
  oscillator.start(when);
  oscillator.stop(when + length + .01);
}

function updateEngine() {
  if (!audio || audio.state !== "running") return;
  const now = audio.currentTime;
  const onRoad = !muted && driving() && mode === "play";
  if (!engine && onRoad) {
    const pulse = audio.createOscillator();
    const rumble = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    const volume = audio.createGain();
    pulse.type = "square";
    rumble.type = "triangle";
    filter.type = "lowpass";
    volume.gain.value = 0;
    pulse.connect(filter);
    rumble.connect(filter);
    filter.connect(volume).connect(mixer);
    pulse.start();
    rumble.start();
    engine = {pulse, rumble, filter, volume};
  }
  if (!engine) return;
  if (!onRoad) {
    engine.volume.gain.setTargetAtTime(0, now, .05);
    return;
  }
  const speed = player.speed / 158;
  const gas = held("right") && !held("jump") && !held("brake") && !held("left");
  const frequency = 32 + speed * 38 + (gas ? 8 : 0) + Math.sin(clock * (22 + speed * 14)) * (3.5 - 1.5 * speed);
  engine.pulse.frequency.setTargetAtTime(frequency, now, .045);
  engine.rumble.frequency.setTargetAtTime(frequency / 2 + 1.3, now, .045);
  engine.filter.frequency.setTargetAtTime(140 + speed * 395, now, .06);
  engine.volume.gain.setTargetAtTime(.018 + speed * .017 + (gas ? .016 : 0), now, .06);
}

function noiseBurst(length, from, to, volume, width = .8) {
  if (!audio || muted || audio.state !== "running") return;
  if (!noiseBuffer) {
    noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const source = audio.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  const when = audio.currentTime;
  filter.type = "bandpass";
  filter.Q.value = width;
  filter.frequency.setValueAtTime(from, when);
  filter.frequency.exponentialRampToValueAtTime(to, when + length);
  gain.gain.setValueAtTime(.001, when);
  gain.gain.linearRampToValueAtTime(volume, when + .022);
  gain.gain.exponentialRampToValueAtTime(.001, when + length);
  source.connect(filter).connect(gain).connect(mixer);
  source.start(when, Math.random() * .17);
  source.stop(when + length);
}

function skid() {
  noiseBurst(.32, 1760, 810, .33, 1.8);
  if (!muted && audio?.state === "running") note(410, audio.currentTime, .14, .023, "sawtooth");
}

function crashSound() {
  noiseBurst(.26, 1220, 150, .64);
  noiseBurst(.37, 2290, 940, .24, 1.6);
  if (!muted && audio?.state === "running") note(73, audio.currentTime, .21, .10, "triangle");
}

function cancelHorn() {
  byId("tatuVoice").pause();
  byId("hornAudio").pause();
}

function honk(spoken) {
  if (spoken) {
    say("Olha o tatu!");
    if (muted) return;
    const recording = byId("tatuVoice");
    recording.currentTime = 0;
    recording.play().catch(() => {
      if (muted || mode !== "play" || !driving()) return;
      const speech = window.speechSynthesis;
      if (speech && window.SpeechSynthesisUtterance) {
        const phrase = new window.SpeechSynthesisUtterance("Olha o tatu!");
        phrase.lang = "pt-BR";
        speech.speak(phrase);
      }
    });
    return;
  }
  if (muted) return;
  const recording = byId("hornAudio");
  recording.currentTime = 0;
  recording.play().catch(() => {});
}

const effects = {
  start: [330, 440, 660],
  jump: [260, 440],
  hit: [150, 90, 55],
  dig: [280, 212, 285],
  siren: [420, 545, 420, 545],
  alert: [587, 740, 494],
  safe: [480, 660],
  win: [392, 494, 587, 784, 988],
  lose: [330, 247, 196]
};
function effect(name) {
  if (!audio || muted || audio.state !== "running") return;
  effects[name].forEach((frequency, i) => note(frequency, audio.currentTime + i * .068, .14, .045));
}

const melody = [220, 330, 0, 392, 294, 330, 0, 262, 196, 294, 0, 349, 330, 294, 0, 247];
function music() {
  if (!audio || muted || audio.state !== "running" || mode !== "play") return;
  if (audio.currentTime < nextBeat) return;
  const n = melody[musicBeat % melody.length];
  const when = audio.currentTime;
  if (n) note(n * (phase === 2 ? .89 : 1), when, .12, .018);
  if (musicBeat % 4 === 0) note(musicBeat % 8 ? 98 : 110, when, .18, .035, "triangle");
  if (musicBeat % 2) note(82, when, .035, .012, "sawtooth");
  musicBeat++;
  nextBeat = when + (phase === 0 ? .18 : .15);
}

function updateSound() {
  soundButton.setAttribute("aria-pressed", String(!muted));
  soundButton.textContent = muted ? "♪ Som desligado" : "♪ Som ligado";
}
soundButton.addEventListener("click", () => {
  muted = !muted;
  updateSound();
  if (muted) {
    cancelHorn();
    if (mixer) mixer.gain.setValueAtTime(0, audio.currentTime);
  }
  try { localStorage.setItem("pega-tatu-mudo", muted); } catch {}
  unlockAudio();
  if (!muted) effect("start");
});
updateSound();

function updateHUD() {
  const inBonus = phase === 3;
  byId("lifeLabel").textContent = inBonus ? "TATUS ACERTADOS" : phase === 0 ? "TATUS SALVOS" : "VIDAS";
  byId("hearts").hidden = phase === 0 || inBonus;
  byId("crossingCount").hidden = phase !== 0 && !inBonus;
  if (phase === 0 || inBonus) {
    byId("crossingCount").textContent = inBonus ? String(bonus.hits) : savedTatus + " / " + crossings.length;
  }
  byId("roundClock").hidden = !inBonus;
  byId("stageNumber").textContent = "0" + (phase + 1) + " / 0" + stages.length;
  byId("hearts").setAttribute("aria-label", lives + (lives === 1 ? " vida" : " vidas"));
  [...byId("hearts").children].forEach((heart, i) => heart.classList.toggle("empty", i >= lives));
  byId("score").textContent = pointsText(inBonus ? bonus.hits * 100 : score);
  if (score > best) {
    best = score;
    byId("best").textContent = pointsText(best);
    try { localStorage.setItem("pega-tatu-recorde", best); } catch {}
  }
  stageCards.forEach((button, i) => {
    const locked = i > unlocked;
    const current = i === phase;
    button.disabled = locked;
    button.classList.toggle("active", current);
    button.classList.toggle("done", !locked && i < unlocked);
    button.querySelector("small").textContent = locked ? "Bloqueada" : button.dataset.description;
    if (current) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
  byId("bonusRecord").hidden = unlocked < 3;
}

function driving() {
  return phase === 0 || phase === 3 || phase === 2 && thirdBeat === "drive";
}

function updateControls() {
  const onRoad = driving();
  const throwing = phase === 2 && !onRoad;
  byId("controls").classList.toggle("driving", onRoad);
  byId("controls").classList.toggle("pursuit", throwing);
  byId("moveLabel").textContent = onRoad ? "Acelerar" : "Mover";
  byId("jumpLabel").textContent = onRoad ? "Frear" : "Pular";
  byId("catchLabel").textContent = throwing ? "Arremessar" : "Procurar";
  document.querySelector('[data-control="right"]').setAttribute("aria-label", onRoad ? "Acelerar" : "Mover para a direita");
  document.querySelector('[data-control="jump"]').setAttribute("aria-label", onRoad ? "Frear" : "Pular");
  document.querySelector('[data-control="catch"]').setAttribute("aria-label", throwing ? "Arremessar o tatu" : "Procurar na toca ou pegar o tatu");
}

function resetStage() {
  player = { x: 85, height: 0, velocity: 0, speed: 0, invulnerable: 0, direction: 1, reach: 0 };
  armadilloX = 235;
  camera = 0;
  accent = 0;
  lives = 3;
  noticeTime = 0;
  progress.firstElementChild.style.width = "0%";
  progress.setAttribute("aria-valuenow", "0");
  byId("objective").textContent = stages[phase].objective;
  savedTatus = 0;
  crashTime = 0;
  skidding = false;
  irritation = 0;
  burrowIndex = 0;
  hiddenInBurrow = false;
  celebrationTime = 0;
  patrolX = -170;
  chaseDelay = .8;
  finaleTime = 0;
  thirdBeat = "drive";
  pickupTime = 0;
  throwStart = 0;
  throwTarget = 0;
  bonus = {elapsed: 0, nextWave: .6, wave: 0, animals: [], lastHit: -5, hits: 0, combo: 0, maxCombo: 0};
  byId("roundClock").textContent = String(bonusDuration) + " s";
  impact = null;
  dialogueTime = 0;
  crossings = (stages[phase].crossings ?? []).map((x, i) => ({
    x, elapsed: 0, status: "waiting", direction: i % 2 === 0 ? 1 : -1
  }));
  byId("dialogue").hidden = true;
  updateControls();
  updateHUD();
}

function setMode(state, label, title, message, button, handler) {
  const starting = state === "intro";
  const animation = state === "crash" || state === "celebrate" || state === "finale" || state === "pickup";
  mode = state;
  if (state !== "play") cancelHorn();
  overlay.classList.toggle("intro", starting);
  byId("screen").classList.toggle("menu", starting);
  byId("mission").hidden = state !== "play";
  overlay.hidden = state === "play" || animation;
  byId("playerSelect").hidden = !starting;
  pauseButton.disabled = state !== "play" && state !== "pause";
  pauseButton.textContent = state === "pause" ? "Continuar" : "Pausar";
  if (animation) {
    keys.clear();
    pointers.clear();
    updateControlStyles();
    return;
  }
  if (state !== "play") {
    byId("dialogue").hidden = true;
    keys.clear();
    pointers.clear();
    updateControlStyles();
    byId("eyebrow").textContent = label;
    byId("title").textContent = title;
    byId("story").textContent = message;
    playButton.textContent = button;
    actionHandler = handler;
    byId("announcement").textContent = title + ". " + message;
    playButton.focus({ preventScroll: true });
  }
}

function showBriefing() {
  resetStage();
  const stage = stages[phase];
  setMode("briefing", "FASE 0" + (phase + 1), stage.name, stage.briefing, "▶ COMEÇAR", play);
}

function startStage(index = 0) {
  if (index > unlocked) return;
  phase = index;
  score = 0;
  phaseScore = 0;
  showBriefing();
}

function play() {
  setMode("play");
  unlockAudio();
  byId("announcement").textContent = stages[phase].objective;
  if (player.x === 85) {
    const opening = ["Bora pra casa. Olho na pista!", "Volta aqui, tatu!", "Agora sim. De volta pro Focus!", "Agora eu quero ver quantos eu acerto!"];
    say(opening[phase]);
  } else {
    byId("dialogue").hidden = dialogueTime <= 0;
  }
  if (overlay.contains(document.activeElement)) document.activeElement.blur();
}

function togglePause() {
  if (mode === "play") setMode("pause", "P1", "Pausa", "A perseguição continua quando você voltar.", "▶ CONTINUAR", play);
  else if (mode === "pause") play();
}
pauseButton.addEventListener("click", togglePause);
window.addEventListener("blur", () => {
  if (mode === "play") togglePause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mode === "play") togglePause();
});

function nextStage() {
  phase++;
  phaseScore = score;
  showBriefing();
}

function clearStage() {
  const next = Math.min(phase + 1, stages.length - 1);
  if (next > unlocked) {
    unlocked = next;
    try { localStorage.setItem("pega-tatu-fase-liberada", unlocked); } catch {}
  }
  score += phase === 0 ? savedTatus * 100 : 400 * (phase + 1) + lives * 100;
  accent = 1;
  effect("win");
  if (phase === 2) {
    setMode("clear", "BÔNUS DESBLOQUEADO", "De volta ao circo!", "O guarda reconheceu o mascote! Agora o circo convida Serginho e o Focus para uma prova de 45 segundos. Pontuação: " + score + ".", "▶ JOGAR BÔNUS", nextStage);
  } else {
    const message = phase === 0
      ? "Sete tatus a salvo! Um deles correu para o pasto. Serginho estaciona o Focus e vai atrás a pé."
      : "Serginho achou o esconderijo, levantou o tatu e voltou para o Focus. Só que o bicho escapou mais uma vez...";
    setMode("clear", "FASE CONCLUÍDA", phase === 0 ? "Que poeira!" : "Tatu no braço!", message, "▶ PRÓXIMA FASE", nextStage);
  }
  updateHUD();
}

function loseFootLife(message, title = "O tatu fugiu!") {
  lives--;
  player.invulnerable = 1.15;
  effect(lives ? "hit" : "lose");
  updateHUD();
  if (lives > 0) {
    irritation = 1.2;
    say(message, 1.4);
    notice = message;
    noticeTime = 1.4;
    return;
  }
  setMode("over", "FIM DA TENTATIVA", title, message, "↻ TENTAR DE NOVO", () => {
    score = phaseScore;
    showBriefing();
  });
}

function loseLife(obstacleX, size) {
  loseFootLife("Ô, obstáculo danado!");
  if (mode !== "play") return;
  player.x = obstacleX + (size.w / 2 + 29) * player.direction;
  player.speed = 0;
}

function searchBurrow() {
  const stage = stages[1];
  const x = stage.burrows[burrowIndex];
  player.reach = .36;
  if (player.height > 22 || Math.abs(player.x - x) > 56 || !hiddenInBurrow) {
    const empty = stage.decoys.some((decoy) => Math.abs(decoy - player.x) <= 52)
      || stage.burrows.slice(0, burrowIndex).some((old) => Math.abs(old - player.x) <= 52);
    irritation = 1.25;
    say(empty ? "Ih, essa toca tá vazia!" : "Cadê esse tatu? Deixa eu chegar mais perto.");
    effect("dig");
    return;
  }
  burrowIndex++;
  if (burrowIndex === stage.burrows.length) {
    irritation = 0;
    updateProgress(100);
    setMode("celebrate");
    say("Peguei! Agora eu quero ver escapar!", 2.4);
    effect("win");
    return;
  }
  hiddenInBurrow = false;
  armadilloX = x + 36;
  irritation = 1.55;
  const responses = ["Ô, danado! Escapou pelo outro lado!", "De novo?! Esse tatu tá me tirando!", "Sai daí, seu cavucador!", "Dessa vez eu te pego!"];
  say(responses[burrowIndex - 1]);
  effect("dig");
}

function held(control) {
  return [...keys.values(), ...pointers.values()].includes(control);
}

function pressed(control) {
  if (mode !== "play") return;
  unlockAudio();
  if (driving() && (control === "horn" || control === "voiceHorn")) {
    honk(control === "voiceHorn");
  }
  if (control === "jump" && !driving() && player.height === 0) {
    player.velocity = 315;
    effect("jump");
  }
  if (control === "catch") {
    if (phase === 1) searchBurrow();
    if (phase === 2 && thirdBeat === "chase") throwMascot();
  }
}

function updateProgress(percent) {
  if (progress.getAttribute("aria-valuenow") === String(percent)) return;
  progress.firstElementChild.style.width = percent + "%";
  progress.setAttribute("aria-valuenow", percent);
}

function driveMotion(dt, limit) {
  const braking = held("jump") || held("left") || held("brake");
  const accelerating = held("right") && !braking;
  const tireDrag = braking && player.speed > 57;
  if (tireDrag && !skidding) skid();
  skidding = tireDrag;
  if (accelerating) player.speed = Math.min(158, player.speed + dt * 205);
  else player.speed = Math.max(0, player.speed - dt * (braking ? 675 : 215));
  player.x = Math.min(limit, player.x + player.speed * dt);
}

function updateRoad(dt, stage) {
  driveMotion(dt, stage.length + 18);
  camera = clamp(player.x - 117, 0, stage.length - 280);

  dialogueTime -= dt;
  if (dialogueTime <= 0) byId("dialogue").hidden = true;
  const crossing = crossings[savedTatus];
  let objective = savedTatus === crossings.length ? "Pista livre! Cruze a linha de chegada." : stage.objective;
  if (crossing) {
    if (crossing.status === "waiting" && crossing.x - player.x <= warningDistance) {
      crossing.status = "warning";
      say(savedTatus % 2 ? "Lá na frente, outro tatu!" : "Um tatu à frente!");
      effect("alert");
    }
    if (crossing.status === "warning" || crossing.status === "crossing") {
      crossing.elapsed += dt;
      if (crossing.elapsed >= warningDuration) crossing.status = "crossing";
      objective = crossing.status === "warning"
        ? "Travessia à frente. Prepare o freio!"
        : "Tatu atravessando! Espere ele passar.";
      const animal = animalPosition(crossing);
      if (crossing.status === "crossing" && animal.y >= 191 && animal.y <= 222 && Math.abs(animal.x - player.x - 19) < 38) {
        impact = {
          carX: player.x, bumperX: player.x + 55, y: 193,
          animalX: animal.x, animalY: animal.y, direction: crossing.direction
        };
        crossing.status = "hit";
        setMode("crash");
        say("Putz, peguei o tatu!", 2);
        crashSound();
        return;
      }
      if (crossing.elapsed >= warningDuration + crossingDuration) {
        crossing.status = "safe";
        savedTatus++;
        updateHUD();
        say(savedTatus === crossings.length ? "Sete a salvo! Bora pra chegada." : "Passou! Pode seguir.");
        effect("safe");
        objective = savedTatus === crossings.length ? "Pista livre! Cruze a linha de chegada." : stage.objective;
      }
    }
  }
  if (player.x >= stage.length && savedTatus === crossings.length) {
    clearStage();
    return;
  }
  if (byId("objective").textContent !== objective) byId("objective").textContent = objective;
  updateProgress(Math.floor(clamp((player.x - 85) / (stage.length - 85), 0, 1) * 100));
  music();
}

function updateCrash(dt) {
  crashTime += dt;
  if (crashTime < 1.45) {
    player.x += player.speed * dt * .5;
    player.speed = Math.max(0, player.speed - 910 * dt);
    return;
  }
  setMode("over", "MISSÃO INTERROMPIDA", "Putz, peguei o tatu!", "Tente a estrada de novo. Freie quando aparecer um tatu e espere a pista ficar livre.", "↻ TENTAR DE NOVO", showBriefing);
}

function updatePasture(dt, stage) {
  const hole = stage.burrows[burrowIndex];
  if (!hiddenInBurrow) {
    const target = Math.min(hole, player.x + 133);
    const distance = Math.max(0, target - armadilloX);
    armadilloX = Math.min(hole, armadilloX + Math.min(225, distance * 4.2) * dt);
    if (hole - armadilloX < 2) {
      hiddenInBurrow = true;
      armadilloX = hole;
      if (dialogueTime <= 0) say("Sumiu! Olha a poeira naquela toca.");
      effect("dig");
    }
  }
  const gap = hole - player.x;
  if (hiddenInBurrow && Math.abs(gap) <= 56) return "Aperte X para procurar na toca (" + (burrowIndex + 1) + "/" + stage.burrows.length + ").";
  if (gap < -56) return "A toca com poeira ficou para trás. Volte pela esquerda!";
  return hiddenInBurrow ? "Chegue perto da toca que está levantando poeira." : stage.objective;
}

function updateThirdDrive(dt) {
  driveMotion(dt, mascotHitX);
  camera = Math.max(0, player.x - 120);
  updateProgress(Math.floor(player.x / stages[2].length * 100));
  dialogueTime -= dt;
  if (dialogueTime <= 0) byId("dialogue").hidden = true;
  if (player.x >= mascotHitX - 51) {
    impact = {carX: player.x, bumperX: player.x + 55, y: 193, animalX: mascotHitX, animalY: 207, direction: 1};
    patrolX = player.x - 318;
    setMode("pickup");
    say("Putz, peguei o tatu de novo!", 1.35);
    crashSound();
    return;
  }
  music();
}

function updatePickup(dt) {
  const previous = pickupTime;
  pickupTime += dt;
  crashTime = pickupTime;
  player.speed = Math.max(0, player.speed - dt * 780);
  if (previous < 1.38 && pickupTime >= 1.38) say("Te peguei! Peraí... é uma viatura?");
  if (previous < 1.42 && pickupTime >= 1.42) effect("siren");
  if (pickupTime >= 1.25) patrolX += dt * 194;
  if (pickupTime >= 2.65) {
    thirdBeat = "chase";
    player.x = impact.carX + 62;
    player.speed = 0;
    chaseDelay = .60;
    updateControls();
    setMode("play");
    say("É a polícia! Corre, Serginho!");
    byId("objective").textContent = "Corra com o tatu e pule os obstáculos.";
  }
}

function throwMascot() {
  if (player.x < stages[2].length - throwRange) {
    say("Vou levar ele mais à frente!");
    return;
  }
  thirdBeat = "thrown";
  player.speed = 0;
  player.height = 0;
  player.velocity = 0;
  throwStart = player.x + 12;
  const stopAt = player.x - 77;
  patrolX = Math.min(patrolX, stopAt - 10);
  throwTarget = stopAt + 31;
  setMode("finale");
  say("Lá vai o tatu!", 1.2);
  effect("jump");
  updateProgress(100);
}

function updatePursuit(dt, stage) {
  chaseDelay = Math.max(0, chaseDelay - dt);
  if (!chaseDelay) {
    const gap = player.x - patrolX;
    patrolX += dt * (gap > 285 ? 179 : 141);
    if (gap < 49 && player.invulnerable <= 0) {
      loseFootLife("A viatura alcançou o Serginho. Pule os obstáculos e arremesse o tatu quando o aviso aparecer!", "A viatura chegou!");
      if (mode !== "play") return "";
      patrolX = player.x - 155;
      chaseDelay = .65;
      effect("siren");
    }
  }
  if (player.x >= stage.length - throwRange) return "Agora! Aperte X para arremessar o tatu.";
  return player.x - patrolX < 99 ? "A viatura está chegando! Corra!" : "Corra com o tatu e pule os obstáculos.";
}

function updateCelebration(dt) {
  celebrationTime += dt;
  if (celebrationTime >= 2.25) clearStage();
}

function updateFinale(dt) {
  const previous = finaleTime;
  finaleTime += dt;
  const remaining = Math.max(dt, throwDuration - previous);
  const stopAt = throwTarget - 31;
  if (previous < throwDuration) patrolX += (stopAt - patrolX) * Math.min(1, dt / remaining);
  if (previous < throwDuration && finaleTime >= throwDuration) {
    patrolX = stopAt;
    crashSound();
    skid();
    say("Acertou o capô! Olha, ele tá indo pro circo!", 2.6);
  }
  if (finaleTime >= throwDuration) camera = Math.min(stages[2].length - 274, camera + dt * 64);
  if (finaleTime >= 3.85) clearStage();
}

function spawnBonusWave() {
  const fast = bonus.elapsed >= 30;
  const group = fast ? 3 : bonus.elapsed >= 14 ? 2 : 1;
  for (let i = 0; i < group; i++) {
    const direction = (bonus.wave + i) % 2 ? -1 : 1;
    const startX = player.x + 183 + i * 37 + Math.random() * 22;
    bonus.animals.push({
      direction, startX, x: startX, y: direction > 0 ? 171 : 233,
      elapsed: -i * .19, hitAge: -1,
      duration: (fast ? 1.7 : 2.18) + Math.random() * .22,
      status: "crossing"
    });
  }
  bonus.wave++;
  bonus.nextWave = bonus.elapsed + (fast ? 1.15 : group === 2 ? 1.48 : 1.87);
}

function bonusHit(animal) {
  animal.hitAge = 0;
  bonus.hits++;
  bonus.combo = bonus.elapsed - bonus.lastHit <= 1.38 ? bonus.combo + 1 : 1;
  bonus.lastHit = bonus.elapsed;
  bonus.maxCombo = Math.max(bonus.maxCombo, bonus.combo);
  effect("hit");
  if (bonus.hits === 1) say("Olha o tatu!");
  else if (bonus.combo === 2) say("TATU DUPLO!");
  else if (bonus.combo >= 3) say(bonus.combo + " SEGUIDOS! Putz, perdi a conta!");
  else if (bonus.hits % 5 === 0) say("Olha outro!");
  updateHUD();
}

function finishBonus() {
  const record = bonus.hits > bonusBest;
  if (record) {
    bonusBest = bonus.hits;
    byId("bonusBest").textContent = String(bonusBest);
    try { localStorage.setItem("pega-tatu-recorde-bonus", bonusBest); } catch {}
  }
  const title = bonus.hits ? "Troféu do Serginho!" : "O mascote escapou!";
  const trophy = bonus.hits ? "O mascote entregou o troféu ao campeão de acertar tatu. " : "";
  const result = bonus.hits + " tatus acertados, " + bonus.hits * 100 + " pontos e combo máximo de " + bonus.maxCombo + ".";
  effect("win");
  setMode("victory", record ? "NOVO RECORDE" : "TEMPO ESGOTADO", title, trophy + result, "▶ TENTAR DE NOVO", () => startStage(3));
  updateHUD();
}

function updateBonus(dt) {
  bonus.elapsed = Math.min(bonusDuration, bonus.elapsed + dt);
  const remaining = Math.ceil(bonusDuration - bonus.elapsed);
  const label = remaining + " s";
  if (byId("roundClock").textContent !== label) byId("roundClock").textContent = label;
  updateProgress(Math.floor(bonus.elapsed / bonusDuration * 100));
  if (bonus.elapsed >= bonusDuration) {
    finishBonus();
    return;
  }
  driveMotion(dt, Infinity);
  camera = Math.max(0, player.x - 118);
  dialogueTime -= dt;
  if (dialogueTime <= 0) byId("dialogue").hidden = true;

  if (bonus.elapsed >= bonus.nextWave && remaining > 1) spawnBonusWave();
  for (const animal of bonus.animals) {
    animal.elapsed += dt;
    if (animal.hitAge >= 0) {
      animal.hitAge += dt;
      continue;
    }
    const crossing = clamp(animal.elapsed / animal.duration, 0, 1);
    animal.y = animal.direction > 0 ? 171 + crossing * 62 : 233 - crossing * 62;
    animal.x = animal.startX + (crossing - .5) * 28 * animal.direction;
    const inLane = animal.y >= 189 && animal.y <= 223;
    const relativeX = animal.x - player.x;
    if (player.speed > 24 && inLane && relativeX >= -17 && relativeX <= 54) bonusHit(animal);
  }
  bonus.animals = bonus.animals.filter((animal) => animal.hitAge >= 0 ? animal.hitAge < 1.23 : animal.elapsed < animal.duration + .18);
  const activeCombo = bonus.combo >= 2 && bonus.elapsed - bonus.lastHit < 1.38;
  const message = activeCombo ? "Combo ×" + bonus.combo + "  •  100 pontos por tatu" : stages[3].objective;
  if (byId("objective").textContent !== message) byId("objective").textContent = message;
  music();
}

function update(dt) {
  if (mode === "crash") {
    updateCrash(dt);
    return;
  }
  if (mode === "pickup") {
    updatePickup(dt);
    return;
  }
  if (mode === "celebrate") {
    updateCelebration(dt);
    return;
  }
  if (mode === "finale") {
    updateFinale(dt);
    return;
  }
  if (mode !== "play") return;
  const stage = stages[phase];
  if (phase === 0) {
    updateRoad(dt, stage);
    return;
  }
  if (phase === 2 && thirdBeat === "drive") {
    updateThirdDrive(dt);
    return;
  }
  if (phase === 3) {
    updateBonus(dt);
    return;
  }

  const horizontal = Number(held("right")) - Number(held("left"));
  player.speed += (horizontal * 179 - player.speed) * Math.min(1, dt * 14);
  if (horizontal) player.direction = horizontal;
  player.x = clamp(player.x + dt * player.speed, 46, stage.length - 19);
  if (player.height > 0 || player.velocity > 0) {
    player.height = Math.max(0, player.height + player.velocity * dt);
    player.velocity -= 900 * dt;
    if (player.height === 0) player.velocity = 0;
  }
  player.reach = Math.max(0, player.reach - dt);
  player.invulnerable = Math.max(0, player.invulnerable - dt);

  if (!player.invulnerable) {
    for (const [x, kind] of stage.obstacles) {
      const size = obstacleSizes[kind];
      if (Math.abs(player.x - x) < size.w / 2 + 8 && player.height < size.h) {
        loseLife(x, size);
        break;
      }
    }
  }
  if (mode !== "play") return;
  camera = clamp(player.x - 145, 0, stage.length - (phase === 2 ? 315 : 235));
  noticeTime = Math.max(0, noticeTime - dt);
  irritation = Math.max(0, irritation - dt);
  dialogueTime -= dt;
  if (dialogueTime <= 0) byId("dialogue").hidden = true;
  const nextObjective = phase === 1 ? updatePasture(dt, stage) : updatePursuit(dt, stage);
  if (mode !== "play") return;
  const message = noticeTime > 0 ? notice : nextObjective;
  if (byId("objective").textContent !== message) byId("objective").textContent = message;
  const distance = (player.x - 85) / (stage.length - 105);
  const completion = phase === 1 ? distance * .78 + (burrowIndex / stage.burrows.length) * .22 : distance;
  updateProgress(Math.floor(clamp(completion, 0, 1) * 100));
  music();
}

const controls = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  Space: "jump", ArrowUp: "jump", KeyW: "jump", KeyX: "catch",
  ArrowDown: "brake", KeyS: "brake", KeyB: "horn", KeyV: "voiceHorn"
};
const controlButtons = [...document.querySelectorAll("[data-control]")];
function updateControlStyles() {
  controlButtons.forEach((button) => button.classList.toggle("held", held(button.dataset.control)));
}
window.addEventListener("keydown", (event) => {
  if (event.code === "Escape" || event.code === "KeyP") {
    if (!event.repeat) togglePause();
    return;
  }
  const control = controls[event.code];
  if (!control || mode !== "play") return;
  if (event.code === "Space" && event.target.closest?.("#pause, #sound")) return;
  event.preventDefault();
  keys.set(event.code, control);
  updateControlStyles();
  if (!event.repeat) pressed(control);
});
window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
  updateControlStyles();
});
controlButtons.forEach((button) => {
  const control = button.dataset.control;
  if (control === "horn" || control === "voiceHorn") {
    button.addEventListener("click", () => pressed(control));
    return;
  }
  button.addEventListener("pointerdown", (event) => {
    if (mode !== "play" || event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, button.dataset.control);
    updateControlStyles();
    pressed(button.dataset.control);
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(name, (event) => {
      pointers.delete(event.pointerId);
      updateControlStyles();
    });
  }
  button.addEventListener("click", (event) => {
    if (event.detail === 0) pressed(button.dataset.control);
  });
});

playButton.addEventListener("click", () => {
  unlockAudio();
  effect("start");
  actionHandler();
});
stageCards.forEach((button, i) => {
  button.addEventListener("click", () => {
    if (mode === "play" || mode === "pickup" || mode === "finale" || mode === "celebrate" || mode === "crash") return;
    startStage(i);
  });
});
actionHandler = () => startStage();
byId("hearts").innerHTML = '<span aria-hidden="true">♥</span> <span aria-hidden="true">♥</span> <span aria-hidden="true">♥</span>';
resetStage();
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(.034, (now - lastFrame) / 1000);
  lastFrame = now;
  if (mode !== "pause") clock += dt;
  accent = Math.max(0, accent - dt * 1.6);
  update(dt);
  updateEngine();
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
