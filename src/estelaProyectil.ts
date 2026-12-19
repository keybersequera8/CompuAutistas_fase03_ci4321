// src/estelaProyectil.ts: estela de humo y brasa del proyectil, usada junto a SistemaParticulas.

import type { ReadonlyVec3 } from 'gl-matrix';
import { EmisorParticulas } from './emisorParticulas';
import type { ConfiguracionEmisor } from './particulasTipos';
import type { SistemaParticulas } from './sistemaParticulas';

// Posición inicial por defecto de los emisores antes del primer disparo.
const ORIGEN_INICIAL: ReadonlyVec3 = [0, 0, 0];

// La clase EstelaProyectil coordina emisores de humo y brasa para activar, mover y desactivar el rastro.
export class EstelaProyectil {
  private readonly emisorHumo: EmisorParticulas;
  private readonly emisorBrasa: EmisorParticulas;

  // Crea los emisores de humo y brasa pre-reservados y los registra en SistemaParticulas.
  constructor(sistemaParticulas: SistemaParticulas) {
    const texturaBase = sistemaParticulas.obtenerTexturaBase();

    // Capa base de humo con mezcla alfa y gravedad casi nula.
    const configHumo: ConfiguracionEmisor = {
      posicion: ORIGEN_INICIAL,
      modoBillboard: 'esferico',
      modoMezcla: 'alfa',
      textura: texturaBase,
      maxParticulas: 140,
      tasaEmision: 85,
      duracionEmisor: null,
      activo: false,
      gravedad: 0.1,
      rangoVelocidad: {
        min: [-0.15, -0.15, -0.15],
        max: [0.15, 0.15, 0.15],
      },
      rangoTamaño: { min: 0.3, max: 0.44 },
      rangoTiempoVida: { min: 0.75, max: 1.15 },
      rangoDispersion: {
        min: [-0.04, -0.04, -0.04],
        max: [0.04, 0.04, 0.04],
      },
      colorInicial: [0.92, 0.92, 0.92, 0.58],
      colorFinal: [0.75, 0.75, 0.75, 0.0],
    };

    // Capa luminosa de brasa aditiva y breve pegada al proyectil.
    const configBrasa: ConfiguracionEmisor = {
      posicion: ORIGEN_INICIAL,
      modoBillboard: 'esferico',
      modoMezcla: 'aditivo',
      textura: texturaBase,
      maxParticulas: 60,
      tasaEmision: 85,
      duracionEmisor: null,
      activo: false,
      gravedad: 0,
      rangoVelocidad: {
        min: [-0.08, -0.08, -0.08],
        max: [0.08, 0.08, 0.08],
      },
      rangoTamaño: { min: 0.24, max: 0.32 },
      rangoTiempoVida: { min: 0.14, max: 0.26 },
      rangoDispersion: {
        min: [-0.03, -0.03, -0.03],
        max: [0.03, 0.03, 0.03],
      },
      colorInicial: [1.0, 0.84, 0.32, 0.85],
      colorFinal: [1.0, 0.35, 0.05, 0.0],
    };

    this.emisorHumo = new EmisorParticulas(configHumo);
    this.emisorBrasa = new EmisorParticulas(configBrasa);

    // Registra ambos emisores en el sistema para delegar actualización y dibujo.
    sistemaParticulas.agregarEmisor(this.emisorHumo);
    sistemaParticulas.agregarEmisor(this.emisorBrasa);
  }

  // Coloca ambos emisores en posicionInicial y enciende la emisión continua.
  public activar(posicionInicial: ReadonlyVec3): void {
    this.emisorHumo.establecerPosicion(posicionInicial);
    this.emisorHumo.encender();
    this.emisorBrasa.establecerPosicion(posicionInicial);
    this.emisorBrasa.encender();
  }

  // Mueve ambos emisores a la posicion actual del proyectil sin alterar partículas previas.
  public actualizarPosicion(posicion: ReadonlyVec3): void {
    this.emisorHumo.establecerPosicion(posicion);
    this.emisorBrasa.establecerPosicion(posicion);
  }

  // Apaga ambos emisores para desvanecer progresivamente la brasa y el humo.
  public desactivar(): void {
    this.emisorHumo.apagar();
    this.emisorBrasa.apagar();
  }
}
