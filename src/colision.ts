// src/colision.ts: detecta colisiones entre esferas, el suelo y cajas AABB de obstáculos.
// Usado por main.ts y módulos de escena para validar impactos y desplazamientos.

import { vec3 } from "gl-matrix";

// Verifica y retorna verdadero si dos esferas superpone usando distancias al cuadrado
export function colisionanEsferas(
    pos1: vec3,
    radio1: number,
    pos2: vec3,
    radio2: number
): boolean {
    // Calcula la diferencia en cada eje restando los vectores de posición
    const dx = pos1[0] - pos2[0];
    const dy = pos1[1] - pos2[1];
    const dz = pos1[2] - pos2[2];

    // Obtiene la magnitud al cuadrado del vector resultante sin usar raíz cuadrada
    const magnitudCuadrada = dx * dx + dy * dy + dz * dz;

    // Suma ambos radios para definir la distancia límite de contacto
    const sumaRadios = radio1 + radio2;

    // Evalúa si la magnitud al cuadrado es menor a la suma al cuadrado
    return magnitudCuadrada < sumaRadios * sumaRadios;
}

// Calcula el punto de impacto y la normal unitaria sobre el objetivo, escribiendo ambos en los vectores de salida.
export function calcularContactoEsferas(
    posProyectil: vec3,
    centroObjetivo: vec3,
    radioObjetivo: number,
    puntoSalida: vec3,
    normalSalida: vec3
): void {
    // Obtiene el vector desde el centro del objetivo hacia el proyectil
    const dx = posProyectil[0] - centroObjetivo[0];
    const dy = posProyectil[1] - centroObjetivo[1];
    const dz = posProyectil[2] - centroObjetivo[2];

    // Calcula la distancia entre ambos centros para normalizar la dirección
    const distancia = Math.sqrt(dx * dx + dy * dy + dz * dz);

    // Usa el eje Y positivo como respaldo si los centros coinciden, evitando división por cero
    const umbralDistancia = 1e-6;
    if (distancia > umbralDistancia) {
        normalSalida[0] = dx / distancia;
        normalSalida[1] = dy / distancia;
        normalSalida[2] = dz / distancia;
    } else {
        normalSalida[0] = 0;
        normalSalida[1] = 1;
        normalSalida[2] = 0;
    }

    // Proyecta el punto de impacto sobre la superficie usando la normal y el radio
    puntoSalida[0] = centroObjetivo[0] + normalSalida[0] * radioObjetivo;
    puntoSalida[1] = centroObjetivo[1] + normalSalida[1] * radioObjetivo;
    puntoSalida[2] = centroObjetivo[2] + normalSalida[2] * radioObjetivo;
}

// Verifica y retorna verdadero si la coordenada vertical toca o cruza el suelo
export function colisionaConSuelo(posicion: vec3): boolean {
    // Comprueba si la altura en Y es menor o igual a cero
    return posicion[1] <= 0;
}

// Caja alineada a los ejes que representa un volumen colisionable con centro y semidimensiones
export interface CajaAABB {
    // Posición central [x, y, z] de la caja en el mundo
    centro: vec3;
    // Semidimensiones [ancho / 2, alto / 2, largo / 2] desde el centro
    mitadTamaño: vec3;
}

// Obstáculo de la escena con identificador único, caja AABB y estado de solidez
export interface ObstaculoColisionable {
    // Identificador único del obstáculo dentro de la escena
    id: string;
    // Volumen AABB usado para comprobar colisiones contra este obstáculo
    caja: CajaAABB;
    // Indica si el obstáculo bloquea físicamente el paso del tanque
    solido: boolean;
}

// Construye y retorna una CajaAABB copiando la posición como centro y dividiendo la escala entre dos
export function crearCajaDesdePosicionYEscala(posicion: vec3, escala: vec3): CajaAABB {
    // Copia las coordenadas de posición para evitar referencias compartidas
    const centro: vec3 = [posicion[0], posicion[1], posicion[2]];

    // Calcula las semidimensiones dividiendo cada componente de la escala entre dos
    const mitadTamaño: vec3 = [escala[0] / 2, escala[1] / 2, escala[2] / 2];

    return { centro, mitadTamaño };
}

// Detecta solapamiento entre dos cajas AABB y retorna si colisionan junto al MTV horizontal
export function detectarColisionAABB(a: CajaAABB, b: CajaAABB): [boolean, vec3] {
    // Calcula la distancia con signo entre los centros de ambas cajas
    const dx = a.centro[0] - b.centro[0];
    const dy = a.centro[1] - b.centro[1];
    const dz = a.centro[2] - b.centro[2];

    // Obtiene el solapamiento en cada eje restando la distancia a las semidimensiones
    const solapeX = a.mitadTamaño[0] + b.mitadTamaño[0] - Math.abs(dx);
    const solapeY = a.mitadTamaño[1] + b.mitadTamaño[1] - Math.abs(dy);
    const solapeZ = a.mitadTamaño[2] + b.mitadTamaño[2] - Math.abs(dz);

    // Descarta la colisión si existe separación o contacto exacto en algún eje
    if (solapeX <= 0 || solapeY <= 0 || solapeZ <= 0) {
        return [false, [0, 0, 0]];
    }

    // Resuelve el empuje mínimo en el eje horizontal con menor solapamiento
    let mtv: vec3;
    if (solapeX <= solapeZ) {
        // Empuja en el eje X según la posición relativa de los centros
        const empujeX = dx >= 0 ? solapeX : -solapeX;
        mtv = [empujeX, 0, 0];
    } else {
        // Empuja en el eje Z según la posición relativa de los centros
        const empujeZ = dz >= 0 ? solapeZ : -solapeZ;
        mtv = [0, 0, empujeZ];
    }

    return [true, mtv];
}
