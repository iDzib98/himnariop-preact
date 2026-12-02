export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.5.0',
    date: '2026-12-01',
    changes: [
      'Sopa de letras interactiva en himnos, capítulos bíblicos y cantos, generada a partir del contenido',
      'Botón de pista (con penalización), modo Reto rankeado y modo Práctica con tablero aleatorio (no rankea)',
      'Panel de victoria con puntuación, tiempo, pistas y mejor marca personal',
      'Ranking Top 10 por contexto: Sin pistas y Con pistas, sincronizado con Firebase',
      'Títulos de Ayudas Litúrgicas ajustados en el encabezado para evitar desbordes en nombres largos',
      'Botones de capítulos bíblicos con mayor área táctil en pantallas touch',
      'Corrección: la leyenda de cantos se mantiene visible cuando las iglesias del usuario no tienen cantos aprobados',
    ],
  },
  {
    version: '2.4.0',
    date: '2026-11-25',
    changes: [
      'Ayudas Litúrgicas integradas como sección colapsable en la página de inicio',
      '6 textos: Padrenuestro, Diez Mandamientos, Gran Mandamiento, Credo de los Apóstoles, Credo Niceno y Bienaventuranzas',
      'Vista de lectura en overlay con modo TV e impresión',
      'Modo TV con chunks de máximo 8 líneas visuales y números de mandamientos no huérfanos',
      'Pulido de diseño: tarjetas simplificadas, texto centrado en proyección',
    ],
  },
  {
    version: '2.3.1',
    date: '2026-11-25',
    changes: [
      'Ayudas Litúrgicas integradas como sección colapsable en la página de inicio (sin página exclusiva)',
      '6 textos: Padrenuestro, Diez Mandamientos, Gran Mandamiento, Credo de los Apóstoles, Credo Niceno y Bienaventuranzas',
      'Vista de lectura en overlay con modo TV e impresión',
    ],
  },
  {
    version: '2.3.0',
    date: '2026-11-25',
    changes: [
      'Nueva sección de Ayudas Litúrgicas con 6 textos',
      'Vista de lectura con modo TV para proyección y función de impresión',
    ],
  },
  {
    version: '2.2.0',
    date: '2026-11-04',
    changes: [
      'Rediseño del sistema de tamaño de letra con 13 pasos (12 px a 36 px) y migración automática de valores anteriores',
      'Eliminación del doble escalado para evitar saltos bruscos en tamaños superiores al predeterminado',
      'Barra de búsqueda en la página de Configuración con diseño consistente con el resto de pestañas',
      'Mejoras en el visor de partituras: audio integrado, descarga, impresión y menú de opciones',
    ],
  },
  {
    version: '2.1.2',
    date: '2026-07-19',
    changes: [
      'División de estrofas largas en 91 himnos para proyección óptima en modo TV (máx. 8 líneas por estrofa)',
      'Divisiones manuales: #34, #38, #41, #42, #44, #51, #55, #58, #66, #69, #71, #72, #95, #108, #134, #139, #186, #211, #213, #217, #218, #220, #223, #224, #226, #232, #233, #237, #247, #261, #263, #274, #277, #290, #291, #292, #322, #333, #334, #369, #372, #384, #392, #393, #403, #410, #413, #427, #428, #435, #440, #466, #469, #471, #477, #480, #481, #487, #490, #610, #615, #618, #621, #622, #626, #630, #631, #633, #666, #676, #696',
      'Divisiones automáticas por líneas en blanco: #24, #103, #120, #125, #127, #130, #131, #138, #145, #171, #174, #176, #177, #178, #179, #420, #429, #444, #446, #661',
      'Corrección de saltos de línea faltantes en versículos RVR1960',
      'Extracción de anotaciones inline de Biblia Libre (es-vbl) en tooltips',
      'Soporte de referencias cruzadas inline en Reina Valera 1909 (es-rv09)',
      'Botones de capítulo anterior/siguiente como botones contenidos en el pie de página',
    ],
  },
  {
    version: '2.1.1',
    date: '2026-07-12',
    changes: [
      'Tooltip interactivo para referencias bíblicas: al pasar el cursor o tocar una referencia se muestra el texto del versículo',
      'Corrección de letras en himnos: #3, #10, #11, #16, #17, #33, #58, #66, #68, #71, #72, #91, #92, #101, #105, #128, #165',
      'Corrección de disposición de versos: #45, #46, #255, #517',
      'Corrección de estrofas con último verso faltante: #235, #256, #350, #407',
      'Corrección de signos de puntuación: #12, #20, #74, #80, #93, #126, #699',
      'Corrección de referencias bíblicas: #135, #178',
      'Corrección de datos de autores: #20, #34, #667',
      'Eliminación de palabra extra en #667',
      'Limpieza de espacios en blanco innecesarios en todo el himnario',
      'Eliminación de líneas vacías al final de versos',
      'Normalización del formato de todas las referencias bíblicas (2,654 refs)',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-07-05',
    changes: [
      'Subir y compartir cantos personalizados',
      'Subir presentaciones de diapositivas a las órdenes de culto',
      'Sincronización de favoritos entre dispositivos',
      'Inicio de sesión con Google para respaldo en la nube',
      'Editor de nombre y descripción de iglesias',
      'Botón para copiar UID en configuración',
      'Correcciones visuales según el tema de la aplicación',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-07-01',
    changes: [
      'Nueva interfaz de usuario modernizada',
      'Soporte para órdenes de culto',
      'Reproductor de audio en modo TV',
      'Soporte offline para PDFs y audios',
      'Mejoras en la experiencia de lectura bíblica',
    ],
  },
  {
    version: '1.0.0',
    date: '2025-01-01',
    changes: [
      'Lanzamiento inicial de la aplicación',
    ],
  },
];

export const APP_VERSION = '2.5.0';
