# Métodos Numéricos — Análisis Numérico

> **Aplicación web en vivo (vía principal recomendada):**  
> 👉 **[https://parranda.github.io/ProyectoAnalisisNumerico/](https://parranda.github.io/ProyectoAnalisisNumerico/)**

Sitio web estático, interactivo y didáctico desarrollado para la materia de **Análisis Numérico**. Permite explorar la teoría, cargar casos de prueba en un clic, validar datos de entrada, inspeccionar el procedimiento paso a paso y analizar tablas y gráficas de convergencia para cuatro métodos clásicos de resolución de sistemas de ecuaciones.

---

> [!IMPORTANT]
> **Advertencia importante sobre módulos ES6 (`file://`):**  
> **No abras los archivos `.html` haciendo doble clic desde el explorador de archivos (`file:///...`).**  
> La aplicación está construida con **JavaScript ES Modules** (`<script type="module">`), y los navegadores bloquean su carga sobre el protocolo `file://` por políticas de seguridad CORS.  
> Para usar el proyecto sin instalar nada abre el **[enlace público de GitHub Pages](https://parranda.github.io/ProyectoAnalisisNumerico/)**, o bien ejecútalo en local mediante un **servidor web estático** siguiendo cualquiera de las opciones de abajo.

---

## Cómo ejecutar el proyecto en local

Ubícate en la carpeta raíz del repositorio (donde se encuentra `index.html`) e inicia un servidor estático:

### Opción 1: VS Code con la extensión *Live Server*
1. Abre la carpeta del proyecto en **Visual Studio Code**.
2. Haz clic derecho sobre `index.html` y selecciona **Open with Live Server**.
3. Se abrirá automáticamente en el navegador bajo una ruta `http://127.0.0.1:5500/...`.

### Opción 2: Con Node.js (`npx serve`)
Ejecuta en una terminal dentro de la raíz del proyecto (sin necesidad de crear `package.json` ni instalar dependencias locales):

```bash
npx serve .
```

Luego abre en tu navegador la URL local indicada en consola (por ejemplo, `http://localhost:3000`).

### Opción 3: Con Python 3

```bash
python -m http.server 8000
```

Luego abre `http://localhost:8000` en el navegador.

---

## Métodos numéricos implementados

1. **Factorización LU (`lu.html`)**  
   Descomposición directa de **Doolittle con pivoteo parcial** ($P \cdot A = L \cdot U$, con diagonal unitaria en $L$) para sistemas lineales cuadrados de dimensión $2 \times 2$ a $6 \times 6$. Incluye sustitución hacia adelante ($L \cdot y = P \cdot b$) y hacia atrás ($U \cdot x = y$), detección relativa de matrices singulares ($\lvert \text{pivote} \rvert \le \varepsilon \cdot \max\lvert A \rvert$), visualización de $P, L, U, y, x$, acordeón paso a paso por columna y verificación de residuos $\lVert P \cdot A - L \cdot U \rVert_\infty$ y $\lVert A \cdot x - b \rVert_\infty$.

2. **Método de Jacobi (`jacobi.html`)**  
   Método iterativo estacionario simultáneo para sistemas lineales $A \cdot x = b$ ($2 \times 2$ a $6 \times 6$). Incorpora validación de diagonal no nula respecto a la escala de $A$, diagnóstico automático de **dominancia diagonal estricta por filas** con advertencia no bloqueante, criterio de parada por error **absoluto** o **relativo** (con respaldo automático si $\lVert x^{(k)} \rVert_\infty < \varepsilon$), corte por divergencia ($\gt 10^{15}$), tabla completa desde $k = 0$ y gráfica interactiva en escala lineal o logarítmica.

3. **Método de Gauss-Seidel y comparador (`gauss-seidel.html`)**  
   Método iterativo con actualización inmediata en el sitio de las componentes ya calculadas en la iteración actual. Incluye el modo **Comparar con Jacobi**, que ejecuta ambos algoritmos bajo exactamente los mismos parámetros, muestra una tarjeta comparativa lado a lado (estado, iteraciones, residuo y solución) y superpone ambas curvas de error en **escala logarítmica por defecto**.

4. **Método de Newton-Raphson multivariable (`newton-raphson.html`)**  
   Resolución iterativa de sistemas de ecuaciones no lineales $F(x) = 0$ de $2$ a $4$ variables ($x, y, z, w$). Analiza las expresiones y calcula simbólicamente la **matriz Jacobiana** $J(x)$ mediante `math.js` (normalizando `ln(` a `log(`), la renderiza con `KaTeX` y resuelve en cada paso el sistema lineal $J(x^{(k-1)}) \cdot \Delta^{(k)} = -F(x^{(k-1)})$ reutilizando `lu.js`. Verifica estrictamente la permanencia en el dominio real finito, permite desplegar cada fila $k \ge 1$ para inspeccionar $J(x^{(k-1)})$ y $\Delta^{(k)}$, y grafica conjuntamente $\lVert \Delta \rVert_\infty$ y $\lVert F(x) \rVert_\infty$.

---

## Características didácticas y técnicas

- **11 ejemplos precargados en 1 clic:** cubren sistemas estándar, pivoteo parcial, matrices singulares, convergencia con dominancia diagonal, divergencia iterativa, comparación Gauss-Seidel vs. Jacobi y fallos de dominio en sistemas no lineales.
- **Formato numérico cuidado:** selector dinámico de **2 a 10 decimales** que re-renderiza los resultados desde memoria sin recalcular, cambio automático a notación científica para magnitudes muy pequeñas o muy grandes, notación científica fija en normas/errores y limpieza de `-0`.
- **Entradas tolerantes y validadas:** soporte de punto o coma decimal (incluida notación científica como `1,5e-3`) en matrices, vectores y tolerancia, con mensajes claros en español ante campos vacíos o malformados.
- **Stack puro sin compilación:** HTML5 + CSS3 + JavaScript ES6+ con separación estricta entre lógica matemática pura (`js/methods/`) e interfaz (`js/ui/` y `js/pages/`), empleando rutas relativas compatibles con GitHub Pages.
- **Librerías vía CDN (jsDelivr):**
  - `math.js` `13.2.0` — parseo, evaluación y derivación simbólica en Newton-Raphson.
  - `Chart.js` `4.4.7` — gráficas de convergencia de una y dos series.
  - `KaTeX` `0.16.11` — renderizado de fórmulas teóricas y matriz Jacobiana simbólica.

---

## Estructura del proyecto

```text
/
├── index.html              # Inicio y menú de los 4 métodos
├── lu.html                 # Factorización LU
├── jacobi.html             # Método de Jacobi
├── gauss-seidel.html       # Gauss-Seidel + comparador con Jacobi
├── newton-raphson.html     # Newton-Raphson no lineal
├── css/
│   └── styles.css          # Estilos base y diseño responsive
├── js/
│   ├── methods/            # Algoritmos matemáticos puros (sin DOM ni mutación)
│   │   ├── lu.js
│   │   ├── jacobi.js
│   │   ├── gaussSeidel.js
│   │   └── newtonRaphson.js
│   ├── pages/              # Controladores por página
│   │   ├── luPage.js
│   │   ├── jacobiPage.js
│   │   ├── gaussSeidelPage.js
│   │   └── newtonRaphsonPage.js
│   ├── ui/                 # Componentes reutilizables de interfaz
│   │   ├── matrixInput.js
│   │   ├── tables.js
│   │   └── charts.js
│   └── utils.js            # Normas, clonación, validación y formato numérico
└── README.md               # Enlace público, aviso de ES Modules y guía de uso
```
