import * as THREE from "three";
import { poemas } from "./poemas.js";

/* =========================================================
   0. Personalização
   Troque o NOME pelo apelido de quem vai mergulhar.
   A música toca do arquivo "musica.mp3" desta pasta
   (sugestão: "Oceano", do Djavan — combina até no nome).
   ========================================================= */
const NOME = "Oceano"; // <- o apelido de quem recebe o mergulho
const IDADE = 21; // <- TROQUE pela idade que ela faz: vira o número de velinhas do bolo

document.getElementById("nomePessoa").textContent = NOME;

/* =========================================================
   1. Cena, câmera, renderizador
   Aqui não tem órbita: a viagem é VERTICAL. A câmera desce
   da superfície até o fundo conforme ela rola/arrasta.
   ========================================================= */
const PROFUNDIDADE_MAX = 118; // metros até o fundo
const PISO = -PROFUNDIDADE_MAX; // altura (y) do chão do mar

const canvas = document.querySelector(".webgl");
const scene = new THREE.Scene();

const isMobile =
  window.matchMedia("(pointer: coarse)").matches ||
  Math.min(window.innerWidth, window.innerHeight) < 700;

const sizes = { width: window.innerWidth, height: window.innerHeight };
const pixelRatio = Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2);

const camera = new THREE.PerspectiveCamera(60, sizes.width / sizes.height, 0.1, 400);
camera.position.set(0, 0, 13);
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(sizes.width, sizes.height);
renderer.setPixelRatio(pixelRatio);

scene.fog = new THREE.Fog(0x2277b3, 6, 80);

// textura de brilho suave — usada em halos, estrelas, chamas e bolhas
const texturaBrilho = (() => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d");
  const gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,0.9)");
  gr.addColorStop(0.4, "rgba(255,255,255,0.25)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
})();

/* =========================================================
   2. A cor do oceano muda com a profundidade
   Perto da superfície é azul-claro; no abismo, quase preto.
   ========================================================= */
const PARADAS_DE_COR = [
  [0, new THREE.Color(0x2277b3)],
  [25, new THREE.Color(0x155a92)],
  [55, new THREE.Color(0x0a3a68)],
  [85, new THREE.Color(0x051f3d)],
  [PROFUNDIDADE_MAX, new THREE.Color(0x020a16)],
];

const _corFundo = new THREE.Color();
function corDaProfundidade(d) {
  for (let i = 0; i < PARADAS_DE_COR.length - 1; i++) {
    const [d0, c0] = PARADAS_DE_COR[i];
    const [d1, c1] = PARADAS_DE_COR[i + 1];
    if (d <= d1) {
      const t = THREE.MathUtils.clamp((d - d0) / (d1 - d0), 0, 1);
      return _corFundo.copy(c0).lerp(c1, t);
    }
  }
  return _corFundo.copy(PARADAS_DE_COR[PARADAS_DE_COR.length - 1][1]);
}

/* =========================================================
   3. A superfície vista de baixo + raios de sol
   Só aparecem perto do topo; vão sumindo conforme desce.
   ========================================================= */
// Superfície: um teto de luz ondulando
const superficieMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 }, uFade: { value: 1 } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uFade;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 90.0;
      // duas ondas cruzadas fazem o brilho "caustico" da superfície
      float a = sin(p.x * 0.9 + uTime * 0.8) * sin(p.y * 1.1 - uTime * 0.6);
      float b = sin((p.x + p.y) * 0.5 + uTime * 0.5);
      float brilho = pow(max(a * b, 0.0), 1.5);
      gl_FragColor = vec4(vec3(0.75, 0.92, 1.0) * brilho, brilho * 0.5 * uFade);
    }
  `,
});
{
  const geo = new THREE.PlaneGeometry(400, 400);
  const teto = new THREE.Mesh(geo, superficieMat);
  teto.rotation.x = Math.PI / 2;
  teto.position.y = 5;
  scene.add(teto);
}

// Raios de sol atravessando a água
const raiosMats = [];
{
  for (let i = 0; i < 9; i++) {
    const largura = 2.5 + Math.random() * 4.5;
    const geo = new THREE.PlaneGeometry(largura, 36);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uFade: { value: 1 },
        uFase: { value: Math.random() * Math.PI * 2 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFade;
        uniform float uFase;
        varying vec2 vUv;
        void main() {
          // mais claro no topo, esvaindo pra baixo; oscila devagar
          float vertical = pow(vUv.y, 2.2);
          float lateral = sin(vUv.x * 3.1416);
          float oscila = 0.6 + 0.4 * sin(uTime * 0.5 + uFase);
          float a = vertical * lateral * oscila * 0.16 * uFade;
          gl_FragColor = vec4(vec3(0.7, 0.9, 1.0), a);
        }
      `,
    });
    const raio = new THREE.Mesh(geo, mat);
    const ang = (i / 9) * Math.PI * 2 + Math.random() * 0.5;
    const dist = 5 + Math.random() * 7;
    raio.position.set(Math.cos(ang) * dist, -11, Math.sin(ang) * dist);
    raio.rotation.y = ang + Math.PI / 2;
    raio.rotation.z = (Math.random() - 0.5) * 0.22; // levemente inclinado
    scene.add(raio);
    raiosMats.push(mat);
  }
}

/* =========================================================
   3b. O céu da noite em que ela nasceu
   Perto da superfície, olhando pra cima através da água,
   dá pra ver a constelação de LEÃO — o signo dela —
   brilhando dourada entre as outras estrelas.
   ========================================================= */
const ceuMateriais = []; // tudo que esmaece conforme ela desce
{
  // estrelas principais de Leão (forma aproximada da constelação:
  // a "foice" — Régulus na base — e o corpo até Denébola)
  const LEO = [
    [0.0, 0.0],    // 0 Régulus
    [0.06, 0.33],  // 1 Eta
    [0.16, 0.52],  // 2 Algieba
    [0.34, 0.66],  // 3 Zeta
    [0.52, 0.62],  // 4 Mu
    [0.63, 0.47],  // 5 Épsilon
    [-0.5, 0.42],  // 6 Zosma
    [-0.45, 0.1],  // 7 Chertan
    [-0.9, 0.32],  // 8 Denébola
  ];
  const LIGACOES = [
    [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], // a foice
    [2, 6], [6, 8], [8, 7], [7, 0], [7, 6], // o corpo
  ];
  const ESC = 30;
  const centro = new THREE.Vector3(2, 30, -36);
  const pos3 = LEO.map(
    ([x, y]) => new THREE.Vector3(centro.x + x * ESC, centro.y + y * ESC * 0.6, centro.z - y * 5)
  );

  // as estrelas da constelação (Régulus, a primeira, é a maior)
  pos3.forEach((p, i) => {
    const mat = new THREE.SpriteMaterial({
      map: texturaBrilho,
      color: 0xffe2a8,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.position.copy(p);
    s.scale.setScalar(i === 0 ? 4.2 : 2.4 + Math.random() * 0.8);
    scene.add(s);
    ceuMateriais.push({ mat, alvo: 0.95 });
  });

  // as linhas que desenham o Leão
  const ptsLinhas = [];
  for (const [a, b] of LIGACOES) ptsLinhas.push(pos3[a], pos3[b]);
  const gLin = new THREE.BufferGeometry().setFromPoints(ptsLinhas);
  const mLin = new THREE.LineBasicMaterial({
    color: 0xd9c389,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  scene.add(new THREE.LineSegments(gLin, mLin));
  ceuMateriais.push({ mat: mLin, alvo: 0.32 });

  // estrelas de fundo espalhadas pelo mesmo céu
  const nFundo = 90;
  const pf = new Float32Array(nFundo * 3);
  for (let i = 0; i < nFundo; i++) {
    pf[i * 3] = centro.x + (Math.random() - 0.5) * 110;
    pf[i * 3 + 1] = centro.y + (Math.random() - 0.3) * 40;
    pf[i * 3 + 2] = centro.z + (Math.random() - 0.5) * 30;
  }
  const gF = new THREE.BufferGeometry();
  gF.setAttribute("position", new THREE.BufferAttribute(pf, 3));
  const mF = new THREE.PointsMaterial({
    size: 0.5,
    map: texturaBrilho,
    color: 0xdfeeff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  scene.add(new THREE.Points(gF, mF));
  ceuMateriais.push({ mat: mF, alvo: 0.75 });
}

/* =========================================================
   4. Partículas: "neve marinha" caindo e bolhas subindo
   As partículas dão volume à água — e seguem a câmera
   (dão a volta por cima/por baixo) pra nunca acabarem.
   ========================================================= */
function criarParticulas({ n, tamanho, cor, sobe, alpha }) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(n * 3);
  const escala = new Float32Array(n);
  const vel = new Float32Array(n);
  const fase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    p[i * 3] = (Math.random() - 0.5) * 70;
    p[i * 3 + 1] = Math.random() * 60;
    p[i * 3 + 2] = (Math.random() - 0.5) * 50;
    escala[i] = tamanho * (0.6 + Math.random() * 0.8);
    vel[i] = sobe ? 2 + Math.random() * 3 : 0.25 + Math.random() * 0.45;
    fase[i] = Math.random() * Math.PI * 2;
  }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("aScale", new THREE.BufferAttribute(escala, 1));
  g.setAttribute("aVel", new THREE.BufferAttribute(vel, 1));
  g.setAttribute("aFase", new THREE.BufferAttribute(fase, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uCamY: { value: 0 },
      uPix: { value: pixelRatio },
      uCor: { value: new THREE.Color(cor) },
      uAlpha: { value: alpha },
      uSobe: { value: sobe ? 1.0 : -1.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uCamY;
      uniform float uPix;
      uniform float uSobe;
      attribute float aScale;
      attribute float aVel;
      attribute float aFase;
      void main() {
        // desloca no tempo e "enrola" em volta da câmera (faixa de 60m)
        float y = position.y + uTime * aVel * uSobe;
        float rel = mod(y - uCamY + 30.0, 60.0) - 30.0;
        vec3 p = vec3(
          position.x + sin(uTime * 0.3 + aFase) * 1.1,
          uCamY + rel,
          position.z
        );
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aScale * uPix * (16.0 / -mv.z);
      }
    `,
    fragmentShader: `
      uniform vec3 uCor;
      uniform float uAlpha;
      void main() {
        float d = distance(gl_PointCoord, vec2(0.5));
        float a = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(uCor, a * uAlpha);
      }
    `,
  });
  const pontos = new THREE.Points(g, mat);
  scene.add(pontos);
  return mat;
}

const neveMat = criarParticulas({
  n: isMobile ? 550 : 1100,
  tamanho: 5,
  cor: 0xcfe8ff,
  sobe: false,
  alpha: 0.35,
});
const bolhasMat = criarParticulas({
  n: isMobile ? 100 : 190,
  tamanho: 9,
  cor: 0xbfe9ff,
  sobe: true,
  alpha: 0.22,
});

/* =========================================================
   5. Cardumes de peixes
   Peixinhos simples nadando em círculos, cada cardume numa
   profundidade — companhia pro caminho até o fundo.
   ========================================================= */
const cardumes = [
  { y: -28, raio: 9, vel: 0.30, n: 26, fase: 0.0, sentido: 1 },
  { y: -52, raio: 7, vel: 0.24, n: 22, fase: 2.1, sentido: -1 },
  { y: -74, raio: 10, vel: 0.20, n: 24, fase: 4.0, sentido: 1 },
];
// estado do "susto": quando ela toca perto, o cardume dispara
for (const c of cardumes) {
  c.susto = 0;
  c.sustoAlvo = 0;
  c.faseExtra = 0;
}
const TOTAL_PEIXES = cardumes.reduce((s, c) => s + c.n, 0);

const peixeGeo = new THREE.ConeGeometry(0.09, 0.45, 5);
peixeGeo.rotateZ(-Math.PI / 2); // aponta pro +x (direção do nado)
const peixeMat = new THREE.MeshBasicMaterial({
  color: 0x9fd0ef,
  transparent: true,
  opacity: 0.85,
  fog: true,
});
const peixes = new THREE.InstancedMesh(peixeGeo, peixeMat, TOTAL_PEIXES);
scene.add(peixes);

const _dummy = new THREE.Object3D();
const _alvoPeixe = new THREE.Vector3();
const desviosPeixes = [];
for (let i = 0; i < TOTAL_PEIXES; i++) {
  desviosPeixes.push(
    new THREE.Vector3(
      (Math.random() - 0.5) * 2.6,
      (Math.random() - 0.5) * 1.6,
      (Math.random() - 0.5) * 2.6
    )
  );
}

function nadarPeixes(t, dt) {
  let idx = 0;
  for (const c of cardumes) {
    // o susto sobe rápido (disparada) e passa devagar
    c.susto += (c.sustoAlvo - c.susto) * Math.min(1, dt * 6);
    c.sustoAlvo = Math.max(0, c.sustoAlvo - dt * 0.55);
    c.faseExtra += dt * c.susto * 2.4;
    const raio = c.raio * (1 + c.susto * 0.35);
    for (let i = 0; i < c.n; i++) {
      const a = (t * c.vel + i * 0.16 + c.fase + c.faseExtra) * c.sentido;
      const x = Math.cos(a) * raio;
      const z = Math.sin(a) * raio;
      const y = c.y + Math.sin(t * 0.7 + i * 1.3) * 0.5;
      const d = desviosPeixes[idx];
      _dummy.position.set(x + d.x, y + d.y, z + d.z);
      // olha pra frente na tangente do círculo
      _alvoPeixe.set(
        x - Math.sin(a) * c.sentido + d.x,
        y + d.y,
        z + Math.cos(a) * c.sentido + d.z
      );
      _dummy.lookAt(_alvoPeixe);
      _dummy.rotateY(-Math.PI / 2); // o cone aponta +x, o lookAt aponta +z
      _dummy.updateMatrix();
      peixes.setMatrixAt(idx, _dummy.matrix);
      idx++;
    }
  }
  peixes.instanceMatrix.needsUpdate = true;
}

/* =========================================================
   6. A baleia
   Uma sombra enorme e mansa que cruza o crepúsculo de vez
   em quando — pra dar aquele frio bom na barriga.
   ========================================================= */
const baleia = new THREE.Group();
{
  const corpo = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x0e2a44, fog: true })
  );
  corpo.scale.set(3.6, 1.15, 1.2);
  baleia.add(corpo);

  const cauda = new THREE.Group();
  const fluke = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x0e2a44, fog: true })
  );
  fluke.scale.set(0.9, 0.14, 1.9);
  fluke.position.x = -0.8;
  cauda.add(fluke);
  cauda.position.x = -3.6;
  baleia.add(cauda);
  baleia.userData.cauda = cauda;

  for (const lado of [-1, 1]) {
    const nadadeira = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 6),
      new THREE.MeshBasicMaterial({ color: 0x0e2a44, fog: true })
    );
    nadadeira.scale.set(1.1, 0.1, 0.5);
    nadadeira.position.set(0.7, -0.5, lado * 1.05);
    nadadeira.rotation.x = lado * 0.5;
    baleia.add(nadadeira);
  }
  baleia.position.set(-80, -58, -30);
  scene.add(baleia);
}

function nadarBaleia(t) {
  const ciclo = 150; // percurso completo em unidades
  const x = -75 + ((t * 2.2) % ciclo);
  baleia.position.x = x;
  baleia.position.y = -58 + Math.sin(t * 0.35) * 3;
  baleia.rotation.z = Math.sin(t * 0.35) * 0.06;
  baleia.userData.cauda.rotation.z = Math.sin(t * 1.7) * 0.3;
}

/* =========================================================
   7. As águas-vivas
   Azuis carregam os poemas; DOURADAS carregam as frases de
   vocês duas. Elas ficam espalhadas numa espiral que
   acompanha a descida — é impossível descer sem encontrá-las.
   ========================================================= */
function criarAguaViva(corHex, escala) {
  const grupo = new THREE.Group();
  const cor = new THREE.Color(corHex);
  const fase = Math.random() * Math.PI * 2;

  // o "sino" translúcido que pulsa
  const matSino = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uCor: { value: cor },
      uTime: { value: 0 },
      uFase: { value: fase },
      uBrilho: { value: 1 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uFase;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec3 p = position;
        float pulso = sin(uTime * 1.8 + uFase);
        p.xz *= 1.0 + 0.10 * pulso * (1.0 - p.y); // a borda pulsa mais
        p.y  *= 1.0 - 0.06 * pulso;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uCor;
      uniform float uBrilho;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
        float a = (0.10 + fres * 0.85) * uBrilho;
        vec3 col = uCor * (0.55 + fres * 1.25);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const sino = new THREE.Mesh(
    new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    matSino
  );
  grupo.add(sino);

  // tentáculos que balançam (linhas com onda no shader)
  const STRANDS = 7;
  const SEGS = 9;
  const COMP = 2.1;
  const pos = [];
  const aT = [];
  const aFase = [];
  for (let s = 0; s < STRANDS; s++) {
    const ang = (s / STRANDS) * Math.PI * 2;
    const r = 0.42;
    const fs = Math.random() * Math.PI * 2;
    for (let j = 0; j < SEGS; j++) {
      for (const jj of [j, j + 1]) {
        const t = jj / SEGS;
        pos.push(Math.cos(ang) * r * (1 - t * 0.35), -t * COMP, Math.sin(ang) * r * (1 - t * 0.35));
        aT.push(t);
        aFase.push(fs);
      }
    }
  }
  const gTent = new THREE.BufferGeometry();
  gTent.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  gTent.setAttribute("aT", new THREE.BufferAttribute(new Float32Array(aT), 1));
  gTent.setAttribute("aFase", new THREE.BufferAttribute(new Float32Array(aFase), 1));
  const matTent = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uCor: { value: cor },
      uTime: { value: 0 },
      uBrilho: { value: 1 },
    },
    vertexShader: `
      uniform float uTime;
      attribute float aT;
      attribute float aFase;
      varying float vT;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 2.1 + aFase + p.y * 2.0) * 0.30 * aT;
        p.z += cos(uTime * 1.6 + aFase + p.y * 1.7) * 0.24 * aT;
        vT = aT;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uCor;
      uniform float uBrilho;
      varying float vT;
      void main() {
        gl_FragColor = vec4(uCor * 1.15, (1.0 - vT) * 0.5 * uBrilho);
      }
    `,
  });
  grupo.add(new THREE.LineSegments(gTent, matTent));

  // halo de luz
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texturaBrilho,
      color: corHex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.45,
    })
  );
  halo.scale.setScalar(3.4);
  halo.position.y = 0.15;
  grupo.add(halo);

  grupo.scale.setScalar(escala);
  return { grupo, matSino, matTent, halo, fase };
}

// ----- monta a lista de itens (um poema por água-viva) -----
const itens = poemas.map((p, i) => ({
  tipo: "poema",
  conta: `poema ${i + 1} de ${poemas.length}`,
  titulo: p.titulo,
  versos: p.versos,
  rotulo: p.titulo,
}));

// ----- cria uma água-viva pra cada item, numa espiral que desce -----
const aguasVivas = [];
const N = itens.length;
{
  const topo = -16;
  const fundoUtil = -102;
  const passo = (fundoUtil - topo) / (N - 1);
  for (let i = 0; i < N; i++) {
    const cor = new THREE.Color().setHSL(0.52 + Math.random() * 0.07, 0.85, 0.62).getHex();
    const av = criarAguaViva(cor, 0.9 + Math.random() * 0.25);

    const ang = i * 2.35 + Math.random() * 0.5;
    const raio = 3.4 + Math.random() * 2.4;
    // em tela de celular (em pé), aperta a espiral pra caber na largura
    const apertoX = sizes.width < sizes.height ? 0.42 : 1;
    av.ancora = new THREE.Vector3(
      Math.cos(ang) * raio * apertoX,
      topo + passo * i + (Math.random() - 0.5) * 1.6,
      Math.sin(ang) * raio * 0.65
    );
    av.grupo.position.copy(av.ancora);
    scene.add(av.grupo);
    aguasVivas.push(av);
  }
}

function flutuarAguasVivas(t) {
  for (let i = 0; i < N; i++) {
    const av = aguasVivas[i];
    const g = av.grupo;
    g.position.x = av.ancora.x + Math.cos(t * 0.14 + av.fase) * 0.8;
    g.position.y = av.ancora.y + Math.sin(t * 0.45 + av.fase) * 0.8;
    g.position.z = av.ancora.z + Math.sin(t * 0.11 + av.fase * 2.0) * 0.6;
    g.rotation.x = Math.sin(t * 0.5 + av.fase) * 0.12;
    g.rotation.z = Math.cos(t * 0.4 + av.fase) * 0.12;

    // brilho: mais forte quando é a selecionada ou a que está sob o dedo
    let brilho = 1;
    if (i === poemaAtual) brilho = 2.0;
    else if (i === hoverId || i === guiaId) brilho = 1.55;
    brilho += festaBrilho * 0.45; // a festa das velinhas acende todas
    av.matSino.uniforms.uBrilho.value = brilho;
    av.matTent.uniforms.uBrilho.value = brilho;
    av.halo.material.opacity = 0.3 + 0.15 * brilho + 0.08 * Math.sin(t * 2 + av.fase);

    av.matSino.uniforms.uTime.value = t;
    av.matTent.uniforms.uTime.value = t;
  }
}

/* =========================================================
   8. O fundo do mar: areia, pedras e A PÉROLA
   ========================================================= */
{
  const areia = new THREE.Mesh(
    new THREE.CircleGeometry(90, 40),
    new THREE.MeshBasicMaterial({ color: 0x0c1c30, fog: true })
  );
  areia.rotation.x = -Math.PI / 2;
  areia.position.y = PISO;
  scene.add(areia);

  for (let i = 0; i < 7; i++) {
    const pedra = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 7),
      new THREE.MeshBasicMaterial({ color: 0x081625, fog: true })
    );
    const ang = Math.random() * Math.PI * 2;
    const dist = 9 + Math.random() * 20;
    pedra.scale.set(1 + Math.random() * 2.2, 0.6 + Math.random() * 0.9, 1 + Math.random() * 1.8);
    // sempre atrás/ao lado da pérola (z negativo) — nunca na frente da câmera
    pedra.position.set(
      Math.cos(ang) * dist,
      PISO + pedra.scale.y * 0.4,
      -3 - Math.abs(Math.sin(ang)) * dist * 0.8
    );
    scene.add(pedra);
  }
}

// A pérola — o presente esperando no fundo
const perolaMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: `
    varying vec3 vN;
    varying vec3 vV;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
      vV = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec3 vN;
    varying vec3 vV;
    void main() {
      float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.4);
      // madrepérola: branco com beirada azulada e um rosa tímido
      vec3 col = mix(vec3(0.97, 0.95, 0.92), vec3(0.72, 0.84, 1.0), fres);
      col += vec3(1.0, 0.62, 0.78) * pow(fres, 3.0) * 0.5;
      col *= 0.92 + 0.10 * sin(uTime * 1.6); // respira devagarinho
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const perola = new THREE.Mesh(new THREE.SphereGeometry(1.15, 32, 32), perolaMat);
perola.position.set(0, PISO + 1.35, 0);
scene.add(perola);

// halo dourado da pérola + luz no chão
const perolaHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: texturaBrilho,
    color: 0xffe6b0,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.6,
  })
);
perolaHalo.scale.setScalar(8);
perolaHalo.position.copy(perola.position);
scene.add(perolaHalo);

{
  const luzChao = new THREE.Mesh(
    new THREE.CircleGeometry(4.5, 32),
    new THREE.MeshBasicMaterial({
      map: texturaBrilho,
      color: 0xffe6b0,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.35,
    })
  );
  luzChao.rotation.x = -Math.PI / 2;
  luzChao.position.set(0, PISO + 0.05, 0);
  scene.add(luzChao);
}

/* =========================================================
   8b. O bolo de aniversário do fundo do mar
   Um bolo de coral com uma velinha pra cada ano dela.
   Dá pra apagar soprando no microfone — ou tocando nelas.
   Quando a última apaga, o oceano inteiro faz a festa.
   ========================================================= */
const bolo = new THREE.Group();
const velas = [];
{
  const corBolo = new THREE.MeshBasicMaterial({ color: 0x27405f, fog: true });
  const corBoloClaro = new THREE.MeshBasicMaterial({ color: 0x3b5a80, fog: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.75, 24), corBolo);
  base.position.y = 0.38;
  bolo.add(base);
  const glace = new THREE.Mesh(
    new THREE.CylinderGeometry(1.37, 1.37, 0.12, 24),
    new THREE.MeshBasicMaterial({ color: 0x7fb3d9, fog: true })
  );
  glace.position.y = 0.78;
  bolo.add(glace);
  const topo = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.55, 24), corBoloClaro);
  topo.position.y = 1.1;
  bolo.add(topo);

  const corVela = new THREE.MeshBasicMaterial({ color: 0xf6ead8, fog: true });
  for (let i = 0; i < IDADE; i++) {
    const ang = (i / IDADE) * Math.PI * 2;
    const raio = IDADE > 1 ? 0.55 : 0;
    const vela = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8), corVela);
    vela.position.set(Math.cos(ang) * raio, 1.58, Math.sin(ang) * raio);
    bolo.add(vela);

    const chama = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texturaBrilho,
        color: 0xffb347,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.9,
      })
    );
    chama.position.set(vela.position.x, vela.position.y + 0.34, vela.position.z);
    chama.scale.setScalar(0.34);
    bolo.add(chama);
    velas.push({ vela, chama, acesa: true, fase: Math.random() * Math.PI * 2 });
  }
  // em tela de celular (em pé) o bolo fica mais perto do centro,
  // senão sai da moldura estreita e ela nunca encontra as velinhas
  if (sizes.width < sizes.height) bolo.position.set(2.1, PISO, -0.8);
  else bolo.position.set(5.2, PISO, 2.4);
  scene.add(bolo);
}

let festaBrilho = 0; // acende o oceano inteiro quando as velas apagam
let festaFeita = false;
const _corFesta = new THREE.Color(0xffd678);
const _posVela = new THREE.Vector3();

function apagarVela(v) {
  if (!v.acesa) return;
  v.acesa = false;
  v.chama.visible = false;
  _posVela.copy(v.chama.position);
  bolo.localToWorld(_posVela);
  criarBolhas(_posVela, { n: 10, tamanho: 0.1, dur: 1.6, forca: 0.5 });
  if (!festaFeita && velas.every((x) => !x.acesa)) {
    festaFeita = true;
    festaBrilho = 4;
    _posVela.set(0, 1.4, 0);
    bolo.localToWorld(_posVela);
    criarBolhas(_posVela, { n: 260, cor: 0xffd678, tamanho: 0.3, dur: 6, forca: 1.7 });
    avisar(`feliz aniversário, ${NOME} ✦`);
  }
}

function apagarVelaPerto(x, y) {
  let melhor = null;
  let melhorD = 80;
  for (const v of velas) {
    if (!v.acesa) continue;
    _posVela.copy(v.chama.position);
    bolo.localToWorld(_posVela);
    const dist = _posVela.distanceTo(camera.position);
    _posVela.project(camera);
    if (_posVela.z >= 1 || dist > 30) continue;
    const sx = (_posVela.x * 0.5 + 0.5) * sizes.width;
    const sy = (-_posVela.y * 0.5 + 0.5) * sizes.height;
    const d = Math.hypot(sx - x, sy - y);
    if (d < melhorD) {
      melhorD = d;
      melhor = v;
    }
  }
  if (melhor) apagarVela(melhor);
  return melhor !== null;
}

// ----- soprar no microfone apaga as velinhas -----
// (o navegador só libera o microfone em https ou localhost;
// se não rolar, tocar nas velinhas funciona do mesmo jeito)
let micAnalyser = null;
let micTentado = false;
let micDados = null;
let soproAcumulado = 0;
let proximoSopro = 0;

async function ligarMicrofone() {
  micTentado = true;
  if (!navigator.mediaDevices) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const fonte = ctx.createMediaStreamSource(stream);
    micAnalyser = ctx.createAnalyser();
    micAnalyser.fftSize = 512;
    micDados = new Uint8Array(micAnalyser.fftSize);
    fonte.connect(micAnalyser);
  } catch (_) {
    /* sem microfone, sem problema: toque apaga as velas */
  }
}

function escutarSopro(t, dt) {
  if (!micAnalyser || festaFeita) return;
  micAnalyser.getByteTimeDomainData(micDados);
  let soma = 0;
  for (let i = 0; i < micDados.length; i++) {
    const d = (micDados[i] - 128) / 128;
    soma += d * d;
  }
  const rms = Math.sqrt(soma / micDados.length);
  if (rms > 0.22) soproAcumulado += dt;
  else soproAcumulado = Math.max(0, soproAcumulado - dt * 2);
  // sopro contínuo apaga as velas em sequência, rapidinho
  if (soproAcumulado > 0.12 && t > proximoSopro) {
    const acesa = velas.find((v) => v.acesa);
    if (acesa) apagarVela(acesa);
    proximoSopro = t + 0.14;
  }
}

/* =========================================================
   8c. A fenda na areia — o fundo do mar dá nas estrelas
   Uma rachadura com luz de outro mundo saindo de dentro.
   Tocar nela abre o portal pros outros presentes.
   ========================================================= */
const fenda = new THREE.Group();
{
  const luz = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 2.2),
    new THREE.MeshBasicMaterial({
      map: texturaBrilho,
      color: 0xb9a7ff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.75,
    })
  );
  luz.rotation.x = -Math.PI / 2;
  fenda.add(luz);

  const nucleo = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.55),
    new THREE.MeshBasicMaterial({
      map: texturaBrilho,
      color: 0xfff6ff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.95,
    })
  );
  nucleo.rotation.x = -Math.PI / 2;
  nucleo.position.y = 0.02;
  fenda.add(nucleo);
  // no celular a fenda também se aproxima do centro pra caber na tela
  if (sizes.width < sizes.height) fenda.position.set(-2.8, PISO + 0.06, -2.5);
  else fenda.position.set(-6.2, PISO + 0.06, -1.5);
  fenda.rotation.y = 0.5;
  scene.add(fenda);
}

// faíscas de "poeira estelar" escapando da fenda de vez em quando
setInterval(() => {
  if (!viagemComecou || profundidade < 95) return;
  const p = fenda.position.clone();
  p.y += 0.3;
  criarBolhas(p, { n: 6, cor: 0xcdb8ff, tamanho: 0.12, dur: 2.4, forca: 0.5 });
}, 1700);

const portalEl = document.getElementById("portal");
let portalDescoberto = false;

function abrirPortal() {
  portalEl.classList.add("aberta");
  portalEl.setAttribute("aria-hidden", "false");
  if (!portalDescoberto) {
    portalDescoberto = true;
    avisar("você achou a passagem pros outros universos ✦");
  }
}
document.getElementById("fecharPortal").addEventListener("click", () => {
  portalEl.classList.remove("aberta");
  portalEl.setAttribute("aria-hidden", "true");
});
portalEl.addEventListener("click", (e) => {
  if (e.target === portalEl) portalEl.classList.remove("aberta");
});

// posição na tela de um objeto qualquer (bolo, fenda...)
const _proj = new THREE.Vector3();
function pertoDoObjeto(obj, x, y, raioPx, distanciaMax) {
  obj.getWorldPosition(_proj);
  const dist = _proj.distanceTo(camera.position);
  _proj.project(camera);
  if (_proj.z >= 1 || dist > distanciaMax) return false;
  const sx = (_proj.x * 0.5 + 0.5) * sizes.width;
  const sy = (-_proj.y * 0.5 + 0.5) * sizes.height;
  return Math.hypot(sx - x, sy - y) < raioPx;
}

/* =========================================================
   8d. Os fogos de artifício dela
   Segurar o dedo parado carrega uma esfera de luz;
   soltar lança um foguete de bolhas que explode em
   coração, estrela ou espiral — só ela comanda.
   ========================================================= */
const FORMAS_FOGO = ["coracao", "estrela", "espiral"];
const CORES_FOGO = [0xffd678, 0x7cd4ff, 0xff9ad5];
let formaAtual = 0;
let carga = null; // { sprite, inicio, x, y }
let cargaTimer = null;
const foguetes = [];

function pontosDaForma(nome, n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    let x = 0;
    let y = 0;
    if (nome === "coracao") {
      x = (16 * Math.pow(Math.sin(t), 3)) / 16;
      y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
    } else if (nome === "estrela") {
      const pico = 0.55 + 0.45 * Math.cos(5 * t); // 5 pontas
      x = Math.cos(t) * pico;
      y = Math.sin(t) * pico;
    } else {
      const r = 0.15 + (i / n) * 0.9;
      x = Math.cos(t * 3) * r;
      y = Math.sin(t * 3) * r;
    }
    pts.push(new THREE.Vector3(x, y, (Math.random() - 0.5) * 0.25));
  }
  return pts;
}

function pontoNaAgua(x, y, distancia) {
  const v = new THREE.Vector3((x / sizes.width) * 2 - 1, -(y / sizes.height) * 2 + 1, 0.5).unproject(
    camera
  );
  const dir = v.sub(camera.position).normalize();
  return camera.position.clone().addScaledVector(dir, distancia);
}

function iniciarCarga(x, y) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texturaBrilho,
      color: CORES_FOGO[formaAtual % CORES_FOGO.length],
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.9,
    })
  );
  sprite.position.copy(pontoNaAgua(x, y, 9));
  sprite.scale.setScalar(0.4);
  scene.add(sprite);
  carga = { sprite, inicio: clock.getElapsedTime(), x, y };
}

function cancelarCarga() {
  if (!carga) return;
  carga.sprite.material.dispose();
  scene.remove(carga.sprite);
  carga = null;
}

function lancarFogo() {
  if (!carga) return;
  const origem = carga.sprite.position.clone();
  const cor = CORES_FOGO[formaAtual % CORES_FOGO.length];
  const forma = FORMAS_FOGO[formaAtual % FORMAS_FOGO.length];
  formaAtual++;
  cancelarCarga();
  foguetes.push({
    sprite: (() => {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: texturaBrilho,
          color: cor,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      s.position.copy(origem);
      s.scale.setScalar(0.5);
      scene.add(s);
      return s;
    })(),
    de: origem,
    ate: origem.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 7.5, 0)),
    vida: 0,
    dur: 0.7,
    cor,
    forma,
  });
}

function explodirFogo(centro, cor, forma) {
  const n = 130;
  const alvos = pontosDaForma(forma, n);
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(n * 3);
  const vel = [];
  for (let i = 0; i < n; i++) {
    p[i * 3] = centro.x;
    p[i * 3 + 1] = centro.y;
    p[i * 3 + 2] = centro.z;
    vel.push(
      alvos[i]
        .clone()
        .multiplyScalar(4.6)
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 0.3,
            (Math.random() - 0.5) * 0.3,
            (Math.random() - 0.5) * 0.3
          )
        )
    );
  }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.22,
    map: texturaBrilho,
    color: cor,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 1,
  });
  const pontos = new THREE.Points(g, mat);
  scene.add(pontos);
  // arrasto: as partículas desenham a forma e vão parando na água
  explosoes.push({ pontos, vel, vida: 0, dur: 2.6, arrasto: 2.2 });
}

function atualizarFoguetes(dt) {
  for (let i = foguetes.length - 1; i >= 0; i--) {
    const f = foguetes[i];
    f.vida += dt;
    const p = Math.min(f.vida / f.dur, 1);
    const suave = 1 - Math.pow(1 - p, 2);
    f.sprite.position.lerpVectors(f.de, f.ate, suave);
    if (p >= 1) {
      explodirFogo(f.ate, f.cor, f.forma);
      f.sprite.material.dispose();
      scene.remove(f.sprite);
      foguetes.splice(i, 1);
    }
  }
}

/* =========================================================
   9. O mergulho: rolar / arrastar / setas controlam a descida
   ========================================================= */
let profundidade = 0;
let profundidadeAlvo = 0;
let autoDescendo = false;
let jaMergulhou = false;

function mudarProfundidade(delta) {
  if (!viagemComecou) return;
  autoDescendo = false;
  profundidadeAlvo = THREE.MathUtils.clamp(profundidadeAlvo + delta, 0, PROFUNDIDADE_MAX);
  if (profundidadeAlvo > 10 && !jaMergulhou) {
    jaMergulhou = true;
    document.getElementById("mergulhe").classList.remove("visivel");
  }
}

window.addEventListener(
  "wheel",
  (e) => {
    if (document.getElementById("dedicatoria").classList.contains("aberta")) return;
    mudarProfundidade(e.deltaY * 0.055);
  },
  { passive: true }
);

// arrastar mergulha · toque rápido abre · segurar parado carrega um fogo
let down = null;
let ultimoY = 0;
canvas.addEventListener("pointerdown", (e) => {
  down = { x: e.clientX, y: e.clientY, t: Date.now(), arrastando: false };
  ultimoY = e.clientY;
  clearTimeout(cargaTimer);
  cargaTimer = setTimeout(() => {
    if (down && !down.arrastando && viagemComecou) iniciarCarga(down.x, down.y);
  }, 430);
});
canvas.addEventListener("pointermove", (e) => {
  // se o dedo/botão soltou fora do canvas, o "up" nunca chega —
  // sem essa checagem o arrasto ficaria preso pra sempre
  if (down && e.buttons === 0) down = null;
  if (down) {
    // uma zona morta de 10px separa "segurar" de "arrastar"
    if (!down.arrastando && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) {
      down.arrastando = true;
      clearTimeout(cargaTimer);
      cancelarCarga();
      ultimoY = e.clientY;
    }
    if (down.arrastando) {
      // dedo subindo = descer (como rolar uma página)
      mudarProfundidade((ultimoY - e.clientY) * 0.09);
      ultimoY = e.clientY;
    }
  }
  if (!isMobile && viagemComecou) {
    hoverId = itemPertoDe(e.clientX, e.clientY, RAIO_TOQUE);
    canvas.style.cursor =
      hoverId !== null || baleiaPertoDe(e.clientX, e.clientY) ? "pointer" : "grab";
  }
  // leve paralaxe com o mouse
  swayAlvo = ((e.clientX / sizes.width) - 0.5) * 1.6;
});
canvas.addEventListener("pointerup", (e) => {
  clearTimeout(cargaTimer);
  if (!down) {
    cancelarCarga();
    return;
  }
  const movido = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const rapido = Date.now() - down.t < 500;
  down = null;
  // se estava carregando um fogo, soltar = lançar
  if (carga) {
    if (movido < 14) lancarFogo();
    else cancelarCarga();
    return;
  }
  if (viagemComecou && movido < 14 && rapido) {
    const id = itemPertoDe(e.clientX, e.clientY, RAIO_TOQUE);
    if (id === "perola") abrirCarta();
    else if (id !== null) abrirPoema(id);
    else if (apagarVelaPerto(e.clientX, e.clientY)) {
      /* velinha apagada no toque */
    } else if (pertoDoObjeto(fenda, e.clientX, e.clientY, 95, 40)) abrirPortal();
    else if (baleiaPertoDe(e.clientX, e.clientY)) abrirBaleia();
    // todo toque na água solta bolhinhas
    borbulhar(e.clientX, e.clientY);
  }
});
canvas.addEventListener("pointercancel", () => {
  down = null;
  clearTimeout(cargaTimer);
  cancelarCarga();
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") mudarProfundidade(6);
  if (e.key === "ArrowUp") mudarProfundidade(-6);
  if (e.key === "PageDown") mudarProfundidade(20);
  if (e.key === "PageUp") mudarProfundidade(-20);
});

/* =========================================================
   10. Interação: achar o que está perto do dedo na tela
   (mesmo truque do Cor de Marte — distância em pixels,
   muito mais fácil de acertar no celular que raycaster)
   ========================================================= */
const RAIO_TOQUE = isMobile ? 52 : 30;
let hoverId = -1;
let guiaId = -1; // água-viva destacada com "toque aqui" até o 1º toque

const _v = new THREE.Vector3();
function posicaoNaTelaDe(obj) {
  obj.getWorldPosition(_v);
  const distancia = _v.distanceTo(camera.position);
  _v.project(camera);
  return {
    x: (_v.x * 0.5 + 0.5) * sizes.width,
    y: (-_v.y * 0.5 + 0.5) * sizes.height,
    visivel: _v.z < 1 && distancia < 46,
  };
}

// A baleia é um segredo tocável (área generosa, ela é grande)
function baleiaPertoDe(x, y) {
  _v.copy(baleia.position);
  const dist = _v.distanceTo(camera.position);
  _v.project(camera);
  if (_v.z >= 1 || dist > 95) return false;
  const sx = (_v.x * 0.5 + 0.5) * sizes.width;
  const sy = (-_v.y * 0.5 + 0.5) * sizes.height;
  return Math.hypot(sx - x, sy - y) < (isMobile ? 95 : 75);
}

function itemPertoDe(x, y, raioPx) {
  let melhor = null;
  let melhorD = raioPx;
  for (let i = 0; i < N; i++) {
    const p = posicaoNaTelaDe(aguasVivas[i].grupo);
    if (!p.visivel) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < melhorD) {
      melhorD = d;
      melhor = i;
    }
  }
  // a pérola também é tocável
  const pp = posicaoNaTelaDe(perola);
  if (pp.visivel && Math.hypot(pp.x - x, pp.y - y) < melhorD + 14) {
    return "perola";
  }
  return melhor;
}

/* =========================================================
   11. Rótulo que segue a água-viva em foco
   ========================================================= */
const rotulo = document.getElementById("rotulo");

function atualizarRotulo() {
  let alvo = null;
  let texto = "";
  if (poemaAtual >= 0) {
    alvo = aguasVivas[poemaAtual].grupo;
    texto = itens[poemaAtual].rotulo;
  } else if (hoverId !== null && hoverId !== -1 && hoverId !== "perola" && viagemComecou) {
    alvo = aguasVivas[hoverId].grupo;
    texto = itens[hoverId].rotulo;
  } else if (hoverId === "perola") {
    alvo = perola;
    texto = "✦ a pérola · toque";
  } else if (guiaId >= 0 && viagemComecou) {
    alvo = aguasVivas[guiaId].grupo;
    texto = "✦ toque aqui pra abrir";
  } else if (viagemComecou && profundidade > PROFUNDIDADE_MAX - 16 && !cartaJaAberta) {
    alvo = perola;
    texto = "✦ a pérola · toque";
  } else if (viagemComecou && profundidade > 100 && velas.some((v) => v.acesa)) {
    alvo = bolo;
    texto = "✦ sopra as velinhas (ou toca nelas)";
  } else if (viagemComecou && profundidade > 100 && !portalDescoberto) {
    alvo = fenda;
    texto = "✦ tem luz saindo da areia…";
  }
  if (!alvo) {
    rotulo.style.opacity = 0;
    return;
  }
  rotulo.style.display = "block";
  rotulo.textContent = texto;
  const p = posicaoNaTelaDe(alvo);
  // some quando a água-viva está fora da tela; senão só evita vazar nas laterais
  const fora = p.x < -20 || p.x > sizes.width + 20 || p.y < 46 || p.y > sizes.height + 20;
  rotulo.style.opacity = p.visivel && !fora ? 1 : 0;
  rotulo.style.left = THREE.MathUtils.clamp(p.x, 92, sizes.width - 92) + "px";
  rotulo.style.top = p.y + "px";
}

/* =========================================================
   12. Painel de poema / frase
   ========================================================= */
const poemaEl = document.getElementById("poema");
const poemaTitulo = document.getElementById("poemaTitulo");
const poemaCorpo = document.getElementById("poemaCorpo");
const poemaConta = document.getElementById("poemaConta");
let poemaAtual = -1;

function abrirPoema(id) {
  poemaAtual = ((id % N) + N) % N;
  guiaId = -1;
  const p = itens[poemaAtual];
  poemaEl.classList.remove("poema--extra");

  // marca esta luz como encontrada (fica salvo mesmo fechando a página)
  const primeiraVez = !lidas.has(poemaAtual);
  lidas.add(poemaAtual);
  try {
    localStorage.setItem("oceano-luzes", JSON.stringify([...lidas]));
  } catch (_) {}
  atualizarContador();
  if (primeiraVez && lidas.size === N) {
    avisar("você acendeu todas as luzes do oceano ✦");
  }

  // a câmera desce/sobe até a água-viva escolhida
  autoDescendo = false;
  profundidadeAlvo = THREE.MathUtils.clamp(
    -aguasVivas[poemaAtual].ancora.y,
    0,
    PROFUNDIDADE_MAX
  );

  poemaConta.textContent = p.conta;
  poemaTitulo.textContent = p.titulo;
  poemaEl.classList.remove("poema--nos");

  poemaCorpo.innerHTML = "";
  p.versos.forEach((linha, i) => {
    if (linha === "") {
      const espaco = document.createElement("span");
      espaco.className = "vazio";
      poemaCorpo.appendChild(espaco);
      return;
    }
    const el = document.createElement("div");
    el.className = "verso";
    el.textContent = linha;
    el.style.animationDelay = `${0.15 + i * 0.09}s`;
    poemaCorpo.appendChild(el);
  });

  poemaEl.classList.add("aberto");
  poemaEl.setAttribute("aria-hidden", "false");
}

function fecharPoema() {
  poemaEl.classList.remove("aberto");
  poemaEl.setAttribute("aria-hidden", "true");
  poemaAtual = -1;
}

// Painel de segredo (sem navegação): usado pela baleia
function abrirExtra(titulo, conta, versos) {
  poemaAtual = -1;
  poemaConta.textContent = conta;
  poemaTitulo.textContent = titulo;
  poemaEl.classList.add("poema--nos", "poema--extra");
  poemaCorpo.innerHTML = "";
  versos.forEach((linha, i) => {
    if (linha === "") {
      const espaco = document.createElement("span");
      espaco.className = "vazio";
      poemaCorpo.appendChild(espaco);
      return;
    }
    const el = document.createElement("div");
    el.className = "verso";
    el.textContent = linha;
    el.style.animationDelay = `${0.15 + i * 0.09}s`;
    poemaCorpo.appendChild(el);
  });
  poemaEl.classList.add("aberto");
  poemaEl.setAttribute("aria-hidden", "false");
}

let baleiaVista = false;
function abrirBaleia() {
  abrirExtra("a baleia ✦", "um segredo do crepúsculo", [
    "Dizem que as baleias cantam",
    "por quilômetros de escuro",
    "só pra avisar umas às outras:",
    "“ainda estou aqui”.",
    "",
    "Então, sempre que o mundo apagar,",
    "encosta o ouvido no fundo:",
    "ainda estou aqui,",
    "cantando por você.",
  ]);
  if (!baleiaVista) {
    baleiaVista = true;
    avisar("você descobriu o segredo da baleia ✦");
  }
}

document.getElementById("fecharPoema").addEventListener("click", fecharPoema);
document.getElementById("poemaProximo").addEventListener("click", () => abrirPoema(poemaAtual + 1));
document.getElementById("poemaAnterior").addEventListener("click", () => abrirPoema(poemaAtual - 1));

window.addEventListener("keydown", (e) => {
  if (poemaEl.classList.contains("aberto")) {
    if (e.key === "ArrowRight") abrirPoema(poemaAtual + 1);
    if (e.key === "ArrowLeft") abrirPoema(poemaAtual - 1);
    if (e.key === "Escape") fecharPoema();
  }
});

/* =========================================================
   13. Player da música (o pilar do mergulho)
   Toca o arquivo "musica.mp3" da pasta, em loop.
   ========================================================= */
const audio = document.getElementById("audio");

// Sem player na tela: a música apenas toca em loop, do começo ao fim.
// (Os navegadores só liberam o áudio depois de um gesto — o botão
// "Mergulhar" é esse gesto.)
function tocarMusica() {
  audio.play().catch(() => {});
}

/* =========================================================
   14. A carta do fundo (dedicatória) + festa de bolhas douradas
   ========================================================= */
const dedicatoria = document.getElementById("dedicatoria");
let cartaJaAberta = false;
const explosoes = [];

function criarBolhas(origem, { n = 20, cor = 0xbfe9ff, tamanho = 0.13, dur = 1.8, forca = 1 } = {}) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(n * 3);
  const vel = [];
  for (let i = 0; i < n; i++) {
    p[i * 3] = origem.x + (Math.random() - 0.5) * 0.6;
    p[i * 3 + 1] = origem.y + (Math.random() - 0.5) * 0.6;
    p[i * 3 + 2] = origem.z + (Math.random() - 0.5) * 0.6;
    vel.push(
      new THREE.Vector3(
        (Math.random() - 0.5) * 2.2 * forca,
        (1.5 + Math.random() * 3.5) * forca,
        (Math.random() - 0.5) * 2.2 * forca
      )
    );
  }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const mat = new THREE.PointsMaterial({
    size: tamanho,
    map: texturaBrilho,
    color: cor,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.95,
  });
  const pontos = new THREE.Points(g, mat);
  scene.add(pontos);
  explosoes.push({ pontos, vel, vida: 0, dur });
}

function festaDeBolhas() {
  criarBolhas(perola.position, { n: 240, cor: 0xffd678, tamanho: 0.28, dur: 7 });
}

// Toque na água: solta bolhinhas ali e assusta os peixes por perto
const _clique = new THREE.Vector3();
function borbulhar(x, y) {
  // transforma o toque num ponto dentro da água, a ~9m da câmera
  _clique.set((x / sizes.width) * 2 - 1, -(y / sizes.height) * 2 + 1, 0.5).unproject(camera);
  const dir = _clique.sub(camera.position).normalize();
  const ponto = camera.position.clone().addScaledVector(dir, 9);
  criarBolhas(ponto, { n: 24, tamanho: 0.24, dur: 2.2, forca: 0.9 });
  for (const c of cardumes) {
    if (Math.abs(ponto.y - c.y) < 7) c.sustoAlvo = 1;
  }
}

function atualizarExplosoes(dt) {
  for (let i = explosoes.length - 1; i >= 0; i--) {
    const ex = explosoes[i];
    ex.vida += dt;
    const arr = ex.pontos.geometry.attributes.position.array;
    for (let j = 0; j < ex.vel.length; j++) {
      arr[j * 3] += ex.vel[j].x * dt;
      arr[j * 3 + 1] += ex.vel[j].y * dt;
      arr[j * 3 + 2] += ex.vel[j].z * dt;
      ex.vel[j].x += Math.sin(ex.vida * 2 + j) * dt * 0.5; // ziguezague de bolha
    }
    // fogos têm arrasto: desenham a forma e vão parando na água
    if (ex.arrasto) {
      const freio = Math.max(0, 1 - dt * ex.arrasto);
      for (const v of ex.vel) v.multiplyScalar(freio);
    }
    ex.pontos.geometry.attributes.position.needsUpdate = true;
    ex.pontos.material.opacity = 0.95 * (1 - ex.vida / ex.dur);
    if (ex.vida >= ex.dur) {
      scene.remove(ex.pontos);
      ex.pontos.geometry.dispose();
      ex.pontos.material.dispose();
      explosoes.splice(i, 1);
    }
  }
}

// O espelho da pérola: a câmera frontal mostra ELA dentro da pérola.
// Se o navegador não liberar (precisa https/localhost), a carta segue linda sem ele.
let cameraTentada = false;
async function ligarEspelho() {
  if (cameraTentada || !navigator.mediaDevices) return;
  cameraTentada = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: false,
    });
    const video = document.getElementById("videoEspelho");
    video.srcObject = stream;
    document.getElementById("espelho").hidden = false;
  } catch (_) {
    /* sem câmera, sem espelho — segue o mergulho */
  }
}

function abrirCarta() {
  dedicatoria.classList.add("aberta");
  festaDeBolhas();
  ligarEspelho();
  if (!cartaJaAberta) {
    cartaJaAberta = true;
    document.getElementById("marcaTitulo").textContent = `feliz aniversário, ${NOME} ✦`;
    document.getElementById("dica").textContent = "você chegou ao fundo · o resto é nosso";
    document.getElementById("botaoFinal").textContent = "✦ reler a carta do fundo";
  }
}

document.getElementById("fecharDedicatoria").addEventListener("click", () => {
  dedicatoria.classList.remove("aberta");
});
dedicatoria.addEventListener("click", (e) => {
  if (e.target === dedicatoria) dedicatoria.classList.remove("aberta");
});

// Botão que desce sozinho até a pérola (aparece depois de explorar um pouco)
document.getElementById("botaoFinal").addEventListener("click", () => {
  if (cartaJaAberta && profundidade > PROFUNDIDADE_MAX - 10) {
    abrirCarta();
    return;
  }
  fecharPoema();
  autoDescendo = true;
});

/* =========================================================
   15. Medidor de profundidade
   ========================================================= */
const metrosEl = document.getElementById("metros");
const zonaEl = document.getElementById("zona");
const achadasEl = document.getElementById("achadas");

// luzes (águas-vivas) que ela já abriu — fica salvo no aparelho
let lidas = new Set();
try {
  const salvas = JSON.parse(localStorage.getItem("oceano-luzes") || "[]");
  lidas = new Set(salvas.filter((i) => Number.isInteger(i) && i >= 0 && i < N));
} catch (_) {}

function atualizarContador() {
  achadasEl.textContent = `✦ ${lidas.size} de ${N} luzes`;
}
atualizarContador();

// aviso rápido no topo (conquistas e segredos)
const avisoEl = document.getElementById("aviso");
let avisoTimer = null;
function avisar(texto) {
  avisoEl.textContent = texto;
  avisoEl.classList.add("visivel");
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => avisoEl.classList.remove("visivel"), 4200);
}

function nomeDaZona(d) {
  if (d < 8) return "a superfície";
  if (d < 40) return "zona da luz";
  if (d < 75) return "zona do crepúsculo";
  if (d < 105) return "o abismo";
  return cartaJaAberta ? "o fundo · onde mora a pérola" : "o fundo · a pérola te espera";
}

function atualizarMedidor() {
  metrosEl.textContent = `− ${Math.round(profundidade)} m`;
  zonaEl.textContent = nomeDaZona(profundidade);
}

/* =========================================================
   16. Começo da viagem
   ========================================================= */
let viagemComecou = false;

function comecarViagem() {
  if (viagemComecou) return;
  viagemComecou = true;
  tocarMusica();

  document.getElementById("abertura").classList.add("oculta");
  document.getElementById("marca").classList.add("visivel");
  document.getElementById("medidor").classList.add("visivel");
  document.getElementById("mergulhe").classList.add("visivel");

  // um empurrãozinho pra baixo, pra sentir que a água puxa
  setTimeout(() => {
    profundidadeAlvo = Math.max(profundidadeAlvo, 4);
  }, 1200);

  // convida a olhar pra cima antes de descer: o céu é dela
  setTimeout(() => {
    if (profundidade < 10) avisar("olha pra cima ✦ o céu da noite em que você nasceu");
  }, 2600);
}
document.getElementById("comecar").addEventListener("click", comecarViagem);

/* =========================================================
   17. Loop principal
   ========================================================= */
const clock = new THREE.Clock();
let ultimo = 0;
let swayAlvo = 0;
let sway = 0;

function tick() {
  const t = clock.getElapsedTime();
  const dt = Math.min(t - ultimo, 0.05);
  ultimo = t;

  // descida suave até a profundidade-alvo
  if (autoDescendo) {
    profundidadeAlvo = Math.min(PROFUNDIDADE_MAX, profundidadeAlvo + dt * 14);
    if (profundidade > PROFUNDIDADE_MAX - 1.5) autoDescendo = false;
  }
  profundidade += (profundidadeAlvo - profundidade) * Math.min(1, dt * 2.4);

  // câmera: desce, balança de leve como se a água embalasse;
  // perto da superfície ela olha um pouco pra cima — pra ver o céu dela
  sway += (swayAlvo - sway) * Math.min(1, dt * 2);
  camera.position.x = sway + Math.sin(t * 0.3) * 0.35;
  // em tela de celular (em pé) a câmera sobe um pouco ao chegar no fundo:
  // sem isso o chão do mar (pérola, bolo, fenda) fica escondido atrás do player
  const subidaFundo =
    sizes.width < sizes.height
      ? THREE.MathUtils.clamp((profundidade - 90) / 25, 0, 1) * 5
      : 0;
  camera.position.y = -profundidade + subidaFundo + Math.sin(t * 0.55) * 0.18;
  camera.position.z = 13;
  const olharCima = THREE.MathUtils.clamp(1 - profundidade / 11, 0, 1);
  // o alvo do olhar acompanha a subida (senão o ângulo exagera e joga
  // o chão do mar pro rodapé); o extra inclina de leve pra baixo
  camera.lookAt(
    0,
    camera.position.y - 1.2 - subidaFundo * 0.45 + olharCima * 9,
    olharCima * -8
  );

  // cor e névoa acompanham a profundidade
  const cor = corDaProfundidade(profundidade);
  // quando as velinhas apagam, o oceano inteiro dá um brilho dourado
  festaBrilho = Math.max(0, festaBrilho - dt * 0.7);
  if (festaBrilho > 0) cor.lerp(_corFesta, Math.min(0.4, festaBrilho * 0.12));
  scene.background = cor;
  scene.fog.color.copy(cor);
  scene.fog.far = 80 - (profundidade / PROFUNDIDADE_MAX) * 32;

  // o céu da noite em que ela nasceu, visível só perto da superfície
  const luzCeu = THREE.MathUtils.clamp(1 - profundidade / 26, 0, 1);
  for (const c of ceuMateriais) c.mat.opacity = c.alvo * luzCeu;

  // superfície e raios de sol somem conforme desce
  const luzSuperficie = THREE.MathUtils.clamp(1 - profundidade / 42, 0, 1);
  superficieMat.uniforms.uTime.value = t;
  superficieMat.uniforms.uFade.value = luzSuperficie;
  for (const m of raiosMats) {
    m.uniforms.uTime.value = t;
    m.uniforms.uFade.value = luzSuperficie;
  }

  // partículas seguem a câmera
  neveMat.uniforms.uTime.value = t;
  neveMat.uniforms.uCamY.value = camera.position.y;
  bolhasMat.uniforms.uTime.value = t;
  bolhasMat.uniforms.uCamY.value = camera.position.y;

  nadarPeixes(t, dt);
  nadarBaleia(t);
  flutuarAguasVivas(t);
  perolaMat.uniforms.uTime.value = t;
  perolaHalo.material.opacity = 0.45 + 0.2 * Math.sin(t * 1.6);
  atualizarExplosoes(dt);
  atualizarFoguetes(dt);

  // as chamas das velinhas tremulam
  for (const v of velas) {
    if (!v.acesa) continue;
    v.chama.scale.setScalar(0.3 + 0.07 * Math.sin(t * 11 + v.fase));
    v.chama.material.opacity = 0.72 + 0.28 * Math.sin(t * 7 + v.fase * 2);
  }

  // a esfera de fogo carregando na mão dela
  if (carga) {
    const tempo = t - carga.inicio;
    carga.sprite.scale.setScalar(
      Math.min(0.4 + tempo * 1.6, 2.8) * (1 + 0.08 * Math.sin(t * 18))
    );
  }

  // perto do bolo, tenta ligar o microfone pra ela soprar as velinhas
  if (viagemComecou && profundidade > 95 && !micTentado && !festaFeita) ligarMicrofone();
  escutarSopro(t, dt);

  // ensina o primeiro toque: destaca a água-viva mais próxima do centro
  if (viagemComecou && guiaId < 0 && poemaAtual < 0 && profundidade > 10 && !jaClicou) {
    const id = itemPertoDe(sizes.width / 2, sizes.height / 2, 99999);
    if (id !== null && id !== "perola") guiaId = id;
  }

  // botão da pérola aparece depois de mergulhar um pouco
  if (viagemComecou && profundidade > 22) {
    document.getElementById("botaoFinal").classList.add("visivel");
  }

  renderer.render(scene, camera);
  atualizarRotulo();
  atualizarMedidor();
  window.requestAnimationFrame(tick);
}

// registra que a primeira água-viva já foi aberta (apaga o guia)
let jaClicou = false;
canvas.addEventListener("pointerup", () => {
  if (poemaAtual >= 0) {
    jaClicou = true;
    guiaId = -1;
  }
});

window.addEventListener("resize", () => {
  sizes.width = window.innerWidth;
  sizes.height = window.innerHeight;
  camera.aspect = sizes.width / sizes.height;
  camera.updateProjectionMatrix();
  renderer.setSize(sizes.width, sizes.height);
});

// Dica adaptada ao aparelho
document.getElementById("dica").textContent = isMobile
  ? "arraste pra mergulhar · toque no que brilha · cada luz é sua"
  : "role pra descer · clique no que brilha · cada luz é sua";

tick();
