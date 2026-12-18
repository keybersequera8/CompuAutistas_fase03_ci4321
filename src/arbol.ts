import {
  ATTRIB, LIGHTING, TEXTURE_2D, TEXTURE_UNIT,
  type Color, type FixedFunction
} from './vendor/ff/ff';

import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { generarEsfera } from './esfera';
import { cargarTexturaDesdeURL } from './texturas';
export { crearGeometria, crearPerfil };

type Punto = [number, number, number];

function crearGeometria(
  gl: WebGL2RenderingContext,
  vertices: number[],
  indices: number[]
) {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER,
    new Float32Array(vertices), gl.STATIC_DRAW);

  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 32, 0);

  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, 32, 12);

  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 32, 24);

  const ebo = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,
    new Uint16Array(indices), gl.STATIC_DRAW);

  gl.bindVertexArray(null);

  return { vao, numIndices: indices.length };
}

// Armamos el tronco y las ramas con varios anillos
function crearPerfil(
  gl: WebGL2RenderingContext,
  perfil: number[][]
) {
  const vertices: number[] = [];
  const indices: number[] = [];
  const lados = 12;

  for (let j = 0; j < perfil.length; j++) {
    const [y, radio] = perfil[j];

    const anterior = perfil[Math.max(0, j - 1)];
    const siguiente = perfil[Math.min(perfil.length - 1, j + 1)];

    const dy = siguiente[0] - anterior[0];
    const dr = siguiente[1] - anterior[1];
    const largo = Math.hypot(dy, dr);

    for (let i = 0; i <= lados; i++) {
      const a = i * 2 * Math.PI / lados;
      const x = Math.sin(a);
      const z = Math.cos(a);

      vertices.push(
        radio * x, y, radio * z,
        x * dy / largo, -dr / largo, z * dy / largo,
        i / lados, j / (perfil.length - 1)
      );
    }
  }

  for (let j = 0; j < perfil.length - 1; j++) {
    for (let i = 0; i < lados; i++) {
      const p = j * (lados + 1) + i;
      const q = p + lados + 1;

      indices.push(p, p + 1, q + 1);
      indices.push(p, q + 1, q);
    }
  }

  return crearGeometria(gl, vertices, indices);
}

// Le ponemos coordenadas UV a las esferas
function crearEsferaUV(gl: WebGL2RenderingContext, hojas = false) {
  const esfera = generarEsfera(1, 12, 16);
  const vertices: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < esfera.vertices.length; i += 6) {
    const n = i / 6;

    let u = (n % 17) / 16;
    let v = Math.floor(n / 17) / 12;

    // Agarramos la parte central de las hojas
    if (hojas) {
      u = 0.30 + 0.40 * u;
      v = 0.30 + 0.40 * v;
    }

    vertices.push(
      ...esfera.vertices.slice(i, i + 6), u, v
    );
  }

  for (let i = 0; i < esfera.indices.length; i += 3) {
    indices.push(
      esfera.indices[i],
      esfera.indices[i + 2],
      esfera.indices[i + 1]
    );
  }

  return crearGeometria(gl, vertices, indices);
}

// Quitamos el fondo blanco de los dibujos
function cargarDibujo(
  gl: WebGL2RenderingContext,
  ruta: string,
  boca = false
) {
  const fondo = {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array([0, 0, 0, 0])
  };

  const textura = cargarTexturaDesdeURL(gl, null, fondo, 'linear');
  const imagen = new Image();

  imagen.onload = () => {
    const lienzo = new OffscreenCanvas(
      boca ? 512 : 256,
      boca ? 209 : 512
    );

    const ctx = lienzo.getContext('2d')!;

    if (boca) {
      ctx.drawImage(
        imagen, 45, 225, 522, 215,
        0, 0, lienzo.width, lienzo.height
      );
    } else {
      ctx.drawImage(
        imagen, 0, 0, lienzo.width, lienzo.height
      );
    }

    const datos = ctx.getImageData(
      0, 0, lienzo.width, lienzo.height
    );

    const p = datos.data;

    for (let i = 0; i < p.length; i += 4) {
      const fondo = Math.min(p[i], p[i + 1], p[i + 2]);
      const alpha = 255 - fondo;

      if (alpha < 10) {
        p[i + 3] = 0;
      } else {
        for (let j = 0; j < 3; j++) {
          p[i + j] = (p[i + j] - fondo) * 255 / alpha;
        }

        p[i + 3] = alpha;
      }
    }

    // Pasamos los pixeles a la textura
    const ancho = lienzo.width;
    const alto = lienzo.height;
    const pixeles = new Uint8Array(p.length);

    for (let y = 0; y < alto; y++) {
      const inicio = y * ancho * 4;
      const destino = (alto - 1 - y) * ancho * 4;

      pixeles.set(
        p.subarray(inicio, inicio + ancho * 4),
        destino
      );
    }

    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA,
      ancho, alto, 0, gl.RGBA,
      gl.UNSIGNED_BYTE, pixeles
    );

    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  };

  imagen.src = ruta;

  return textura;
}

// Hacemos una superficie para pegar los dibujos
function crearSuperficie(
  gl: WebGL2RenderingContext,
  punto: (u: number, v: number) => Punto
) {
  const vertices: number[] = [];
  const indices: number[] = [];
  const n = 12;

  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const v = j / n;

      vertices.push(...punto(u, v), 0, 0, 1, u, v);
    }
  }

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const p = j * (n + 1) + i;
      const q = p + n + 1;

      indices.push(p, p + 1, q + 1);
      indices.push(p, q + 1, q);
    }
  }

  return crearGeometria(gl, vertices, indices);
}

export class Arbol extends NodoEscena {
  private madera = new NodoEscena('madera');
  private normal = new NodoEscena('arbolNormal');
  private seco = new NodoEscena('arbolSeco');
  private dibujos = new NodoEscena('dibujos');

  constructor(gl: WebGL2RenderingContext) {
    super('arbol');

    this.agregarHijo(this.madera);
    this.agregarHijo(this.normal);
    this.agregarHijo(this.seco);
    this.agregarHijo(this.dibujos);

    const blanco: Color = [1, 1, 1, 1];
    const rojo: Color = [1, 0.85, 0.85, 1];
    const negro: Color = [0.09, 0.09, 0.09, 1];
    const negroCuerda: Color = [0.025, 0.025, 0.025, 1];

    const fondo = {
      ancho: 1,
      alto: 1,
      pixeles: new Uint8Array([255, 255, 255, 255])
    };

    const madera = cargarTexturaDesdeURL(
      gl, '/texturas/tronco.jpg', fondo, 'linear'
    );

    const hojas = cargarTexturaDesdeURL(
      gl, '/texturas/hojas.png', fondo, 'linear'
    );

    const manzana = cargarTexturaDesdeURL(
      gl, '/texturas/manzana.jpg', fondo, 'linear'
    );

    const boca = cargarDibujo(
      gl, '/texturas/boca_arbol.webp', true
    );

    const stickman = cargarDibujo(
      gl, '/texturas/stickman.webp'
    );

    const esfera = crearEsferaUV(gl);
    const copa = crearEsferaUV(gl, true);

    const tronco = crearPerfil(gl, [
      [0, 0.85],
      [0.45, 0.62],
      [1.10, 0.44],
      [2.30, 0.44],
      [2.90, 0.50],
      [3.50, 0.34],
      [3.90, 0]
    ]);

    const rama = crearPerfil(gl, [
      [0, 1],
      [0.95, 0.50],
      [1, 0]
    ]);

    const cilindro = crearPerfil(gl, [
      [0, 1],
      [1, 1]
    ]);

    function parte(
      padre: NodoEscena,
      nombre: string,
      geometria: GeometriaNodo,
      pos: Punto,
      escala: Punto,
      color: Color,
      textura: WebGLTexture | null = null
    ) {
      const nodo = new NodoEscena(nombre, geometria);

      nodo.establecerPosicion(...pos);
      nodo.establecerEscala(...escala);
      nodo.establecerColor(color);
      nodo.colorUnlit = color;
      nodo.textura = textura;

      padre.agregarHijo(nodo);

      return nodo;
    }

    // Unimos 2 puntos con una rama
    function tramo(
      padre: NodoEscena,
      geometria: GeometriaNodo,
      a: Punto,
      b: Punto,
      radio: number,
      color: Color,
      textura: WebGLTexture | null = null
    ) {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const dz = b[2] - a[2];

      const h = Math.hypot(dx, dz);
      const largo = Math.hypot(h, dy);

      const nodo = parte(
        padre, 'tramo', geometria, a,
        [radio, largo, radio], color, textura
      );

      nodo.establecerRotacion(
        0,
        Math.atan2(-dz, dx),
        -Math.atan2(h, dy)
      );
    }

    // Armamos el tronco
    parte(this.madera, 'tronco', tronco,
      [0, 0, 0], [1, 1, 1], blanco, madera);

    // Hacemos las ramas de arriba
    tramo(this.madera, rama,
      [0, 3.10, 0], [-0.45, 4.35, 0], 0.30, blanco, madera);

    tramo(this.madera, rama,
      [-0.45, 4.25, 0], [-0.45, 5.10, 0.15],
      0.15, blanco, madera);

    tramo(this.madera, rama,
      [-0.45, 4.30, 0], [-1.05, 4.85, -0.10],
      0.12, blanco, madera);

    tramo(this.madera, rama,
      [0, 3.30, 0], [0.80, 4.45, -0.25],
      0.25, blanco, madera);

    tramo(this.madera, rama,
      [0.75, 4.40, -0.25], [1.05, 5.05, -0.35],
      0.13, blanco, madera);

    tramo(this.madera, rama,
      [0.75, 4.40, -0.25], [1.65, 4.70, -0.20],
      0.12, blanco, madera);

    // Le damos profundidad al arbol
    tramo(this.madera, rama,
      [0, 3.15, 0], [0.15, 4.10, -1.10],
      0.23, blanco, madera);

    tramo(this.madera, rama,
      [0.15, 4.05, -1.10], [-0.50, 4.65, -1.40],
      0.12, blanco, madera);

    // Armamos la copa
    const partesCopa = [
      [0, 4.05, 0, 1.25, 1.10, 0.95],
      [-1.25, 3.65, 0, 1.10, 0.80, 0.95],
      [1.25, 3.75, 0, 1.10, 0.85, 0.95],
      [-1.25, 4.50, 0, 1.00, 0.95, 0.85],
      [1.25, 4.50, 0, 1.00, 0.95, 0.85],
      [-0.60, 5.00, 0, 0.95, 0.95, 0.80],
      [0.65, 5.00, 0, 0.95, 0.95, 0.80],
      [0, 4.40, -0.85, 1.15, 1.15, 0.95]
    ];

    for (const p of partesCopa) {
      parte(this.normal, 'hojas', copa,
        [p[0], p[1], p[2]],
        [p[3], p[4], p[5]],
        blanco, hojas);
    }

    // Pegamos la boca al tronco
    const geoBoca = crearSuperficie(gl, (u, v) => {
      const a = (u - 0.5) * 2.1;

      return [
        0.455 * Math.sin(a),
        1.38 + 0.34 * v,
        0.455 * Math.cos(a)
      ];
    });

    parte(this.dibujos, 'boca', geoBoca,
      [0, 0, 0], [1, 1, 1], blanco, boca);

    // Hacemos la superficie de las pupilas
    const geoPupila = crearSuperficie(gl, (u, v) => {
      const x = (u - 0.5) * 0.30;
      const y = (v - 0.5) * 0.58;

      const z = 0.38 * Math.sqrt(
        1 - (x / 0.41) ** 2 - (y / 0.40) ** 2
      );

      return [x, y, z + 0.017];
    });

    for (const lado of [-1, 1]) {
      const x = lado * 1.75;
      const z = 0.40;
      const altura = lado === -1 ? 3.45 : 3.80;

      // Hacemos las ramas de los lados
      tramo(this.madera, rama,
        [0, 2.95, 0], [lado * 0.90, 3.20, 0.20],
        0.27, blanco, madera);

      tramo(this.madera, rama,
        [lado * 0.85, 3.18, 0.20], [x, altura, z],
        0.18, blanco, madera);

      tramo(this.madera, rama,
        [x, altura, z], [lado * 2.30, altura + 0.35, z],
        0.11, blanco, madera);

      tramo(this.madera, rama,
        [lado * 1.50, altura - 0.10, 0.32],
        [lado * 2.10, altura + 0.65, 0.10],
        0.10, blanco, madera);

      // Le ponemos las manzanas
      tramo(this.normal, cilindro,
        [x, altura, z], [x, 2.98, z],
        0.035, blanco, madera);

      parte(this.normal, 'manzana', esfera,
        [x, 2.65, z], [0.41, 0.40, 0.38],
        rojo, manzana);

      const hoja = parte(
        this.normal, 'hojaManzana', copa,
        [x + 0.14, 3.04, z],
        [0.16, 0.055, 0.09], blanco, hojas
      );

      hoja.establecerRotacion(0, 0, 0.40);

      // Le ponemos el stickman a la manzana
      parte(this.dibujos, 'pupila', geoPupila,
        [x, 2.65, z], [1, 1, 1], blanco, stickman);

      // Armamos la figura del arbol seco
      const cuerpo = new NodoEscena('cuerpo' + lado);

      cuerpo.establecerPosicion(x, 1.12, z);
      cuerpo.establecerRotacion(0, lado * Math.PI / 2, 0);

      this.seco.agregarHijo(cuerpo);

      parte(cuerpo, 'torso', esfera,
        [0, 0.95, 0], [0.19, 0.43, 0.13], negro);

      parte(cuerpo, 'cadera', esfera,
        [0, 0.63, 0], [0.16, 0.19, 0.12], negro);

      const cabeza = parte(
        cuerpo, 'cabeza', esfera,
        [0, 1.52, 0.13],
        [0.15, 0.19, 0.145], negro
      );

      cabeza.establecerRotacion(0.60, 0, 0);

      for (const l of [-1, 1]) {
        parte(cuerpo, 'brazo', esfera,
          [l * 0.20, 0.92, 0],
          [0.065, 0.34, 0.075], negro);

        parte(cuerpo, 'mano', esfera,
          [l * 0.20, 0.61, 0],
          [0.065, 0.09, 0.065], negro);

        parte(cuerpo, 'pierna', esfera,
          [l * 0.08, 0.42, 0],
          [0.08, 0.32, 0.08], negro);

        parte(cuerpo, 'pie', esfera,
          [l * 0.08, 0.14, 0.04],
          [0.07, 0.12, 0.10], negro);
      }

      tramo(this.seco, cilindro,
        [x, altura, z], [x, 2.80, z],
        0.025, negroCuerda);
    }

    this.establecerPosicion(-5.8, 0, -13.5);
    this.seco.visible = false;
  }

  crearCadaver(gl: WebGL2RenderingContext): NodoEscena {
    const cuerpo = this.seco.hijos.find(n => n.nombre === 'cuerpo-1')!;
    return new Cadaver(gl, cuerpo);
  }

  crearHombresObjetivo(gl: WebGL2RenderingContext, alturas: number[], radio: number) {
    const original = this.seco.hijos.find(n => n.nombre === 'cuerpo-1')!;
    const tam = 1.8;
    const giro = -0.55;
    const c = Math.cos(giro);
    const s = Math.sin(giro);
    const r = Math.min(radio / tam, 0.17);

    const vertices: number[] = [];
    const indices: number[] = [];

    // Hacemos la diana siguiendo la curva del pecho
    for (let j = 0; j <= 5; j++) {
      for (let i = 0; i <= 20; i++) {
        const a = i * 2 * Math.PI / 20;
        const x = r * j / 5 * Math.cos(a);
        const y = r * j / 5 * Math.sin(a);

        const z = 0.13 * Math.sqrt(
          1 - (x / 0.19) ** 2 - (y / 0.43) ** 2
        );

        const nx = x / (0.19 ** 2);
        const ny = y / (0.43 ** 2);
        const nz = z / (0.13 ** 2);
        const l = Math.hypot(nx, ny, nz);

        vertices.push(
          x, y + 0.95, z + 0.004,
          nx / l, ny / l, nz / l,
          0.5 + x / (2 * r),
          0.5 + y / (2 * r)
        );
      }
    }

    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 20; i++) {
        const a = j * 21 + i;
        const b = a + 21;

        indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }

    const geo = crearGeometria(gl, vertices, indices);

    const textura = cargarTexturaDesdeURL(
      gl, '/texturas/diana.webp', {
        ancho: 1,
        alto: 1,
        pixeles: new Uint8Array([240, 35, 25, 255])
      }, 'linear'
    );

    // Centramos la diana en la posicion del objetivo
    const pechoY = tam * (0.95 * c - 0.134 * s);
    const pechoZ = tam * (0.95 * s + 0.134 * c);

    const pieY = tam * (
      0.14 * c - 0.04 * s -
      Math.hypot(0.12 * c, 0.10 * s)
    );

    const pieZ = tam * (0.14 * s + 0.04 * c);

    return alturas.map(y => {
      const hombre = new NodoEscena('hombreObjetivo');

      function copiar(p: NodoEscena) {
        const n = new NodoEscena(p.nombre, p.geometria, p.material);

        n.colorUnlit = p.colorUnlit;

        n.establecerPosicion(p.posicion[0], p.posicion[1], p.posicion[2]);
        n.establecerRotacion(p.rotacion[0], p.rotacion[1], p.rotacion[2]);
        n.establecerEscala(p.escala[0], p.escala[1], p.escala[2]);

        hombre.agregarHijo(n);

        return n;
      }

      for (const p of original.hijos) {
        if (p.nombre !== 'brazo' && p.nombre !== 'mano') copiar(p);
      }

      // Le ponemos las manos juntas detras de la espalda
      for (const lado of [-1, 1]) {
        const brazo = original.hijos.find(n =>
          n.nombre === 'brazo' && n.posicion[0] * lado > 0)!;

        const mano = original.hijos.find(n =>
          n.nombre === 'mano' && n.posicion[0] * lado > 0)!;

        const puntos = [
          [lado * 0.19, 1.24, 0],
          [lado * 0.23, 0.91, -0.19],
          [lado * 0.05, 0.73, -0.18]
        ];

        for (let i = 0; i < 2; i++) {
          const [x, y, z] = puntos[i];
          const [a, b, c] = puntos[i + 1];

          const dx = x - a;
          const dy = y - b;
          const dz = z - c;
          const l = Math.hypot(dx, dy, dz);

          const n = copiar(brazo);

          n.establecerPosicion(
            (x + a) / 2,
            (y + b) / 2,
            (z + c) / 2
          );

          n.establecerEscala(
            brazo.escala[0],
            l / 2 + 0.025,
            brazo.escala[2]
          );

          n.establecerRotacion(
            Math.atan2(dz, dy), 0, -Math.asin(dx / l)
          );
        }

        copiar(mano).establecerPosicion(
          lado * 0.05, 0.73, -0.18
        );
      }

      const diana = new NodoEscena('diana', geo);

      diana.establecerColor([1, 1, 1, 1]);
      diana.textura = textura;

      hombre.agregarHijo(diana);

      hombre.establecerEscala(tam, tam, tam);
      hombre.establecerRotacion(giro, 0, 0);
      hombre.establecerPosicion(0, -pechoY, -pechoZ);

      hombre.visible = false;

      return {
        hombre,
        alto: y - pechoY + pieY,
        zCaja: pieZ - pechoZ
      };
    });
  }
  
  actualizar(cenital: boolean) {
    if (this.seco.visible === cenital) return;

    this.normal.visible = !cenital;
    this.dibujos.visible = !cenital;
    this.seco.visible = cenital;

    // Oscurecemos la madera en la otra realidad
    const color: Color = cenital
      ? [0.43, 0.43, 0.43, 1]
      : [1, 1, 1, 1];

    for (const nodo of this.madera.hijos) {
      nodo.establecerColor(color);
      nodo.colorUnlit = color;
    }
  }

  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction) {
    if (!this.visible) return;

    this.madera.renderizar(gl, ff);
    this.normal.renderizar(gl, ff);
    this.seco.renderizar(gl, ff);

    if (!this.dibujos.visible) return;

    const luz = ff.isEnabled(LIGHTING);
    const mezcla = gl.isEnabled(gl.BLEND);
    const profundidad = gl.getParameter(gl.DEPTH_WRITEMASK);

    ff.disable(LIGHTING);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    this.dibujos.renderizar(gl, ff);

    gl.depthMask(profundidad);

    if (!mezcla) gl.disable(gl.BLEND);
    if (luz) ff.enable(LIGHTING);

    ff.disable(TEXTURE_2D);
  }
}
class Cadaver extends NodoEscena {
  private cuerpo = new NodoEscena('cuerpo');
  private charco: NodoEscena;

  constructor(gl: WebGL2RenderingContext, original: NodoEscena) {
    super('cadaver');

    // Reutilizamos las partes del hombre ahorcado
    const copiar = (p: NodoEscena) => {
      const n = new NodoEscena(p.nombre, p.geometria, p.material);

      n.colorUnlit = p.colorUnlit;

      n.establecerPosicion(p.posicion[0], p.posicion[1], p.posicion[2]);
      n.establecerRotacion(p.rotacion[0], p.rotacion[1], p.rotacion[2]);
      n.establecerEscala(p.escala[0], p.escala[1], p.escala[2]);

      this.cuerpo.agregarHijo(n);

      return n;
    };

    for (const p of original.hijos) {
      if (p.nombre === 'torso' || p.nombre === 'cadera' || p.nombre === 'cabeza') {
        copiar(p);
      }
    }

    // Doblamos los brazos y las piernas
    for (const lado of [-1, 1]) {
      for (const nombre of ['brazo', 'pierna']) {
        const p = original.hijos.find(n =>
          n.nombre === nombre && n.posicion[0] * lado > 0)!;

        const extremo = nombre === 'brazo' ? 'mano' : 'pie';

        const m = original.hijos.find(n =>
          n.nombre === extremo && n.posicion[0] * lado > 0)!;

        const ang = nombre === 'brazo'
          ? (lado === -1 ? [-1.2, -2.2] : [1.25, 1.6])
          : (lado === -1 ? [-0.85, 0.7] : [0.55, 1.25]);

        const l = p.escala[1];
        let x = p.posicion[0];
        let y = p.posicion[1] + l;

        if (nombre === 'brazo') {
          x *= 0.7;
          y -= 0.10;
        }

        for (const a of ang) {
          const dx = l * Math.sin(a);
          const dy = -l * Math.cos(a);
          const n = copiar(p);

          n.establecerPosicion(x + dx / 2, y + dy / 2, p.posicion[2]);
          n.establecerEscala(p.escala[0], l * 0.6, p.escala[2]);
          n.establecerRotacion(0, 0, a);

          x += dx;
          y += dy;
        }

        const n = copiar(m);
        const d = m.posicion[1] - (p.posicion[1] - l);

        n.establecerPosicion(
          x - d * Math.sin(ang[1]),
          y + d * Math.cos(ang[1]),
          m.posicion[2]
        );

        n.establecerRotacion(0, 0, ang[1]);
      }
    }

    // Ponemos el cuerpo en el piso
    this.cuerpo.establecerPosicion(0.9, 0.16, 0);
    this.cuerpo.establecerRotacion(-Math.PI / 2, Math.PI / 2, 0);

    this.agregarHijo(this.cuerpo);

    const plano = crearGeometria(gl, [
      -0.5, -0.5, 0,  0, 0, 1,  0, 0,
       0.5, -0.5, 0,  0, 0, 1,  1, 0,
       0.5,  0.5, 0,  0, 0, 1,  1, 1,
      -0.5,  0.5, 0,  0, 0, 1,  0, 1
    ], [0, 1, 2, 0, 2, 3]);

    this.charco = new NodoEscena('charco', plano);

    this.charco.textura = cargarTexturaDesdeURL(
      gl, '/texturas/sangre_piso.png', {
        ancho: 1,
        alto: 1,
        pixeles: new Uint8Array([0, 0, 0, 0])
      }, 'linear'
    );

    this.charco.establecerPosicion(0, 0.015, 0);
    this.charco.establecerRotacion(-Math.PI / 2, 0, 0);
    this.charco.establecerEscala(2.7, 2.1, 1);
    this.charco.colorUnlit = [1, 1, 1, 1];

    this.agregarHijo(this.charco);

    this.establecerPosicion(-2.5, 0, -18);
    this.visible = false;
  }

  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction): void {
    if (!this.visible) return;

    this.cuerpo.renderizar(gl, ff);

    const luz = ff.isEnabled(LIGHTING);
    const mezcla = gl.isEnabled(gl.BLEND);
    const profundidad = gl.getParameter(gl.DEPTH_WRITEMASK);

    const srcRGB = gl.getParameter(gl.BLEND_SRC_RGB);
    const dstRGB = gl.getParameter(gl.BLEND_DST_RGB);
    const srcAlpha = gl.getParameter(gl.BLEND_SRC_ALPHA);
    const dstAlpha = gl.getParameter(gl.BLEND_DST_ALPHA);
    const eqRGB = gl.getParameter(gl.BLEND_EQUATION_RGB);
    const eqAlpha = gl.getParameter(gl.BLEND_EQUATION_ALPHA);

    ff.disable(LIGHTING);

    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    this.charco.renderizar(gl, ff);

    gl.depthMask(profundidad);

    gl.blendFuncSeparate(srcRGB, dstRGB, srcAlpha, dstAlpha);
    gl.blendEquationSeparate(eqRGB, eqAlpha);

    if (!mezcla) gl.disable(gl.BLEND);
    if (luz) ff.enable(LIGHTING);

    ff.disable(TEXTURE_2D);
  }
}