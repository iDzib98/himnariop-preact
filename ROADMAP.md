# Roadmap de correcciones — HimnarioP2

Análisis realizado el 2026-08-02 sobre la base `e6e3fc9`. Documento de planificación **previo** a implementar correcciones. Cada punto describe el problema, los archivos afectados y los pasos concretos de implementación.

> Estado actual del proyecto: `tsc --noEmit` pasa sin errores. El script `npm run lint` está roto (eslint no instalado).

---

## Resumen priorizado

| Fase | Tema | Impacto |
|------|------|---------|
| 1 | Seguridad y pérdida de datos | Crítico |
| 2 | Bugs de UX | Alto |
| 3 | Rendimiento | Alto |
| 4 | Accesibilidad | Medio |
| 5 | Refactor y deuda técnica | Medio |
| 6 | Infraestructura, PWA y calidad | Medio |

---

## Fase 1 — Seguridad y pérdida de datos

### 1.1 Borrado no autorizado de órdenes en la nube

**Problema:** Una orden de otro usuario que se abrió (solo lectura) se guarda en localStorage (`WorshipOrderView.tsx:86`). Desde "Mis cultos" aparece con botón de borrar sin verificar `authorId`/`isReadOnly` (`WorshipOrderHome.tsx:296`), y `handleDelete` (`WorshipOrderHome.tsx:118-132`) elimina el documento de Firestore de un tercero (`deleteCloudOrder`). Los permisos solo se comprueban en cliente.

**Qué implementar:**
- Al guardar una orden cloud en local, persistir una marca `isReadOnly: true` cuando `authorId !== uid` (o cuando venga de `getSharedOrder`).
- En `WorshipOrderHome`, ocultar/deshabilitar el botón de borrado (y de edición) para órdenes `isReadOnly`.
- En `handleDelete`, nunca llamar `deleteCloudOrder` si la orden es de solo lectura; borrar solo la copia local.
- Verificación final: la regla de Firestore `delete: if request.auth.uid == resource.data.authorId` ya protege el doc, pero el error de permiso debe mostrarse al usuario, no tragarse con `.catch(console.error)`.

**Archivos:** `src/components/orden/WorshipOrderView.tsx`, `WorshipOrderHome.tsx`, `src/types/orden.ts`.

**Esfuerzo:** Bajo (unas horas).

### 1.2 Despublicar no revoca el acceso cloud

**Problema:** `WorshipOrderEditor.tsx:214` solo sube a la nube cuando `isPublic || shareChurchId`. Si el autor desmarca ambos, la versión pública anterior sigue viva en Firestore con su enlace activo.

**Qué implementar:**
- Detectar la transición "antes estaba publicado → ahora no" y en ese caso:
  - eliminar el documento de Firestore (`deleteDoc` en `cloudOrdenService`), o
  - establecer un flag `isPublic: false` + quitar `shareChurchId` en el doc y hacer que las reglas y las lecturas ignoren documentos despublicados.
- Decidir una sola estrategia (recomendado: **eliminar el doc cloud** y limpiar `cloudId` local).
- Al volver a publicar, crear un documento nuevo con `id` nuevo o reutilizar el `cloudId`.

**Archivos:** `src/components/orden/WorshipOrderEditor.tsx`, `src/services/cloudOrdenService.ts`, `firestore.rules` (si se opta por el flag).

**Esfuerzo:** Medio.

### 1.3 Sync de favoritos/cantos sin conflictos reales (last-write-wins)

**Problema:**
- Favoritos: `cloudFavoritesService.ts:35-65` sincroniza por igualdad de `JSON.stringify` (sensible a orden → falsos conflictos), sin `updatedAt`, con debounce de 500 ms sin try/catch ni reintentos; un cierre de pestaña antes del debounce pierde el cambio.
- Cantos y órdenes: `setDoc` de último-escritor sin comparar `updatedAt` (`cloudSongService.ts:56-61`, `cloudOrdenService.ts:55-62`).
- Borrar favoritos offline "resucita" desde la nube (no hay tombstones).

**Qué implementar:**
- Añadir campo `updatedAt` a los documentos de favoritos (subcolección `favoritos/{uid}` o campo en `usuarios/{uid}`).
- En `syncFavoritesAfterChange`: envolver en try/catch, usar reintentos con backoff simple y **esperar el debounce con `clearTimeout` en unmount**.
- En `syncOnLogin`: comparar por conjuntos (Set) en lugar de `JSON.stringify`; resolver por `updatedAt` más reciente, con `SyncConflictModal` para empate.
- Usar **tombstones** para borrados offline (marcador que distinga "sin favoritos" de "nunca sincronizado").
- En `UserSongView.tsx:61-65`, dejar de cortocircuitar la nube cuando existe copia local: comparar `updatedAt` y ofrecer cuál conservar.
- `ShareSongDialog.tsx:148-160`: no sobrescribir la nube con una copia local stale; validar `updatedAt` antes de `saveSongToCloud`.

**Archivos:** `src/services/cloudFavoritesService.ts`, `favoritesService.ts`, `src/hooks/useFavorites.ts`, `useUserSongFavorites.ts`, `src/components/settings/FavoritesView.tsx`, `src/components/song/UserSongView.tsx`, `ShareSongDialog.tsx`, `src/services/cloudSongService.ts`, `cloudOrdenService.ts`.

**Esfuerzo:** Alto (varias sesiones).

### 1.4 `deleteSongFile` no borra el archivo real / `getUsage` siempre 0

**Problema:** La subida usa `canciones/{uid}/{songId}/{type}.{ext}` (`songMediaService.ts:21`) pero el borrado apunta a `.../{type}` sin extensión (`:45`), así que nunca borra el archivo → fuga de almacenamiento, y el `catch {}` traga el error. `getUsage` usa `listAll` no recursivo (`:61`), por lo que reporta siempre 0 porque los archivos viven en subcarpetas.

**Qué implementar:**
- Guardar la ruta exacta del archivo subido (con extensión) en el doc de la canción (p. ej. `pdfPath`, `audioPath`) y borrar usando esa ruta.
- Alternativa: usar `listAll(ref(canciones/{uid}/{songId}))` en `deleteSongFile` para eliminar todo lo que haya en la carpeta de la canción (robusto ante cambios de extensión).
- En `getUsage`, hacer `listAll` recursivo (los resultados de carpetas vienen en `prefixes`; iterar) o usar un documento contador mantenido al subir/borrar.
- Nunca tragar el error del borrado: al menos registrar y notificar al usuario si falla.

**Archivos:** `src/services/songMediaService.ts`, `src/components/song/SongEditor.tsx` (guarda rutas), `cloudSongService.ts` (schema de `UserSong`).

**Esfuerzo:** Medio.

### 1.5 Validación y sanitización de entrada (XSS en URLs de cantos)

**Problema:** `pdfUrl`/`audioUrl` se escriben tal cual en `<a href>`/`<audio src>` (`SongEditor.tsx:314,354`). Al ser cantos públicos y compartidos, un `pdfUrl="javascript:..."` llegaría a otros usuarios. El ZIP de presentaciones valida solo el nombre del archivo (`WorshipOrderEditor.tsx:832`); `extractZipImages` no limita tamaño (riesgo de zip-bomb).

**Qué implementar:**
- En `SongEditor`, al aceptar URLs validar con `new URL()` que el protocolo sea `https:` (o `http:` para descarga de media) y rechazar `javascript:`, `data:`, etc.
- Sanitizar también en `cloudSongService.ts:17-34` al mapear el documento (defensa en capas).
- Al exportar ZIP (`presentationService.ts:88-109`): limitar número de entradas, tamaño total y máximo por archivo; validar firma de cada imagen.
- Validar el código de iglesia personalizado con longitud mínima (`churchService.ts:36`).

**Archivos:** `src/components/song/SongEditor.tsx`, `src/services/cloudSongService.ts`, `src/services/presentationService.ts`, `src/components/orden/WorshipOrderEditor.tsx`, `src/services/churchService.ts`.

**Esfuerzo:** Medio.

### 1.6 localStorage corrupto crashea la app

**Problema:** `ordenStorage.ts:7-16` y `userSongStorage.ts:5-14` validan solo `Array.isArray`, no la forma de cada registro; un objeto con `slides: undefined` rompe `WorshipOrderView.tsx:103`/`WorshipOrderEditor.tsx:30`. No hay migración de esquema ni versionado. `storage.ts:32-40` castea a `T` sin validar unions y devuelve strings crudos al fallar el parse.

**Qué implementar:**
- Crear validadores por entidad (función `isWorshipOrder(x): x is WorshipOrder`, `isUserSong`, etc.) y filtrar registros inválidos al leer, con `console.warn` del descarte.
- Acceso a `localStorage.getItem/setItem` protegido con try/catch en todos los servicios (modo privado, cuota excedida).
- Añadir clave de esquema `{ version: N, data }` y una función `migrate()` que aplique migraciones incrementales.
- Validar en `storage.ts` los valores de `color/theme/fontSize/fontFamily/bibleVersion` contra los unions definidos antes de devolverlos.

**Archivos:** `src/services/ordenStorage.ts`, `userSongStorage.ts`, `storage.ts`, `favoritesService.ts`, `cloudFavoritesService.ts`, `versionService.ts`.

**Esfuerzo:** Medio.

---

## Fase 2 — Bugs de UX

### 2.1 Escape no cierra los modales

**Problema:** `Modal.tsx:41-43`: `handleEscape` solo pasa a estado `closing` sin llamar `onClose()`. Como el `isOpen` del padre sigue `true`, el efecto de `:31-37` revierte a `opening` → el modal "rebota" y no se cierra con Escape.

**Qué implementar:**
- En `handleEscape`, llamar a `onClose()` además de `setState('closing')`.
- Bonus: mover el manejador de Escape a un `useEffect` que dependa de `[state, onClose]` y añadir focus trap, `aria-labelledby` y restauración de foco (ver 4.1).

**Archivos:** `src/components/ui/Modal.tsx`.

**Esfuerzo:** Trivial.

### 2.2 Switch visual roto

**Problema:** `Switch.tsx:21` nunca agrega la clase `.checked`; el CSS `.switch.checked` (`Switch.module.css:35-37`) queda muerto y en ON el track permanece gris.

**Qué implementar:**
- Añadir `${checked ? styles.checked : ''}` a la clase del track, o mejor, usar el selector `:checked + .slider` (en `Switch.module.css`) evitando tocar JS.
- Verificar que el checkbox oculto está bien posicionado para el selector hermano.

**Archivos:** `src/components/ui/Switch.tsx`, `Switch.module.css`.

**Esfuerzo:** Trivial.

### 2.3 El color de acento no se aplica (`--primary`)

**Problema:** `App.tsx:49-68` solo setea `data-theme`, `--font-family` y el tamaño de fuente; nunca escribe `--primary`. Ese valor queda fijo en indigo (`variables.css:25`). El setting de color solo repinta los elementos que usan `styles[color]`, mientras que `Button`, `Switch`, `TabBar`, etc. usan `var(--primary)` → UI mitad pintada.

**Qué implementar:**
- Añadir en `App.tsx` (o en `useSettings`) un efecto que mapee cada `ColorOption` a su valor de color y escriba `document.documentElement.style.setProperty('--primary', ...)`.
- Considerar eliminar las clases `styles[color]` redundantes para tener un único mecanismo.

**Archivos:** `src/App.tsx`, `src/hooks/useSettings.ts`, `src/styles/variables.css`.

**Esfuerzo:** Bajo.

### 2.4 Pérdida de texto en SongEditor (slice de 8 líneas)

**Problema:** `SongEditor.tsx:101-117` recorta cada verso a 8 líneas con `slice(0, 8)`. Al escribir la línea 9, el texto se descarta silenciosamente del textarea controlado.

**Qué implementar:**
- Eliminar el `slice(0, 8)` o, si es una restricción de diseño de la vista, no limitar el textarea de edición; validar en guardado con aviso al usuario.
- Revisar el mismo patrón en modo TV (`TvMode.tsx:179`, `UserSongTv.tsx:165`) que trunca visualmente versos con más de 8 líneas: mostrar scroll o paginar.

**Archivos:** `src/components/song/SongEditor.tsx`, `src/components/hymn/TvMode.tsx`, `src/components/song/UserSongTv.tsx`.

**Esfuerzo:** Bajo.

### 2.5 Fallo de red envenena el caché de himnos

**Problema:** `api.ts:27` setea `cachedHimnos = []` ante cualquier error → himnario vacío toda la sesión sin reintentar, aunque la red vuelva. Se combina con `Home.tsx:37-40` que muestra "no se encontraron himnos".

**Qué implementar:**
- No cachear el estado de error: solo asignar `cachedHimnos` en éxito.
- Añadir reintento con backoff y un estado de error visible en `Home` con botón "Reintentar".
- Quitar los `console.log` de `api.ts:23,41` y `HymnView.tsx`/`Home.tsx` en producción.

**Archivos:** `src/services/api.ts`, `src/components/home/Home.tsx`.

**Esfuerzo:** Bajo.

### 2.6 Race conditions varias

**Problema (todas verificadas):**
- PDF: `PdfViewer.tsx:80-102` no cancela renders previos → error "Cannot use the same canvas during multiple render() operations" al hacer zoom rápido; nunca llama `loadingTask.destroy()`.
- `HymnView.tsx:60-82` hace fetch HEAD sin flag de cancelación → al cambiar de himno rápido puede activar `setPdfAvailable(true)` en el himno equivocado.
- `BibleTooltip.tsx:39-54` resuelve `fetchVerses` sin verificar que la referencia siga siendo la actual.
- `WorshipOrderEditor.tsx:185-196` dispara `getHimno` por tecla sin cancelar → puede mostrar el himno equivocado.
- `WorshipOrderView.tsx:54-99` sin guard de stale request → navegar rápido entre órdenes muestra la equivocada.
- `churchService.ts:33-55` check-then-set en códigos de iglesia → dos usuarios pueden pisarse.

**Qué implementar:**
- Patrón de **cancelación**: flag `let cancelled = false` en el efecto (o `AbortController` para fetch) y verificar antes de cada `setState`.
- PDF: encolar renders (una operación a la vez con "render pending"), llamar `loadingTask.destroy()` en cleanup.
- Uso de `AbortController` para los fetches de capítulo/versículo.
- En `churchService`, usar una transacción Firestore o un documento de contador para el código.

**Archivos:** `PdfViewer.tsx`, `HymnView.tsx`, `BibleTooltip.tsx`, `WorshipOrderEditor.tsx`, `WorshipOrderView.tsx`, `churchService.ts`.

**Esfuerzo:** Alto.

### 2.7 Promesas sin manejar y errores ocultos

**Problema:**
- `useAudio.ts:71-73`: `audioRef.current?.play()` puede rechazar por autoplay policy → unhandled rejection.
- `requestFullscreen()` sin `.catch` en `TvMode.tsx:71`, `BibleTvMode.tsx:57`, `PdfViewer.tsx:106` (y el fullscreen del TV de orden puede cerrarse solo porque el nodo loader se desmonta: `WorshipOrderTv.tsx:238-240`).
- `.catch(() => {})` que enmascara: `PendingSongsView.tsx:34` muestra "sin permisos" ante un fallo de red; `cache.ts:41-44`.
- `fetchHimnos().then` sin manejo en `WorshipOrderEditor.tsx:45`, `getCloudSong().then` en `ShareSongDialog.tsx:96`.

**Qué implementar:**
- Manejar la promesa de `play()`: `play().catch(() => {})` con feedback si el usuario esperaba sonido.
- Encapsular `requestFullscreen` en un helper con `.catch` y evitar pedir fullscreen sobre un nodo que se desmonta (pedirlo sobre un contenedor estable o hacerlo tras el render de datos).
- Diferenciar en `PendingSongsView` el fallo de red del caso "sin permisos".
- Revisar todos los `.then` sin `catch` y añadir manejo.

**Archivos:** `src/hooks/useAudio.ts`, `src/components/hymn/TvMode.tsx`, `bible/BibleTvMode.tsx`, `hymn/PdfViewer.tsx`, `orden/WorshipOrderTv.tsx`, `song/PendingSongsView.tsx`, `orden/WorshipOrderEditor.tsx`, `song/ShareSongDialog.tsx`.

**Esfuerzo:** Medio.

---

## Fase 3 — Rendimiento

### 3.1 Búsqueda O(n·m) sin debounce ni memo

**Problema:** En cada tecla, `Home.tsx:163-180` recorre los 706 himnos normalizando cada título y cada línea (`normalize('NFD')`), repetido además en `highlightMatch` (`:145-152`). Igual en `WorshipOrderEditor.tsx:49-67`. La expansión de categorías hace `himnos.find()` dentro de `Array.from` (`Home.tsx:455-471`). Todo sin `useMemo`.

**Qué implementar:**
- Indexar el himnario **una vez** (módulo o `useMemo` con `[]`): `{ numero, tituloNormalizado, lineasNormalizadas }`.
- Debounce de búsqueda (200-300 ms) con `useDeferredValue`/`setTimeout` limpio.
- Precalcular por categoría los números de himnos (evitar `find` por elemento).
- `useMemo` para `allChurchSongs` y filtros (`Home.tsx:183-186`).
- Aplicar el mismo tratamiento en `WorshipOrderEditor` (normalización precacheada).

**Archivos:** `src/components/home/Home.tsx`, `src/components/orden/WorshipOrderEditor.tsx`.

**Esfuerzo:** Medio.

### 3.2 `useAudio` re-renderiza 4-5 veces/segundo

**Problema:** `useAudio.ts:37-39` hace `setState` en cada `timeupdate` para todos los consumidores; `TvMode` solo usa `play/pause` pero igual recibe `currentTime` y re-renderiza (`TvMode.tsx:28`). Además `cacheHimnoMedia` (audio+PDF completos) se lanza en cada montaje sin consultar `isCached` (`useAudio.ts:57`, `HymnView.tsx:49`) y se dispara en paralelo en `AudioPlayer` y `TvMode`.

**Qué implementar:**
- Separar el estado en dos: estado "de alta frecuencia" (`currentTime`) que solo lean los componentes que lo necesitan (p. ej. vía ref + un hook `useAudioProgress`), y estado normal para el resto.
- Parámetro de opción `{ trackProgress: boolean }` para consumidores que no necesitan el tiempo.
- Cachear solo si no está cacheado: `if (!(await cacheService.isCached(url))) cacheHimnoMedia(...)`, con un `Set` en memoria para evitar duplicados concurrentes.

**Archivos:** `src/hooks/useAudio.ts`, `src/components/hymn/AudioPlayer.tsx`, `hymn/TvMode.tsx`, `hymn/HymnView.tsx`, `src/services/cache.ts`.

**Esfuerzo:** Medio.

### 3.3 Cargas secuenciales en vez de paralelas

**Problema:** `Home.tsx:53-99`, `WorshipOrderHome.tsx:79-83`/`:97-103` y `ChurchManagerView.tsx:97-105` encadenan `await` por iglesia/capítulo en `for...of` (N round-trips en serie).

**Qué implementar:**
- Reemplazar por `Promise.all` sobre la lista de iglesias, con `Promise.allSettled` para tolerar fallos individuales.

**Archivos:** `src/components/home/Home.tsx`, `orden/WorshipOrderHome.tsx`, `orden/ChurchManagerView.tsx`.

**Esfuerzo:** Bajo.

### 3.4 pdfjs estático y rebuild de slides en TV

**Problema:** `PdfViewer.tsx:2-3` importa `pdfjs-dist` al tope (se carga aunque se use iframe); `WorshipOrderTv.tsx:264-350` re-fetchea capítulos/himnos por cada slide cuando cambia `hymnCache` u `order`, sin caché intermedio.

**Qué implementar:**
- `await import('pdfjs-dist')` perezoso + configurar el worker correctamente.
- En `WorshipOrderTv`, cachear los resultados de `fetchChapter`/`getHimno`/`getCloudSong` por clave y no re-ejecutar si ya están.
- `useMemo` en `BibleChapter.tsx:211-212` y `BibleTvMode.tsx:176-188` para `fixVerseBreaks`/split.
- Memoizar `BookGroup` en `BibleHome` para no re-renderizar los 66 libros al expandir uno.

**Archivos:** `src/components/hymn/PdfViewer.tsx`, `orden/WorshipOrderTv.tsx`, `bible/BibleChapter.tsx`, `bible/BibleTvMode.tsx`, `bible/BibleHome.tsx`.

**Esfuerzo:** Medio.

---

## Fase 4 — Accesibilidad

### 4.1 Modal y diálogos accesibles

**Problema:** `Modal.tsx:143-144` tiene `role="dialog"`/`aria-modal` pero sin `aria-labelledby`, sin focus trap, sin foco inicial y sin restaurar foco al cerrar. `UpdateDialog.tsx` no usa `Modal` y duplica peor el patrón (sin Escape, sin bloqueo de scroll).

**Qué implementar:**
- Añadir `aria-labelledby` apuntando al título, focus trap (loop de Tab), foco inicial en el botón de cierre o primer control, y restaurar el foco al elemento que abrió el modal.
- Unificar `UpdateDialog` para usar el componente `Modal`.

**Archivos:** `src/components/ui/Modal.tsx`, `src/components/update/UpdateDialog.tsx`.

**Esfuerzo:** Medio.

### 4.2 Iconos sin `aria-label`

**Problema:** Botones de icono solo con `title` (no fiable en lectores de pantalla): `Home.tsx:245`, `HymnView.tsx:97,134-183`, `PdfViewer.tsx:119-140`, `AudioPlayer.tsx:61-86`, `TvMode.tsx:215-282`, `BibleChapter.tsx:127-173`, `BibleTvMode.tsx:147-217`, etc.

**Qué implementar:**
- `aria-label` en todos los `IconButton`; centralizar en el componente (`IconButton.tsx:39-40` ya mapea `title`→`aria-label`, usarlo de forma consistente).
- Inputs de búsqueda con `<label>` oculto (no solo placeholder).
- Dots de progreso TV: `role="tablist"`/`aria-current`/tabindex 0.
- `BibleTooltip`: `role="tooltip"`, `aria-describedby` y operabilidad por teclado.

**Archivos:** Varios (ver lista); utilidades: `src/components/ui/IconButton.tsx`, `src/components/ui/BibleTooltip.tsx`.

**Esfuerzo:** Alto (mecánico, se puede automatizar en parte).

### 4.3 Jerarquía de encabezados y contraste

**Problema:** `HymnView.tsx:167` usa `h1` y salta a `h3` (`:201`, sin `h2`). Textos `styles[color]-text` sin verificación de contraste; el check blanco sobre `yellow/lime/light-green` tiene contraste insuficiente.

**Qué implementar:**
- Reordenar la jerarquía de encabezados (h1 → h2 → h3).
- Revisar los colores de acento para cumplir WCAG AA (4.5:1) en las paletas claras.
- Comprobar la inversión de color del PDF (`PdfViewer.tsx:150`) en temas `oled`/`sepia`.

**Archivos:** `src/components/hymn/HymnView.tsx`, `src/components/settings/SettingsView.tsx`, `src/components/hymn/PdfViewer.tsx`, `src/styles/variables.css`.

**Esfuerzo:** Medio.

---

## Fase 5 — Refactor y deuda técnica

### 5.1 Unificar los 3 modos TV en un hook `usePresentationMode`

**Problema:** `TvMode.tsx`, `UserSongTv.tsx` y `BibleTvMode.tsx` comparten ~80% de lógica: timers de auto-ocultar UI, fullscreen+`fullscreenchange`, escala por resize, swipe, keydown y dots de paginación.

**Qué implementar:**
- Crear `src/hooks/usePresentationMode.ts` que exponga: `isFullscreen`, `toggleFullscreen`, `controlsVisible`, `slideIndex`, `goNext/goPrev/goTo`, `currentScale`, y el registro de eventos (`keydown`, `wheel`, `resize`, `pointerdown`).
- Crear componentes compartidos: `PresentationDots`, `PresentationControls`.
- Refactorizar los 3 modos TV para usarlos (p. ej. ~200 líneas menos por archivo).

**Archivos nuevos:** `src/hooks/usePresentationMode.ts`, `src/components/ui/PresentationDots.tsx`. **Modificados:** los 3 `*Tv*.tsx`.

**Esfuerzo:** Alto.

### 5.2 Centralizar el audio

**Problema:** `UserSongAudioPlayer.tsx:12-141` reimplementa a mano todo lo que hace `useAudio.ts`, y `UserSongPdfViewer.tsx` duplica `PdfViewer.tsx`.

**Qué implementar:**
- Parametrizar `useAudio` para aceptar una URL (o un generador de URL) en lugar del número de himno, y que `HymnView`/`AudioPlayer`/`TvMode` sigan usándolo con `getAudioUrl(numero)`.
- Reemplazar la lógica interna de `UserSongAudioPlayer` por `useAudio` + `UserSongPdfViewer` por `PdfViewer`.
- Eliminar duplicados de constantes (`SPEEDS`, `SLIDE_WIDTH`, etc.).

**Archivos:** `src/hooks/useAudio.ts`, `src/components/song/UserSongAudioPlayer.tsx`, `UserSongPdfViewer.tsx`, `src/components/hymn/AudioPlayer.tsx`, `hymn/PdfViewer.tsx`.

**Esfuerzo:** Medio.

### 5.3 Reutilizar ShareDialog

**Problema:** `ShareDialog.tsx` y `ShareSongDialog.tsx` reimplementan el mismo patrón (QR, copiar, pasos login/elegir, toggles público/iglesia). `HymnView` y `UserSongView` son pantallas casi idénticas; `SettingsView`/`SettingsModal`, `InfoView`/`InfoModal` duplican arrays y handlers.

**Qué implementar:**
- Extraer el flujo de compartir a un componente base (`ShareFlow`) con props configurables.
- Revisar si los duplicados View/Modal pueden unificarse en un solo componente con modo responsive.

**Archivos:** `src/components/orden/ShareDialog.tsx`, `src/components/song/ShareSongDialog.tsx`, `src/components/settings/SettingsView.tsx`, `SettingsModal.tsx`, `InfoView.tsx`, `InfoModal.tsx`.

**Esfuerzo:** Alto.

### 5.4 Componentes monstruo

**Problema:** `WorshipOrderEditor.tsx` (932 líneas, ~50 `useState`), `ChurchManagerView.tsx` (578 líneas, con 3 ramas de render casi idénticas `:219-384`), `Home.tsx` (489 líneas).

**Qué implementar:**
- Extraer subcomponentes con responsabilidad única: `OrderSlidesEditor`, `HymnPicker`, `PresentationUploader`, `ChurchHeader`, `ChurchActions`, `SearchBar`.
- Aplicar patrón de reducers/hooks por dominio en el editor en lugar de decenas de `useState` (p. ej. `useOrderDraft`).
- Eliminar los `console.log` de depuración.

**Archivos:** `WorshipOrderEditor.tsx`, `ChurchManagerView.tsx`, `Home.tsx`.

**Esfuerzo:** Alto (incremental).

### 5.5 Centralizar navegación y constante de himnos

**Problema:** Navegación mixta: props `onNavigate` + `window.location.hash` directo (`HymnView.tsx:97,134,...`). Límite `706` hardcodeado en `Home.tsx:217` y `HymnView.tsx:149`. Claves de caché hardcodeadas en `HymnView.tsx:63`.

**Qué implementar:**
- Exportar `HIMNO_MAX` desde `src/data` y usarlo.
- Exportar nombres de caché desde `cache.ts` (ya existen `CACHE_NAME`/`SW_CACHE_NAMES`) y usarlos en `HymnView` y `vite.config.ts` no puede importar TS → mantener const en ambos con un comentario de sincronización.
- Decidir una única API de navegación (props `onNavigate`) y eliminar asignaciones directas de hash.

**Archivos:** `src/data/himno.ts` (nuevo) o `src/data/categorias.ts`, `src/components/home/Home.tsx`, `hymn/HymnView.tsx`, `services/cache.ts`.

**Esfuerzo:** Bajo.

---

## Fase 6 — Infraestructura, PWA y calidad

### 6.1 Arreglar `npm run lint`

**Problema:** `package.json:11` define `lint` pero `eslint` no está en devDependencies.

**Qué implementar:**
- Instalar `eslint` + `@typescript-eslint/parser` + `@typescript-eslint/eslint-plugin` (o `eslint-plugin-preact`).
- Crear `eslint.config.js` (flat config) con reglas razonables (`no-console`, `no-unused-vars`, `@typescript-eslint/consistent-type-imports`).
- Añadir `npm run typecheck` (`tsc --noEmit`) como script complementario.

**Archivos:** `package.json`, `eslint.config.js` (nuevo).

**Esfuerzo:** Bajo.

### 6.2 Actualizaciones del service worker y del changelog

**Problema:**
- `registerType: 'autoUpdate'` (`vite.config.ts:9`) sin `onNeedRefresh` (`main.tsx:8-15`): la página abierta corre JS viejo sin aviso.
- `hasNewVersion` (`versionService.ts:19-23`) compara strings, no semver; `UpdateDialog` reaparece en cada carga si no se marca el checkbox (el cierre no registra la versión).
- `CacheFirst` de 30 días (`vite.config.ts:55-82`) → correcciones de PDF/audio que no llegan.

**Qué implementar:**
- Usar `registerType: 'prompt'` con `onNeedRefresh` → botón "Actualizar" que llame `updateSW()` y recargue.
- Comparar versiones con semver; registrar la versión vista al cerrar el diálogo (no solo con el checkbox).
- Reducir `maxAgeSeconds` del cache de PDF/audio (p. ej. 1-7 días) o usar `StaleWhileRevalidate` para PDFs (los himnos corregidos se actualizarían en segundo plano).

**Archivos:** `vite.config.ts`, `src/main.tsx`, `src/services/versionService.ts`, `src/components/update/UpdateDialog.tsx`.

**Esfuerzo:** Medio.

### 6.3 Doble cacheo y `no-cors`

**Problema:** `cache.ts:26-29` escribe cada archivo en `himnario-audio-pdf-v1` **y** en `audio-cache`/`pdf-cache` (el SW también cachea) → duplicación de almacenamiento. `cacheUrl` para audio usa `mode: 'no-cors'` (`:23`) → respuestas `opaque` que pueden ser 404 invisibles y se cachean como éxito; `getCacheEntries` enumera solo una caché y `clearCache` no limpia las del SW.

**Qué implementar:**
- Elegir un solo dueño de la caché de media (recomendado: el service worker con `runtimeCaching`), y que `cacheService` solo informe/gestione, no escriba en paralelo.
- Para audio, sin CORS: usar `opaque` es la única opción, pero verificar con el SW la caché (`getCached`) antes de cachear y excluir respuestas `opaque` de los cálculos de tamaño.
- Unificar la gestión de limpieza (`clearCache`/`clearAllCache`) para cubrir todas las caches.

**Archivos:** `src/services/cache.ts`, `vite.config.ts`.

**Esfuerzo:** Medio.

### 6.4 Pre-carga/revalidación de datos

**Problema:** Cachés locales (`iglesias_guardadas` en `churchService.ts:153-172`) nunca se reconcilian con la nube al volver online; `listenToOrderChanges` (`cloudOrdenService.ts:88-101`) está definido pero sin usos; el Home solo refresca con `window.focus` (`WorshipOrderHome.tsx:61-67`).

**Qué implementar:**
- Registrar un listener `online` que dispare la reconciliación de iglesias/órdenes/cantos.
- Implementar la sincronización reactiva con `onSnapshot` para las órdenes activas (cuidando el costo de reads de Firestore).
- Mostrar indicador de "sincronizando" cuando haya operaciones pendientes.

**Archivos:** `src/services/churchService.ts`, `cloudOrdenService.ts`, `src/components/orden/WorshipOrderHome.tsx`.

**Esfuerzo:** Alto.

### 6.5 Pruebas y scripts de mantenimiento

**Problema:** No hay tests. La lógica de anotaciones bíblicas (`bibleApi.ts:52-158`) y el parser de referencias (`referenceParser.ts`) son frágiles y sin cobertura.

**Qué implementar:**
- Añadir `vitest` y tests unitarios para: `referenceParser`, `extractAnnotations`/`extractRv09Annotations` (casos con versículos adyacentes, "y 10", rangos), `storage`, `versionService`.
- CI básico (GitHub Actions): `tsc --noEmit`, `eslint`, `vitest run`, `vite build`.

**Archivos:** `package.json`, `vitest.config.ts` (nuevo), `src/services/*.test.ts`.

**Esfuerzo:** Alto.

---

## Orden de ejecución sugerido

1. **Fase 1** (críticos): 1.1, 1.2, 1.4, 1.6 → 1.3, 1.5 (más grandes).
2. **Fase 2** (bugs UX): 2.1, 2.2, 2.3, 2.5, 2.4 → 2.6, 2.7.
3. **Fase 3** (rendimiento): 3.3, 3.4 → 3.1, 3.2.
4. **Fase 6** (infra rápida): 6.1, 6.2.
5. **Fase 4** (accesibilidad) y **Fase 5** (refactor) como trabajos incrementales continuos.

Cada corrección debe verificar con: `npx tsc --noEmit`, `npm run build` y, una vez instalado, `npm run lint`.
