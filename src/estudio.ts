import { crearGeometria, crearPerfil } from './arbol';
import { CUBE_INDICES, CUBE_VERTICES, ESCALA_SUELO, POSICION_SUELO } from './constants';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { LIGHTING, TEXTURE_UNIT, type FixedFunction } from './vendor/ff/ff';
import { cargarTexturaDesdeURL } from './texturas';

type Punto = [number, number, number];

// Dividimos el piso para que los focos lo iluminen bien
function crearPiso(gl: WebGL2RenderingContext) {
  const vertices: number[] = [];
  const indices = Array.from(CUBE_INDICES);
  indices.splice(24, 6);

  const [ancho, grosor, largo] = ESCALA_SUELO;

  // Usamos una franja de la textura para los lados
  for (let i = 0; i < CUBE_VERTICES.length; i += 6) {
    const [x, y, z, nx, , nz] = CUBE_VERTICES.slice(i, i + 6);

    let u = x + 0.5;
    let v = 0.5 - z;
    const borde = (0.5 - y) * grosor;

    if (nx !== 0) {
      u -= nx * borde / ancho;
    } else if (nz !== 0) {
      v += nz * borde / largo;
    }

    vertices.push(...CUBE_VERTICES.slice(i, i + 6), u, v);
  }

  const columnas = ancho * 2;
  const filas = largo * 2;

  for (let j = 0; j <= filas; j++) {
    for (let i = 0; i <= columnas; i++) {
      const a = vertices.length / 8;

      vertices.push(
        i / columnas - 0.5, 0.5, j / filas - 0.5,
        0, 1, 0, i / columnas, 1 - j / filas
      );

      if (i < columnas && j < filas) {
        const b = a + columnas + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  return crearGeometria(gl, vertices, indices);
}

function crearTexturaPiso(gl: WebGL2RenderingContext, cenital: boolean) {
  const textura = cargarTexturaDesdeURL(gl, null, {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array([140, 87, 48, 255])
  }, 'linear');

  const [ancho, , largo] = ESCALA_SUELO;
  const lado = 768;
  const columnas = ancho / 12;
  const filas = largo / 12;
  const escala = lado / 12;
  const lienzo = new OffscreenCanvas(ancho * escala, largo * escala);
  const ctx = lienzo.getContext('2d')!;
  const imagen = new Image();

  function subir() {
    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lienzo);
  }

  imagen.onload = () => {
    // Le quitamos el borde blanco a las letras
    const margen = cenital ? 0 : Math.round(imagen.width * 0.03);

    for (let j = 0; j < filas; j++) {
      for (let i = 0; i < columnas; i++) {
        ctx.save();

        const sx = cenital && i % 2 !== 0 ? -1 : 1;
        const sy = cenital && j % 2 !== 0 ? -1 : 1;

        ctx.translate((i + (sx < 0 ? 1 : 0)) * lado,
          (j + (sy < 0 ? 1 : 0)) * lado);
        ctx.scale(sx, sy);

        ctx.drawImage(imagen,
          margen, margen, imagen.width - 2 * margen, imagen.height - 2 * margen,
          0, 0, lado, lado
        );

        ctx.restore();
      }
    }

    subir();

    if (!cenital) return;

    // Repartimos las manchas cerca de los objetivos y por el suelo
    function pintar(ruta: string, sitios: number[][]) {
      const sangre = new Image();

      sangre.onload = () => {
        for (const [x, z, tamaño, angulo, alfa] of sitios) {
          ctx.save();
          ctx.globalAlpha = alfa;
          ctx.translate(
            (x - POSICION_SUELO[0] + ancho / 2) * escala,
            (z - POSICION_SUELO[2] + largo / 2) * escala
          );
          ctx.rotate(angulo);

          const tam = tamaño * escala;
          ctx.drawImage(sangre, -tam / 2, -tam / 2, tam, tam);

          ctx.restore();
        }

        subir();
      };

      sangre.src = ruta;
    }

    pintar('/texturas/sangre_piso.png', [
      [-6.7, -7.4, 2.0, 0.4, 0.68],
      [1.3, -11.2, 2.8, 1.6, 0.60],
      [8.8, -15.4, 2.4, 2.1, 0.63],
      [-4.0, -20.5, 2.0, 0.8, 0.58],
      [4.1, -1.6, 1.5, 1.1, 0.55]
    ]);

    pintar('/texturas/sangre_caja.png', [
      [-8.8, -6.0, 3.0, 0.9, 0.88],
      [-1.4, -12.8, 3.5, 2.0, 0.90],
      [6.0, -13.3, 3.2, 0.2, 0.88],
      [-6.3, -19.0, 2.8, 1.7, 0.86],
      [5.7, -22.0, 3.4, 2.6, 0.82],
      [-7.5, 1.2, 2.6, 0.5, 0.78],
      [2.0, -3.8, 2.3, 1.3, 0.86],
      [8.5, -5.2, 2.4, 2.2, 0.80]
    ]);
  };

  imagen.src = cenital ? '/texturas/tierra.jpg' : '/texturas/piso_letras.jpg';

  return textura;
}

export function prepararPiso(gl: WebGL2RenderingContext, suelo: NodoEscena) {
  suelo.geometria = crearPiso(gl);
  suelo.establecerColor([1, 1, 1, 1]);

  const normal = crearTexturaPiso(gl, false);
  const real = crearTexturaPiso(gl, true);
  suelo.textura = normal;

  return function actualizarPiso(cenital: boolean) {
    suelo.textura = cenital ? real : normal;
  };
}

function sentar(original: NodoEscena, pose: number) {
  const hombre = new NodoEscena('espectador');

  // Usamos las piezas del hombre de la caja pero ya sin copiar la diana
  function parte(nombre: string, pos: Punto) {
    const p = original.hijos.find(h => h.nombre === nombre)!;
    const n = new NodoEscena(nombre, p.geometria, p.material);

    n.establecerPosicion(...pos);
    n.establecerEscala(p.escala[0], p.escala[1], p.escala[2]);

    hombre.agregarHijo(n);

    return n;
  }

  // Doblamos los brazos y las piernas 
  function tramo(nombre: string, [x, y, z]: Punto, [a, b, c]: Punto) {
    const dx = x - a, dy = y - b, dz = z - c;
    const largo = Math.hypot(dx, dy, dz);

    const n = parte(nombre, [
      (x + a) / 2,
      (y + b) / 2,
      (z + c) / 2
    ]);

    n.escala[1] = largo / 2 + 0.04;

    n.establecerRotacion(
      Math.atan2(dz, dy), 0, -Math.asin(dx / largo)
    );
  }

  parte('cadera', [0, 0.12, 0]).escala[1] = 0.12;
  parte('torso', [0, 0.48, 0]);
  parte('cabeza', [0, 1.04, 0.03]);

  for (const l of [-1, 1]) {
    const x = l * (pose === 2 ? 0.22 : 0.10);
    const z = pose === 0 ? 0.24 : 0.41;

    const rodilla: Punto = [x, 0.09, 0.40];

    tramo('pierna', [l * 0.08, 0.11, 0], rodilla);
    tramo('pierna', rodilla, [x, -0.32, z]);

    parte('pie', [x, -0.32, z + 0.05])
      .establecerEscala(0.075, 0.08, 0.13);

    // Los stickman negros tendran las manos en el regazo, sobre las rodillas o los brazos cruzados
    let codo: Punto = [l * 0.22, 0.43, 0];
    let mano: Punto = [l * 0.14, 0.24, 0.20];

    if (pose === 1) {
      codo = [l * 0.22, 0.44, 0.18];
      mano = [l * 0.11, 0.23, 0.40];
    } else if (pose === 2) {
      codo = [l * 0.24, 0.46 + l * 0.07, 0.14];
      mano = [-l * 0.15, 0.55 + l * 0.07, 0.20];
    }

    tramo('brazo', [l * 0.17, 0.75, 0], codo);
    tramo('brazo', codo, mano);
    parte('mano', mano);
  }

  return hombre;
}

export class Estudio {
  private exterior = new NodoEscena('estudio');
  private luces: NodoEscena[] = [];

  constructor(gl: WebGL2RenderingContext, cubo: GeometriaNodo, original: NodoEscena) {
    const [ancho, grosor, largo] = ESCALA_SUELO;
    const [x, y, z] = POSICION_SUELO;

    this.exterior.establecerPosicion(x, y + grosor / 2, z);

    for (const lado of [-1, 1]) {
      for (const distancia of [-10, 0, 10]) {
        const grada = new NodoEscena('grada');
        grada.establecerPosicion(lado * (ancho / 2 + 1.15), 0, distancia);
        grada.establecerRotacion(0, -lado * Math.PI / 2, 0);
        this.exterior.agregarHijo(grada);

        for (let fila = 0; fila < 3; fila++) {
          const altura = (fila + 1) * 0.68;
          const fondo = -fila * 1.3;
          const escalon = new NodoEscena('escalon', cubo);
          escalon.establecerColor([0.74, 0.76, 0.79, 1]);
          escalon.establecerPosicion(0, altura / 2, fondo - 0.45);
          escalon.establecerEscala(6.6, altura, 1.3);
          grada.agregarHijo(escalon);

          for (let i = 0; i < 3; i++) {
            const pose = (fila + i + (lado === 1 ? 1 : 0)) % 3;
            const hombre = sentar(original, pose);
            hombre.establecerPosicion((i - 1) * 2.2, altura, fondo);
            hombre.establecerEscala(1.7, 1.7, 1.7);
            grada.agregarHijo(hombre);
          }
        }
      }
    }

    // Hacemos las piezas una sola vez para los 8 focos
    const tubo = crearPerfil(gl, [
      [0, 0.08],
      [1, 0.08]
    ]);

    const pata = crearPerfil(gl, [
      [0, 0],
      [0.08, 0.06],
      [1.34, 0.06],
      [Math.SQRT2, 0]
    ]);

    const pantalla = crearPerfil(gl, [
      [-0.52, 0],
      [-0.52, 0.19],
      [-0.14, 0.19],
      [0.14, 0.56],
      [0.53, 0.79],
      [0.63, 0.79],
      [0.63, 0.70]
    ]);

    const bombillo = crearPerfil(gl, [
      [0, 0.71],
      [0.10, 0.58],
      [0.17, 0]
    ]);

    const alto = 5;

    const foco = (px: number, pz: number, destinoX: number, destinoZ: number) => {
      const soporte = new NodoEscena('foco', tubo);

      soporte.establecerColor([0.28, 0.30, 0.33, 1]);
      soporte.establecerPosicion(px, 0.8, pz);
      soporte.establecerEscala(1, alto - 0.8, 1);

      this.exterior.agregarHijo(soporte);

      // Armamos el tripode
      for (let i = 0; i < 3; i++) {
        const pie = new NodoEscena('pata', pata, soporte.material);

        pie.establecerPosicion(px, 1, pz);

        pie.establecerRotacion(
          3 * Math.PI / 4, i * 2 * Math.PI / 3, 0
        );

        this.exterior.agregarHijo(pie);
      }

      const dx = destinoX - px;
      const dz = destinoZ - pz;
      const inclinacion = Math.atan2(alto, Math.hypot(dx, dz));

      const reflector = new NodoEscena('reflector', pantalla);

      reflector.establecerColor([0.19, 0.20, 0.23, 1]);
      reflector.establecerPosicion(px, alto, pz);

      reflector.establecerRotacion(
        Math.PI / 2 + inclinacion, Math.atan2(dx, dz), 0
      );

      this.exterior.agregarHijo(reflector);

      const luz = new NodoEscena('bombillo', bombillo);

      luz.establecerPosicion(0, 0.63, 0);
      luz.colorUnlit = [1, 0.98, 0.90, 1];

      reflector.agregarHijo(luz);

      luz.visible = false;
      this.luces.push(luz);
    };

    // Repartimos los focos alrededor del vidrio
    for (const l of [-1, 1]) {
      for (const e of [-1, 1]) {
        foco(
          l * (ancho / 2 + 1.7),
          e * (largo / 2 - 3),
          l * 5, e * 12
        );

        foco(
          l * ancho / 4,
          e * (largo / 2 + 1.7),
          l * 4, e * 5
        );
      }
    }

    this.exterior.actualizarMatricesMundo();
  }

  dibujar(gl: WebGL2RenderingContext, ff: FixedFunction, raiz: NodoEscena) {
    ff.setGlobalAmbient([0.28, 0.28, 0.28, 1]);

    this.exterior.renderizar(gl, ff);

    ff.disable(LIGHTING);

    for (let i = 0; i < this.luces.length; i++) {
      const luz = this.luces[i];

      luz.visible = true;
      luz.renderizar(gl, ff);
      luz.visible = false;

      // El eje Y del bombillo apunta hacia donde va la luz
      const m = luz.matrizMundo;

      ff.setLight(i, {
        position: [m[12], m[13], m[14], 1],
        spotDirection: [m[4], m[5], m[6]],
        spotCutoff: Math.PI / 4,
        spotExponent: 10,
        diffuse: [0.27, 0.27, 0.27, 1]
      });

      ff.enableLight(i);
    }

    ff.enable(LIGHTING);
    ff.setGlobalAmbient([0.38, 0.38, 0.38, 1]);

    raiz.renderizar(gl, ff);

    // Dejamos la iluminacion que ya teniamos
    for (let i = 1; i < this.luces.length; i++) {
      ff.disableLight(i);
    }

    ff.setGlobalAmbient([0.2, 0.2, 0.2, 1]);

    ff.setLight(0, {
      position: [1, 1, 0.5, 0],
      diffuse: [1, 1, 1, 1],
      spotDirection: [0, 0, -1],
      spotCutoff: Math.PI,
      spotExponent: 0
    });
  }
}