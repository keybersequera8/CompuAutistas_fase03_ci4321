// src/particulasTipos.ts: tipos de datos de partículas y configuración de emisores para el sistema de partículas 3D.

import type { ReadonlyVec3, vec3 } from 'gl-matrix';
import type { RGBA } from './vendor/ff/ff';

// Color RGBA mutable [r, g, b, a] en [0, 1], compatible con RGBA de ff.ts.
export type ColorParticula = [number, number, number, number];

// Orientación del plano de cada partícula respecto a la cámara en pantalla.
export type ModoBillboard = 'esferico' | 'cilindrico_y';

// Modo de combinación de colores al renderizar partículas transparentes o luminosas.
export type ModoMezcla = 'alfa' | 'aditivo';

// Intervalo numérico mínimo y máximo para generar valores aleatorios escalares.
export interface RangoNumerico {
  // Límite inferior del rango aleatorio.
  min: number;
  // Límite superior del rango aleatorio.
  max: number;
}

// Intervalo tridimensional mínimo y máximo para generar vectores aleatorios por componente.
export interface RangoVector3 {
  // Vector con los valores mínimos en los ejes X, Y y Z.
  min: ReadonlyVec3;
  // Vector con los valores máximos en los ejes X, Y y Z.
  max: ReadonlyVec3;
}

// Estado individual de una partícula con cinemática, apariencia y ciclo de vida.
export interface Particula {
  // Indica si la partícula está viva para actualizarse y dibujarse.
  activa: boolean;
  // Posición actual en el espacio del mundo en metros.
  posicion: vec3;
  // Velocidad lineal actual en metros por segundo.
  velocidad: vec3;
  // Color y opacidad RGBA actuales en el rango [0, 1].
  color: ColorParticula;
  // Tamaño visual actual de la partícula en metros.
  tamaño: number;
  // Tiempo transcurrido desde la emisión de la partícula en segundos.
  edad: number;
  // Tiempo total de vida asignado al nacer en segundos.
  duracionTotal: number;
}

// Conjunto de parámetros que define el comportamiento y apariencia de un emisor.
export interface ConfiguracionEmisor {
  // Posición de origen del emisor en el mundo en metros.
  posicion: ReadonlyVec3;
  // Estrategia de orientación frente a la cámara para las partículas.
  modoBillboard: ModoBillboard;
  // Proporción alto sobre ancho del sprite; por defecto es 1 para partículas cuadradas.
  relacionAspecto?: number;
  // Tipo de mezcla de transparencia usada al dibujar las partículas.
  modoMezcla: ModoMezcla;
  // Textura WebGL opcional aplicada al quad; null usa la textura circular suave por defecto.
  textura: WebGLTexture | null;
  // Cantidad máxima de partículas activas simultáneamente en el emisor.
  maxParticulas: number;
  // Cantidad de partículas emitidas por segundo; cero permite solo ráfagas.
  tasaEmision: number;
  // Tiempo activo del emisor en segundos; null mantiene emisión continua.
  duracionEmisor: number | null;
  // Indica si el emisor genera partículas nuevas de forma automática.
  activo: boolean;
  // Aceleración vertical en m/s² sobre Y, compatible con GRAVEDAD (-9.8).
  gravedad: number;
  // Rango aleatorio mínimo y máximo de velocidad inicial en m/s.
  rangoVelocidad: RangoVector3;
  // Rango aleatorio mínimo y máximo del tamaño inicial en metros.
  rangoTamaño: RangoNumerico;
  // Rango aleatorio mínimo y máximo de vida en segundos.
  rangoTiempoVida: RangoNumerico;
  // Desplazamiento aleatorio opcional desde la posición base en metros.
  rangoDispersion?: RangoVector3;
  // Color RGBA de nacimiento en [0, 1], compatible con ff.ts.
  colorInicial: RGBA;
  // Color RGBA al final de la vida, compatible con ff.ts.
  colorFinal: RGBA;
}
