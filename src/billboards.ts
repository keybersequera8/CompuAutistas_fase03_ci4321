import type { ReadonlyVec3 } from 'gl-matrix';
import {
  NORMAL_OFFSET_BYTES,
  type DefinicionBillboard
} from './constants';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { ATTRIB, type FixedFunction } from './vendor/ff/ff';

const STRIDE_BILLBOARD = 8 * 4;
const UV_BILLBOARD = 6 * 4;

// Cuadrado apoyado sobre el suelo
const QUAD_BILLBOARD_VERTICES = new Float32Array([
  -0.5, 0, 0, 0, 0, 1, 0, 0,
   0.5, 0, 0, 0, 0, 1, 1, 0,
   0.5, 1, 0, 0, 0, 1, 1, 1,
  -0.5, 1, 0, 0, 0, 1, 0, 1
]);

const QUAD_BILLBOARD_INDICES = new Uint16Array([
  0, 1, 2,
  0, 2, 3
]);

function crearGeometriaQuad(gl: WebGL2RenderingContext): GeometriaNodo {
  const bufferVertices = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, bufferVertices);
  gl.bufferData(gl.ARRAY_BUFFER, QUAD_BILLBOARD_VERTICES, gl.STATIC_DRAW);

  const bufferIndices = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, QUAD_BILLBOARD_INDICES, gl.STATIC_DRAW);

  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufferVertices);

  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(
    ATTRIB.POSITION, 3, gl.FLOAT, false, STRIDE_BILLBOARD, 0
  );

  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(
    ATTRIB.NORMAL, 3, gl.FLOAT, false, STRIDE_BILLBOARD, NORMAL_OFFSET_BYTES
  );

  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(
    ATTRIB.UV, 2, gl.FLOAT, false, STRIDE_BILLBOARD, UV_BILLBOARD
  );

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
  gl.bindVertexArray(null);

  return { vao, numIndices: QUAD_BILLBOARD_INDICES.length };
}

export class SistemaBillboards {
  raizBillboards: NodoEscena;

  constructor(
    gl: WebGL2RenderingContext,
    definiciones: readonly DefinicionBillboard[],
    textura: WebGLTexture
  ) {
    const geometriaQuad = crearGeometriaQuad(gl);
    this.raizBillboards = new NodoEscena('raizBillboards');

    for (const def of definiciones) {
      const nodo = new NodoEscena(def.id, geometriaQuad);

      nodo.establecerColor([1, 1, 1, 1]);
      nodo.textura = textura;

      nodo.establecerPosicion(
        def.posicion[0],
        def.posicion[1],
        def.posicion[2]
      );

      nodo.establecerEscala(def.ancho, def.alto, 1);
      this.raizBillboards.agregarHijo(nodo);
    }
  }

  actualizar(posicionCamara: ReadonlyVec3): void {
    const camX = posicionCamara[0];
    const camY = posicionCamara[1];
    const camZ = posicionCamara[2];

    // Giramos los arbustos hacia la camara
    for (const nodo of this.raizBillboards.hijos) {
      const dx = camX - nodo.posicion[0];
      const dz = camZ - nodo.posicion[2];

      nodo.rotacion[0] = 0;
      nodo.rotacion[1] = Math.atan2(dx, dz);
      nodo.rotacion[2] = 0;
    }

    // Ordenamos los arbustos del mas lejano al mas cercano
    this.raizBillboards.hijos.sort((a, b) => {
      const ax = camX - a.posicion[0];
      const ay = camY - a.posicion[1];
      const az = camZ - a.posicion[2];

      const bx = camX - b.posicion[0];
      const by = camY - b.posicion[1];
      const bz = camZ - b.posicion[2];

      const distA = ax * ax + ay * ay + az * az;
      const distB = bx * bx + by * by + bz * bz;

      return distB - distA;
    });

    this.raizBillboards.actualizarMatricesMundo();
  }

  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction): void {
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    this.raizBillboards.renderizar(gl, ff);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}