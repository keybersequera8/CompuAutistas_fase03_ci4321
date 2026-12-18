// src/sistemaParticulas.ts: coordinador y renderizador de emisores de partículas en WebGL2 usando FixedFunction.

import { mat4, type ReadonlyMat4, type ReadonlyVec3 } from 'gl-matrix';
import {
  crearGeometriaQuadParticula,
  crearMatrizBillboardCilindrico,
  crearMatrizBillboardEsferico,
} from './billboards';
import type { EmisorParticulas } from './emisorParticulas';
import type { GeometriaNodo } from './grafoEscena';
import type { ModoBillboard, ModoMezcla, Particula } from './particulasTipos';
import { generarTexturaParticulaSuave } from './texturas';
import {
  LIGHTING,
  TEXTURE_2D,
  TEXTURE_UNIT,
  type FixedFunction,
  type RGBA,
} from './vendor/ff/ff';

// Color blanco opaco usado al restaurar el estado de FixedFunction.
const COLOR_BLANCO_NEUTRO: RGBA = [1, 1, 1, 1];

// Registro temporal de una partícula activa con distancia y estado visual para ordenamiento back-to-front.
interface ParticulaOrdenable {
  particula: Particula;
  distanciaCuadrada: number;
  modoBillboard: ModoBillboard;
  relacionAspecto: number;
  modoMezcla: ModoMezcla;
  textura: WebGLTexture;
}

// SistemaParticulas administra emisores, recursos compartidos y el renderizado ordenado de partículas con FixedFunction.
export class SistemaParticulas {
  private readonly geometriaQuad: GeometriaNodo;
  private readonly texturaBase: WebGLTexture;
  private readonly emisores: EmisorParticulas[];
  private readonly matrizModeloTemp: mat4;

  // Crea una vez el quad compartido, la textura base y la matriz reutilizable.
  constructor(gl: WebGL2RenderingContext) {
    this.geometriaQuad = crearGeometriaQuadParticula(gl);
    this.texturaBase = generarTexturaParticulaSuave(gl);
    this.emisores = [];
    this.matrizModeloTemp = mat4.create();
  }

  // Devuelve la textura circular suave generada por defecto para los emisores.
  public obtenerTexturaBase(): WebGLTexture {
    return this.texturaBase;
  }

  // Registra un emisor en el sistema evitando duplicados en la lista.
  public agregarEmisor(emisor: EmisorParticulas): void {
    if (!this.emisores.includes(emisor)) {
      this.emisores.push(emisor);
    }
  }

  // Quita el emisor indicado del sistema si se encuentra registrado.
  public eliminarEmisor(emisor: EmisorParticulas): void {
    const indice = this.emisores.indexOf(emisor);
    if (indice !== -1) {
      this.emisores.splice(indice, 1);
    }
  }

  // Actualiza la simulación de todos los emisores registrados usando el delta en segundos.
  public actualizar(dt: number): void {
    for (let i = 0; i < this.emisores.length; i++) {
      this.emisores[i].actualizar(dt);
    }
  }

  // Reinicia al instante las partículas y contadores de todos los emisores registrados.
  public reiniciarTodos(): void {
    for (let i = 0; i < this.emisores.length; i++) {
      this.emisores[i].reiniciar();
    }
  }

  // Ordena y dibuja las partículas activas de atrás hacia adelante y restaura el estado.
  public renderizar(
    gl: WebGL2RenderingContext,
    ff: FixedFunction,
    matrizVista: ReadonlyMat4,
    posicionCamara: ReadonlyVec3,
  ): void {
    // Guarda el estado previo de iluminación para restaurarlo exactamente al terminar.
    const iluminacionPrevia = ff.isEnabled(LIGHTING);
    const listaOrdenada = this.recolectarParticulasActivas(posicionCamara);

    if (listaOrdenada.length === 0) {
      this.restaurarEstado(gl, ff, iluminacionPrevia);
      return;
    }

    // Ordena de mayor a menor distancia a la cámara (algoritmo del pintor).
    listaOrdenada.sort((a, b) => b.distanciaCuadrada - a.distanciaCuadrada);

    gl.depthMask(false);
    gl.enable(gl.BLEND);
    ff.disable(LIGHTING);
    ff.enable(TEXTURE_2D);

    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindVertexArray(this.geometriaQuad.vao);

    let texturaActual: WebGLTexture | null = null;
    let mezclaActual: ModoMezcla | null = null;

    for (let i = 0; i < listaOrdenada.length; i++) {
      const elemento = listaOrdenada[i];
      const particula = elemento.particula;

      if (elemento.modoMezcla !== mezclaActual) {
        this.aplicarModoMezcla(gl, elemento.modoMezcla);
        mezclaActual = elemento.modoMezcla;
      }

      if (elemento.textura !== texturaActual) {
        gl.bindTexture(gl.TEXTURE_2D, elemento.textura);
        texturaActual = elemento.textura;
      }

      // Escala el quad respetando la proporción del emisor y reutiliza la matriz modelo.
      const ancho = particula.tamaño;
      const alto = ancho * elemento.relacionAspecto;

      if (elemento.modoBillboard === 'esferico') {
        crearMatrizBillboardEsferico(
          particula.posicion,
          ancho,
          matrizVista,
          alto,
          this.matrizModeloTemp,
        );
      } else {
        crearMatrizBillboardCilindrico(
          particula.posicion,
          ancho,
          posicionCamara,
          alto,
          this.matrizModeloTemp,
        );
      }

      ff.setModelMatrix(this.matrizModeloTemp);
      ff.setColor(particula.color);
      ff.drawElements(gl.TRIANGLES, this.geometriaQuad.numIndices, gl.UNSIGNED_SHORT, 0);
    }

    this.restaurarEstado(gl, ff, iluminacionPrevia);
  }

  // Recolecta las partículas visibles con su distancia al cuadrado respecto a la cámara.
  private recolectarParticulasActivas(posicionCamara: ReadonlyVec3): ParticulaOrdenable[] {
    const lista: ParticulaOrdenable[] = [];
    const camX = posicionCamara[0];
    const camY = posicionCamara[1];
    const camZ = posicionCamara[2];

    for (let e = 0; e < this.emisores.length; e++) {
      const emisor = this.emisores[e];
      const configuracion = emisor.configuracion;
      const modoBillboard = emisor.obtenerModoBillboard();
      const relacionAspecto = configuracion.relacionAspecto ?? 1;
      const textura = configuracion.textura ?? this.texturaBase;
      const particulas = emisor.obtenerParticulas();

      for (let i = 0; i < particulas.length; i++) {
        const particula = particulas[i];
        if (!particula.activa || particula.tamaño <= 0 || particula.color[3] <= 0) {
          continue;
        }

        const dx = camX - particula.posicion[0];
        const dy = camY - particula.posicion[1];
        const dz = camZ - particula.posicion[2];

        lista.push({
          particula,
          distanciaCuadrada: dx * dx + dy * dy + dz * dz,
          modoBillboard,
          relacionAspecto,
          modoMezcla: configuracion.modoMezcla,
          textura,
        });
      }
    }

    return lista;
  }

  // Configura la función de mezcla WebGL para transparencia alfa o brillo aditivo.
  private aplicarModoMezcla(gl: WebGL2RenderingContext, modoMezcla: ModoMezcla): void {
    if (modoMezcla === 'aditivo') {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    } else {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  // Restaura los estados de WebGL, FixedFunction e iluminación previa tras dibujar partículas.
  private restaurarEstado(
    gl: WebGL2RenderingContext,
    ff: FixedFunction,
    iluminacionPrevia: boolean,
  ): void {
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
    ff.setColor(COLOR_BLANCO_NEUTRO);
    ff.disable(TEXTURE_2D);
    if (iluminacionPrevia) {
      ff.enable(LIGHTING);
    } else {
      ff.disable(LIGHTING);
    }
  }
}
