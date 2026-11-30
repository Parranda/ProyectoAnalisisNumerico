# Plan de tareas (`task.md`): Página web de Métodos Numéricos

Lista de verificación ordenada secuencialmente por fases a partir de `spec.md`.

## Fase 1: Base, estilos y utilidades

- [x] **1.1 Estructura HTML y navegación:** crear `index.html`, `lu.html`, `jacobi.html`, `gauss-seidel.html` y `newton-raphson.html` con barra de navegación superior, secciones base (teoría, formulario, resultados) y rutas estrictamente relativas (`./css/...`, `./js/...`).
- [x] **1.2 Verificación y carga de CDNs:** comprobar que cada URL exacta responda HTTP `200` (con `curl -I` o en el navegador) antes de enlazarla en los HTML:
  - `math.js` `13.2.0`: `https://cdn.jsdelivr.net/npm/mathjs@13.2.0/lib/browser/math.js`
  - `Chart.js` `4.4.7`: `https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js` (si no existe, verificar y usar `https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.js`)
  - `KaTeX` `0.16.11` (JS y CSS): `https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js` y `https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css`
  - Cargar en cada página solo las librerías que necesite, con `<script>` clásico (sin `async`) al final del `<body>` y justo antes del `<script type="module">` de la página.
- [x] **1.3 Estilos base (`css/styles.css`):** definir diseño limpio y responsive (escritorio y móvil), tarjetas de resumen, badges de estado y dominancia diagonal, acordeones, contenedores de tabla con `overflow-x: auto`, scroll vertical con altura máxima, encabezados fijos (`position: sticky`) y resaltado de la última iteración.
- [x] **1.4 Utilidades numéricas (`js/utils.js`):** implementar `EPSILON = 1e-12`, clonación profunda de matrices/vectores, norma infinito vectorial y matricial, `parseDecimalInput` (soporte de coma decimal y `1,5e-3`, rechazo de vacíos, separadores múltiples y no finitos), formato numérico con decimales configurables, cambio automático a notación científica ($0 < \lvert \text{val} \rvert < 10^{-4}$ o $\lvert \text{val} \rvert \ge 10^{6}$), notación científica fija (`toExponential(3)`) para errores/residuos y limpieza de `-0`.

## Fase 2: Factorización LU y entrada reutilizable

- [x] **2.1 Algoritmo puro (`js/methods/lu.js`):** implementar Doolittle con pivoteo parcial ($P \cdot A = L \cdot U$) sin mutar entradas, detección de matriz singular con pivote relativo a `maxAbs` ($\lvert \text{pivote} \rvert \le \varepsilon \cdot \text{maxAbs}$), sustitución hacia adelante y hacia atrás, registro de `steps` hasta la columna fallida y verificación relativa ($\lVert P \cdot A - L \cdot U \rVert_\infty \le 10^{-9} \cdot \lVert P \cdot A \rVert_\infty$) siguiendo el contrato de la sección 4.5.
- [x] **2.2 Componente de entrada (`js/ui/matrixInput.js`):** crear generador y lector dinámico de matrices $A$, vectores $b$ y $x^{(0)}$ usando `<input type="text" inputmode="decimal">` con `<label>` o `aria-label` accesibles y validación vía `parseDecimalInput`.
- [x] **2.3 Controlador LU (`js/pages/luPage.js`):** conectar `lu.html`, renderizar teoría en KaTeX, cargar los 3 ejemplos precargados (estándar $2 \times 2$, pivoteo $3 \times 3$, singular), mostrar tarjeta de resumen, matrices $P, L, U$, vectores $y, x$, acordeón paso a paso y re-renderizar desde memoria al cambiar los decimales.

## Fase 3: Jacobi, Gauss-Seidel, tablas, gráficas y comparador

- [x] **3.1 Algoritmos iterativos (`js/methods/jacobi.js` y `js/methods/gaussSeidel.js`):** implementar ambos métodos sin mutar entradas, validando diagonal no nula respecto a `maxAbs` y `errorType` en `['absolute', 'relative']`. Incluir detección de dominancia diagonal estricta por filas (`diagonallyDominant` + advertencia no bloqueante), fallback a error absoluto si $\lVert x^{(k)} \rVert_\infty < \varepsilon$, corte por divergencia ($10^{15}$ o no finito sin agregar el paso fallido), residuo final $\lVert A \cdot x - b \rVert_\infty$ e invariante `iterations = history.length - 1` (salvo en `'invalid'`).
- [x] **3.2 Componentes de salida (`js/ui/tables.js` y `js/ui/charts.js`):**
  - `tables.js`: renderizar tablas desde $k = 0$ con `textContent`, encabezados fijos, fila final destacada y soporte para filas desplegables (usado en Newton-Raphson).
  - `charts.js`: gestionar `chart.destroy()` antes de redibujar, manejo de $0$ puntos graficables ocultando el `<canvas>` con mensaje informativo, toggle lineal/logarítmico con acotación `Math.max(error, 1e-16)` y aviso cuando el error llega a $0$, y soporte multiserie alineando longitudes distintas con `null` y `spanGaps: false`.
- [x] **3.3 Controlador Jacobi (`js/pages/jacobiPage.js`):** mapear el selector en español (`Absoluto` / `Relativo`) a `'absolute' | 'relative'`, cargar los 2 ejemplos precargados (convergente $3 \times 3$ DD y divergente $2 \times 2$), renderizar tarjeta de resumen (con badge DD y residuo), tabla, gráfica y re-render por cambio de decimales.
- [x] **3.4 Controlador Gauss-Seidel y comparador (`js/pages/gaussSeidelPage.js`):** conectar `gauss-seidel.html`, mapear `errorType`, cargar los 2 ejemplos precargados (convergente $3 \times 3$ y comparador $3 \times 3$ con $\rho(T_J) = 1.6$ y $\rho(T_{GS}) \approx 0.72$), e implementar el botón **Comparar con Jacobi** con tarjeta lado a lado y gráfica superpuesta en escala logarítmica por defecto.

## Fase 4: Newton-Raphson para sistemas no lineales

- [x] **4.1 Algoritmo puro (`js/methods/newtonRaphson.js`):**
  - Normalizar `ln(` a `log(` con `/\bln\s*\(/gi` y parsear con `math.parse`.
  - Validar `SymbolNode` contra variables activas y constantes (`pi`, `e`, `tau`, `phi`), excluyendo el nodo `fn` de cada `FunctionNode`.
  - Derivar el Jacobiano simbólico con `math.derivative`, generar LaTeX con `math.simplify(d).toTex()` (fallback `d.toTex()`) y compilar $F$ y $J$ una sola vez antes del bucle.
  - Aplicar reglas de dominio real finito (`typeof val === 'number' && Number.isFinite(val)`): si $\lVert F(x^{(0)}) \rVert_\infty < \text{tol}$, converger en $k = 0$ sin evaluar ni factorizar $J$; si falla dominio en $F(x^{(0)})$ o $J(x^{(0)})$, retornar `'invalid'` con `history: []`.
  - En cada iteración $k \ge 1$, resolver $J(x^{(k-1)}) \cdot \Delta = -F(x^{(k-1)})$ reutilizando `lu.js`, actualizar $x^{(k)}$, evaluar $F(x^{(k)})$, verificar dominio y cota de divergencia ($10^{15}$), registrar la entrada en `history` con `jacobianUsed` y `delta`, y revisar criterio de parada o `maxIter`. **Evaluar $J(x^{(k)})$ únicamente si el bucle va a continuar** al paso $k + 1$ (si falla su dominio, conservar la entrada válida $k$ en `history` y retornar `'diverged'`).
  - Garantizar la invariante `iterations = history.length - 1` en todo estado distinto de `'invalid'`.
- [x] **4.2 Controlador Newton-Raphson (`js/pages/newtonRaphsonPage.js`):** conectar `newton-raphson.html`, incluir guía de sintaxis, leer funciones sin normalizar comas, cargar los **4 ejemplos precargados** (sistema cuadrático, con `ln(x)`, Jacobiano singular y divergencia por dominio `ln(x)`, `y - 1` con $x^{(0)} = [10, 1]$), renderizar el Jacobiano simbólico en KaTeX, mostrar tabla con acordeón/desplegable por iteración $k \ge 1$ para `jacobianUsed` y `delta`, y gráfica dual de $\lVert \Delta \rVert_\infty$ y $\lVert F(x) \rVert_\infty$.

## Fase 5: Revisión final, despliegue y documentación
Nota IMPORTANTE: Todo lo que necesite github debes de guíar al usuario ya que no se te dará acceso, por lo tanto, no intentes subir el proyecto a github ya que no lo harás.

- [x] **5.1 Pruebas funcionales en navegador local:** ejecutar la app sobre servidor estático (`Live Server` o `npx serve .`) y comprobar:
  - Los 11 ejemplos precargados de la sección 5 de `spec.md`, verificando especialmente el cuarto ejemplo de Newton (`ln(x)`, `y - 1` en $[10, 1]$) para confirmar `'diverged'` por dominio en $k = 1$ (`iterations = 0`) y el mensaje de $0$ puntos graficables.
  - Entradas con coma decimal (`1,5e-3`) en campos numéricos y rechazo correcto de entradas malformadas (`1.200,5`, celdas vacías, sintaxis inválida en Newton).
  - Cambio del selector de decimales sin recalcular ni mostrar `"-0.000000"`.
  - Uso cómodo y legible en pantalla móvil y escritorio.
- [ ] **5.2 Auditoría de rutas y despliegue en GitHub Pages:**
  - Revisar todos los HTML, CSS e `import` para confirmar que no queden rutas absolutas (`/...`), solo relativas (`./css/...`, `./js/...`) compatibles con la subruta `/nombre-repo/`. *(Auditoría local completada; pendiente activar despliegue en GitHub).*
  - Crear un repositorio **público** en GitHub y subir el proyecto verificando que `index.html`, `css/` y `js/` queden directamente en la raíz (no dentro de una subcarpeta).
  - Ir a **Settings → Pages → Build and deployment**, elegir **Source: Deploy from a branch**, seleccionar la rama `main` y la carpeta `/ (root)`, y hacer clic en **Save**.
  - Confirmar en la pestaña **Actions** que el workflow `pages-build-deployment` finalice en verde. *(Alternativa si el repositorio debe ser privado: conectar el repo a Netlify o Vercel dejando el comando de build vacío y el directorio de publicación en `.`, o subir la carpeta con Netlify Drop).*
- [ ] **5.3 Verificación en producción (URL pública):**
  - Abrir el enlace generado en **Settings → Pages** (`tu-usuario.github.io/nombre-repo/`).
  - Recorrer las 4 páginas con DevTools abierto en **Console** y **Network**, ejecutando al menos un ejemplo precargado por método.
  - Confirmar que HTML, CSS, módulos JS y librerías CDN respondan `200`, sin errores `404` ni fallos de carga de módulos.
- [x] **5.4 Documentación final (`README.md`):**
  - Colocar en la parte superior la URL pública verificada de GitHub Pages como vía principal para abrir el proyecto.
  - Agregar una advertencia visible de que abrir los archivos `.html` con doble clic (`file://`) no funciona por restricciones de ES Modules y explicar cómo ejecutarlo en local con servidor estático (`Live Server` o `npx serve .`).
  - Resumir brevemente los 4 métodos implementados y hacer `commit`/`push` final. *(Archivo `README.md` redactado; pendiente `commit`/`push` final por parte del usuario).*