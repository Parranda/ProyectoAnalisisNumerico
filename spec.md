# Especificación del proyecto: Página web de Métodos Numéricos

**Materia:** Análisis Numérico

**Stack:** HTML5 + CSS3 + JavaScript (ES6+), sin backend ni paso de build

**Librerías:** math.js (`13.2.0`), Chart.js (`4.4.7`), KaTeX (`0.16.11`)

## 1. Objetivo y alcance

Construir un sitio web estático, interactivo y didáctico que implemente y explique cuatro métodos numéricos:

1. Factorización LU (Doolittle con pivoteo parcial)

2. Método de Jacobi

3. Método de Gauss-Seidel (con comparador frente a Jacobi)

4. Método de Newton-Raphson para sistemas no lineales

**Incluye:** teoría breve con fórmulas en KaTeX, carga de ejemplos en un clic, entrada validada de datos, procedimiento paso a paso, tablas de iteraciones, gráficas de convergencia y mensajes claros ante errores o casos especiales.

**No incluye:** backend, base de datos, cuentas de usuario ni compilación (`npm`/bundler).

## 2. Stack y reglas de despliegue

| Librería | Versión CDN | URL exacta (jsDelivr) | Uso |
| --- | --- | --- | --- |
| **math.js** | `13.2.0` | `https://cdn.jsdelivr.net/npm/mathjs@13.2.0/lib/browser/math.js` | Parseo, evaluación y derivación simbólica (`math.derivative`) |
| **Chart.js** | `4.4.7` | `https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js` (usar `chart.umd.js` si el `.min.js` no responde `200`) | Gráficas de convergencia (una o dos series) |
| **KaTeX (JS)** | `0.16.11` | `https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js` | Renderizado de fórmulas y matriz Jacobiana |
| **KaTeX (CSS)** | `0.16.11` | `https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css` | Estilos obligatorios de KaTeX |

* Verificar antes de implementar que cada URL de CDN responda HTTP `200` (mediante `curl -I` o directamente en el navegador).

* Cargar solo las librerías que cada página use mediante `<script>` clásicos (sin `async`) al final del `<body>`, justo antes del `<script type="module">` de la página.

* Usar exclusivamente **rutas relativas** (`./css/...`, `./js/...`, nunca `/...`) para que funcione bajo `/nombre-repo/` en GitHub Pages.

* Probar en local con servidor estático (`Live Server` o `npx serve .`), ya que ES Modules no corre en `file://`.

* Incluir en la parte superior del `README.md` el enlace público de GitHub Pages como forma recomendada de ver la aplicación, junto con una advertencia clara de que abrir los archivos `.html` con doble clic (`file://`) no funciona por restricciones de ES Modules y requiere servidor estático en local.

## 3. Estructura de archivos

```text
/
├── index.html              # Inicio y menú de los 4 métodos
├── lu.html                 # Factorización LU
├── jacobi.html             # Método de Jacobi
├── gauss-seidel.html       # Gauss-Seidel + comparador con Jacobi
├── newton-raphson.html     # Newton-Raphson no lineal
├── css/
│   └── styles.css          # Diseño limpio y responsive
├── js/
│   ├── methods/            # Algoritmos puros (sin acceso al DOM ni mutación de entradas)
│   │   ├── lu.js
│   │   ├── jacobi.js
│   │   ├── gaussSeidel.js
│   │   └── newtonRaphson.js
│   ├── pages/              # Controladores que conectan cada HTML con methods/ y ui/
│   │   ├── luPage.js
│   │   ├── jacobiPage.js
│   │   ├── gaussSeidelPage.js
│   │   └── newtonRaphsonPage.js
│   ├── ui/
│   │   ├── matrixInput.js  # Generación y lectura de matrices/vectores
│   │   ├── tables.js       # Render de tablas con encabezados fijos
│   │   └── charts.js       # Gráficas con Chart.js (destroy, escala log y 0 puntos)
│   └── utils.js            # Normas, clonación, parseDecimalInput, formato y EPSILON
└── README.md               # Enlace público, aviso de ES Modules y guía de uso
```

## 4. Requisitos funcionales por método

Todos los algoritmos operan sobre copias internas (sin mutar entradas), usan $\varepsilon = 10^{-12}$ (`EPSILON = 1e-12`, aplicado de forma relativa a la escala `maxAbs` en matrices y pivotes) y siguen el contrato compacto de la sección 4.5.

### 4.1 Factorización LU (`lu.html`)

* **Entrada:** tamaño $n$ (entero de $2$ a $6$), matriz $A$ ($n \times n$) y vector $b$ ($n$).

* **Algoritmo:** Doolittle con pivoteo parcial ($P \cdot A = L \cdot U$, diagonal de $L$ igual a $1$), sustitución hacia adelante ($L \cdot y = P \cdot b$) y sustitución hacia atrás ($U \cdot x = y$).

* **Validaciones:** celdas completas, numéricas y finitas. Si `maxAbs === 0` o el pivote tras intercambiar filas cumple $\lvert \text{pivote} \rvert \le \varepsilon \cdot \text{maxAbs}$, detener e informar matriz singular mostrando los pasos realizados hasta la columna que falló.

* **Salida didáctica:**

  * Tarjeta de resumen con solución $x$, indicador de si hubo pivoteo y residuos $\lVert P \cdot A - L \cdot U \rVert_\infty$ y $\lVert A \cdot x - b \rVert_\infty$ (verificación correcta si $\lVert P \cdot A - L \cdot U \rVert_\infty \le 10^{-9} \cdot \lVert P \cdot A \rVert_\infty$).

  * Matrices $P$, $L$, $U$ y vectores $y$, $x$.

  * Acordeón o lista paso a paso por columna: pivote elegido, intercambio de filas, multiplicadores y estado intermedio de $U$.

### 4.2 Método de Jacobi (`jacobi.html`)

* **Entrada:** $n$ ($2$ a $6$), $A$, $b$, vector inicial $x^{(0)}$ (por defecto ceros), tolerancia $\text{tol} > 0$ (por defecto $10^{-6}$), `maxIter` entero en $[1, 1000]$ (por defecto $100$) y selector de tipo de error (`Absoluto` por defecto o `Relativo`; la UI mapea estas etiquetas a `'absolute' | 'relative'`).

* **Algoritmo:** registra $k = 0$ (`error = null`) e itera:

$$
x_i^{(k)} = \frac{b_i - \sum_{j \neq i} a_{ij} x_j^{(k-1)}}{a_{ii}}
$$

* **Criterios de parada y divergencia:**

  * Parada: $\lVert x^{(k)} - x^{(k-1)} \rVert_\infty < \text{tol}$ (o dividido por $\lVert x^{(k)} \rVert_\infty$ si `errorType === 'relative'`, con fallback a absoluto si $\lVert x^{(k)} \rVert_\infty < \varepsilon$), o al llegar a `maxIter`.

  * Corte por divergencia: si algún valor no es finito o el error supera $10^{15}$, detener sin incluir esa iteración fallida en la tabla.

* **Validaciones:** diagonal no nula respecto a la escala ($\lvert a_{ii} \rvert > \varepsilon \cdot \text{maxAbs}$) y `errorType` en `['absolute', 'relative']`. Si no cumple dominancia diagonal estricta por filas ($\lvert a_{ii} \rvert > \sum_{j \neq i} \lvert a_{ij} \rvert$), mostrar advertencia no bloqueante: *"La matriz no es estrictamente diagonalmente dominante; no se garantiza convergencia"*.

* **Salida didáctica:**

  * Tarjeta de resumen: estado (convergió / máximo de iteraciones / divergió), solución $x$, iteraciones, residuo final $\lVert A \cdot x - b \rVert_\infty$ y badge de dominancia diagonal.

  * Tabla desde $k = 0$ ($k$, $x$, error).

  * Gráfica de error vs. iteración desde $k = 1$ con botón para alternar escala lineal y logarítmica.

### 4.3 Método de Gauss-Seidel y comparador (`gauss-seidel.html`)

* Mismas entradas, validaciones, corte por divergencia y salidas que Jacobi, actualizando $x_i^{(k)}$ en el sitio ($j < i$ usa los valores ya calculados en la iteración $k$):

$$
x_i^{(k)} = \frac{b_i - \sum_{j < i} a_{ij} x_j^{(k)} - \sum_{j > i} a_{ij} x_j^{(k-1)}}{a_{ii}}
$$

* **Botón "Comparar con Jacobi":** ejecuta ambos métodos con los mismos datos y muestra:

  * Tarjeta comparativa lado a lado (estado, iteraciones y solución de cada método).

  * Gráfica superpuesta en **escala logarítmica por defecto** (para que una serie divergente no aplaste a la convergente). Si las series tienen distinta longitud, alinear el eje X hasta el máximo de iteraciones rellenando con `null` y `spanGaps: false`.

### 4.4 Newton-Raphson para sistemas no lineales (`newton-raphson.html`)

* **Entrada:** $n$ ($2$ a $4$), funciones $f_1, \dots, f_n$ (máx. $200$ caracteres, variables fijas $x, y, z, w$), vector inicial $x^{(0)}$ (por defecto $[1, \dots, 1]$), $\text{tol}$ ($10^{-6}$) y `maxIter` ($50$, rango $[1, 1000]$). Mostrar guía breve de sintaxis junto a los campos (`^`, `2x`, `sin`, `cos`, `exp`, `ln`, `sqrt`, `pi`, `e`).

* **Algoritmo:**

  * Normalizar `ln(` a `log(` con `/\bln\s*\(/gi` antes de parsear.

  * Parsear con `math.parse` y derivar el Jacobiano simbólico $J(x)$ con `math.derivative` dentro de `try/catch`.

  * Validar que los `SymbolNode` pertenezcan solo a las variables activas o constantes permitidas (`pi`, `e`, `tau`, `phi`), **excluyendo el nodo `fn` de cada `FunctionNode`** para no rechazar nombres de funciones como `sin` o `sqrt`.

  * Compilar $F$ y $J$ una sola vez antes del bucle. Para mostrar $J(x)$ en KaTeX, intentar `math.simplify(d).toTex()` con fallback a `d.toTex()`.

  * **Reglas de dominio real finito:** cada evaluación de $F$ y $J$ debe cumplir `typeof val === 'number' && Number.isFinite(val)` (atrapando `NaN`, `Infinity` y objetos `Complex`). Si $\lVert F(x^{(0)}) \rVert_\infty < \text{tol}$, retornar convergido en $k = 0$ sin evaluar ni factorizar el Jacobiano. En caso contrario, evaluar $J(x^{(0)})$; si $F(x^{(0)})$ o $J(x^{(0)})$ fallan por dominio, retornar `status: 'invalid'` con `history: []`. Si un fallo de dominio ocurre en una iteración $k \ge 1$, retornar `status: 'diverged'`.

  * **Orden de evaluación en cada iteración $k \ge 1$:** resolver $J(x^{(k-1)}) \cdot \Delta = -F(x^{(k-1)})$ reutilizando `lu.js`, actualizar $x^{(k)} = x^{(k-1)} + \Delta$, evaluar $F(x^{(k)})$ verificando dominio real finito y cota de divergencia ($10^{15}$), registrar la entrada $k$ en `history` con `jacobianUsed` ($J(x^{(k-1)})$) y `delta` ($\Delta$), y revisar el criterio de parada o `maxIter`. **Evaluar $J(x^{(k)})$ únicamente si el bucle va a continuar** a la iteración $k + 1$ (así una raíz en el borde del dominio no se reporta falsamente como divergencia). Si al preparar el paso $k + 1$ falla el dominio de $J(x^{(k)})$, conservar la entrada válida $k$ en `history` y retornar `status: 'diverged'`.

  * Parada: $\lVert \Delta \rVert_\infty < \text{tol}$ o $\lVert F(x^{(k)}) \rVert_\infty < \text{tol}$ (registrando `stoppedBy`: `'delta'`, `'fx'` o `'both'`). Detener si el Jacobiano es singular (`status: 'singular'`), si sale del dominio real finito o si alguna norma supera $10^{15}$ (`status: 'diverged'`).

* **Salida didáctica:**

  * Matriz Jacobiana simbólica renderizada con KaTeX.

  * Tarjeta de resumen (solución $x$, iteraciones, criterio de parada y $\lVert F(x) \rVert_\infty$).

  * Tabla desde $k = 0$ ($k$, $x$, $F(x)$, $\lVert \Delta \rVert_\infty$, $\lVert F(x) \rVert_\infty$), con fila desplegable en cada $k \ge 1$ para inspeccionar `jacobianUsed` ($J(x^{(k-1)})$ evaluado) y `delta` ($\Delta$) que generaron $x^{(k)}$.

  * Gráfica de convergencia con $\lVert \Delta \rVert_\infty$ y $\lVert F(x) \rVert_\infty$ desde $k = 1$ (escala lineal y logarítmica).

### 4.5 Contrato compacto de retornos

Para mantener alineados `js/methods/` y `js/pages/`:

```js
// lu.js
luDecomposition(A, b) -> {
  status,                        // 'ok' | 'singular' | 'invalid'
  P, L, U, y, x, pivoted,        // null (y pivoted: false) si 'invalid' o 'singular'
  steps: [{ col, pivotRow, swapped, multipliers, matrixSnapshot }],
  verification: { PA, LU, factorResidual, solutionResidual, ok }, // null si falla
  error,                         // string | null
  warnings                       // string[]
}

// jacobi.js y gaussSeidel.js
// errorType acepta solo 'absolute' | 'relative' (la UI mapea sus etiquetas en espanol)
jacobi(A, b, x0, tol, maxIter, errorType = 'absolute') -> {
  status,                        // 'converged' | 'max_iter' | 'diverged' | 'invalid'
  solution, iterations, converged,
  diagonallyDominant,            // boolean
  residual,                      // ||A*x - b||_inf o null si no hay solucion/aproximacion
  history: [{ k, x, error }],    // inicia en k = 0 con error: null
  error,                         // string | null
  warnings                       // string[]
}

// newtonRaphson.js
newtonRaphson(funcs, vars, x0, tol, maxIter) -> {
  status,                        // 'converged' | 'max_iter' | 'diverged' | 'singular' | 'invalid'
  jacobianSymbolic,              // string[][] en LaTeX | null si falla antes de derivar
  solution, iterations, converged,
  stoppedBy,                     // 'delta' | 'fx' | 'both' | null
  history: [{
    k, x, fx,
    deltaNorm,                   // null en k = 0
    fxNorm,
    jacobianUsed,                // J(x^(k-1)) evaluada | null en k = 0
    delta                        // vector Delta del paso k | null en k = 0
  }],
  error,                         // string | null
  warnings                       // string[]
}
```

* **Reglas comunes:** salvo cuando `status === 'invalid'`, en los métodos iterativos siempre se cumple `iterations = history.length - 1`. En `'invalid'` se retorna `solution: null`, `iterations: 0` y `history: []`. En `'diverged'` o `'singular'` se retorna `solution: null` y se conservan en `history` únicamente las iteraciones válidas previas al fallo (el paso fallido nunca se agrega). En `'max_iter'`, `solution` guarda la última aproximación $x^{(\text{maxIter})}$.

## 5. Catálogo de ejemplos precargados

Cada página incluye un selector o botones de carga rápida para probar todos los escenarios en vivo sin digitar a mano:

| Página | Ejemplo | Datos de entrada | Comportamiento esperado |
| --- | --- | --- | --- |
| **LU** | Estándar $2 \times 2$ | `A=[[2,1],[1,3]]`, `b=[3,5]` | $x = [0.8, 1.4]$, sin pivoteo |
| **LU** | Pivoteo parcial $3 \times 3$ | `A=[[0,1,2],[2,1,1],[1,3,1]]`, `b=[8,7,10]` | $x = [1, 2, 3]$, muestra intercambios de filas |
| **LU** | Matriz singular | `A=[[1,2],[2,4]]`, `b=[3,6]` | Detecta pivote nulo y muestra dónde falló |
| **Jacobi** | Convergente $3 \times 3$ (DD) | `A=[[10,-1,2],[-1,11,-1],[2,-1,10]]`, `b=[6,22,-10]`, `x0=[0,0,0]` | Converge a $[1, 2, -1]$, badge DD activo |
| **Jacobi** | Divergente $2 \times 2$ | `A=[[1,2],[3,1]]`, `b=[3,4]`, `x0=[0,0]` | Advertencia no DD + corte por divergencia |
| **Gauss-Seidel** | Convergente $3 \times 3$ | Mismo $3 \times 3$ de Jacobi | Converge a $[1, 2, -1]$ en menos iteraciones que Jacobi |
| **Gauss-Seidel** | Comparador $3 \times 3$ (J diverge / GS converge) | `A=[[1,0.8,0.8],[0.8,1,0.8],[0.8,0.8,1]]`, `b=[2.6,2.6,2.6]`, `x0=[0,0,0]` | Solución $[1, 1, 1]$; GS converge ($\rho \approx 0.72$), Jacobi diverge ($\rho = 1.6$) |
| **Newton** | Sistema cuadrático | `x^2 + y^2 - 4`, `x*y - 1`, `x0=[2, 0.5]` | Converge a $[1.931852, 0.517638]$ |
| **Newton** | Con `ln(x)` | `ln(x) - y`, `x^2 + y - 1`, `x0=[1.5, 0.5]` | Normaliza `ln(` y converge a $[1, 0]$ |
| **Newton** | Jacobiano singular | `x^2 + y^2 - 4`, `x*y - 1`, `x0=[1, 1]` | Reporta Jacobiano singular en $k = 1$ |
| **Newton** | Divergencia por dominio | `ln(x)`, `y - 1`, `x0=[10, 1]` | Primer paso lleva a $x \approx [-13.0259, 1]$, `log` sale del dominio real y corta con `'diverged'` en $k = 1$ (`iterations = 0`, aviso de $0$ puntos graficables) |

## 6. Interfaz, formato numérico y estabilidad en vivo

* **Layout consistente por método:** navegación superior, explicación teórica y fórmulas (KaTeX), formulario con botones **Calcular**, **Limpiar** y **Ejemplos** más selector de decimales ($2$ a $10$, por defecto $6$), tarjeta de resumen, procedimiento/tabla y gráfica.

* **Entradas numéricas tolerantes:** usar `<input type="text" inputmode="decimal">` en matrices, vectores y tolerancia. El helper `parseDecimalInput` limpia espacios, acepta una coma decimal (incluida notación científica como `1,5e-3`) y rechaza vacíos, separadores múltiples (`1.200,5`) o no finitos. Los campos de funciones de Newton **no** normalizan comas.

* **Formato de salida:**

  * Errores, normas y residuos en notación científica (`toExponential(3)`), salvo el $0$ exacto.

  * Valores de $x$, $F(x)$ y matrices con los decimales elegidos (cambiando a notación científica si $0 < \lvert \text{val} \rvert < 10^{-4}$ o $\lvert \text{val} \rvert \ge 10^{6}$).

  * Limpiar `-0` tras redondear para nunca mostrar `"-0.000000"`.

  * Cambiar los decimales re-renderiza el resultado en memoria sin recalcular.

* **Tablas y gráficas legibles:**

  * Tablas dentro de contenedor con `overflow-x: auto`, altura máxima con scroll vertical y encabezado fijo (`position: sticky`), destacando visualmente la última iteración.

  * En `Chart.js`: destruir la instancia anterior (`chart.destroy()`) antes de redibujar; si hay $0$ puntos graficables, ocultar el `<canvas>` y mostrar un mensaje; en escala logarítmica usar `Math.max(error, 1e-16)` y avisar si el error llega a $0$.

* **Seguridad básica y responsive:** insertar entradas del usuario con `textContent` (no `innerHTML`), usar `katex.render(tex, el, { throwOnError: false })` y asegurar buena lectura en escritorio y móvil.

## 7. Plan de trabajo y verificación final

1. **Base:** estructura HTML/CSS con rutas relativas, verificación HTTP `200` de URLs exactas de CDN y `js/utils.js`.

2. **Factorización LU:** `lu.js`, `matrixInput.js` y `luPage.js` con sus 3 ejemplos.

3. **Jacobi, Gauss-Seidel y comparador:** `jacobi.js`, `gaussSeidel.js`, `tables.js`, `charts.js` y páginas.

4. **Newton-Raphson:** `newtonRaphson.js` (reutilizando `lu.js`) y `newtonRaphsonPage.js` con sus 4 ejemplos.

5. **Revisión y despliegue:** probar en el navegador los 11 ejemplos de la sección 5 más entradas con coma decimal, expresiones inválidas, fallos de dominio y vista móvil; redactar `README.md` con el enlace público y el aviso de ES Modules; subir a GitHub Pages y verificar que carguen CSS, JS y librerías desde la URL pública.