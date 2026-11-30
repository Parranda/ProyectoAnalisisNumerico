/**
 * Método iterativo de Gauss-Seidel para sistemas de ecuaciones lineales A · x = b.
 * Módulo matemático puro: sin acceso al DOM y sin mutar matrices o vectores de entrada.
 */

import {
  EPSILON,
  DIVERGENCE_LIMIT,
  cleanZero,
  isRealFiniteNumber,
  cloneMatrix,
  cloneVector,
  maxAbsMatrix,
  normInfVector,
  subtractVectors,
  computeResidualInf,
  isStrictlyDiagonallyDominant
} from '../utils.js';

const NON_DD_WARNING =
  'La matriz no es estrictamente diagonalmente dominante; no se garantiza convergencia.';

/**
 * Construye una respuesta de entrada inválida respetando el contrato de la sección 4.5 de spec.md.
 * @param {string} error
 */
function buildInvalidResult(error) {
  return {
    status: 'invalid',
    solution: null,
    iterations: 0,
    converged: false,
    diagonallyDominant: false,
    residual: null,
    history: [],
    error,
    warnings: []
  };
}

/**
 * Valida las entradas del método iterativo lineal.
 * @param {unknown} A
 * @param {unknown} b
 * @param {unknown} x0
 * @param {unknown} tol
 * @param {unknown} maxIter
 * @param {unknown} errorType
 * @returns {string | null}
 */
function validateIterativeInputs(A, b, x0, tol, maxIter, errorType) {
  if (!Array.isArray(A) || A.length === 0) {
    return 'La matriz A debe ser un arreglo cuadrado no vacío.';
  }

  const n = A.length;

  for (let i = 0; i < n; i += 1) {
    const row = A[i];
    if (!Array.isArray(row) || row.length !== n) {
      return `La matriz A debe ser cuadrada de dimensión ${n} × ${n}.`;
    }
    for (let j = 0; j < n; j += 1) {
      if (!isRealFiniteNumber(row[j])) {
        return `La entrada A[${i + 1},${j + 1}] no es un número real finito válido.`;
      }
    }
  }

  if (!Array.isArray(b) || b.length !== n) {
    return `El vector b debe tener exactamente ${n} componentes.`;
  }
  for (let i = 0; i < n; i += 1) {
    if (!isRealFiniteNumber(b[i])) {
      return `La componente b[${i + 1}] no es un número real finito válido.`;
    }
  }

  if (!Array.isArray(x0) || x0.length !== n) {
    return `El vector inicial x⁽⁰⁾ debe tener exactamente ${n} componentes.`;
  }
  for (let i = 0; i < n; i += 1) {
    if (!isRealFiniteNumber(x0[i])) {
      return `La componente inicial x⁽⁰⁾[${i + 1}] no es un número real finito válido.`;
    }
  }

  if (!isRealFiniteNumber(tol) || tol <= 0) {
    return 'La tolerancia (tol) debe ser un número real finito estrictamente mayor que 0.';
  }

  if (typeof maxIter !== 'number' || !Number.isInteger(maxIter) || maxIter < 1 || maxIter > 1000) {
    return 'El número máximo de iteraciones (maxIter) debe ser un entero entre 1 y 1000.';
  }

  if (errorType !== 'absolute' && errorType !== 'relative') {
    return "El tipo de error (errorType) debe ser 'absolute' o 'relative'.";
  }

  return null;
}

/**
 * Resuelve el sistema lineal A · x = b mediante el método iterativo de Gauss-Seidel,
 * empleando en el sitio las componentes ya calculadas en la iteración actual (j < i).
 *
 * @param {number[][]} A Matriz cuadrada de coeficientes (n x n).
 * @param {number[]} b Vector de términos independientes (n).
 * @param {number[]} x0 Aproximación inicial (n).
 * @param {number} tol Tolerancia de parada (> 0).
 * @param {number} maxIter Límite de iteraciones en [1, 1000].
 * @param {'absolute' | 'relative'} [errorType='absolute'] Tipo de error de parada.
 * @returns {{
 *   status: 'converged' | 'max_iter' | 'diverged' | 'invalid',
 *   solution: number[] | null,
 *   iterations: number,
 *   converged: boolean,
 *   diagonallyDominant: boolean,
 *   residual: number | null,
 *   history: Array<{ k: number, x: number[], error: number | null }>,
 *   error: string | null,
 *   warnings: string[]
 * }}
 */
export function gaussSeidel(A, b, x0, tol, maxIter, errorType = 'absolute') {
  const validationError = validateIterativeInputs(A, b, x0, tol, maxIter, errorType);
  if (validationError !== null) {
    return buildInvalidResult(validationError);
  }

  const n = A.length;
  const ACopy = cloneMatrix(A);
  const bCopy = cloneVector(b);
  let xPrev = cloneVector(x0);

  const maxAbs = maxAbsMatrix(ACopy);
  if (maxAbs === 0) {
    return buildInvalidResult(
      'La matriz A es nula (todos sus coeficientes son cero); el método de Gauss-Seidel requiere elementos diagonales no nulos.'
    );
  }

  const diagThreshold = EPSILON * maxAbs;
  for (let i = 0; i < n; i += 1) {
    if (Math.abs(ACopy[i][i]) <= diagThreshold) {
      return buildInvalidResult(
        `El elemento diagonal A[${i + 1},${i + 1}] es nulo o casi nulo respecto a la escala de la matriz (|a_${i + 1},${i + 1}| ≤ ε · máx|A|). Intenta reordenar las ecuaciones del sistema.`
      );
    }
  }

  const diagonallyDominant = isStrictlyDiagonallyDominant(ACopy);
  const warnings = [];
  if (!diagonallyDominant) {
    warnings.push(NON_DD_WARNING);
  }

  const history = [
    {
      k: 0,
      x: cloneVector(xPrev),
      error: null
    }
  ];

  let usedRelativeFallback = false;

  for (let k = 1; k <= maxIter; k += 1) {
    const xNext = new Array(n).fill(0);
    let hasNonFiniteComponent = false;

    for (let i = 0; i < n; i += 1) {
      let sumUpdated = 0;
      for (let j = 0; j < i; j += 1) {
        sumUpdated += ACopy[i][j] * xNext[j];
      }

      let sumPrevious = 0;
      for (let j = i + 1; j < n; j += 1) {
        sumPrevious += ACopy[i][j] * xPrev[j];
      }

      const xi = cleanZero((bCopy[i] - sumUpdated - sumPrevious) / ACopy[i][i]);
      if (!isRealFiniteNumber(xi)) {
        hasNonFiniteComponent = true;
        break;
      }
      xNext[i] = xi;
    }

    if (hasNonFiniteComponent) {
      if (usedRelativeFallback) {
        warnings.push(
          'En al menos una iteración se empleó el error absoluto como respaldo porque ‖x⁽ᵏ⁾‖∞ < ε.'
        );
      }
      return {
        status: 'diverged',
        solution: null,
        iterations: history.length - 1,
        converged: false,
        diagonallyDominant,
        residual: null,
        history,
        error: `El método de Gauss-Seidel divergió en la iteración k = ${k} al producirse un desbordamiento o valor no finito. La iteración fallida no se incluyó en la tabla.`,
        warnings
      };
    }

    const diffNorm = normInfVector(subtractVectors(xNext, xPrev));
    const xNextNorm = normInfVector(xNext);

    if (!isRealFiniteNumber(diffNorm) || !isRealFiniteNumber(xNextNorm)) {
      if (usedRelativeFallback) {
        warnings.push(
          'En al menos una iteración se empleó el error absoluto como respaldo porque ‖x⁽ᵏ⁾‖∞ < ε.'
        );
      }
      return {
        status: 'diverged',
        solution: null,
        iterations: history.length - 1,
        converged: false,
        diagonallyDominant,
        residual: null,
        history,
        error: `El método de Gauss-Seidel divergió en la iteración k = ${k} al obtenerse una norma no finita. La iteración fallida no se incluyó en la tabla.`,
        warnings
      };
    }

    let stepError;
    let stepUsedFallback = false;
    if (errorType === 'relative') {
      if (xNextNorm < EPSILON) {
        stepError = diffNorm;
        stepUsedFallback = true;
      } else {
        stepError = cleanZero(diffNorm / xNextNorm);
      }
    } else {
      stepError = diffNorm;
    }

    if (!isRealFiniteNumber(stepError) || stepError > DIVERGENCE_LIMIT) {
      if (usedRelativeFallback) {
        warnings.push(
          'En al menos una iteración se empleó el error absoluto como respaldo porque ‖x⁽ᵏ⁾‖∞ < ε.'
        );
      }
      return {
        status: 'diverged',
        solution: null,
        iterations: history.length - 1,
        converged: false,
        diagonallyDominant,
        residual: null,
        history,
        error: `El método de Gauss-Seidel se detuvo por divergencia en la iteración k = ${k}: el error superó el umbral de 10¹⁵. La iteración fallida no se incluyó en la tabla.`,
        warnings
      };
    }

    if (stepUsedFallback) {
      usedRelativeFallback = true;
    }

    history.push({
      k,
      x: cloneVector(xNext),
      error: stepError
    });
    xPrev = xNext;

    if (stepError < tol) {
      if (usedRelativeFallback) {
        warnings.push(
          'En al menos una iteración se empleó el error absoluto como respaldo porque ‖x⁽ᵏ⁾‖∞ < ε.'
        );
      }
      const residual = computeResidualInf(ACopy, xPrev, bCopy);
      return {
        status: 'converged',
        solution: cloneVector(xPrev),
        iterations: history.length - 1,
        converged: true,
        diagonallyDominant,
        residual: isRealFiniteNumber(residual) ? residual : null,
        history,
        error: null,
        warnings
      };
    }
  }

  if (usedRelativeFallback) {
    warnings.push(
      'En al menos una iteración se empleó el error absoluto como respaldo porque ‖x⁽ᵏ⁾‖∞ < ε.'
    );
  }
  warnings.push(
    `Se alcanzó el máximo de ${maxIter} iteraciones sin cumplir la tolerancia solicitada.`
  );

  const residual = computeResidualInf(ACopy, xPrev, bCopy);
  return {
    status: 'max_iter',
    solution: cloneVector(xPrev),
    iterations: history.length - 1,
    converged: false,
    diagonallyDominant,
    residual: isRealFiniteNumber(residual) ? residual : null,
    history,
    error: null,
    warnings
  };
}
