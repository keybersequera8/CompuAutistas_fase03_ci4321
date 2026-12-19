// src/camara.ts: gestiona los modos de cámara y calcula la matriz de vista en WebGL2

import { mat4, vec3, type ReadonlyVec3 } from 'gl-matrix';
import {
  ALTURA_CAMARA_CENITAL,
  DISTANCIA_MIRA_PRIMERA_PERSONA,
  OFFSET_MIRA_TERCERA_PERSONA,
  OFFSET_OJO_TERCERA_PERSONA,
  VECTOR_UP_CAMARA_CENITAL,
} from './constants';
import type { Tanque } from './tanque';

// Vector vertical estándar del mundo usado por las vistas de cámara
const VECTOR_UP_MUNDO: readonly [number, number, number] = [0, 1, 0];

// TipoCamara enumera los modos de visualización disponibles para el jugador
export enum TipoCamara {
  TerceraPersona,
  Cenital,
  PrimeraPersona,
}

// EstadoCamaraHUD agrupa los datos de cámara requeridos por la futura interfaz WebGL
export interface EstadoCamaraHUD {
  tipo: TipoCamara;
  nombre: string;
  mostrarMira: boolean;
}

// ControladorCamara administra la cámara activa y calcula su matriz de vista desde el tanque
export class ControladorCamara {
  private tipoActual: TipoCamara;
  private matrizVista: mat4;
  private ojoMundo: vec3;
  private miraMundo: vec3;
  private direccionMundo: vec3;
  private arribaMundo: vec3;
  private girando = false;
  private anguloGiro = 0;

  // Inicializa el controlador en tercera persona con una matriz de vista identidad
  constructor() {
    this.tipoActual = TipoCamara.TerceraPersona;
    this.matrizVista = mat4.create();
    this.ojoMundo = vec3.create();
    this.miraMundo = vec3.create();
    this.direccionMundo = vec3.create();
    this.arribaMundo = vec3.create();
  }

  // Cambia cíclicamente la cámara activa entre tercera persona, cenital y primera persona
  siguienteCamara(): void {
    if (this.tipoActual === TipoCamara.TerceraPersona) {
      this.tipoActual = TipoCamara.Cenital;
    } else if (this.tipoActual === TipoCamara.Cenital) {
      this.tipoActual = TipoCamara.PrimeraPersona;
    } else {
      this.tipoActual = TipoCamara.TerceraPersona;
    }
  }

  // Restablece la cámara activa al modo inicial de tercera persona
  reiniciar(): void {
    this.tipoActual = TipoCamara.TerceraPersona;
  }

  // Devuelve el estado tipado de la cámara activa para mostrar en la interfaz
  obtenerEstadoHUD(): EstadoCamaraHUD {
    switch (this.tipoActual) {
      case TipoCamara.TerceraPersona:
        return {
          tipo: TipoCamara.TerceraPersona,
          nombre: 'Tercera Persona',
          mostrarMira: false,
        };
      case TipoCamara.Cenital:
        return {
          tipo: TipoCamara.Cenital,
          nombre: 'Vista Cenital',
          mostrarMira: false,
        };
      case TipoCamara.PrimeraPersona:
        return {
          tipo: TipoCamara.PrimeraPersona,
          nombre: 'Primera Persona',
          mostrarMira: true,
        };
    }
  }

  // Devuelve la matriz de vista actual lista para enviar al renderizador
  obtenerMatrizVista(): mat4 {
    return this.matrizVista;
  }
  obtenerPosicionOjo(): ReadonlyVec3 {
    return this.ojoMundo;
  }

  // Activamos o salimos de la rotacion con el teclado
  manejarGiro(codigo: string, repetida: boolean): boolean {
    if (codigo === 'KeyG') {
      if (!repetida && this.tipoActual !== TipoCamara.PrimeraPersona) {
        this.girando = !this.girando;
        this.anguloGiro = 0;
      }
      return true;
    }

    if (this.girando) {
      this.girando = false;
      return true;
    }
    return false;
  }

  // Actualiza la matriz de vista según la cámara activa y el estado del tanque
  actualizar(tanque: Tanque, dt = 0): void {
    if (this.girando) {
      this.anguloGiro = (this.anguloGiro + 0.35 * dt) % (2 * Math.PI);
      const matrizBase = tanque.nodoBase.matrizMundo;
      const radio = OFFSET_OJO_TERCERA_PERSONA[2];

      vec3.set(this.ojoMundo,
        radio * Math.sin(this.anguloGiro),
        OFFSET_OJO_TERCERA_PERSONA[1],
        radio * Math.cos(this.anguloGiro)
      );
      vec3.transformMat4(this.ojoMundo, this.ojoMundo, matrizBase);
      vec3.transformMat4(this.miraMundo, [0, OFFSET_MIRA_TERCERA_PERSONA[1], 0], matrizBase);
      mat4.lookAt(this.matrizVista, this.ojoMundo, this.miraMundo, VECTOR_UP_MUNDO);
      return;
    }
    switch (this.tipoActual) {
      case TipoCamara.TerceraPersona:
        this.actualizarTerceraPersona(tanque);
        break;
      case TipoCamara.Cenital:
        this.actualizarCenital(tanque);
        break;
      case TipoCamara.PrimeraPersona:
        this.actualizarPrimeraPersona(tanque);
        break;
    }
  }

  // Calcula la matriz de vista en tercera persona usando nodoBase en espacio de mundo
  private actualizarTerceraPersona(tanque: Tanque): void {
    const matrizBase = tanque.nodoBase.matrizMundo;
    vec3.transformMat4(this.ojoMundo, OFFSET_OJO_TERCERA_PERSONA, matrizBase);
    vec3.transformMat4(this.miraMundo, OFFSET_MIRA_TERCERA_PERSONA, matrizBase);
    mat4.lookAt(this.matrizVista, this.ojoMundo, this.miraMundo, VECTOR_UP_MUNDO);
  }

  // Calcula la matriz de vista cenital desde nodoBase usando norte fijo
  private actualizarCenital(tanque: Tanque): void {
    const matrizBase = tanque.nodoBase.matrizMundo;
    const x = matrizBase[12];
    const y = matrizBase[13];
    const z = matrizBase[14];

    vec3.set(this.ojoMundo, x, ALTURA_CAMARA_CENITAL, z + 14);
    vec3.set(this.miraMundo, x, y, z);
    // Usa vector up fijo para evitar colinealidad y NaN al mirar hacia abajo
    mat4.lookAt(this.matrizVista, this.ojoMundo, this.miraMundo, VECTOR_UP_CAMARA_CENITAL);
  }

  // Calcula la matriz de vista en primera persona desde la punta del cañón
  private actualizarPrimeraPersona(tanque: Tanque): void {
    const matrizPunta = tanque.nodoPuntaCañon.matrizMundo;

    vec3.set(this.ojoMundo, matrizPunta[12], matrizPunta[13], matrizPunta[14]);
    vec3.set(this.direccionMundo, -matrizPunta[8], -matrizPunta[9], -matrizPunta[10]);
    vec3.normalize(this.direccionMundo, this.direccionMundo);

    vec3.scaleAndAdd(
      this.miraMundo,
      this.ojoMundo,
      this.direccionMundo,
      DISTANCIA_MIRA_PRIMERA_PERSONA,
    );

    // Usa el eje +Y heredado para evitar colinealidad incluso al apuntar a 90°
    vec3.set(this.arribaMundo, matrizPunta[4], matrizPunta[5], matrizPunta[6]);
    vec3.normalize(this.arribaMundo, this.arribaMundo);

    mat4.lookAt(this.matrizVista, this.ojoMundo, this.miraMundo, this.arribaMundo);
  }
}
