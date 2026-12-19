import { vec3 } from 'gl-matrix';
import { ATTRIB, TEXTURE_UNIT } from './vendor/ff/ff';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { cargarTexturaDesdeURL, generarTexturaTanqueNeutral } from './texturas';
import { CAÑON_VERTICES, CAÑON_INDICES, PALETA_COLORES_TANQUE } from './constants';
import type { Tanque } from './tanque';
import { generarEsfera } from './esfera';

type Malla = {
  vertices: number[];
  indices: number[];
};

const uvLimpia = [
  [520, 485],
  [520, 365],
  [1000, 365],
  [1000, 485]
];

// Movemos las UV a otra parte de la misma textura
function moverUV(malla: Malla, dx: number, dy: number, caras?: number[]) {
  for (let i = 0; i < malla.vertices.length; i += 8) {
    if (caras && !caras.includes(Math.floor(i / 32))) continue;

    malla.vertices[i + 6] += dx / 1400;
    malla.vertices[i + 7] -= dy / 1082;
  }
}

// Armamos cada cara con 2 triangulos
function agregarCara(malla: Malla, puntos: vec3[], coords: number[][]) {
  const inicio = malla.vertices.length / 8;

  const a = vec3.subtract(vec3.create(), puntos[1], puntos[0]);
  const b = vec3.subtract(vec3.create(), puntos[2], puntos[0]);

  const normal = vec3.cross(vec3.create(), a, b);
  vec3.normalize(normal, normal);

  for (let i = 0; i < 4; i++) {
    malla.vertices.push(
      ...puntos[i], ...normal,
      coords[i][0] / 1400,
      1 - coords[i][1] / 1082
    );
  }

  malla.indices.push(
    inicio, inicio + 1, inicio + 2,
    inicio, inicio + 2, inicio + 3
  );
}

export function crearGeometria(gl: WebGL2RenderingContext, malla: Malla): GeometriaNodo {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(malla.vertices), gl.STATIC_DRAW);

  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 32, 0);

  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, 32, 12);

  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 32, 24);

  const ebo = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(malla.indices), gl.STATIC_DRAW);

  gl.bindVertexArray(null);

  return { vao, numIndices: malla.indices.length };
}

export function prepararAspectoTanque(gl: WebGL2RenderingContext, tanque: Tanque) {
  const fondo = {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array([125, 128, 76, 255])
  };

  const frente = cargarTexturaDesdeURL(
    gl, '/texturas/tanque_frente.png', fondo, 'linear'
  );

  const lado = cargarTexturaDesdeURL(
    gl, '/texturas/tanque_lado.png', fondo, 'linear'
  );
  const neutra = cargarTexturaDesdeURL(
    gl, null, generarTexturaTanqueNeutral(), 'linear'
  );

  const carasRestantes: NodoEscena[] = [];

  const piezas: {
    nodo: NodoEscena;
    conDibujos: GeometriaNodo;
    sinDibujos: GeometriaNodo;
    conManchas?: GeometriaNodo;
  }[] = [];

  const carasConManchas: {
    nodo: NodoEscena;
    original: GeometriaNodo;
    conManchas: GeometriaNodo;
  }[] = [];

  // Ocultamos las piezas que teniamos antes
  tanque.mallaBase.visible = false;
  tanque.mallaTorreta.visible = false;

  for (const barra of tanque.barrasFuerza) {
    barra.visible = false;
  }

  function crearPieza(
    padre: NodoEscena,
    nombre: string,
    perfil: number[][],
    origenY: number,
    centro: number
  ) {
    const lados: Malla = { vertices: [], indices: [] };
    const limpio: Malla = { vertices: [], indices: [] };
    const resto: Malla = { vertices: [], indices: [] };

    const puntos: vec3[][] = [];

    // Sacamos los puntos de cada nivel
    for (const fila of perfil) {
      const y = (origenY - fila[0]) * 0.002;
      const x = (fila[4] - fila[3]) * 0.001;
      const z1 = (fila[1] - centro) * 0.002;
      const z2 = (fila[2] - centro) * 0.002;

      puntos.push([
        vec3.fromValues(-x, y, z1),
        vec3.fromValues(x, y, z1),
        vec3.fromValues(x, y, z2),
        vec3.fromValues(-x, y, z2)
      ]);
    }

    // Unimos los niveles
    for (let k = 0; k < puntos.length - 1; k++) {
      const abajo = perfil[k];
      const arriba = perfil[k + 1];

      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;

        const cara = [
          puntos[k][i],
          puntos[k + 1][i],
          puntos[k + 1][j],
          puntos[k][j]
        ];

        if (i === 1 || i === 3) {
          const a = i === 1 ? 1 : 2;
          const b = i === 1 ? 2 : 1;

          agregarCara(lados, cara, [
            [abajo[a], abajo[0]],
            [arriba[a], arriba[0]],
            [arriba[b], arriba[0]],
            [abajo[b], abajo[0]]
          ]);

          agregarCara(limpio, cara, uvLimpia);

        } else if (i === 0) {
          agregarCara(resto, cara, [
            [abajo[4], abajo[0]],
            [arriba[4], arriba[0]],
            [arriba[3], arriba[0]],
            [abajo[3], abajo[0]]
          ]);

        } else {
          agregarCara(resto, cara, uvLimpia);
        }
      }
    }

    // Cerramos la pieza
    agregarCara(resto, puntos[0], uvLimpia);

    const ultimo = puntos[puntos.length - 1];

    agregarCara(resto, [
      ultimo[0], ultimo[3], ultimo[2], ultimo[1]
    ], uvLimpia);

    const conDibujos = crearGeometria(gl, lados);
    const sinDibujos = crearGeometria(gl, limpio);

    const nodo = new NodoEscena(nombre + 'Lados', conDibujos);
    nodo.textura = lado;
    nodo.establecerColor([1, 1, 1, 1]);
    padre.agregarHijo(nodo);

    piezas.push({ nodo, conDibujos, sinDibujos });

    const otrasCaras = new NodoEscena(
      nombre + 'Resto', crearGeometria(gl, resto)
    );

    otrasCaras.textura = frente;
    otrasCaras.establecerColor([1, 1, 1, 1]);
    padre.agregarHijo(otrasCaras);
    carasRestantes.push(otrasCaras);

    if (nombre !== 'torreta') {
      const restoReal: Malla = {
        vertices: resto.vertices.slice(),
        indices: resto.indices
      };

      if (nombre === 'baseInferior') {
        const ladosReal: Malla = {
          vertices: limpio.vertices.slice(),
          indices: limpio.indices
        };

        // Manchamos los lados de abajo y la parte de atras
        moverUV(ladosReal, -510, -355, [2, 3]);
        piezas[piezas.length - 1].conManchas = crearGeometria(gl, ladosReal);

        moverUV(restoReal, -510, -355, [3, 7]);

        // Manchamos la parte donde estan las estacas
        moverUV(restoReal, -510, -215, [2 * (puntos.length - 1) + 1]);
      } else {
        moverUV(restoReal, -510, -355, [1]);
      }

      carasConManchas.push({
        nodo: otrasCaras,
        original: otrasCaras.geometria!,
        conManchas: crearGeometria(gl, restoReal)
      });
    }
  }

  // Armamos la parte de abajo
  crearPieza(tanque.nodoBase, 'baseInferior', [
    [695, 160, 1320, 388, 1105],
    [675, 160, 1338, 388, 1105],
    [600, 160, 1348, 388, 1105],
    [545, 160, 1300, 388, 1105],
    [523, 160, 1280, 388, 1105]
  ], 695, 756);

  // Armamos la parte de arriba
  crearPieza(tanque.nodoBase, 'baseSuperior', [
    [523, 455, 1075, 455, 1075],
    [350, 492, 1037, 492, 1037],
    [288, 577, 953, 577, 953]
  ], 695, 756);

  // Armamos la torreta
  crearPieza(tanque.nodoTorreta, 'torreta', [
    [283, 632, 896, 632, 896],
    [242, 632, 896, 632, 896],
    [201, 674, 857, 674, 857]
  ], 283, 766);

  // Le ponemos las texturas al cañon
  const cañon: Malla = {
    vertices: [],
    indices: Array.from(CAÑON_INDICES)
  };

  const cañonLimpio: Malla = {
    vertices: [],
    indices: Array.from(CAÑON_INDICES)
  };

  for (let i = 0; i < CAÑON_VERTICES.length; i += 6) {
    const datos = Array.from(CAÑON_VERTICES.slice(i, i + 6));

    const y = datos[1];
    const z = datos[2] + 0.5;

    cañon.vertices.push(
      ...datos,
      (200 + 425 * z) / 1400,
      1 - (99 + 116 * z - 34 * y) / 1082
    );

    cañonLimpio.vertices.push(
      ...datos,
      (520 + 480 * z) / 1400,
      1 - (425 - 120 * y) / 1082
    );
  }

  const cañonReal: Malla = {
    vertices: cañonLimpio.vertices.slice(),
    indices: cañonLimpio.indices
  };

  moverUV(cañonReal, 190, -355);

  tanque.mallaCañon.establecerColor([1, 1, 1, 1]);

  piezas.push({
    nodo: tanque.mallaCañon,
    conDibujos: crearGeometria(gl, cañon),
    sinDibujos: crearGeometria(gl, cañonLimpio),
    conManchas: crearGeometria(gl, cañonReal)
  });

  // Armamos los ojos del tanque
  const ojos = new NodoEscena('ojos');
  tanque.nodoBase.agregarHijo(ojos);

  const esfera = generarEsfera(1, 24, 24);

  for (let i = 0; i < 2; i++) {
    const malla: Malla = { vertices: [], indices: [] };
    const centro = i === 0 ? 198 : 538;

    for (let j = 0; j < esfera.vertices.length; j += 6) {
      const datos = Array.from(esfera.vertices.slice(j, j + 6));

      const u = (centro - 105 * datos[0]) / 3300;
      const v = 1 - (2120 - 215 * datos[1]) / 2550;

      malla.vertices.push(...datos, u, v);
    }

    // Dejamos los triangulos mirando hacia afuera
    for (let j = 0; j < esfera.indices.length; j += 3) {
      malla.indices.push(
        esfera.indices[j],
        esfera.indices[j + 2],
        esfera.indices[j + 1]
      );
    }

    const ojo = new NodoEscena(
      'ojo' + i, crearGeometria(gl, malla)
    );

    const x = i === 0 ? 0.23 : -0.23;

    ojo.establecerPosicion(x, 0.82, -1.04);
    ojo.establecerEscala(0.17, 0.32, 0.12);
    ojo.establecerColor([1, 1, 1, 1]);
    ojo.textura = frente;

    ojos.agregarHijo(ojo);
  }

  // Usamos el cilindro del cañon para los tubos
  function crearTubo(ceja: boolean) {
    const malla: Malla = {
      vertices: [],
      indices: Array.from(CAÑON_INDICES)
    };

    for (let i = 0; i < CAÑON_VERTICES.length; i += 6) {
      const datos = Array.from(CAÑON_VERTICES.slice(i, i + 6));
      const t = datos[2] + 0.5;

      let x = 308 + 28 * t + 10 * datos[0];
      let y = 2292 + 73 * t;

      if (ceja) {
        x = 180 + 80 * t;
        y = 1755 + 2 * datos[0];
      }

      malla.vertices.push(
        ...datos,
        x / 3300,
        1 - y / 2550
      );
    }

    return crearGeometria(gl, malla);
  }

  const tubo = crearTubo(false);
  const ceja = crearTubo(true);

  function ponerTubo(
    nombre: string,
    inicio: number[],
    fin: number[],
    grosor: number,
    geometria: GeometriaNodo
  ) {
    const dx = fin[0] - inicio[0];
    const dy = fin[1] - inicio[1];
    const dz = fin[2] - inicio[2];

    const largo = Math.sqrt(dx * dx + dy * dy + dz * dz);

    const nodo = new NodoEscena(nombre, geometria);

    nodo.establecerPosicion(
      (inicio[0] + fin[0]) / 2,
      (inicio[1] + fin[1]) / 2,
      (inicio[2] + fin[2]) / 2
    );

    nodo.establecerRotacion(
      -Math.atan2(dy, Math.sqrt(dx * dx + dz * dz)),
      Math.atan2(dx, dz),
      0
    );

    nodo.establecerEscala(grosor, grosor, largo);
    nodo.establecerColor([1, 1, 1, 1]);
    nodo.textura = frente;

    ojos.agregarHijo(nodo);
  }

  for (let i = 0; i < 2; i++) {
    const x = i === 0 ? 0.23 : -0.23;

    // Unimos los ojos a la base
    ponerTubo(
      'soporte' + i,
      [x / 2, 0.33, -1.04],
      [x, 0.56, -1.04],
      0.055,
      tubo
    );

    // Armamos las cejas
    ponerTubo(
      'tuboCeja' + i,
      [x, 1.10, -1.04],
      [x, 1.26, -1.04],
      0.024,
      ceja
    );

    ponerTubo(
      'cejaIzq' + i,
      [x - 0.10, 1.23, -1.04],
      [x, 1.26, -1.04],
      0.03,
      ceja
    );

    ponerTubo(
      'cejaDer' + i,
      [x, 1.26, -1.04],
      [x + 0.10, 1.24, -1.04],
      0.03,
      ceja
    );
  }
  
  const real = crearTanqueReal(gl, tanque);

  const frenteReal = texturaPintada(
    gl, '/texturas/tanque_frente.png',
    '/texturas/spray_blanco.png',
    (ctx, base, spray, sangre) => {
      pintarBoca(ctx, base, spray);

      if (sangre) {
        pintarManchasTanque(ctx, base, sangre);
      }
    }, '/texturas/sangre_caja.png'
  );

  // Cambiamos el aspecto segun la camara
  let colorAnterior = 0;

  return function actualizarAspecto(dibujos: boolean, cenital = false, indiceColor = 0) {
    if (colorAnterior !== indiceColor) {
      const color = PALETA_COLORES_TANQUE[indiceColor];

      for (const pieza of piezas) {
        pieza.nodo.establecerColor(color);
      }

      for (const cara of carasRestantes) {
        cara.establecerColor(color);
      }

      colorAnterior = indiceColor;
    }

    real.visible = cenital;
    for (const cara of carasConManchas) {
      cara.nodo.geometria = cenital ? cara.conManchas : cara.original;
      cara.nodo.textura = cenital ? frenteReal : frente;
    }
    ojos.visible = dibujos;

    for (const pieza of piezas) {
      if (cenital && pieza.conManchas) {
        pieza.nodo.geometria = pieza.conManchas;
        pieza.nodo.textura = frenteReal;
        continue;
      }

      if (dibujos) {
        pieza.nodo.geometria = pieza.conDibujos;
        pieza.nodo.textura = lado;
      } else {
        pieza.nodo.geometria = pieza.sinDibujos;
        pieza.nodo.textura = frente;

        if (indiceColor !== 0 && pieza.nodo === tanque.mallaCañon) {
          pieza.nodo.textura = neutra;
        }
      }
    }
  };
}

// Copiamos el camuflaje en las zonas libres de la textura para poner las manchas
function pintarManchasTanque(
  ctx: OffscreenCanvasRenderingContext2D,
  base: HTMLImageElement,
  sangre: HTMLImageElement
) {
  const sx = base.width / 1400;
  const sy = base.height / 1082;

  ctx.save();
  ctx.scale(sx, sy);

  for (const [x, y] of [[10, 10], [10, 150], [710, 10]]) {
    ctx.drawImage(
      base, 519 * sx, 364 * sy, 482 * sx, 122 * sy,
      x - 1, y - 1, 482, 122
    );
  }

  ctx.globalAlpha = 0.85;

  // Lados y parte trasera
  ctx.drawImage(sangre, 58, 22, 145, 90);
  ctx.drawImage(sangre, 310, 53, 112, 65);

  // Alrededor de las estacas y en la parte de atras de la base
  ctx.drawImage(sangre, 122, 234, 93, 35);
  ctx.drawImage(sangre, 282, 234, 93, 35);
  ctx.drawImage(sangre, 11, 187, 87, 55);
  ctx.drawImage(sangre, 402, 187, 87, 55);
  ctx.drawImage(sangre, 278, 151, 118, 34);

  // Tubo del cañon
  ctx.drawImage(sangre, 820, 13, 110, 103);
  ctx.drawImage(sangre, 1045, 45, 88, 84);

  // Parte de adelante, pero sin tapar la boca
  ctx.drawImage(sangre, 450, 535, 120, 85);
  ctx.drawImage(sangre, 930, 590, 110, 65);
  ctx.drawImage(sangre, 620, 300, 100, 40);

  ctx.restore();
}

// Cargamos las texturas que llevan pintura encima
export function texturaPintada(
  gl: WebGL2RenderingContext,
  ruta: string,
  pintura: string,
  pintar: (
    ctx: OffscreenCanvasRenderingContext2D,
    base: HTMLImageElement,
    spray: HTMLImageElement,
    manchas?: HTMLImageElement
  ) => void,
  otraPintura?: string
) {
  const textura = cargarTexturaDesdeURL(gl, null, {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array([255, 255, 255, 255])
  }, 'linear');

  const base = new Image();
  const spray = new Image();

  base.onload = () => {
    const lienzo = new OffscreenCanvas(base.width, base.height);
    const ctx = lienzo.getContext('2d')!;

    ctx.drawImage(base, 0, 0);

    function subir() {
      gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, textura);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);

      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.RGBA,
        gl.RGBA, gl.UNSIGNED_BYTE, lienzo
      );
    }

    subir();

    spray.onload = () => {
      if (otraPintura) {
        const manchas = new Image();

        manchas.onload = () => {
          pintar(ctx, base, spray, manchas);
          subir();
        };

        manchas.src = otraPintura;
      } else {
        pintar(ctx, base, spray);
        subir();
      }
    };

    spray.src = pintura;
  };

  base.src = ruta;

  return textura;
}

function crearTanqueReal(gl: WebGL2RenderingContext, tanque: Tanque) {
  const real = new NodoEscena('tanqueReal');

  tanque.nodoBase.agregarHijo(real);
  real.visible = false;

  const fondo = {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array([255, 255, 255, 255])
  };

  const ojoReal = cargarTexturaDesdeURL(
    gl, '/texturas/ojo_real.png', fondo, 'linear'
  );

  const guante = texturaPintada(
    gl, '/texturas/guante.jpg', '/texturas/sangre_caja.png',
    (ctx, base, manchas) => {
      const ancho = base.width;
      const alto = base.height;

      // Envejecemos la tela
      ctx.fillStyle = 'rgba(105, 92, 72, 0.22)';
      ctx.fillRect(0, 0, ancho, alto);

      // Agregamos unas manchas pequeñas
      ctx.globalAlpha = 0.65;

      ctx.drawImage(
        manchas,
        ancho * 0.08, alto * 0.20,
        ancho * 0.10, alto * 0.24
      );

      ctx.drawImage(
        manchas,
        ancho * 0.60, alto * 0.64,
        ancho * 0.14, alto * 0.18
      );

      ctx.drawImage(
        manchas,
        ancho * 0.85, alto * 0.30,
        ancho * 0.08, alto * 0.16
      );

      ctx.globalAlpha = 1;
    }
  );

// Le ponemos sangre a la madera
const madera = texturaPintada(
  gl, '/texturas/estaca.jpg', '/texturas/sangre_caja.png',
  (ctx, base, sangre) => {
    ctx.globalAlpha = 0.82;

    ctx.drawImage(
      sangre, 0, 0,
      base.width, base.height * 0.28
    );

    ctx.drawImage(
      sangre, 0, base.height * 0.55,
      base.width, base.height * 0.45
    );

    ctx.globalAlpha = 0.45;
    ctx.drawImage(
      sangre,
      -base.width * 0.08, base.height * 0.28,
      base.width * 1.16, base.height * 0.28
    );
  }
);

  const maderaBrazo = texturaPintada(
    gl, '/texturas/estaca.jpg', '/texturas/sangre_caja.png',
    (ctx, base, sangre) => {
      ctx.drawImage(
        sangre, 250, 170, 520, 680,
        0, 0, base.width, base.height
      );
    }
  );

  // Pintamos la piel del brazo
  const piel = texturaPintada(
    gl, '/texturas/piel.jpg', '/texturas/spray_negro.png',
    (ctx, base, spray, manchas) => {
      const ancho = base.width;
      const alto = base.height;

      // Aplicamos el spray alrededor del brazo
      for (let i = 0; i <= 4; i++) {
        ctx.save();
        ctx.translate(ancho * i / 4, alto * 0.48);
        ctx.rotate(Math.PI / 2);
        ctx.globalAlpha = 0.92;

        ctx.drawImage(
          spray,
          -alto * 0.42, -ancho * 0.34,
          alto * 0.84, ancho * 0.68
        );

        ctx.restore();
      }

      // Agregamos las manchas en el extremo del brazo
      if (manchas) {
        ctx.globalAlpha = 0.92;

        for (let i = 0; i <= 4; i++) {
          ctx.drawImage(
            manchas,
            ancho * i / 4 - ancho * 0.17,
            alto * 0.73,
            ancho * 0.34, alto * 0.30
          );
        }
      }

      ctx.globalAlpha = 1;
    }, '/texturas/sangre_caja.png'
  );

  // Armamos las estacas con una punta
  const malla: Malla = { vertices: [], indices: [] };

  const filas = [
    [-0.5, 0.5],
    [0.32, 0.5],
    [0.5, 0]
  ];

  for (let j = 0; j < filas.length; j++) {
    const [y, r] = filas[j];

    for (let i = 0; i <= 8; i++) {
      const a = i * 2 * Math.PI / 8;

      const x = Math.sin(a);
      const z = Math.cos(a);

      malla.vertices.push(
        r * x, y, r * z,
        x, 0, z,
        i / 8, y + 0.5
      );
    }
  }

  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 8; i++) {
      const a = j * 9 + i;
      const b = a + 9;

      malla.indices.push(
        a, a + 1, b,
        b, a + 1, b + 1
      );
    }
  }

  const estaca = crearGeometria(gl, malla);

  // Le ponemos las UV a la esfera
  function esferaUV(cx?: number, cy?: number) {
    const e = generarEsfera(1, 12, 16);
    const m: Malla = { vertices: [], indices: [] };
    const cantidad = e.vertices.length / 6;
    const esOjo = cx !== undefined && cy !== undefined;

    for (let i = 0; i < e.vertices.length; i += 6) {
      const v = Array.from(e.vertices.slice(i, i + 6));

      let u = (i / 6 % 17) / 16;
      let t = Math.floor(i / 6 / 17) / 12;

      if (cx !== undefined && cy !== undefined) {
        u = (cx + 235 * v[0]) / 1024;
        t = 1 - (cy - 235 * v[1]) / 1024;
      }

      m.vertices.push(...v, u, t);
    }

    // En la parte de atras usamos solo el blanco del ojo
    if (cx !== undefined && cy !== undefined) {
      for (let i = 0; i < e.vertices.length; i += 6) {
        const v = Array.from(e.vertices.slice(i, i + 6));

        m.vertices.push(
          ...v,
          (cx + 25 * v[0]) / 1024,
          1 - (cy - 200 - 25 * v[1]) / 1024
        );
      }
    }

    for (let i = 0; i < e.indices.length; i += 3) {
      const a = e.indices[i];
      const b = e.indices[i + 1];
      const c = e.indices[i + 2];

      let inicio = 0;

      if (esOjo && e.vertices[6 * a + 2] +
        e.vertices[6 * b + 2] + e.vertices[6 * c + 2] > 0.00001) {
        inicio = cantidad;
      }

      m.indices.push(a + inicio, c + inicio, b + inicio);
    }

    return crearGeometria(gl, m);
  }

  const esfera = esferaUV();

  // Armamos el brazo con varios anillos
  const mallaBrazo: Malla = { vertices: [], indices: [] };

  const filasBrazo = [
    [-0.50, 0.84],
    [-0.32, 0.98],
    [-0.05, 1],
    [0.25, 0.82],
    [0.50, 0.64]
  ];

  for (let j = 0; j < filasBrazo.length; j++) {
    const [altura, radio] = filasBrazo[j];

    for (let i = 0; i <= 12; i++) {
      const a = i * 2 * Math.PI / 12;
      const x = Math.sin(a);
      const z = Math.cos(a);

      const variacion = j === 0 ? 0.22 : 0.12;
      const r = radio * (1 + variacion * Math.sin(3 * a + j));

      let y = altura;

      if (j === 0) {
        y += (i % 3) * 0.07;
      }

      mallaBrazo.vertices.push(
        r * x, y, r * z,
        x, 0, z,
        i / 12, y + 0.5
      );
    }
  }

  for (let j = 0; j < filasBrazo.length - 1; j++) {
    for (let i = 0; i < 12; i++) {
      const a = j * 13 + i;
      const b = a + 13;

      mallaBrazo.indices.push(
        a, a + 1, b,
        b, a + 1, b + 1
      );
    }
  }

  // Cerramos los extremos
  const abajo = mallaBrazo.vertices.length / 8;

  mallaBrazo.vertices.push(
    0, -0.45, 0,
    0, -1, 0,
    0.5, 0.02
  );

  const arriba = mallaBrazo.vertices.length / 8;

  mallaBrazo.vertices.push(
    0, 0.5, 0,
    0, 1, 0,
    0.5, 0.98
  );

  const ultima = (filasBrazo.length - 1) * 13;

  for (let i = 0; i < 12; i++) {
    mallaBrazo.indices.push(
      abajo, i + 1, i,
      arriba, ultima + i, ultima + i + 1
    );
  }

  const geoBrazo = crearGeometria(gl, mallaBrazo);

  function parte(
    nombre: string,
    geo: GeometriaNodo,
    textura: WebGLTexture,
    pos: number[],
    esc: number[],
    giro = 0
  ) {
    const n = new NodoEscena(nombre, geo);

    n.establecerPosicion(pos[0], pos[1], pos[2]);
    n.establecerEscala(esc[0], esc[1], esc[2]);
    n.establecerRotacion(0, 0, giro);
    n.establecerColor([1, 1, 1, 1]);

    n.textura = textura;

    real.agregarHijo(n);

    return n;
  }

  for (const lado of [-1, 1]) {
    const x = lado * 0.23;

    // Ponemos los ojos en las estacas
    parte(
      'estacaOjo', estaca, madera,
      [x, 0.79, -0.94],
      [0.11, 0.94, 0.11]
    );

    const geo = lado === -1
      ? esferaUV(300, 730)
      : esferaUV(725, 305);

    const ojo = parte(
      'ojoReal', geo, ojoReal,
      [x, 0.82, -1.04],
      [0.16, 0.16, 0.16]
    );

    ojo.establecerRotacion(0, 0, 0);

    // Ponemos las estacas a los lados del tanque
    const giroBrazo = Math.PI + lado * 0.95;

    parte(
      'estacaBrazo', estaca, maderaBrazo,
      [lado * 0.67, 0.60, 0],
      [0.11, 0.62, 0.11],
      giroBrazo
    );

    // El brazo rodea la estaca
    parte(
      'brazoReal', geoBrazo, piel,
      [lado * 0.77, 0.53, 0],
      [0.12, 0.42, 0.12],
      giroBrazo
    );

    // Armamos los guantes
    parte(
      'puñoReal', esfera, guante,
      [lado * 0.94, 0.40, 0],
      [0.08, 0.045, 0.075]
    );

    parte(
      'palmaReal', esfera, guante,
      [lado * 0.94, 0.31, 0],
      [0.075, 0.105, 0.095]
    );

    parte(
      'pulgarReal', esfera, guante,
      [lado * 0.94, 0.29, -0.095],
      [0.04, 0.075, 0.04]
    );

    for (let i = 0; i < 4; i++) {
      parte(
        'dedoReal', esfera, guante,
        [lado * 0.94, 0.18, -0.065 + i * 0.043],
        [0.033, 0.07, 0.023]
      );
    }
  }

  return real;
}

// Dejamos la boca encima del spray
function pintarBoca(
  ctx: OffscreenCanvasRenderingContext2D,
  base: HTMLImageElement,
  spray: HTMLImageElement
) {
  ctx.save();

  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.85;
  ctx.drawImage(spray, 1180, 1080, 1180, 720);
  ctx.drawImage(spray, 1180, 1240, 1180, 720);

  ctx.restore();
  ctx.save();

  ctx.translate(1450, 1225);

  ctx.beginPath();

  ctx.moveTo(117, 101);
  ctx.quadraticCurveTo(113, 48, 150, 49);
  ctx.quadraticCurveTo(195, 65, 229, 46);
  ctx.lineTo(230, 57);
  ctx.quadraticCurveTo(186, 78, 156, 67);
  ctx.bezierCurveTo(215, 137, 257, 167, 313, 147);
  ctx.quadraticCurveTo(343, 163, 373, 146);
  ctx.quadraticCurveTo(455, 178, 532, 68);
  ctx.quadraticCurveTo(486, 78, 460, 55);
  ctx.lineTo(460, 47);
  ctx.quadraticCurveTo(495, 63, 530, 53);
  ctx.quadraticCurveTo(563, 45, 572, 96);
  ctx.lineTo(565, 101);
  ctx.lineTo(553, 79);
  ctx.bezierCurveTo(564, 241, 510, 322, 438, 358);
  ctx.lineTo(435, 377);
  ctx.lineTo(426, 366);
  ctx.bezierCurveTo(368, 395, 289, 386, 234, 345);
  ctx.bezierCurveTo(150, 278, 134, 196, 139, 77);

  ctx.closePath();
  ctx.clip();

  ctx.drawImage(base, -1450, -1225);

  ctx.restore();
}