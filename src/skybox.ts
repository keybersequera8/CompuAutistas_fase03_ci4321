import { mat4, type ReadonlyMat4 } from 'gl-matrix';
import {
  CUBE_INDICES,
  CUBE_VERTICES,
  NORMAL_OFFSET_BYTES
} from './constants';
import {
  ATTRIB,
  LIGHTING,
  TEXTURE_2D,
  TEXTURE_UNIT,
  type FixedFunction
} from './vendor/ff/ff';

const ESCALA_SKYBOX = 2;
const STRIDE_SKYBOX = 8 * 4;
const UV_SKYBOX = 6 * 4;

// Agregamos las UV al cubo que ya tenemos
function verticesSkybox(): Float32Array {
  const datos: number[] = [];
  const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];

  for (let i = 0; i < CUBE_VERTICES.length; i += 6) {
    datos.push(
      ...CUBE_VERTICES.slice(i, i + 6),
      ...uv[(i / 6) % 4]
    );
  }

  return new Float32Array(datos);
}

// Invertimos los triangulos para ver el cubo desde adentro
function crearIndicesInvertidos(): Uint16Array {
  const indices = new Uint16Array(CUBE_INDICES.length);

  for (let i = 0; i < CUBE_INDICES.length; i += 3) {
    indices[i] = CUBE_INDICES[i];
    indices[i + 1] = CUBE_INDICES[i + 2];
    indices[i + 2] = CUBE_INDICES[i + 1];
  }

  return indices;
}

export class Skybox {
  private vao: WebGLVertexArrayObject;
  private numIndices: number;
  private textura: WebGLTexture;
  private matrizModelo: mat4;

  constructor(gl: WebGL2RenderingContext, textura: WebGLTexture) {
    this.textura = textura;

    this.matrizModelo = mat4.fromScaling(mat4.create(), [
      ESCALA_SKYBOX,
      ESCALA_SKYBOX,
      ESCALA_SKYBOX
    ]);

    const indices = crearIndicesInvertidos();
    this.numIndices = indices.length;

    const bufferVertices = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferVertices);
    gl.bufferData(gl.ARRAY_BUFFER, verticesSkybox(), gl.STATIC_DRAW);

    const bufferIndices = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferVertices);

    gl.enableVertexAttribArray(ATTRIB.POSITION);
    gl.vertexAttribPointer(
      ATTRIB.POSITION, 3, gl.FLOAT, false, STRIDE_SKYBOX, 0
    );

    gl.enableVertexAttribArray(ATTRIB.NORMAL);
    gl.vertexAttribPointer(
      ATTRIB.NORMAL, 3, gl.FLOAT, false, STRIDE_SKYBOX, NORMAL_OFFSET_BYTES
    );

    gl.enableVertexAttribArray(ATTRIB.UV);
    gl.vertexAttribPointer(
      ATTRIB.UV, 2, gl.FLOAT, false, STRIDE_SKYBOX, UV_SKYBOX
    );

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
    gl.bindVertexArray(null);

    this.vao = vao;
  }

  dibujar(
    gl: WebGL2RenderingContext,
    ff: FixedFunction,
    matrizVista: ReadonlyMat4,
    textura = this.textura
  ): void {
    const vistaSkybox = mat4.clone(matrizVista);

    // Quitamos la traslacion de la camara
    vistaSkybox[12] = 0;
    vistaSkybox[13] = 0;
    vistaSkybox[14] = 0;

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);

    ff.disable(LIGHTING);
    ff.setColor([1, 1, 1, 1]);
    ff.setViewMatrix(vistaSkybox);
    ff.setModelMatrix(this.matrizModelo);

    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    ff.enable(TEXTURE_2D);

    gl.bindVertexArray(this.vao);
    ff.drawElements(gl.TRIANGLES, this.numIndices, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);

    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);

    ff.enable(LIGHTING);
    ff.disable(TEXTURE_2D);
    ff.setViewMatrix(matrizVista);
  }
}