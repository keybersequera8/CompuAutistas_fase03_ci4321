import { mat4, vec3, type ReadonlyMat4 } from 'gl-matrix';
import { CLEAR_COLOR, ESCALA_SUELO, POSICION_SUELO } from './constants';
import { NodoEscena } from './grafoEscena';
import { ATTRIB, LIGHTING, TEXTURE_2D, TEXTURE_UNIT, type FixedFunction } from './vendor/ff/ff';
import { cargarTexturaDesdeURL } from './texturas';

const GOTAS_POR_ASPERSOR = 80;
const piso = POSICION_SUELO[1] + ESCALA_SUELO[1] / 2 + 0.30;
const minX = POSICION_SUELO[0] - ESCALA_SUELO[0] / 2 + 0.30;
const maxX = POSICION_SUELO[0] + ESCALA_SUELO[0] / 2 - 0.30;
const minZ = POSICION_SUELO[2] - ESCALA_SUELO[2] / 2 + 0.30;
const maxZ = POSICION_SUELO[2] + ESCALA_SUELO[2] / 2 - 0.30;

const esquinas = [
  [-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1],
  [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]
];

type Gota = {
  origen: vec3;
  posicion: vec3;
  velocidad: vec3;
};

function aleatorio(min: number, max: number) {
  return min + Math.random() * (max - min);
}

export class Lluvia {
  private gotas: Gota[] = [];
  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private vertices: Float32Array;
  private textura: WebGLTexture;
  private matriz = mat4.create();

  constructor(gl: WebGL2RenderingContext, aspersores: NodoEscena) {
    // Creamos las gotas de cada aspersor
    for (const aspersor of aspersores.hijos) {
      const m = aspersor.matrizMundo;
      const origen = vec3.fromValues(m[12], m[13] - 1.20, m[14]);

      for (let i = 0; i < GOTAS_POR_ASPERSOR; i++) {
        const gota = { origen, posicion: vec3.create(), velocidad: vec3.create() };
        this.reiniciarGota(gota);
        const t = aleatorio(0, (origen[1] - piso) / -gota.velocidad[1]);
        vec3.scaleAndAdd(gota.posicion, origen, gota.velocidad, t);
        this.gotas.push(gota);
      }
    }

    this.vertices = new Float32Array(this.gotas.length * 6 * 5);
    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.vertices, gl.DYNAMIC_DRAW);

    gl.enableVertexAttribArray(ATTRIB.POSITION);
    gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(ATTRIB.UV);
    gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 20, 12);

    gl.bindVertexArray(null);

    // Le colocamos una textura sencilla a las gotas
    this.textura = cargarTexturaDesdeURL(gl, null, {
      ancho: 1, alto: 8,
      pixeles: new Uint8Array([
        255, 255, 255, 0,
        255, 255, 255, 110,
        255, 255, 255, 220,
        255, 255, 255, 255,
        255, 255, 255, 255,
        255, 255, 255, 220,
        255, 255, 255, 110,
        255, 255, 255, 0
      ])
    }, 'linear');
  }

  private reiniciarGota(gota: Gota) {
    const [x, y, z] = gota.origen;

    // Repartimos las gotas sin salirnos del vidrio
    const destinoX = aleatorio(Math.max(minX, x - 8), Math.min(maxX, x + 8));
    const destinoZ = aleatorio(Math.max(minZ, z - 9), Math.min(maxZ, z + 9));
    const rapidez = aleatorio(6, 10);
    const tiempo = (y - piso) / rapidez;

    vec3.copy(gota.posicion, gota.origen);
    vec3.set(gota.velocidad, (destinoX - x) / tiempo, -rapidez, (destinoZ - z) / tiempo);
  }

  actualizar(dt: number, vista: ReadonlyMat4) {
    const derecha = vec3.fromValues(vista[0], vista[4], vista[8]);
    const arriba = vec3.fromValues(vista[1], vista[5], vista[9]);
    let i = 0;

    for (const gota of this.gotas) {
      vec3.scaleAndAdd(gota.posicion, gota.posicion, gota.velocidad, dt);

      // Volvemos a usar la gota cuando llega al piso
      if (gota.posicion[1] <= piso) {
        this.reiniciarGota(gota);
      }

      // Orientamos las gotas hacia la camara
      const dx = -vec3.dot(gota.velocidad, derecha);
      const dy = -vec3.dot(gota.velocidad, arriba);
      const angulo = Math.atan2(dx, dy);
      const s = Math.sin(angulo);
      const c = Math.cos(angulo);

      for (const [x, y, u, v] of esquinas) {
        const h = x * 0.035 * c + y * 0.25 * s;
        const k = -x * 0.035 * s + y * 0.25 * c;

        this.vertices[i++] = gota.posicion[0] + h * derecha[0] + k * arriba[0];
        this.vertices[i++] = gota.posicion[1] + h * derecha[1] + k * arriba[1];
        this.vertices[i++] = gota.posicion[2] + h * derecha[2] + k * arriba[2];
        this.vertices[i++] = u;
        this.vertices[i++] = v;
      }
    }
  }

  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction) {
    const luz = ff.isEnabled(LIGHTING);
    ff.disable(LIGHTING);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.textura);
    ff.enable(TEXTURE_2D);

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vertices);

    ff.setModelMatrix(this.matriz);
    ff.setColor([CLEAR_COLOR[0], CLEAR_COLOR[1], CLEAR_COLOR[2], 0.85]);
    ff.drawArrays(gl.TRIANGLES, 0, this.gotas.length * 6);

    gl.bindVertexArray(null);
    ff.disable(TEXTURE_2D);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    if (luz) ff.enable(LIGHTING);
  }
}