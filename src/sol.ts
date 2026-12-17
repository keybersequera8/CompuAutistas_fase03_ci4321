import { mat3, mat4 } from 'gl-matrix';
import { ATTRIB, LIGHTING, TEXTURE_2D, type FixedFunction } from './vendor/ff/ff';
import { NodoEscena } from './grafoEscena';
import { cargarTexturaDesdeURL } from './texturas';

export class Sol {
  private nodo: NodoEscena;
  private vistaCielo = mat4.create();
  private matrizUV = mat3.create();
  private identidadUV = mat3.create();

  constructor(gl: WebGL2RenderingContext) {
    // Armamos el cuadrado del sol
    const vertices = new Float32Array([
      -0.5, -0.5, 0, 0, 0,
       0.5, -0.5, 0, 1, 0,
       0.5,  0.5, 0, 1, 1,
      -0.5,  0.5, 0, 0, 1
    ]);

    const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    gl.enableVertexAttribArray(ATTRIB.POSITION);
    gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 20, 0);

    gl.enableVertexAttribArray(ATTRIB.UV);
    gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 20, 12);

    const ebo = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);

    const fondo = {
      ancho: 1,
      alto: 1,
      pixeles: new Uint8Array([0, 0, 0, 0])
    };

    this.nodo = new NodoEscena('sol', {
      vao,
      numIndices: indices.length
    });

    this.nodo.textura = cargarTexturaDesdeURL(
      gl, '/texturas/sol.png', fondo, 'linear'
    );

    this.nodo.establecerEscala(8, 8 * 1280 / 1500, 1);
    this.actualizar(0);
  }

  actualizar(total: number): void {
    const ciclo = total % 102;
    const segundo = Math.floor(ciclo);
    const avance = ciclo - segundo;

    // Elegimos el sol que toca mostrar
    const imagen = segundo === 101 ? 2 : segundo % 2;

    const posiciones = [
      [0, 0],
      [1800, 0],
      [1010, 1270]
    ];

    const [x, y] = posiciones[imagen];

    mat3.fromTranslation(this.matrizUV, [
      x / 3300,
      1 - (y + 1280) / 2550
    ]);

    mat3.scale(this.matrizUV, this.matrizUV, [
      1500 / 3300,
      1280 / 2550
    ]);

    // Movemos el sol de lado a lado
    const movimiento = segundo % 2 === 0 ? avance : 1 - avance;

    this.nodo.establecerPosicion(10 + movimiento * 0.8, 3.2, -45);
    this.nodo.actualizarMatricesMundo();
  }

  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction, vista: mat4): void {
    // Dejamos solo la rotacion de la camara
    mat4.copy(this.vistaCielo, vista);
    this.vistaCielo[12] = 0;
    this.vistaCielo[13] = 0;
    this.vistaCielo[14] = 0;

    ff.setViewMatrix(this.vistaCielo);
    ff.setTextureMatrix(this.matrizUV);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    ff.disable(LIGHTING);
    this.nodo.renderizar(gl, ff);

    ff.setTextureMatrix(this.identidadUV);
    ff.disable(TEXTURE_2D);
    ff.enable(LIGHTING);

    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }
}