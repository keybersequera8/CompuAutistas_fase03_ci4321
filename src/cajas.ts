import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { ATTRIB, LIGHTING, type FixedFunction, type Color } from './vendor/ff/ff';
import { CUBE_VERTICES, CUBE_INDICES } from './constants';
import { cargarTexturaDesdeURL } from './texturas';
import { generarEsfera } from './esfera';
import serafin from './serafin.json';

const TAM_CAJA = 1.8;

type Expresion = 'feliz' | 'enojada' | 'maliciosa' | 'sorprendida';

type Pieza = {
  vertices: number[];
  indices: number[];
};

type Punto = [number, number, number];
type Punto2 = [number, number];

const rojo: Color = [0.87, 0.39, 0.36, 1];
const azul: Color = [0.46, 0.78, 0.93, 1];
const blanco: Color = [1, 0.99, 0.97, 1];
const negro: Color = [0.13, 0.13, 0.13, 1];
const rosado: Color = [0.64, 0.32, 0.41, 1];

// Creamos el VAO con posiciones, normales y UV
function crearGeometria(
  gl: WebGL2RenderingContext,
  vertices: Float32Array,
  indices: Uint16Array,
  textura = false
): GeometriaNodo {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);

  const buffer = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

  const stride = textura ? 32 : 24;

  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(
    ATTRIB.POSITION, 3, gl.FLOAT, false, stride, 0
  );

  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(
    ATTRIB.NORMAL, 3, gl.FLOAT, false, stride, 12
  );

  if (textura) {
    gl.enableVertexAttribArray(ATTRIB.UV);
    gl.vertexAttribPointer(
      ATTRIB.UV, 2, gl.FLOAT, false, stride, 24
    );
  }

  const ebo = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  gl.bindVertexArray(null);

  return {
    vao,
    numIndices: indices.length,
    tipoIndice: gl.UNSIGNED_SHORT
  };
}

// Le ponemos las UV al cubo
function crearCuboTexturizado(
  gl: WebGL2RenderingContext
): GeometriaNodo {
  const vertices: number[] = [];

  // Evitamos el borde transparente de la imagen
  const min = 7.5 / 190;
  const max = 182.5 / 190;

  const uv = [
    [min, min],
    [max, min],
    [max, max],
    [min, max]
  ];

  for (let i = 0; i < 24; i++) {
    const inicio = i * 6;

    vertices.push(
      ...CUBE_VERTICES.slice(inicio, inicio + 6),
      ...uv[i % 4]
    );
  }

  return crearGeometria(
    gl,
    new Float32Array(vertices),
    CUBE_INDICES,
    true
  );
}

// Plano para las manchas de sangre
function crearPlano(gl: WebGL2RenderingContext): GeometriaNodo {
  const vertices = new Float32Array([
    -0.5, -0.5, 0,  0, 0, 1,  0, 0,
     0.5, -0.5, 0,  0, 0, 1,  1, 0,
     0.5,  0.5, 0,  0, 0, 1,  1, 1,
    -0.5,  0.5, 0,  0, 0, 1,  0, 1
  ]);

  const indices = new Uint16Array([
    0, 1, 2,
    0, 2, 3
  ]);

  return crearGeometria(gl, vertices, indices, true);
}

function punto(pieza: Pieza, i: number): Punto {
  const v = pieza.vertices;

  return [
    v[i * 6],
    v[i * 6 + 1],
    v[i * 6 + 2]
  ];
}

function cruz(a: Punto2, b: Punto2, c: Punto2): number {
  return (b[0] - a[0]) * (c[1] - a[1])
       - (b[1] - a[1]) * (c[0] - a[0]);
}

function profundidad(
  a: Punto, b: Punto, c: Punto,
  x: number, y: number
): number | undefined {
  const den = (b[0] - a[0]) * (c[1] - a[1])
            - (b[1] - a[1]) * (c[0] - a[0]);

  if (Math.abs(den) < 1e-10) return;

  const u = (
    (x - a[0]) * (c[1] - a[1]) -
    (y - a[1]) * (c[0] - a[0])
  ) / den;

  const v = (
    (b[0] - a[0]) * (y - a[1]) -
    (b[1] - a[1]) * (x - a[0])
  ) / den;

  if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) {
    return;
  }

  return a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
}

// Buscamos la parte delantera de la malla
function frente(
  pieza: Pieza,
  x: number,
  y: number,
  z: number
): number {
  let mejor = -Infinity;

  for (let i = 0; i < pieza.indices.length; i += 3) {
    const [a, b, c] = pieza.indices
      .slice(i, i + 3)
      .map(j => punto(pieza, j));

    const d = profundidad(a, b, c, x, y);

    if (d !== undefined) {
      mejor = Math.max(mejor, d);
    }
  }

  return mejor === -Infinity ? z : mejor;
}

function centro(pieza: Pieza): Punto {
  const c: Punto = [0, 0, 0];
  const n = pieza.vertices.length / 6;

  for (let i = 0; i < n; i++) {
    const p = punto(pieza, i);

    for (let j = 0; j < 3; j++) {
      c[j] += p[j] / n;
    }
  }

  return c;
}

// Obtenemos el contorno de los labios originales
const borde: Punto[] = [];

for (let i = 0; i < serafin.labios.vertices.length / 6; i += 12) {
  const c: Punto = [0, 0, 0];

  for (let j = 0; j < 12; j++) {
    const p = punto(serafin.labios, i + j);

    for (let k = 0; k < 3; k++) {
      c[k] += p[k] / 12;
    }
  }

  borde.push(c);
}

const cx = (
  Math.min(...borde.map(p => p[0])) +
  Math.max(...borde.map(p => p[0]))
) / 2;

const cy = (
  Math.min(...borde.map(p => p[1])) +
  Math.max(...borde.map(p => p[1]))
) / 2;

// Calculamos las normales de las piezas modificadas
function normales(pieza: Pieza): void {
  const v = pieza.vertices;

  for (let i = 0; i < v.length; i += 6) {
    v[i + 3] = v[i + 4] = v[i + 5] = 0;
  }

  for (let i = 0; i < pieza.indices.length; i += 3) {
    const ids = pieza.indices.slice(i, i + 3);
    const [a, b, c] = ids.map(j => punto(pieza, j));

    const u = b.map((x, j) => x - a[j]);
    const w = c.map((x, j) => x - a[j]);

    const n = [
      u[1] * w[2] - u[2] * w[1],
      u[2] * w[0] - u[0] * w[2],
      u[0] * w[1] - u[1] * w[0]
    ];

    for (const j of ids) {
      for (let k = 0; k < 3; k++) {
        v[j * 6 + 3 + k] += n[k];
      }
    }
  }

  for (let i = 0; i < v.length; i += 6) {
    const largo = Math.hypot(
      v[i + 3], v[i + 4], v[i + 5]
    ) || 1;

    for (let j = 3; j < 6; j++) {
      v[i + j] /= largo;
    }
  }
}

// Hacemos una copia para no modificar la original
function cambiarPieza(
  pieza: Pieza,
  cambio: (p: Punto) => Punto,
  invertir = false
): Pieza {
  const copia = {
    vertices: [...pieza.vertices],
    indices: [...pieza.indices]
  };

  for (let i = 0; i < copia.vertices.length / 6; i++) {
    const p = cambio(punto(pieza, i));
    copia.vertices.splice(i * 6, 3, ...p);
  }

  if (invertir) {
    for (let i = 0; i < copia.indices.length; i += 3) {
      const aux = copia.indices[i + 1];
      copia.indices[i + 1] = copia.indices[i + 2];
      copia.indices[i + 2] = aux;
    }
  }

  normales(copia);

  return copia;
}

// Invertimos la sonrisa de la bola enojada
function bocaEnojada(p: Punto): Punto {
  const x = cx + 0.83 * (p[0] - cx);
  const y = 2 * cy - p[1] + 0.015;

  const z = p[2]
    + frente(serafin.cabeza, x, y, p[2])
    - frente(serafin.cabeza, p[0], p[1], p[2]);

  return [x, y, z];
}

// Contorno de la boca sorprendida
function bordeSorpresa(): Punto[] {
  const puntos: Punto[] = [];

  for (let i = 0; i < 64; i++) {
    const a = i * 2 * Math.PI / 64;

    const x = cx + 0.18 * Math.cos(a);
    const y = cy + 0.135 * Math.sin(a);
    const z = frente(serafin.cabeza, x, y, 0.4) + 0.007;

    puntos.push([x, y, z]);
  }

  return puntos;
}

// Le damos a los labios la forma de una O
function labiosSorpresa(puntos: Punto[]): Pieza {
  const pieza: Pieza = {
    vertices: [],
    indices: []
  };

  for (let i = 0; i < puntos.length; i++) {
    const [x, y, z] = puntos[i];
    const a = i * 2 * Math.PI / puntos.length;

    for (let j = 0; j < 12; j++) {
      const b = j * 2 * Math.PI / 12;
      const r = 0.032 * Math.cos(b);

      pieza.vertices.push(
        x + r * Math.cos(a),
        y + r * Math.sin(a),
        z + 0.032 * Math.sin(b),
        0, 0, 0
      );

      const p = i * 12 + j;
      const q = i * 12 + (j + 1) % 12;
      const s = ((i + 1) % puntos.length) * 12 + j;
      const t = ((i + 1) % puntos.length) * 12 + (j + 1) % 12;

      pieza.indices.push(p, s, q, q, s, t);
    }
  }

  normales(pieza);

  return pieza;
}

// Dividimos el interior de la boca en franjas
function franjas(contorno: Punto[]): Punto2[][] {
  const xs = [...new Set(contorno.map(p => p[0]))]
    .sort((a, b) => a - b);

  const partes: Punto2[][] = [];

  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const xm = (x0 + x1) / 2;

    const cortes: {
      y0: number;
      y1: number;
      ym: number;
    }[] = [];

    for (let j = 0; j < contorno.length; j++) {
      const a = contorno[j];
      const b = contorno[(j + 1) % contorno.length];

      if (xm <= Math.min(a[0], b[0]) ||
          xm >= Math.max(a[0], b[0])) {
        continue;
      }

      const y = (x: number) =>
        a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);

      cortes.push({
        y0: y(x0),
        y1: y(x1),
        ym: y(xm)
      });
    }

    cortes.sort((a, b) => a.ym - b.ym);

    for (let j = 0; j + 1 < cortes.length; j += 2) {
      const a = cortes[j];
      const b = cortes[j + 1];

      partes.push([
        [x0, a.y0],
        [x1, a.y1],
        [x1, b.y1],
        [x0, b.y0]
      ]);
    }
  }

  return partes;
}

function recortar(
  poligono: Punto2[],
  a: Punto2,
  b: Punto2
): Punto2[] {
  const salida: Punto2[] = [];

  for (let i = 0; i < poligono.length; i++) {
    const p = poligono[i];
    const q = poligono[(i + 1) % poligono.length];

    const dp = cruz(a, b, p);
    const dq = cruz(a, b, q);

    if (dp >= 0) {
      salida.push(p);
    }

    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      const t = dp / (dp - dq);

      salida.push([
        p[0] + t * (q[0] - p[0]),
        p[1] + t * (q[1] - p[1])
      ]);
    }
  }

  return salida;
}

// Coloreamos la parte de la cabeza que queda dentro de los labios
function interior(contorno: Punto[]): Pieza {
  const pieza: Pieza = {
    vertices: [],
    indices: []
  };

  const partes = franjas(contorno);
  const cabeza = serafin.cabeza;

  for (let i = 0; i < cabeza.indices.length; i += 3) {
    const [a, b, c] = cabeza.indices
      .slice(i, i + 3)
      .map(j => punto(cabeza, j));

    const t: Punto2[] = [
      [a[0], a[1]],
      [b[0], b[1]],
      [c[0], c[1]]
    ];

    if (cruz(t[0], t[1], t[2]) <= 1e-10) {
      continue;
    }

    for (const parte of partes) {
      let poligono = parte;

      for (let j = 0; j < 3; j++) {
        poligono = recortar(
          poligono, t[j], t[(j + 1) % 3]
        );
      }

      if (poligono.length < 3) continue;

      const inicio = pieza.vertices.length / 6;

      for (const [x, y] of poligono) {
        const z = profundidad(a, b, c, x, y)
          ?? frente(cabeza, x, y, a[2]);

        pieza.vertices.push(x, y, z + 0.003, 0, 0, 1);
      }

      for (let j = 1; j < poligono.length - 1; j++) {
        pieza.indices.push(inicio, inicio + j, inicio + j + 1);
      }
    }
  }

  return pieza;
}

function agregarPieza(
  gl: WebGL2RenderingContext,
  padre: NodoEscena,
  pieza: Pieza,
  color: Color,
  nombre: string
): NodoEscena {
  const geometria = crearGeometria(
    gl,
    new Float32Array(pieza.vertices),
    new Uint16Array(pieza.indices)
  );

  const nodo = new NodoEscena(nombre, geometria);

  nodo.establecerColor(color);
  nodo.colorUnlit = color;

  padre.agregarHijo(nodo);

  return nodo;
}

function crearBolita(
  gl: WebGL2RenderingContext,
  expresion: Expresion,
  geometriaCeja: GeometriaNodo
): NodoEscena {
  const bola = new NodoEscena(expresion);

  // Usamos la cabeza y los ojos originales de Serafin
  agregarPieza(gl, bola, serafin.cabeza, rojo, 'cabeza');
  agregarPieza(gl, bola, serafin.ojo1, blanco, 'ojo1');
  agregarPieza(gl, bola, serafin.ojo2, blanco, 'ojo2');

  let dx = 0;
  let dy = 0;

  if (expresion === 'enojada') {
    dx = -0.006;
    dy = 0.055;
  }

  if (expresion === 'maliciosa') {
    dx = 0.015;
    dy = -0.055;
  }

  if (expresion === 'sorprendida') {
    dx = -0.05;
    dy = -0.065;
  }

  // Movemos las pupilas segun la expresion
  for (const [pupila, ojo] of [
    [serafin.pupila1, serafin.ojo1],
    [serafin.pupila2, serafin.ojo2]
  ]) {
    const nodo = agregarPieza(
      gl, bola, pupila, negro, 'pupila'
    );

    const [x, y, z] = centro(pupila);

    const dz = frente(ojo, x + dx, y + dy, z)
             - frente(ojo, x, y, z);

    nodo.establecerPosicion(dx, dy, dz);
  }

  let labios = serafin.labios;
  let contorno = borde;

  if (expresion === 'enojada') {
    labios = cambiarPieza(labios, bocaEnojada, true);
    contorno = borde.map(bocaEnojada);

  } else if (expresion === 'sorprendida') {
    contorno = bordeSorpresa();
    labios = labiosSorpresa(contorno);
  }

  agregarPieza(gl, bola, labios, azul, 'labios');
  agregarPieza(gl, bola, interior(contorno), rosado, 'boca');

  const dientes = [
    serafin.diente1,
    serafin.diente2,
    serafin.diente3,
    serafin.diente4,
    serafin.diente5,
    serafin.diente6,
    serafin.diente7
  ];

  dientes.sort((a, b) => centro(a)[0] - centro(b)[0]);

  for (let i = 0; i < dientes.length; i++) {
    let diente = dientes[i];

    if (expresion === 'enojada') {
      diente = cambiarPieza(diente, bocaEnojada, true);
    }

    if (expresion === 'sorprendida') {
      const c = centro(diente);

      const x = cx + (i - 3) * 0.039;
      const y = cy + 0.080 - 0.032 * ((i - 3) / 3) ** 2;
      const z = frente(serafin.cabeza, x, y, 0.4) + 0.01;

      diente = cambiarPieza(diente, p => [
        x + 0.57 * (p[0] - c[0]),
        y + 0.57 * (p[1] - c[1]),
        z + 0.57 * (p[2] - c[2])
      ]);
    }

    agregarPieza(gl, bola, diente, blanco, 'diente');
  }

  if (expresion === 'enojada' || expresion === 'maliciosa') {
    for (const lado of [-1, 1]) {
      const ceja = new NodoEscena('ceja', geometriaCeja);

      ceja.establecerColor(negro);
      ceja.colorUnlit = negro;

      const x = lado * 0.24;
      const y = lado === -1 ? 0.30 : 0.27;
      const z = frente(serafin.cabeza, x, y, 0.36) + 0.04;

      ceja.establecerPosicion(x, y, z);
      ceja.establecerEscala(0.13, 0.026, 0.035);

      const angulo = expresion === 'maliciosa' ? 0.38 : 0.12;

      ceja.establecerRotacion(0, 0, lado * angulo);

      bola.agregarHijo(ceja);
    }
  }

  bola.establecerEscala(1.86, 1.86, 1.86);

  return bola;
}

export class Cajas extends NodoEscena {
  private cajas = new NodoEscena('cajas');
  private bolas = new NodoEscena('plastilinas');
  private manchas = new NodoEscena('sangre');

  readonly posiciones: Punto[] = [
    [-0.9, 0.9, 0],
    [ 0.9, 0.9, 0],
    [ 0.5, 2.7, 0],
    [ 0.2, 4.5, 0]
  ];

  constructor(gl: WebGL2RenderingContext) {
    super('cajas y plastilinas');

    const cubo = crearCuboTexturizado(gl);
    const plano = crearPlano(gl);

    const esfera = generarEsfera(1, 8, 12);

    // Corregimos el orden de los triangulos
    for (let i = 0; i < esfera.indices.length; i += 3) {
      const aux = esfera.indices[i + 1];
      esfera.indices[i + 1] = esfera.indices[i + 2];
      esfera.indices[i + 2] = aux;
    }

    const ceja = crearGeometria(
      gl, esfera.vertices, esfera.indices
    );

    const madera = cargarTexturaDesdeURL(
      gl,
      '/texturas/caja.png',
      {
        ancho: 1,
        alto: 1,
        pixeles: new Uint8Array([150, 90, 45, 255])
      },
      'linear'
    );

    const fondo = {
      ancho: 1,
      alto: 1,
      pixeles: new Uint8Array([0, 0, 0, 0])
    };

    const sangreCaja = cargarTexturaDesdeURL(
      gl, '/texturas/sangre_caja.png', fondo, 'linear'
    );

    const sangrePiso = cargarTexturaDesdeURL(
      gl, '/texturas/sangre_piso.png', fondo, 'linear'
    );

    const expresiones: Expresion[] = [
      'feliz',
      'enojada',
      'maliciosa',
      'sorprendida'
    ];

    for (let i = 0; i < this.posiciones.length; i++) {
      const [x, y, z] = this.posiciones[i];

      const caja = new NodoEscena('caja' + i, cubo);

      caja.establecerPosicion(x, y, z);
      caja.establecerEscala(TAM_CAJA, TAM_CAJA, TAM_CAJA);
      caja.establecerColor([1, 1, 1, 1]);
      caja.textura = madera;

      this.cajas.agregarHijo(caja);

      // Las manchas de los cuatro lados
      for (let j = 0; j < 4; j++) {
        const angulo = j * Math.PI / 2;

        const lado = new NodoEscena('lado');

        lado.establecerPosicion(
          x + Math.sin(angulo) * 0.906,
          y,
          z + Math.cos(angulo) * 0.906
        );

        lado.establecerRotacion(0, angulo, 0);

        const sangre = new NodoEscena('mancha', plano);

        sangre.textura = sangreCaja;
        sangre.establecerColor([1, 1, 1, 1]);

        const desplazamiento = (i + j) % 2 === 0
          ? 0.12
          : -0.12;

        sangre.establecerPosicion(desplazamiento, 0, 0);
        sangre.establecerEscala(1.55, 1.75, 1);

        lado.agregarHijo(sangre);
        this.manchas.agregarHijo(lado);
      }

      // Sangre en la parte de arriba
      const arriba = new NodoEscena('sangre arriba', plano);

      arriba.textura = sangreCaja;
      arriba.establecerColor([1, 1, 1, 1]);
      arriba.establecerPosicion(x, y + 0.906, z);
      arriba.establecerRotacion(-Math.PI / 2, 0, 0);
      arriba.establecerEscala(1.65, 1.65, 1);

      this.manchas.agregarHijo(arriba);

      // Cada bolita ocupa el lugar de una caja
      const bola = crearBolita(gl, expresiones[i], ceja);

      bola.establecerPosicion(x, y, z);

      if (expresiones[i] === 'sorprendida') {
        bola.establecerRotacion(0, 0, 0.32);
      }

      this.bolas.agregarHijo(bola);
    }

    // Charco abajo de las 2 cajas del piso
    const charco = new NodoEscena('charco', plano);

    charco.textura = sangrePiso;
    charco.establecerColor([1, 1, 1, 1]);
    charco.establecerPosicion(0, 0.015, 0);
    charco.establecerRotacion(-Math.PI / 2, 0, 0);
    charco.establecerEscala(5.4, 3.4, 1);

    this.manchas.agregarHijo(charco);

    this.agregarHijo(this.cajas);
    this.agregarHijo(this.bolas);
    this.agregarHijo(this.manchas);

    this.establecerPosicion(4.5, 0, -17);

    this.actualizar(false);
  }
  
  crearCaraObjetivo(expresion: Expresion, radio: number): NodoEscena {
    const original = this.bolas.hijos.find(bola => bola.nombre === expresion)!;
    const cara = new NodoEscena(expresion);

    // Copiamos las partes de la cara
    for (const pieza of original.hijos) {
      const copia = new NodoEscena(pieza.nombre, pieza.geometria, pieza.material);

      copia.colorUnlit = pieza.colorUnlit;

      copia.establecerPosicion(pieza.posicion[0], pieza.posicion[1], pieza.posicion[2]);
      copia.establecerRotacion(pieza.rotacion[0], pieza.rotacion[1], pieza.rotacion[2]);
      copia.establecerEscala(pieza.escala[0], pieza.escala[1], pieza.escala[2]);

      cara.agregarHijo(copia);
    }

    const tam = radio * 2;
    cara.establecerEscala(tam, tam, tam);

    return cara;
  }

  agregarBaseObjetivo(x: number, z: number, alto: number) {
    const ancho = Math.min(1.7, 0.8 + alto * 0.25);
    const original = this.cajas.hijos[0];
    const mancha = this.manchas.hijos[0].hijos[0];

    x -= this.posicion[0];
    z -= this.posicion[2];

    const y = alto / 2 - this.posicion[1];

    const caja = new NodoEscena(
      'baseObjetivo', original.geometria, original.material
    );

    caja.textura = original.textura;

    caja.establecerPosicion(x, y, z);
    caja.establecerEscala(ancho, alto, ancho);

    this.cajas.agregarHijo(caja);

    // Reusamos las manchas de las otras cajas
    for (let i = 0; i < 5; i++) {
      const sangre = new NodoEscena(
        'sangreBase', mancha.geometria, mancha.material
      );

      sangre.textura = mancha.textura;

      if (i < 4) {
        const a = i * Math.PI / 2;
        const d = ancho / 2 + 0.006;

        sangre.establecerPosicion(
          x + d * Math.sin(a),
          y,
          z + d * Math.cos(a)
        );

        sangre.establecerRotacion(0, a, 0);
        sangre.establecerEscala(ancho * 0.9, alto * 0.9, 1);

      } else {
        sangre.establecerPosicion(
          x, y + alto / 2 + 0.006, z
        );

        sangre.establecerRotacion(-Math.PI / 2, 0, 0);
        sangre.establecerEscala(ancho * 0.9, ancho * 0.9, 1);
      }

      this.manchas.agregarHijo(sangre);
    }
  }
  
  actualizar(cenital: boolean): void {
    this.cajas.visible = cenital;
    this.manchas.visible = cenital;
    this.bolas.visible = !cenital;
  }

  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction): void {
    if (!this.visible) return;

    this.cajas.renderizar(gl, ff);
    this.bolas.renderizar(gl, ff);

    if (!this.manchas.visible) return;

    // Dibujamos la sangre despues de los objetos opacos
    const iluminacion = ff.isEnabled(LIGHTING);
    const blend = gl.isEnabled(gl.BLEND);
    const profundidad = gl.getParameter(gl.DEPTH_WRITEMASK);

    const srcRGB = gl.getParameter(gl.BLEND_SRC_RGB);
    const dstRGB = gl.getParameter(gl.BLEND_DST_RGB);
    const srcAlpha = gl.getParameter(gl.BLEND_SRC_ALPHA);
    const dstAlpha = gl.getParameter(gl.BLEND_DST_ALPHA);

    ff.disable(LIGHTING);

    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    this.manchas.renderizar(gl, ff);

    gl.depthMask(profundidad);

    gl.blendFuncSeparate(
      srcRGB, dstRGB, srcAlpha, dstAlpha
    );

    if (!blend) gl.disable(gl.BLEND);
    if (iluminacion) ff.enable(LIGHTING);
  }
}