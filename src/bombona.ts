import { ATTRIB, LIGHTING, type FixedFunction } from './vendor/ff/ff';
import { NodoEscena } from './grafoEscena';
import { cargarTexturaDesdeURL } from './texturas';

type Malla = {
  vertices: number[];
  indices: number[];
};

// Armamos cada cara con 2 triangulos
function agregarCara(malla: Malla, puntos: number[][]) {
  const inicio = malla.vertices.length / 8;

  for (const punto of puntos) {
    malla.vertices.push(...punto);
  }

  malla.indices.push(
    inicio, inicio + 1, inicio + 2,
    inicio, inicio + 2, inicio + 3
  );
}

function crearGeometria(gl: WebGL2RenderingContext, malla: Malla) {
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

function punto(r: number, a: number, y: number,
  nr = 1, ny = 0, u = 0, v = 0) {

  return [
    r * Math.sin(a), y, r * Math.cos(a),
    nr * Math.sin(a), ny, nr * Math.cos(a),
    u, v
  ];
}

// Unimos los niveles de la bombona
function crearCilindro(perfil: number[][]) {
  const malla: Malla = { vertices: [], indices: [] };
  const lados = 32;

  for (let i = 0; i < perfil.length - 1; i++) {
    const [y1, r1] = perfil[i];
    const [y2, r2] = perfil[i + 1];

    const dy = y2 - y1;
    const dr = r2 - r1;
    const largo = Math.sqrt(dy * dy + dr * dr);

    const nr = dy / largo;
    const ny = -dr / largo;

    for (let j = 0; j < lados; j++) {
      const a = j * 2 * Math.PI / lados;
      const b = (j + 1) * 2 * Math.PI / lados;

      agregarCara(malla, [
        punto(r1, a, y1, nr, ny),
        punto(r1, b, y1, nr, ny),
        punto(r2, b, y2, nr, ny),
        punto(r2, a, y2, nr, ny)
      ]);
    }
  }

  return malla;
}

// Pegamos la boca a la parte curva
function crearBoca() {
  const malla: Malla = { vertices: [], indices: [] };

  // Dividimos la textura para dejar solo la boca
  const filas = [270, 740, 850, 1010];
  const inicio = [0, 2, 3];

  for (let j = 0; j < 3; j++) {
    const v1 = 1 - filas[j + 1] / 2550;
    const v2 = 1 - filas[j] / 2550;

    const y1 = 1.9 - (filas[j + 1] - 270) * 0.9 / 740;
    const y2 = 1.9 - (filas[j] - 270) * 0.9 / 740;

    for (let i = inicio[j]; i < 24; i++) {
      const a = -0.75 + 1.5 * i / 24;
      const b = -0.75 + 1.5 * (i + 1) / 24;

      const u1 = (2440 + 30 * i) / 3300;
      const u2 = (2440 + 30 * (i + 1)) / 3300;

      agregarCara(malla, [
        punto(0.615, a, y1, 1, 0, u1, v1),
        punto(0.615, b, y1, 1, 0, u2, v1),
        punto(0.615, b, y2, 1, 0, u2, v2),
        punto(0.615, a, y2, 1, 0, u1, v2)
      ]);
    }
  }

  return malla;
}

export class Bombona extends NodoEscena {
  private metal = new NodoEscena('metal');
  private marca = new NodoEscena('marca');

  constructor(gl: WebGL2RenderingContext) {
    super('bombona');

    this.agregarHijo(this.metal);
    this.agregarHijo(this.marca);

    // Armamos el cuerpo
    const cuerpo = new NodoEscena(
      'cuerpoBombona',
      crearGeometria(gl, crearCilindro([
        [0, 0],
        [0, 0.48],
        [0.08, 0.57],
        [0.20, 0.60],
        [1.95, 0.60],
        [2.07, 0.54],
        [2.18, 0.36],
        [2.18, 0]
      ]))
    );

    cuerpo.establecerColor([0.82, 0.82, 0.82, 1]);
    this.metal.agregarHijo(cuerpo);

    // Armamos la valvula de arriba
    const valvula = new NodoEscena(
      'valvula',
      crearGeometria(gl, crearCilindro([
        [2.18, 0],
        [2.18, 0.22],
        [2.25, 0.22],
        [2.25, 0.19],
        [2.43, 0.19],
        [2.48, 0.14],
        [2.48, 0]
      ]))
    );

    valvula.establecerColor([0.65, 0.65, 0.65, 1]);
    this.metal.agregarHijo(valvula);

    // Marcamos las salidas del gas
    const salidas: Malla = { vertices: [], indices: [] };

    for (let i = 0; i < 8; i++) {
      const a = i * 2 * Math.PI / 8;

      for (let j = 0; j < 2; j++) {
        const y = 2.28 + j * 0.075;

        agregarCara(salidas, [
          punto(0.20, a - 0.12, y),
          punto(0.20, a + 0.12, y),
          punto(0.20, a + 0.12, y + 0.04),
          punto(0.20, a - 0.12, y + 0.04)
        ]);
      }
    }

    const agujeros = new NodoEscena(
      'salidas', crearGeometria(gl, salidas)
    );

    agujeros.establecerColor([0.25, 0.25, 0.25, 1]);
    this.metal.agregarHijo(agujeros);

    // Le ponemos la boca
    const boca = new NodoEscena(
      'bocaBombona', crearGeometria(gl, crearBoca())
    );

    const fondo = {
      ancho: 1,
      alto: 1,
      pixeles: new Uint8Array([0, 0, 0, 0])
    };

    boca.textura = cargarTexturaDesdeURL(
      gl, '/texturas/tanque_frente.png', fondo, 'linear'
    );

    boca.colorUnlit = [1, 1, 1, 1];
    this.marca.agregarHijo(boca);

    // Ubicamos la bombona en el escenario
    this.establecerPosicion(3.5, 0, 6.5);
    this.establecerRotacion(0, Math.PI, 0);
  }

  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction): void {
    if (!this.visible) return;

    this.metal.renderizar(gl, ff);

    // Dibujamos la marca sin cambiar sus colores
    const luz = ff.isEnabled(LIGHTING);

    ff.disable(LIGHTING);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    this.marca.renderizar(gl, ff);

    gl.depthMask(true);
    gl.disable(gl.BLEND);

    if (luz) {
      ff.enable(LIGHTING);
    }
  }
}