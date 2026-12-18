// src/estelaProyectil.ts: estela de humo del proyectil, usada junto a SistemaParticulas durante el vuelo.

import type { ReadonlyVec3 } from 'gl-matrix';
import { EmisorParticulas } from './emisorParticulas';
import type { ConfiguracionEmisor } from './particulasTipos';
import type { SistemaParticulas } from './sistemaParticulas';

// Posición inicial por defecto del emisor antes del primer disparo.
const ORIGEN_INICIAL: ReadonlyVec3 = [0, 0, 0];

// La clase EstelaProyectil encapsula un emisor de humo para activar, mover y desactivar el rastro.
export class EstelaProyectil {
  private readonly emisor: EmisorParticulas;

  // Crea el emisor de humo pre-reservado y lo registra en SistemaParticulas.
  constructor(sistemaParticulas: SistemaParticulas) {
    // Configura humo suave con gravedad casi nula para trazar la parábola.
    const configuracion: ConfiguracionEmisor = {
      posicion: ORIGEN_INICIAL,
      modoBillboard: 'esferico',
      modoMezcla: 'alfa',
      textura: sistemaParticulas.obtenerTexturaBase(),
      maxParticulas: 140,
      tasaEmision: 80,
      duracionEmisor: null,
      activo: false,
      gravedad: 0.1,
      rangoVelocidad: {
        min: [-0.15, -0.15, -0.15],
        max: [0.15, 0.15, 0.15],
      },
      rangoTamaño: { min: 0.25, max: 0.4 },
      rangoTiempoVida: { min: 0.7, max: 1.1 },
      rangoDispersion: {
        min: [-0.04, -0.04, -0.04],
        max: [0.04, 0.04, 0.04],
      },
      colorInicial: [0.92, 0.92, 0.92, 0.55],
      colorFinal: [0.75, 0.75, 0.75, 0.0],
    };

    this.emisor = new EmisorParticulas(configuracion);

    // Registra el emisor en el sistema para delegar actualización y dibujo.
    sistemaParticulas.agregarEmisor(this.emisor);
  }

  // Coloca el emisor en posicionInicial y enciende la emisión continua de humo.
  public activar(posicionInicial: ReadonlyVec3): void {
    this.emisor.establecerPosicion(posicionInicial);
    this.emisor.encender();
  }

  // Mueve el emisor a la posicion actual del proyectil sin alterar partículas previas.
  public actualizarPosicion(posicion: ReadonlyVec3): void {
    this.emisor.establecerPosicion(posicion);
  }

  // Apaga la emisión de nuevas partículas para desvanecer la estela progresivamente.
  public desactivar(): void {
    this.emisor.apagar();
  }
}
