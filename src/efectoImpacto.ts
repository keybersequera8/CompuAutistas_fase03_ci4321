// src/efectoImpacto.ts: coordina chispas balísticas y destello al impactar objetivos.
// Usado por main.ts junto a SistemaParticulas para detonar explosiones de impacto.

import type { ReadonlyVec3 } from 'gl-matrix';
import { GRAVEDAD } from './constants';
import { EmisorParticulas, type OpcionesRafaga } from './emisorParticulas';
import type { ConfiguracionEmisor } from './particulasTipos';
import type { SistemaParticulas } from './sistemaParticulas';
import { generarTexturaChispa } from './texturas';

// Cantidad de partículas de chispa emitidas en cada impacto.
const CANTIDAD_CHISPAS = 32;

// Cantidad de partículas de destello emitidas en cada impacto.
const CANTIDAD_DESTELLO = 12;

// Origen inicial de los emisores antes de la primera detonación.
const ORIGEN_INICIAL: ReadonlyVec3 = [0, 0, 0];

// La clase EfectoImpacto coordina los emisores de chispas y destello mediante SistemaParticulas.
export class EfectoImpacto {
  private readonly emisorChispas: EmisorParticulas;
  private readonly emisorDestello: EmisorParticulas;
  private readonly opcionesChispas: OpcionesRafaga;
  private readonly opcionesDestello: OpcionesRafaga;

  // Crea los emisores de chispas y destello y los registra en el sistema de partículas.
  constructor(gl: WebGL2RenderingContext, sistemaParticulas: SistemaParticulas) {
    const texturaChispa = generarTexturaChispa(gl);
    const texturaSuave = sistemaParticulas.obtenerTexturaBase();

    // Emisor de chispas balísticas aditivas orientadas según la normal del impacto.
    const configChispas: ConfiguracionEmisor = {
      posicion: ORIGEN_INICIAL,
      modoBillboard: 'esferico',
      modoMezcla: 'aditivo',
      textura: texturaChispa,
      maxParticulas: 140,
      tasaEmision: 0,
      duracionEmisor: null,
      activo: false,
      gravedad: GRAVEDAD,
      rangoVelocidad: {
        min: [-3.5, 3.0, -3.5],
        max: [3.5, 8.5, 3.5],
      },
      rangoTamaño: { min: 0.2, max: 0.42 },
      rangoTiempoVida: { min: 0.35, max: 0.75 },
      rangoDispersion: {
        min: [-0.08, -0.08, -0.08],
        max: [0.08, 0.08, 0.08],
      },
      colorInicial: [1.0, 0.96, 0.72, 1.0],
      colorFinal: [1.0, 0.3, 0.05, 0.0],
    };

    // Emisor de destello con mezcla alfa y expansión esférica visible en toda cámara.
    const configDestello: ConfiguracionEmisor = {
      posicion: ORIGEN_INICIAL,
      modoBillboard: 'esferico',
      modoMezcla: 'alfa',
      textura: texturaSuave,
      maxParticulas: 48,
      tasaEmision: 0,
      duracionEmisor: null,
      activo: false,
      gravedad: -1.2,
      rangoVelocidad: {
        min: [-2.4, -2.4, -2.4],
        max: [2.4, 2.4, 2.4],
      },
      rangoTamaño: { min: 0.45, max: 0.85 },
      rangoTiempoVida: { min: 0.18, max: 0.36 },
      rangoDispersion: {
        min: [-0.12, -0.12, -0.12],
        max: [0.12, 0.12, 0.12],
      },
      colorInicial: [1.0, 0.72, 0.15, 0.95],
      colorFinal: [0.95, 0.28, 0.05, 0.0],
    };

    this.emisorChispas = new EmisorParticulas(configChispas);
    this.emisorDestello = new EmisorParticulas(configDestello);
    this.opcionesChispas = {};
    this.opcionesDestello = {};

    // Registra ambos emisores en el sistema para delegar actualización y renderizado.
    sistemaParticulas.agregarEmisor(this.emisorChispas);
    sistemaParticulas.agregarEmisor(this.emisorDestello);
  }

  // Dispara las ráfagas de chispas y destello en la posición dada, orientando chispas con la normal.
  public detonar(posicion: ReadonlyVec3, normal?: ReadonlyVec3): void {
    this.opcionesChispas.posicion = posicion;
    this.opcionesChispas.direccion = normal;
    this.emisorChispas.emitirRafaga(CANTIDAD_CHISPAS, this.opcionesChispas);

    this.opcionesDestello.posicion = posicion;
    this.emisorDestello.emitirRafaga(CANTIDAD_DESTELLO, this.opcionesDestello);
  }
}
