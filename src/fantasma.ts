import { vec3 } from 'gl-matrix';
import { ATTRIB, type Color } from './vendor/ff/ff';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { generarEsfera } from './esfera';

type Malla = {
  vertices: number[];
  indices: number[];
};

// Armamos los triangulos y calculamos sus normales
function triangulo(malla: Malla, a: vec3, b: vec3, c: vec3) {
  const ab = vec3.subtract(vec3.create(), b, a);
  const ac = vec3.subtract(vec3.create(), c, a);

  const normal = vec3.cross(vec3.create(), ab, ac);

  if (vec3.length(normal) < 0.000001) return;

  vec3.normalize(normal, normal);

  const i = malla.vertices.length / 6;

  malla.vertices.push(
    ...a, ...normal,
    ...b, ...normal,
    ...c, ...normal
  );

  malla.indices.push(i, i + 1, i + 2);
}

function cara(malla: Malla, a: vec3, b: vec3, c: vec3, d: vec3) {
  triangulo(malla, a, b, c);
  triangulo(malla, a, c, d);
}

function crearGeometria(gl: WebGL2RenderingContext, malla: Malla) {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(malla.vertices), gl.STATIC_DRAW);

  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 24, 0);

  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, 24, 12);

  const ebo = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(malla.indices), gl.STATIC_DRAW);

  gl.bindVertexArray(null);

  return { vao, numIndices: malla.indices.length };
}

// Armamos la sabana del fantasma
function crearSabanaFantasma() {
  const malla: Malla = { vertices: [], indices: [] };
  const lados = 20;

  const perfil = [
    [0, 0.68],
    [0.25, 0.56],
    [0.65, 0.49],
    [1.05, 0.48],
    [1.42, 0.46],
    [1.67, 0.32],
    [1.80, 0]
  ];

  function punto(nivel: number, i: number) {
    const angulo = i * 2 * Math.PI / lados;
    const radio = perfil[nivel][1];

    let y = perfil[nivel][0];

    if (nivel === 0) {
      y += 0.07 + 0.07 * Math.cos(5 * angulo);
    }

    return vec3.fromValues(
      radio * Math.sin(angulo),
      y,
      radio * Math.cos(angulo)
    );
  }

  for (let k = 0; k < perfil.length - 1; k++) {
    for (let i = 0; i < lados; i++) {
      cara(malla,
        punto(k, i),
        punto(k, i + 1),
        punto(k + 1, i + 1),
        punto(k + 1, i)
      );
    }
  }

  // Cerramos la parte de abajo
  const centro = vec3.fromValues(0, 0.03, 0);

  for (let i = 0; i < lados; i++) {
    triangulo(malla, centro, punto(0, i + 1), punto(0, i));
  }

  return malla;
}

// Hacemos la sabana que cubre el cuerpo
function crearSabanaCuerpo() {
  const malla: Malla = { vertices: [], indices: [] };

  const perfil = [
    [-1.85, 0, 0],
    [-1.66, 0.32, 0.40],
    [-1.35, 0.40, 0.48],
    [-1.10, 0.47, 0.32],
    [-0.75, 0.69, 0.54],
    [-0.25, 0.70, 0.50],
    [0.25, 0.60, 0.39],
    [0.80, 0.50, 0.29],
    [1.23, 0.48, 0.21],
    [1.40, 0.40, 0.12],
    [1.48, 0, 0]
  ];

  function punto(k: number, i: number) {
    const [x, ancho, alto] = perfil[k];
    const angulo = i * Math.PI / 10;

    return vec3.fromValues(
      x,
      0.025 + alto * Math.sin(angulo),
      ancho * Math.cos(angulo)
    );
  }

  for (let k = 0; k < perfil.length - 1; k++) {
    for (let i = 0; i < 10; i++) {
      cara(malla,
        punto(k, i),
        punto(k + 1, i),
        punto(k + 1, i + 1),
        punto(k, i + 1)
      );
    }
  }

  return malla;
}

// Armamos el charco de sangre
function crearCharco() {
  const malla: Malla = { vertices: [], indices: [] };
  const centro = vec3.fromValues(0, 0.015, 0);

  function punto(i: number) {
    const a = i * 2 * Math.PI / 32;

    const r = 1 + 0.12 * Math.sin(5 * a)
      + 0.08 * Math.cos(7 * a);

    return vec3.fromValues(
      2.35 * r * Math.sin(a),
      0.015,
      0.95 * r * Math.cos(a)
    );
  }

  for (let i = 0; i < 32; i++) {
    triangulo(malla, centro, punto(i), punto(i + 1));
  }

  return malla;
}

function ponerParte(
  padre: NodoEscena,
  nombre: string,
  geometria: GeometriaNodo,
  color: Color,
  pos: [number, number, number],
  escala: [number, number, number]
) {
  const nodo = new NodoEscena(nombre, geometria);

  nodo.establecerColor(color);
  nodo.colorUnlit = color;
  nodo.establecerPosicion(...pos);
  nodo.establecerEscala(...escala);

  padre.agregarHijo(nodo);

  return nodo;
}

export class Fantasma extends NodoEscena {
  private fantasma = new NodoEscena('fantasma');
  private cuerpo = new NodoEscena('cuerpo');

  constructor(gl: WebGL2RenderingContext) {
    super('fantasmaYCuerpo');

    this.agregarHijo(this.fantasma);
    this.agregarHijo(this.cuerpo);

    const blanco: Color = [0.96, 0.96, 0.96, 1];
    const negro: Color = [0.015, 0.015, 0.015, 1];
    const piel: Color = [0.83, 0.65, 0.50, 1];
    const sangre: Color = [0.60, 0.025, 0.035, 1];

    const esfera = generarEsfera(1, 12, 16);
    const indices: number[] = [];

    // Volteamos los triangulos de la esfera
    for (let i = 0; i < esfera.indices.length; i += 3) {
      indices.push(
        esfera.indices[i],
        esfera.indices[i + 2],
        esfera.indices[i + 1]
      );
    }

    const geoEsfera = crearGeometria(gl, {
      vertices: Array.from(esfera.vertices),
      indices
    });

    const sabanaFantasma = crearGeometria(gl, crearSabanaFantasma());
    const sabanaCuerpo = crearGeometria(gl, crearSabanaCuerpo());
    const charco = crearGeometria(gl, crearCharco());

    // Le ponemos la sabana al fantasma
    ponerParte(this.fantasma, 'sabana', sabanaFantasma, blanco,
      [0, 0, 0], [1, 1, 1]);

    // Armamos los brazos
    const brazoIzq = ponerParte(
      this.fantasma, 'brazoIzq', geoEsfera, blanco,
      [-0.53, 1.24, 0], [0.17, 0.52, 0.17]
    );

    brazoIzq.establecerRotacion(0, 0, 0.25);

    const brazoDer = ponerParte(
      this.fantasma, 'brazoDer', geoEsfera, blanco,
      [0.60, 1.10, 0], [0.17, 0.52, 0.17]
    );

    brazoDer.establecerRotacion(0, 0, -0.85);

    // Le ponemos los ojos y la boca
    ponerParte(this.fantasma, 'ojoIzq', geoEsfera, negro,
      [-0.19, 1.35, 0.42], [0.10, 0.16, 0.075]);

    ponerParte(this.fantasma, 'ojoDer', geoEsfera, negro,
      [0.19, 1.35, 0.42], [0.10, 0.16, 0.075]);

    ponerParte(this.fantasma, 'boca', geoEsfera, negro,
      [0, 1.03, 0.48], [0.13, 0.15, 0.07]);

    // Hacemos el cuerpo cubierto
    ponerParte(this.cuerpo, 'charco', charco, sangre,
      [0, 0, 0], [1, 1, 1]);

    ponerParte(this.cuerpo, 'sabana', sabanaCuerpo, blanco,
      [0, 0, 0], [1, 1, 1]);

    // Dejamos los pies por fuera
    for (let i = 0; i < 2; i++) {
      const z = i === 0 ? -0.25 : 0.25;

      ponerParte(this.cuerpo, 'pie' + i, geoEsfera, piel,
        [1.40, 0.13, z], [0.28, 0.13, 0.15]);

      ponerParte(this.cuerpo, 'puntaPie' + i, geoEsfera, piel,
        [1.63, 0.23, z], [0.14, 0.20, 0.15]);

      for (let j = 0; j < 3; j++) {
        ponerParte(this.cuerpo, 'dedo' + i + j, geoEsfera, piel,
          [1.72, 0.32, z + (j - 1) * 0.08],
          [0.10, 0.12, 0.045]);
      }
    }

    this.establecerPosicion(7, 0, -7.5);
    this.fantasma.establecerPosicion(0, 0.8, 0);
    this.cuerpo.visible = false;
  }

  actualizar(total: number, cenital: boolean) {
    this.fantasma.visible = !cenital;
    this.cuerpo.visible = cenital;

    // Movemos el fantasma de lado a lado
    if (!cenital) {
      this.establecerPosicion(
        7 + 0.25 * Math.sin(total * 2),
        0,
        -7.5
      );

      this.fantasma.establecerPosicion(
        0,
        0.8 + 0.07 * Math.sin(total * 2),
        0
      );
    } else {
      this.establecerPosicion(7, 0, -7.5);
    }
  }
}