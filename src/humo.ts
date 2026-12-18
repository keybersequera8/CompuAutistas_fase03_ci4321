import { mat4, vec3, type ReadonlyMat4, type ReadonlyVec3 } from 'gl-matrix';
import { CLEAR_COLOR, ESCALA_SUELO, POSICION_SUELO } from './constants';
import { ATTRIB, LIGHTING, TEXTURE_2D, TEXTURE_UNIT, type FixedFunction } from './vendor/ff/ff';
import { cargarTexturaDesdeURL } from './texturas';

const COLUMNAS = 6;
const FILAS = Math.round(ESCALA_SUELO[2] / 4);
const CANTIDAD = COLUMNAS * FILAS;
const OPACIDAD_HUMO = 0.32;

const minX = POSICION_SUELO[0] - ESCALA_SUELO[0] / 2;
const maxX = POSICION_SUELO[0] + ESCALA_SUELO[0] / 2;
const minZ = POSICION_SUELO[2] - ESCALA_SUELO[2] / 2;
const maxZ = POSICION_SUELO[2] + ESCALA_SUELO[2] / 2;

type Particula = {
  zona: number;
  posicion: vec3;
  velocidad: vec3;
  edad: number;
  vida: number;
  tamaño: number;
  alfa: number;
  profundidad: number;
  matriz: mat4;
};

function aleatorio(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function limitar(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function crearTexturaHumo(gl: WebGL2RenderingContext) {
  const lado = 128;
  const pixeles = new Uint8Array(lado * lado * 4);

  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const u = 2 * x / (lado - 1) - 1;
      const v = 2 * y / (lado - 1) - 1;
      const borde = Math.max(0, 1 - u * u - v * v);
      const forma = 0.7 + 0.14 * Math.sin(7 * u + 4 * v + Math.sin(5 * v))
        // Le damos una forma irregular al humo
        + 0.1 * Math.cos(9 * v - 5 * u)
        + 0.06 * Math.sin(17 * u + 13 * v);

      const alfa = Math.round(255 * Math.pow(borde, 1.4) * forma);
      pixeles.set([255, 255, 255, alfa], (y * lado + x) * 4);
    }
  }

  return cargarTexturaDesdeURL(gl, null, {
    ancho: lado, alto: lado, pixeles
  }, 'linear');
}

export class Humo {
  private vao: WebGLVertexArrayObject;
  private textura: WebGLTexture;
  private particulas: Particula[] = [];

  constructor(gl: WebGL2RenderingContext, private origen: ReadonlyVec3) {
    const vertices = new Float32Array([
      -0.5, -0.5, 0, 0, 0,
       0.5, -0.5, 0, 1, 0,
       0.5,  0.5, 0, 1, 1,
      -0.5,  0.5, 0, 0, 1
    ]);

    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);

    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    gl.enableVertexAttribArray(ATTRIB.POSITION);
    gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 20, 0);

    gl.enableVertexAttribArray(ATTRIB.UV);
    gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 20, 12);

    gl.bindVertexArray(null);
    this.textura = crearTexturaHumo(gl);
  }

  private crearParticula(zona: number, inicial = false): Particula {
    let posicion: vec3;
    let velocidad: vec3;
    let vida: number;
    let tamaño: number;

    if (zona < CANTIDAD) {
      // Repartimos el humo por el piso
      const ancho = ESCALA_SUELO[0] / COLUMNAS;
      const largo = ESCALA_SUELO[2] / FILAS;

      posicion = vec3.fromValues(
        minX + ancho * (zona % COLUMNAS + aleatorio(0.2, 0.8)),
        aleatorio(0.95, 1.35),
        minZ + largo * (Math.floor(zona / COLUMNAS) + aleatorio(0.2, 0.8))
      );

      velocidad = vec3.fromValues(aleatorio(-0.17, 0.17), 0.025, aleatorio(-0.2, 0.2));
      vida = aleatorio(9, 16);
      tamaño = aleatorio(8, 10);
    } else {
      // Humo de la bombona
      const angulo = aleatorio(0, 2 * Math.PI);

      posicion = vec3.fromValues(this.origen[0], this.origen[1] + 2.32, this.origen[2]);
      velocidad = vec3.fromValues(0.55 * Math.cos(angulo), -0.17, 0.55 * Math.sin(angulo));

      vida = aleatorio(5, 8);
      tamaño = aleatorio(0.5, 1);
    }

    const edad = inicial ? aleatorio(0, vida) : 0;
    vec3.scaleAndAdd(posicion, posicion, velocidad, edad);

    return {
      zona, posicion, velocidad, edad, vida, tamaño,
      alfa: 0, profundidad: 0, matriz: mat4.create()
    };
  }

  actualizar(dt: number, cenital: boolean, vista: ReadonlyMat4): void {
    if (!cenital) {
      this.particulas.length = 0;
      return;
    }

    if (this.particulas.length === 0) {
      // Creamos las particulas cuando pasamos a la vista cenital
      for (let i = 0; i < CANTIDAD + 12; i++) {
        this.particulas.push(this.crearParticula(i, true));
      }
    }

    for (let i = 0; i < this.particulas.length; i++) {
      let p = this.particulas[i];
      p.edad += dt;

      if (p.edad >= p.vida) {
        // Renovamos las particulas cuando acaba su tiempo de vida
        p = this.crearParticula(p.zona);
        this.particulas[i] = p;
      }

      vec3.scaleAndAdd(p.posicion, p.posicion, p.velocidad, dt);

      if (p.posicion[0] < minX || p.posicion[0] > maxX) {
        p.velocidad[0] *= -1;
      }

      if (p.posicion[2] < minZ || p.posicion[2] > maxZ) {
        p.velocidad[2] *= -1;
      }

      p.posicion[0] = limitar(p.posicion[0], minX, maxX);
      p.posicion[2] = limitar(p.posicion[2], minZ, maxZ);

      const t = p.edad / p.vida;
      const ancho = p.tamaño + (p.zona < CANTIDAD ? 1.5 : 3) * t;
      const y = p.posicion[1];
      const alto = Math.min(ancho, 2 * (y - 0.05) / Math.max(0.001, Math.abs(vista[5])));

      // Dejamos los billboards dentro del piso
      const margenX = (ancho * Math.abs(vista[0]) + alto * Math.abs(vista[1])) / 2;
      const margenZ = (ancho * Math.abs(vista[8]) + alto * Math.abs(vista[9])) / 2;

      const x = limitar(p.posicion[0], minX + margenX, maxX - margenX);
      const z = limitar(p.posicion[2], minZ + margenZ, maxZ - margenZ);

      mat4.set(p.matriz,
        vista[0] * ancho, vista[4] * ancho, vista[8] * ancho, 0,
        vista[1] * alto, vista[5] * alto, vista[9] * alto, 0,
        vista[2], vista[6], vista[10], 0,
        x, y, z, 1
      );

      const desvanecer = Math.min(1, t / 0.2, (1 - t) / 0.25);
      p.alfa = OPACIDAD_HUMO * desvanecer * (0.35 + 0.65 * Math.abs(vista[6]));

      p.profundidad = vista[2] * x + vista[6] * y + vista[10] * z + vista[14];
    }
    // Ordenamos las particulas de atras hacia adelante
    this.particulas.sort((a, b) => a.profundidad - b.profundidad);
  }

  renderizar(gl: WebGL2RenderingContext, ff: FixedFunction): void {
    if (this.particulas.length === 0) return;
    
    const luz = ff.isEnabled(LIGHTING);
    ff.disable(LIGHTING);
    // Activamos la transparencia del humo
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.textura);
    ff.enable(TEXTURE_2D);
    gl.bindVertexArray(this.vao);

    for (const p of this.particulas) {
      ff.setModelMatrix(p.matriz);
      ff.setColor([CLEAR_COLOR[0], CLEAR_COLOR[1], CLEAR_COLOR[2], p.alfa]);
      ff.drawArrays(gl.TRIANGLE_FAN, 0, 4);
    }

    gl.bindVertexArray(null);
    ff.disable(TEXTURE_2D);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    if (luz) ff.enable(LIGHTING);
  }
}