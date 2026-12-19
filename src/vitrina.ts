import { crearGeometria, crearPerfil } from './arbol';
import { CUBE_VERTICES, CUBE_INDICES, ESCALA_SUELO, POSICION_SUELO } from './constants';
import { NodoEscena } from './grafoEscena';
import { cargarTexturaDesdeURL } from './texturas';
import { LIGHTING, TEXTURE_2D, type FixedFunction } from './vendor/ff/ff';

export class Vitrina {
  vidrio: NodoEscena;
  bordes: NodoEscena;
  aspersores = new NodoEscena('aspersores');
  camaras = new NodoEscena('camarasSeguridad');

  constructor(gl: WebGL2RenderingContext) {
    const [ancho, grosor, largo] = ESCALA_SUELO;
    const [x, y, z] = POSICION_SUELO;
    const piso = y + grosor / 2;
    const alto = 9;

    // Usamos las 4 paredes y el techo del cubo
    const vertices: number[] = [];
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];

    for (let i = 0; i < 20; i++) {
      const j = i * 6;
      vertices.push(...CUBE_VERTICES.slice(j, j + 6), ...uv[i % 4]);
    }

    const caras = Array.from(CUBE_INDICES.slice(0, 30));

    this.vidrio = new NodoEscena('vidrio', crearGeometria(gl, vertices, caras));

    this.vidrio.textura = cargarTexturaDesdeURL(gl, '/texturas/vidrio.png', {
      ancho: 1,
      alto: 1,
      pixeles: new Uint8Array([0, 0, 0, 0])
    }, 'linear');

    // Marcamos las esquinas y el borde del techo
    const lineas = [0, 3, 1, 2, 4, 7, 5, 6, 3, 2, 2, 7, 7, 6, 6, 3];

    this.bordes = new NodoEscena('bordes', {
      ...crearGeometria(gl, vertices, lineas), modo: gl.LINES
    });

    this.bordes.colorUnlit = [0.78, 0.94, 1, 0.65];

    for (const parte of [this.vidrio, this.bordes]) {
      parte.establecerPosicion(x, piso + alto / 2, z);
      parte.establecerEscala(ancho, alto, largo);
      parte.actualizarMatricesMundo();
    }

    // Hacemos las piezas de los aspersores
    const base = crearPerfil(gl, [
      [-0.32, 0], [-0.32, 0.16], [-0.14, 0.16],
      [-0.14, 0.44], [-0.08, 0.5], [0, 0.5],
      [0, 0.12], [0.20, 0.12], [0.20, 0]
    ]);

    const tubo = crearPerfil(gl, [
      [-0.84, 0.08], [-0.32, 0.08]
    ]);

    const salida = crearPerfil(gl, [
      [-0.96, 0], [-0.96, 0.1], [-0.92, 0.1], [-0.92, 0.36],
      [-0.85, 0.36], [-0.85, 0.14], [-0.8, 0.14], [-0.8, 0]
    ]);

    const dx = ancho / 4;
    const dz = largo / 3;

    // Repartimos los aspersores por el techo
    const sitios = [[-dx, -dz], [dx, -dz], [0, 0], [-dx, dz], [dx, dz]];

    this.aspersores.establecerPosicion(x, piso + alto, z);

    for (const [px, pz] of sitios) {
      const aspersor = new NodoEscena('aspersor');
      aspersor.establecerPosicion(px, 0, pz);

      const soporte = new NodoEscena('soporte', base);
      const centro = new NodoEscena('centro', tubo);
      const boquilla = new NodoEscena('boquilla', salida);

      soporte.establecerColor([0.75, 0.79, 0.86, 1]);
      centro.establecerColor([1, 0.12, 0.08, 1]);
      boquilla.establecerColor([0.58, 0.64, 0.72, 1]);

      aspersor.agregarHijo(soporte);
      aspersor.agregarHijo(centro);
      aspersor.agregarHijo(boquilla);

      this.aspersores.agregarHijo(aspersor);
    }

    this.aspersores.actualizarMatricesMundo();

    // Armamos las piezas de las camaras
    const verticesCubo: number[] = [];
    for (let i = 0; i < 24; i++) {
      const j = i * 6;
      verticesCubo.push(...CUBE_VERTICES.slice(j, j + 6), ...uv[i % 4]);
    }

    const cubo = crearGeometria(gl, verticesCubo, Array.from(CUBE_INDICES));
    const cilindro = crearPerfil(gl, [
      [-0.5, 0], [-0.5, 0.5], [0.5, 0.5], [0.5, 0]
    ]);

    const parte = (
      padre: NodoEscena, nombre: string,
      posicion: [number, number, number],
      escala: [number, number, number],
      color: [number, number, number, number],
      geometria = cubo
    ) => {
      const nodo = new NodoEscena(nombre, geometria);
      nodo.establecerPosicion(...posicion);
      nodo.establecerEscala(...escala);
      nodo.establecerColor(color);
      padre.agregarHijo(nodo);
      return nodo;
    };

    const gris: [number, number, number, number] = [0.55, 0.58, 0.60, 1];
    const blanco: [number, number, number, number] = [0.85, 0.85, 0.84, 1];
    const negro: [number, number, number, number] = [0.06, 0.06, 0.07, 1];

    // Ponemos 3 camaras en cada pared lateral
    for (const lado of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        const camara = new NodoEscena('camaraSeguridad');
        camara.establecerPosicion(
          x + lado * ancho / 2, piso + alto * 0.60, z + i * largo / 3
        );
        camara.establecerRotacion(0, -lado * Math.PI / 2, 0);

        parte(camara, 'placa', [0, 0, 0.07], [0.66, 0.82, 0.14], gris);
        parte(camara, 'brazo', [0, -0.26, 0.47], [0.20, 0.20, 0.86], gris);
        parte(camara, 'soporte', [0, -0.04, 0.90], [0.22, 0.48, 0.22], gris);

        const cabeza = new NodoEscena('cabeza');
        cabeza.establecerPosicion(0, 0.20, 1);
        cabeza.establecerRotacion(0.40, -lado * i * 0.28, 0);
        camara.agregarHijo(cabeza);

        parte(cabeza, 'cuerpo', [0, 0, 0], [0.70, 0.60, 1.45], blanco);
        parte(cabeza, 'visera', [0, 0.35, 0.10], [0.88, 0.12, 1.65], blanco);
        parte(cabeza, 'frente', [0, 0, 0.73], [0.64, 0.52, 0.08], negro);

        const aro = parte(cabeza, 'aro', [0, 0, 0.81],
          [0.46, 0.10, 0.46], gris, cilindro);
        aro.establecerRotacion(Math.PI / 2, 0, 0);

        const lente = parte(cabeza, 'lente', [0, 0, 0.88],
          [0.31, 0.06, 0.31], negro, cilindro);
        lente.establecerRotacion(Math.PI / 2, 0, 0);

        this.camaras.agregarHijo(camara);
      }
    }

    this.camaras.actualizarMatricesMundo();
  }

  dibujar(gl: WebGL2RenderingContext, ff: FixedFunction, dentro: boolean) {
    if (dentro) {
      this.aspersores.renderizar(gl, ff);
      this.camaras.renderizar(gl, ff);
    }

    ff.disable(LIGHTING);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    // Dibujamos el vidrio transparente
    gl.cullFace(dentro ? gl.FRONT : gl.BACK);

    this.vidrio.colorUnlit = [0.76, 0.93, 1, dentro ? 0.55 : 0.28];
    this.vidrio.renderizar(gl, ff);

    if (!dentro) this.bordes.renderizar(gl, ff);

    gl.cullFace(gl.BACK);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    ff.disable(TEXTURE_2D);
    ff.enable(LIGHTING);
  }
}