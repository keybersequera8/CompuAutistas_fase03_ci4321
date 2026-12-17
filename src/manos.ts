import { ATTRIB, type Color } from './vendor/ff/ff';
import { NodoEscena } from './grafoEscena';
import { generarEsfera } from './esfera';

export function crearManos(gl: WebGL2RenderingContext) {
  const manos = new NodoEscena('manos');

  const negro: Color = [0.025, 0.025, 0.025, 1];
  const blanco: Color = [0.95, 0.95, 0.95, 1];

  const esfera = generarEsfera(1, 12, 16);
  const indices = new Uint16Array(esfera.indices.length);

  // Volteamos los triangulos de la esfera
  for (let i = 0; i < indices.length; i += 3) {
    indices[i] = esfera.indices[i];
    indices[i + 1] = esfera.indices[i + 2];
    indices[i + 2] = esfera.indices[i + 1];
  }

  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, esfera.vertices, gl.STATIC_DRAW);

  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 24, 0);

  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, 24, 12);

  const ebo = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  gl.bindVertexArray(null);

  const geometria = { vao, numIndices: indices.length };

  // Hacemos un brazo a cada lado
  for (const lado of [-1, 1]) {
    const brazo = new NodoEscena('brazo' + lado);
    manos.agregarHijo(brazo);

    function parte(
      nombre: string,
      pos: [number, number, number],
      escala: [number, number, number],
      color: Color,
      giro = 0
    ) {
      const nodo = new NodoEscena(nombre, geometria);

      nodo.establecerPosicion(lado * pos[0], pos[1], pos[2]);
      nodo.establecerEscala(...escala);
      nodo.establecerRotacion(0, 0, lado * giro);
      nodo.establecerColor(color);
      nodo.colorUnlit = color;

      brazo.agregarHijo(nodo);
    }

    // Armamos el brazo
    parte('brazoArriba', [0.67, 0.60, 0],
      [0.055, 0.145, 0.055], negro, 1.14);

    parte('codo', [0.78, 0.55, 0],
      [0.055, 0.055, 0.055], negro);

    parte('brazoAbajo', [0.86, 0.49, 0],
      [0.055, 0.125, 0.055], negro, 0.93);

    // Le ponemos el guante
    parte('puño', [0.94, 0.42, 0],
      [0.087, 0.045, 0.080], blanco);

    parte('palma', [0.98, 0.30, 0],
      [0.125, 0.115, 0.075], blanco);

    parte('pulgar', [0.84, 0.29, 0],
      [0.055, 0.095, 0.055], blanco, -0.75);

    // Armamos los 3 dedos
    parte('dedo1', [0.90, 0.16, 0],
      [0.047, 0.095, 0.055], blanco);

    parte('dedo2', [0.98, 0.14, 0],
      [0.047, 0.105, 0.055], blanco);

    parte('dedo3', [1.06, 0.16, 0],
      [0.047, 0.095, 0.055], blanco);
    
      // Giramos el guante hacia el tanque
    const guante = new NodoEscena('guante' + lado);

    guante.establecerPosicion(lado * 0.94, 0.42, 0);
    guante.establecerRotacion(0, -lado * Math.PI / 2, 0);

    for (const pieza of brazo.hijos.slice(3)) {
      brazo.eliminarHijo(pieza);

      pieza.establecerPosicion(
        pieza.posicion[0] - lado * 0.94,
        pieza.posicion[1] - 0.42,
        pieza.posicion[2]
      );

      guante.agregarHijo(pieza);
    }

    brazo.agregarHijo(guante);
  }

  return manos;
}