/**
 * Método de Newton-Raphson multivariable para sistemas de ecuaciones no lineales F(x) = 0.
 * Módulo matemático puro: sin acceso al DOM y sin mutar arreglos o vectores de entrada.
 * Reutiliza la factorización LU con pivoteo parcial (lu.js) para resolver J(x) · Δ = -F(x).
 */

import { luDecomposition } from './lu.js';
import {
  DIVERGENCE_LIMIT,
  cleanZero,
  isRealFiniteNumber,
  cloneMatrix,
  cloneVector,
  normInfVector
} from '../utils.js';

const ALLOWED_CONSTANTS = new Set(['pi', 'e', 'tau', 'phi']);

const DISALLOWED_META_FUNCTIONS = new Set([
  'import',
  'createUnit',
  'evaluate',
  'parse',
  'simplify',
  'derivative',
  'compile',
  'config',
  'help',
  'parser'
]);

const IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/**
 * Construye un resultado con estado 'invalid' respetando el contrato de la sección 4.5 de spec.md.
 * @param {string} error
 * @param {string[][] | null} [jacobianSymbolic=null]
 * @param {string[]} [warnings=[]]
 */
function buildInvalidResult(error, jacobianSymbolic = null, warnings = []) {
  return {
    status: 'invalid',
    jacobianSymbolic,
    solution: null,
    iterations: 0,
    converged: false,
    stoppedBy: null,
    history: [],
    error,
    warnings
  };
}

/**
 * Valida las estructuras y rangos de los argumentos de entrada de Newton-Raphson.
 * @param {unknown} funcs
 * @param {unknown} vars
 * @param {unknown} x0
 * @param {unknown} tol
 * @param {unknown} maxIter
 * @returns {string | null}
 */
function validateNewtonInputs(funcs, vars, x0, tol, maxIter) {
  if (!Array.isArray(funcs) || funcs.length < 2 || funcs.length > 4) {
    return 'El sistema debe contener entre 2 y 4 funciones no lineales.';
  }

  const n = funcs.length;

  for (let i = 0; i < n; i += 1) {
    const raw = funcs[i];
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      return `La función f_${i + 1} no puede estar vacía.`;
    }
    if (raw.length > 200) {
      return `La función f_${i + 1} excede el límite máximo de 200 caracteres.`;
    }
  }

  if (!Array.isArray(vars) || vars.length !== n) {
    return `El arreglo de variables debe contener exactamente ${n} nombres.`;
  }

  const seenVars = new Set();
  for (let i = 0; i < n; i += 1) {
    const v = vars[i];
    if (typeof v !== 'string' || !IDENTIFIER_REGEX.test(v)) {
      return `El nombre de variable en la posición ${i + 1} no es válido.`;
    }
    if (ALLOWED_CONSTANTS.has(v)) {
      return `La variable "${v}" colisiona con una constante matemática reservada.`;
    }
    if (seenVars.has(v)) {
      return `La variable "${v}" está duplicada en la definición del sistema.`;
    }
    seenVars.add(v);
  }

  if (!Array.isArray(x0) || x0.length !== n) {
    return `El vector inicial x⁽⁰⁾ debe tener exactamente ${n} componentes.`;
  }

  for (let i = 0; i < n; i += 1) {
    if (!isRealFiniteNumber(x0[i])) {
      return `La componente inicial ${vars[i]}⁽⁰⁾ no es un número real finito válido.`;
    }
  }

  if (!isRealFiniteNumber(tol) || tol <= 0) {
    return 'La tolerancia (tol) debe ser un número real finito estrictamente mayor que 0.';
  }

  if (typeof maxIter !== 'number' || !Number.isInteger(maxIter) || maxIter < 1 || maxIter > 1000) {
    return 'El número máximo de iteraciones (maxIter) debe ser un entero entre 1 y 1000.';
  }

  return null;
}

/**
 * Recorre el AST de una expresión parseada con math.js verificando que:
 * - No existan asignaciones, bloques ni estructuras no escalares.
 * - Los nodos de función correspondan a funciones matemáticas reconocidas.
 * - Todo SymbolNode (excluyendo el nodo `fn` de cada FunctionNode) pertenezca únicamente
 *   a las variables activas o a las constantes permitidas (pi, e, tau, phi).
 *
 * @param {any} ast Nodo raíz devuelto por math.parse.
 * @param {number} eqIndex Índice 0-based de la ecuación.
 * @param {string[]} activeVars Lista de variables activas.
 * @param {Set<string>} activeVarsSet Conjunto de variables activas.
 * @param {any} mathLib Instancia global de math.js.
 * @returns {string | null} Mensaje de error en español o null si es válido.
 */
function validateExpressionAst(ast, eqIndex, activeVars, activeVarsSet, mathLib) {
  let astError = null;
  const eqLabel = `f_${eqIndex + 1}`;

  ast.traverse((node, path, parent) => {
    if (astError !== null) {
      return;
    }

    if (node.isAssignmentNode || node.isFunctionAssignmentNode) {
      astError = `La ecuación ${eqLabel} incluye un signo '='. Ingresa únicamente la expresión igualada a cero (por ejemplo, "x^2 + y - 1").`;
      return;
    }

    if (node.isBlockNode) {
      astError = `La ecuación ${eqLabel} contiene múltiples expresiones separadas por ';'. Escribe una sola expresión por fila.`;
      return;
    }

    if (
      node.isArrayNode ||
      node.isObjectNode ||
      node.isAccessorNode ||
      node.isIndexNode ||
      node.isRangeNode
    ) {
      astError = `La ecuación ${eqLabel} contiene una estructura vectorial o indexada no permitida. Usa únicamente expresiones escalares.`;
      return;
    }

    if (node.isFunctionNode || node.type === 'FunctionNode') {
      const fnNode = node.fn;
      if (!fnNode || !(fnNode.isSymbolNode || fnNode.type === 'SymbolNode')) {
        astError = `La llamada a función en ${eqLabel} no tiene un identificador válido.`;
        return;
      }

      const fnName = fnNode.name;
      if (activeVarsSet.has(fnName)) {
        astError = `En ${eqLabel} se escribió "${fnName}(...)", lo que se interpreta como una función. Para multiplicar usa explícitamente "${fnName} * (...)".`;
        return;
      }

      if (DISALLOWED_META_FUNCTIONS.has(fnName) || typeof mathLib[fnName] !== 'function') {
        const lowerFn = fnName.toLowerCase();
        const hint =
          lowerFn === 'sen'
            ? ' ¿Quisiste escribir "sin"?'
            : lowerFn === 'tg'
              ? ' ¿Quisiste escribir "tan"?'
              : lowerFn === 'ln'
                ? ' Separa el coeficiente con "*" o espacio antes de "ln(" (por ejemplo, "2 * ln(x)").'
                : '';
        astError = `La función "${fnName}" en ${eqLabel} no está reconocida.${hint} Usa funciones como sin, cos, tan, exp, ln o sqrt.`;
        return;
      }
    }

    const isFunctionCallee =
      Boolean(parent) &&
      (parent.isFunctionNode === true || parent.type === 'FunctionNode') &&
      (path === 'fn' || parent.fn === node);

    if ((node.isSymbolNode === true || node.type === 'SymbolNode') && !isFunctionCallee) {
      const sym = node.name;
      if (!activeVarsSet.has(sym) && !ALLOWED_CONSTANTS.has(sym)) {
        astError = `Símbolo no permitido "${sym}" en ${eqLabel}. Para n = ${activeVars.length}, usa únicamente las variables (${activeVars.join(', ')}) y constantes (pi, e, tau, phi).`;
      }
    }
  });

  return astError;
}

/**
 * Construye el objeto de ámbito numérico para evaluar expresiones compiladas de math.js.
 * @param {string[]} vars
 * @param {number[]} xVec
 * @returns {Record<string, number>}
 */
function buildScope(vars, xVec) {
  const scope = {};
  for (let i = 0; i < vars.length; i += 1) {
    scope[vars[i]] = xVec[i];
  }
  return scope;
}

/**
 * Evalúa el vector F(x) verificando que cada componente pertenezca al dominio real finito
 * (descarta NaN, ±Infinity y objetos Complex de math.js).
 *
 * @param {any[]} compiledF
 * @param {string[]} vars
 * @param {number[]} xVec
 * @returns {{ ok: true, values: number[] } | { ok: false, reason: string, isSyntaxOrArity: boolean }}
 */
function evaluateVectorF(compiledF, vars, xVec) {
  const n = compiledF.length;
  const scope = buildScope(vars, xVec);
  const values = new Array(n).fill(0);

  for (let i = 0; i < n; i += 1) {
    let rawVal;
    try {
      rawVal = compiledF[i].evaluate(scope);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        reason: `error al evaluar f_${i + 1} (${detail})`,
        isSyntaxOrArity: true
      };
    }

    if (!isRealFiniteNumber(rawVal)) {
      const kind =
        rawVal && typeof rawVal === 'object' && 'im' in rawVal
          ? `valor complejo en f_${i + 1}`
          : `valor no finito o indeterminado en f_${i + 1}`;
      return {
        ok: false,
        reason: kind,
        isSyntaxOrArity: false
      };
    }

    values[i] = cleanZero(rawVal);
  }

  return { ok: true, values };
}

/**
 * Evalúa la matriz Jacobiana J(x) verificando que cada entrada pertenezca al dominio real finito.
 *
 * @param {any[][]} compiledJ
 * @param {string[]} vars
 * @param {number[]} xVec
 * @returns {{ ok: true, matrix: number[][] } | { ok: false, reason: string }}
 */
function evaluateMatrixJ(compiledJ, vars, xVec) {
  const n = compiledJ.length;
  const scope = buildScope(vars, xVec);
  const matrix = Array.from({ length: n }, () => new Array(n).fill(0));

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      let rawVal;
      try {
        rawVal = compiledJ[i][j].evaluate(scope);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        return {
          ok: false,
          reason: `error al evaluar ∂f_${i + 1}/∂${vars[j]} (${detail})`
        };
      }

      if (!isRealFiniteNumber(rawVal)) {
        const kind =
          rawVal && typeof rawVal === 'object' && 'im' in rawVal
            ? `valor complejo en ∂f_${i + 1}/∂${vars[j]}`
            : `valor no finito o división por cero en ∂f_${i + 1}/∂${vars[j]}`;
        return {
          ok: false,
          reason: kind
        };
      }

      matrix[i][j] = cleanZero(rawVal);
    }
  }

  return { ok: true, matrix };
}

/**
 * Resuelve el sistema no lineal F(x) = 0 mediante el método de Newton-Raphson multivariable.
 *
 * @param {string[]} funcs Expresiones simbólicas f_1, ..., f_n igualadas a cero.
 * @param {string[]} vars Variables activas del sistema (p. ej. ['x', 'y']).
 * @param {number[]} x0 Aproximación inicial (n).
 * @param {number} [tol=1e-6] Tolerancia de parada (> 0).
 * @param {number} [maxIter=50] Máximo de iteraciones en [1, 1000].
 * @returns {{
 *   status: 'converged' | 'max_iter' | 'diverged' | 'singular' | 'invalid',
 *   jacobianSymbolic: string[][] | null,
 *   solution: number[] | null,
 *   iterations: number,
 *   converged: boolean,
 *   stoppedBy: 'delta' | 'fx' | 'both' | null,
 *   history: Array<{
 *     k: number,
 *     x: number[],
 *     fx: number[],
 *     deltaNorm: number | null,
 *     fxNorm: number,
 *     jacobianUsed: number[][] | null,
 *     delta: number[] | null
 *   }>,
 *   error: string | null,
 *   warnings: string[]
 * }}
 */
export function newtonRaphson(funcs, vars, x0, tol = 1e-6, maxIter = 50) {
  const mathLib = globalThis.math;
  if (
    !mathLib ||
    typeof mathLib.parse !== 'function' ||
    typeof mathLib.derivative !== 'function'
  ) {
    return buildInvalidResult(
      'La librería math.js no está disponible para analizar y derivar las funciones.'
    );
  }

  const inputError = validateNewtonInputs(funcs, vars, x0, tol, maxIter);
  if (inputError !== null) {
    return buildInvalidResult(inputError);
  }

  const n = funcs.length;
  const varsCopy = [...vars];
  const activeVarsSet = new Set(varsCopy);
  const warnings = [];

  // 1. Normalizar ln( -> log(, parsear con math.parse y validar símbolos del AST
  const parsedFuncs = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const rawExpr = funcs[i].trim();
    const normalizedExpr = rawExpr.replace(/\bln\s*\(/gi, 'log(');

    let ast;
    try {
      ast = mathLib.parse(normalizedExpr);
    } catch (err) {
      const commaHint = rawExpr.includes(',')
        ? ' Recuerda usar punto decimal (por ejemplo, 0.5) en las funciones.'
        : '';
      const detail = err instanceof Error ? err.message : String(err);
      return buildInvalidResult(
        `Error de sintaxis en f_${i + 1} ("${rawExpr}"): ${detail}.${commaHint}`
      );
    }

    const astValidationError = validateExpressionAst(
      ast,
      i,
      varsCopy,
      activeVarsSet,
      mathLib
    );
    if (astValidationError !== null) {
      return buildInvalidResult(astValidationError);
    }

    parsedFuncs[i] = ast;
  }

  // 2. Derivar simbólicamente J(x), generar LaTeX y compilar F y J una sola vez antes del bucle
  const jacobianSymbolic = Array.from({ length: n }, () => new Array(n).fill(''));
  const compiledF = new Array(n);
  const compiledJ = Array.from({ length: n }, () => new Array(n));

  for (let i = 0; i < n; i += 1) {
    try {
      compiledF[i] = parsedFuncs[i].compile();
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return buildInvalidResult(`No fue posible compilar la función f_${i + 1}: ${detail}`);
    }

    for (let j = 0; j < n; j += 1) {
      let derivNode;
      try {
        derivNode = mathLib.derivative(parsedFuncs[i], varsCopy[j]);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        return buildInvalidResult(
          `No fue posible derivar simbólicamente f_${i + 1} respecto a "${varsCopy[j]}": ${detail}`
        );
      }

      let texEntry;
      try {
        texEntry = mathLib.simplify(derivNode).toTex();
      } catch {
        try {
          texEntry = derivNode.toTex();
        } catch {
          texEntry = derivNode.toString();
        }
      }
      jacobianSymbolic[i][j] = texEntry;

      try {
        compiledJ[i][j] = derivNode.compile();
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        return buildInvalidResult(
          `No fue posible compilar la derivada ∂f_${i + 1}/∂${varsCopy[j]}: ${detail}`
        );
      }
    }
  }

  // 3. Evaluación inicial en k = 0 con reglas de dominio real finito
  let xCurr = cloneVector(x0);
  const f0Eval = evaluateVectorF(compiledF, varsCopy, xCurr);
  if (!f0Eval.ok) {
    const commaHint =
      f0Eval.isSyntaxOrArity && funcs.some((fn) => fn.includes(','))
        ? ' Si intentaste escribir un número decimal con coma, usa punto decimal (por ejemplo, 0.5).'
        : '';
    const msg = f0Eval.isSyntaxOrArity
      ? `No fue posible evaluar F(x⁽⁰⁾): ${f0Eval.reason}.${commaHint}`
      : `El vector inicial x⁽⁰⁾ está fuera del dominio real finito de F(x): se detectó ${f0Eval.reason}.`;
    return buildInvalidResult(
      msg,
      f0Eval.isSyntaxOrArity ? null : jacobianSymbolic
    );
  }

  let fxCurr = f0Eval.values;
  const fx0Norm = normInfVector(fxCurr);
  if (!isRealFiniteNumber(fx0Norm)) {
    return buildInvalidResult(
      'La evaluación inicial F(x⁽⁰⁾) produjo una norma no finita.',
      jacobianSymbolic
    );
  }

  // Si ||F(x^(0))||_inf < tol, converger en k = 0 sin evaluar ni factorizar el Jacobiano
  if (fx0Norm < tol) {
    const history = [
      {
        k: 0,
        x: cloneVector(xCurr),
        fx: cloneVector(fxCurr),
        deltaNorm: null,
        fxNorm: fx0Norm,
        jacobianUsed: null,
        delta: null
      }
    ];

    return {
      status: 'converged',
      jacobianSymbolic,
      solution: cloneVector(xCurr),
      iterations: history.length - 1,
      converged: true,
      stoppedBy: 'fx',
      history,
      error: null,
      warnings
    };
  }

  const j0Eval = evaluateMatrixJ(compiledJ, varsCopy, xCurr);
  if (!j0Eval.ok) {
    return buildInvalidResult(
      `El Jacobiano inicial J(x⁽⁰⁾) está fuera del dominio real finito: se detectó ${j0Eval.reason}.`,
      jacobianSymbolic
    );
  }

  let jCurr = j0Eval.matrix;

  const history = [
    {
      k: 0,
      x: cloneVector(xCurr),
      fx: cloneVector(fxCurr),
      deltaNorm: null,
      fxNorm: fx0Norm,
      jacobianUsed: null,
      delta: null
    }
  ];

  // 4. Bucle iterativo k = 1 .. maxIter
  for (let k = 1; k <= maxIter; k += 1) {
    const negFx = fxCurr.map((val) => cleanZero(-val));
    const luResult = luDecomposition(jCurr, negFx);

    if (luResult.status === 'singular' || luResult.status !== 'ok' || !luResult.x) {
      return {
        status: 'singular',
        jacobianSymbolic,
        solution: null,
        iterations: history.length - 1,
        converged: false,
        stoppedBy: null,
        history,
        error: `El Jacobiano J(x) resultó singular o casi singular en la iteración k = ${k}; el sistema lineal J(x) · Δ = −F(x) no admite solución única.`,
        warnings
      };
    }

    const delta = luResult.x.map((val) => cleanZero(val));
    const deltaNorm = normInfVector(delta);

    const xNext = new Array(n).fill(0);
    let xIsFinite = true;
    for (let i = 0; i < n; i += 1) {
      const xi = cleanZero(xCurr[i] + delta[i]);
      if (!isRealFiniteNumber(xi)) {
        xIsFinite = false;
        break;
      }
      xNext[i] = xi;
    }

    if (!xIsFinite || !isRealFiniteNumber(deltaNorm) || deltaNorm > DIVERGENCE_LIMIT) {
      return {
        status: 'diverged',
        jacobianSymbolic,
        solution: null,
        iterations: history.length - 1,
        converged: false,
        stoppedBy: null,
        history,
        error: `El método divergió en la iteración k = ${k}: la norma del incremento ‖Δ‖∞ superó 10¹⁵ o produjo valores no finitos. La iteración fallida no se incluyó en la tabla.`,
        warnings
      };
    }

    const fxNextEval = evaluateVectorF(compiledF, varsCopy, xNext);
    if (!fxNextEval.ok) {
      return {
        status: 'diverged',
        jacobianSymbolic,
        solution: null,
        iterations: history.length - 1,
        converged: false,
        stoppedBy: null,
        history,
        error: `El método se detuvo por divergencia de dominio en la iteración k = ${k}: al evaluar F(x) en el nuevo punto se obtuvo un ${fxNextEval.reason}. La iteración fallida no se incluyó en la tabla.`,
        warnings
      };
    }

    const fxNext = fxNextEval.values;
    const fxNextNorm = normInfVector(fxNext);
    if (!isRealFiniteNumber(fxNextNorm) || fxNextNorm > DIVERGENCE_LIMIT) {
      return {
        status: 'diverged',
        jacobianSymbolic,
        solution: null,
        iterations: history.length - 1,
        converged: false,
        stoppedBy: null,
        history,
        error: `El método divergió en la iteración k = ${k}: la norma residual ‖F(x)‖∞ superó el umbral de 10¹⁵. La iteración fallida no se incluyó en la tabla.`,
        warnings
      };
    }

    history.push({
      k,
      x: cloneVector(xNext),
      fx: cloneVector(fxNext),
      deltaNorm,
      fxNorm: fxNextNorm,
      jacobianUsed: cloneMatrix(jCurr),
      delta: cloneVector(delta)
    });

    const stopByDelta = deltaNorm < tol;
    const stopByFx = fxNextNorm < tol;
    if (stopByDelta || stopByFx) {
      const stoppedBy = stopByDelta && stopByFx ? 'both' : stopByDelta ? 'delta' : 'fx';
      return {
        status: 'converged',
        jacobianSymbolic,
        solution: cloneVector(xNext),
        iterations: history.length - 1,
        converged: true,
        stoppedBy,
        history,
        error: null,
        warnings
      };
    }

    if (k === maxIter) {
      warnings.push(
        `Se alcanzó el máximo de ${maxIter} iteraciones sin cumplir la tolerancia solicitada.`
      );
      return {
        status: 'max_iter',
        jacobianSymbolic,
        solution: cloneVector(xNext),
        iterations: history.length - 1,
        converged: false,
        stoppedBy: null,
        history,
        error: null,
        warnings
      };
    }

    // Evaluar J(x^(k)) únicamente cuando el bucle va a continuar al paso k + 1
    const jNextEval = evaluateMatrixJ(compiledJ, varsCopy, xNext);
    if (!jNextEval.ok) {
      return {
        status: 'diverged',
        jacobianSymbolic,
        solution: null,
        iterations: history.length - 1,
        converged: false,
        stoppedBy: null,
        history,
        error: `El método se detuvo tras completar la iteración k = ${k}: al preparar el paso k = ${k + 1}, el Jacobiano J(x) salió del dominio real finito (${jNextEval.reason}). Se conservan las iteraciones válidas hasta k = ${k}.`,
        warnings
      };
    }

    xCurr = xNext;
    fxCurr = fxNext;
    jCurr = jNextEval.matrix;
  }

  return buildInvalidResult('Error inesperado en el flujo iterativo.');
}
