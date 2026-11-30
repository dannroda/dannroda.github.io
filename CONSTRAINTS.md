# Constraints y Reglas de Salud — `dann.com.ar`

Última revisión: 2026-11-30

Este archivo define el contrato de calidad del proyecto. Cualquier cambio (humano o de un agente) debe cumplirlo antes de considerarse listo.

---

## 1. Piso irrenunciable (siempre exigido)

- **Sin supresiones nuevas**: no agregar `@ts-ignore`, `@ts-expect-error` ni `eslint-disable` para ocultar errores.
- **Sin trabajo incompleto**: no dejar stubs (`throw new Error('Not implemented')`), `TODO` bloqueantes ni `catch {}` vacíos (salvo `localStorage` o lecturas opcionales de archivos inexistentes).
- **Sin debilitar tests**: no usar `test.skip`, no borrar tests ni quitar assertions para poner el build en verde sin justificación explícita en el commit.
- **Sin `console.assert` como test**: toda prueba va en `tests/*.test.mjs` con `node:test` y `node:assert/strict` para que un fallo corte el proceso con exit code ≠ 0.
- **Sin secretos en el repositorio**: nunca commitear tokens, credenciales ni claves.
- **Este archivo no se debilita para que un cambio pase**: si hace falta una excepción temporal, se registra en la tabla de [Excepciones](#6-excepciones) con dueño y fecha de vencimiento (máximo 90 días).

---

## 2. Constraints verificables (con comando y umbral)

| Dimensión | Regla | Comando | Cuándo corre |
| :--- | :--- | :--- | :--- |
| **Tipos (externo)** | 0 errores en Astro y TypeScript | `npm run check` | Fin de tarea y CI |
| **Tests unitarios** | 100% en verde (≥ 14 tests) | `npm test` | Tras cambios de lógica y CI |
| **Build estático (externo)** | Compilación completa sin errores | `npm run build` | Fin de tarea y CI |
| **Sintaxis ESM** | 0 errores de sintaxis en admin, scripts y utilidades | `for f in admin/server.mjs admin/js/*.js admin/js/views/*.js scripts/*.mjs src/*.mjs src/blocks/*.mjs tests/*.mjs; do node --check "$f"; done` | Fin de tarea |
| **Seguridad de deps (externo)** | 0 vulnerabilidades `high` o `critical` | `npm audit --audit-level=high` | Al tocar `package.json` / CI |

> [!NOTE]
> Cada fila tiene un comando real ejecutable hoy. No agregar números sin una forma concreta de verificarlos.

---

## 3. Reglas de Arquitectura y Mantenibilidad

### 3.1. Simplicidad y zero-framework
- El sitio público (`src/`) y el panel local (`admin/`) se mantienen en Astro + HTML/CSS/ESM nativo, con progressive enhancement real (el sitio público debe seguir siendo legible y navegable sin JS).
- No introducir frameworks SPA, bundlers adicionales para el admin ni dependencias de runtime sin necesidad concreta.

### 3.2. Única fuente de verdad (prohibido duplicar contratos)
- **Rutas reservadas**: solo en `src/reserved.mjs` (leído por `src/pages/[lang]/[page].astro` y `admin/server.mjs`).
- **Parsers de tiendas y nombres de juego**: solo en `src/sources.mjs` (`steamId`, `itchUrl`, `githubRepo`, `assetId`, `gameSlugOk`), compartido entre `scripts/sync-games.mjs`, `src/shortcodes.mjs` y `admin/`.
- **Esquema de bloques**: solo en `src/blocks/schema.mjs` (`blocks`, `blockTypes`, `i18nTypes`, `emptyValue`), servido al admin en `/lib/schema.mjs`.
- **Helpers de `Game`**: solo en `src/games.ts` (`games`, `gameHref`, `gameYear`, `gameSub`, `gameAi`, `blurb`, `isCard`, `repoOf`, `storeName`). No reescribir esta lógica dentro de bloques `.astro`.
- **Pipeline Markdown**: `prefixBase`, `shortcodePlugin` y `markdownFeatures` viven en `src/shortcodes.mjs`. Todo lugar que renderice Markdown del sitio debe aplicar `prefixBase(base)` junto con `shortcodePlugin(base)`.

### 3.3. Estado explícito (sin máquinas de estado implícitas)
- **En `admin/`**: todo el estado vive en `admin/js/state.js` (`st`) y solo cambia mediante funciones de transición explícitas (`navigate`, `openNew`, `settle`, `setLang`, `togglePreview`, `setFull`, `setSide`, `runBusy`).
- **Prohibido mutar estado o disparar I/O dentro de `render()`**: las vistas solo leen `st` y devuelven `{ list, editor, preview }`.
- **Preview unificado**: toda comunicación con el `<iframe>` pasa por `admin/js/preview.js` usando uno de sus modos explícitos (`none`, `readonly`, `texts-visual`, `page-draft`, `blog-live`).
- **Concurrencia en el admin**: toda operación que toque git o compile (`publish`, `sync`, `restore`, `check`) pasa por `serial(...)` en `admin/server.mjs`, y el cliente bloquea escrituras y navegación mientras `st.busy` está activo.

### 3.4. I18n, HTML semántico y limpieza de código muerto
- Todo campo cuyo tipo esté en `i18nTypes` (`text`, `textarea`, `html`, `markdown`, `image`, `url`, `tags`) debe resolverse siempre con `tx(val, lang)`, `link(val, lang)` o `words(val, lang)` — nunca pasarse como string crudo.
- Un único `<main>` por página (`Base.astro` ya lo provee en `mode="page"`).
- Toda fecha visible en el sitio se formatea con `fmtDate(date, lang)` (UTC) para garantizar builds deterministas en cualquier zona horaria.
- Al migrar o borrar una funcionalidad, eliminar en el mismo cambio sus ramas muertas, selectores CSS sin uso y claves obsoletas de `content/texts.json`.

### 3.5. Seguridad operativa (`admin/server.mjs` y `src/shortcodes.mjs`)
- `admin/server.mjs` solo escucha en `127.0.0.1`, valida `Host` contra DNS rebinding, exige `x-admin-token` en `/api/*` y mantiene un tope de body HTTP (`MAX_BODY = 20 MB`, respondiendo `413`).
- Todo `slug`, ruta o nombre de archivo proveniente de requests o contenido se valida (`slugRe` / `gameSlugOk` / `pathOk`) y se comprueba que `resolve(...)` permanezca dentro del directorio destino.

### 3.6. Rendimiento, assets y legibilidad
- **Imágenes**: almacenar en `.webp` (excepto GIF animado o SVG). Objetivo ≤ 300 KB por imagen, sin archivos duplicados entre `public/games/` y `public/media/`.
- **Al cambiar extensión o nombre de un asset en `public/`**: verificar que no queden referencias rotas en `content/` ni en `dist/` (incluyendo `image` / `og:image` en `content/pages/*.json`).
- **Animaciones CSS**: `.hero-bg::before` debe mantenerse acotado al contenedor (`container-type: size`), pausado fuera del viewport y desactivado bajo `prefers-reduced-motion: reduce`.
- **Build y sync**: mantener `games()` memoizado en build (`!import.meta.env.DEV`) y los fetches independientes en `scripts/sync-games.mjs` paralelizados con `Promise.all`.
- **Legibilidad**: evitar code-golfing (líneas densas con ternarios anidados o múltiples efectos secundarios en una expresión). Si un archivo supera ~500 líneas, dividirlo por responsabilidad.

---

## 4. Métricas medidas (Ratchets — no empeorar)

Base medida el `2026-11-30`:

| Métrica | Valor hoy | Dirección |
| :--- | :--- | :--- |
| Tamaño total de `public/` | `4,1 MB` | No crecer sin nuevo contenido real |
| Imagen más pesada en `public/` | `230 KB` | ≤ `300 KB` |
| Imágenes duplicadas (hash SHA-256) en `public/` | `0` | Mantener en `0` |
| Referencias rotas a `/games/` o `/media/` en `dist/` | `0` | Mantener en `0` |
| Tests en `tests/` | `14` | No disminuir |
| Archivo fuente más largo | `462 líneas` (`admin/js/views/pages.js`) | ≤ `500 líneas` |

---

## 5. Ciclo de verificación recomendado

1. **Durante la edición**: correr `npm test` tras tocar lógica en `src/`, `scripts/` o `admin/server.mjs`.
2. **Antes de cerrar una tarea**: correr `npm test && npm run check && npm run build` y revisar `git diff` contra el Piso irrenunciable (sección 1).
3. **Al tocar `public/` o `content/`**: verificar que no haya referencias rotas en `dist/` ni imágenes sin optimizar.
4. **En CI (`.github/workflows/deploy.yml`)**: `npm test`, `npm run check` y `npm run build` bloquean el deploy.

---

## 6. Excepciones

| ID | Regla | Path | Motivo | Dueño | Vence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| — | *(sin excepciones activas)* | — | — | — | — |
