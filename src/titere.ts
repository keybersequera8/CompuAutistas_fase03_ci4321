import { ATTRIB, type Color } from './vendor/ff/ff';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { generarEsfera } from './esfera';
import { CAÑON_VERTICES, CAÑON_INDICES } from './constants';
import { cargarTexturaDesdeURL } from './texturas';

function crearGeometria(
  gl: WebGL2RenderingContext,
  vertices: number[],
  indices: number[]
) {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);

  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 32, 0);

  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, 32, 12);

  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 32, 24);

  const ebo = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  gl.bindVertexArray(null);

  return { vao, numIndices: indices.length };
}

// Le ponemos coordenadas UV a la esfera
function crearEsferaUV(gl: WebGL2RenderingContext, ojo?: number[]) {
  const esfera = generarEsfera(1, 12, 16);
  const vertices: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < esfera.vertices.length; i += 6) {
    const datos = Array.from(esfera.vertices.slice(i, i + 6));

    const n = i / 6;
    let u = (n % 17) / 16;
    let v = Math.floor(n / 17) / 12;

    // Escogemos la parte de la textura del ojo
    if (ojo) {
      u = (ojo[0] + ojo[2] * datos[0]) / 1920;
      v = 1 - (ojo[1] - ojo[3] * datos[1]) / 1624;
    }

    vertices.push(...datos, u, v);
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

// Aprovechamos el cilindro del cañon
function crearCilindro(gl: WebGL2RenderingContext) {
  const vertices: number[] = [];
  const indices = Array.from(CAÑON_INDICES);

  for (let i = 0; i < CAÑON_VERTICES.length; i += 6) {
    const datos = Array.from(CAÑON_VERTICES.slice(i, i + 6));

    const u = Math.floor(i / 12) / 16;
    const v = datos[2] + 0.5;

    vertices.push(...datos, u, v);
  }

  // Cerramos los extremos del cilindro
  for (const lado of [-1, 1]) {
    const centro = vertices.length / 8;

    vertices.push(0, 0, lado * 0.5, 0, 0, lado, 0.5, 0.5);

    for (let i = 0; i <= 16; i++) {
      const a = i * 2 * Math.PI / 16;
      const x = Math.cos(a) * 0.5;
      const y = Math.sin(a) * 0.5;

      vertices.push(
        x, y, lado * 0.5,
        0, 0, lado,
        x + 0.5, y + 0.5
      );
    }

    for (let i = 0; i < 16; i++) {
      if (lado === 1) {
        indices.push(centro, centro + i + 1, centro + i + 2);
      } else {
        indices.push(centro, centro + i + 2, centro + i + 1);
      }
    }
  }

  return crearGeometria(gl, vertices, indices);
}

export class Titere extends NodoEscena {
  private titere = new NodoEscena('titere');
  private poste = new NodoEscena('poste');

  constructor(
    gl: WebGL2RenderingContext,
    cubo: GeometriaNodo,
    colorMedia: Color = [1, 1, 1, 1]
  ) {
    super('titereYPoste');

    this.agregarHijo(this.titere);
    this.agregarHijo(this.poste);

    const blanco: Color = [1, 1, 1, 1];
    const metal: Color = [0.90, 0.90, 0.90, 1];
    const gris: Color = [0.78, 0.78, 0.78, 1];
    const negro: Color = [0.03, 0.03, 0.03, 1];

    const fondo = {
      ancho: 1,
      alto: 1,
      pixeles: new Uint8Array([255, 255, 255, 255])
    };

    const piel = cargarTexturaDesdeURL(
      gl, '/texturas/piel.jpg', fondo, 'linear'
    );

    const media = cargarTexturaDesdeURL(
      gl, '/texturas/media.jpg', fondo, 'linear'
    );

    const ojos = cargarTexturaDesdeURL(
      gl, '/texturas/ojos_titere.png', fondo, 'linear'
    );

    const esfera = crearEsferaUV(gl);
    const cilindro = crearCilindro(gl);

    const ojoAbierto = crearEsferaUV(gl, [411, 668.5, 106, 125]);
    const ojoCerrado = crearEsferaUV(gl, [1355.5, 1036, 133, 136]);

    function parte(
      padre: NodoEscena,
      nombre: string,
      geometria: GeometriaNodo,
      pos: [number, number, number],
      escala: [number, number, number],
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

    // Armamos el brazo que sale del suelo
    const brazo = parte(
      this.titere, 'brazo', cilindro,
      [0, 0.76, 0], [0.68, 0.68, 1.52],
      blanco, piel
    );

    brazo.establecerRotacion(-Math.PI / 2, 0, 0);

    // Le ponemos la media al brazo
    const mediaAbajo = parte(
      this.titere, 'mediaAbajo', cilindro,
      [0, 1.70, 0], [0.78, 0.78, 0.52],
      colorMedia, media
    );

    mediaAbajo.establecerRotacion(-Math.PI / 2, 0, 0);

    parte(this.titere, 'mediaArriba', esfera,
      [0, 2.14, 0], [0.42, 0.57, 0.39],
      colorMedia, media);

    // Armamos la boca
    parte(this.titere, 'bocaArriba', esfera,
      [-0.45, 2.53, 0], [0.85, 0.23, 0.42],
      colorMedia, media);

    parte(this.titere, 'bocaAbajo', esfera,
      [-0.42, 1.96, 0], [0.63, 0.18, 0.38],
      colorMedia, media);

    // Le ponemos los ojos al titere
    parte(this.titere, 'ojoArriba', ojoCerrado,
      [-0.02, 2.88, 0.10], [0.20, 0.20, 0.18],
      blanco, ojos);

    parte(this.titere, 'ojoBoca', ojoAbierto,
      [-0.74, 2.19, 0.16], [0.16, 0.15, 0.15],
      blanco, ojos);

    // Armamos el poste
    const tubo = parte(
      this.poste, 'tubo', cilindro,
      [0, 1.335, 0], [0.36, 0.36, 2.67],
      metal
    );

    tubo.establecerRotacion(-Math.PI / 2, 0, 0);

    const base = parte(
      this.poste, 'base', cilindro,
      [0, 0.05, 0], [0.64, 0.64, 0.10],
      gris
    );

    base.establecerRotacion(-Math.PI / 2, 0, 0);

    // Ponemos el soporte de la camara de abajo
    parte(this.poste, 'soporte', cubo,
      [-0.34, 1.96, 0], [0.68, 0.13, 0.18],
      metal);

    // Armamos las dos camaras
    for (let i = 0; i < 2; i++) {
      const x = i === 0 ? -0.02 : -0.74;
      const y = i === 0 ? 2.84 : 2.19;

      parte(this.poste, 'camara' + i, cubo,
        [x, y, 0], [0.50, 0.34, 0.68],
        gris);

      parte(this.poste, 'bordeLente' + i, cilindro,
        [x, y, 0.37], [0.24, 0.24, 0.08],
        metal);

      parte(this.poste, 'lente' + i, cilindro,
        [x, y, 0.42], [0.17, 0.17, 0.04],
        negro);
    }

    this.establecerPosicion(2.5, 0, -10.5);
    this.poste.visible = false;
  }

  // Cambiamos lo que vemos segun la camara
  actualizar(cenital: boolean) {
    this.titere.visible = !cenital;
    this.poste.visible = cenital;
  }
}