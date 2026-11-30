/**
 * Factorización LU por el método de Doolittle con pivoteo parcial (P · A = L · U).
 * Módulo matemático puro: sin acceso al DOM y sin mutar matrices o vectores de entrada.
 */

import {
  EPSILON,
  cleanZero,
  isRealFiniteNumber,
  cloneMatrix,
  cloneVector,
  maxAbsMatrix,
  normInfMatrix,
  multiplyMatrices,
  multiplyMatrixVector,
  subtractMatrices,
  computeResidualInf
} from '../utils.js';

/**
 * Construye una respuesta de fallo ('invalid' o 'singular') respetando el contrato de spec.md.
 * @param {'invalid' | 'singular'} status
 * @param {string} error
 * @param {Array<{ col: number, pivotRow: number, swapped: boolean, multipliers: number[], matrixSnapshot: number[][] }>} [steps=[]]
 * @param {string[]} [warnings=[]]
 */
function buildFailureResult(status, error, steps = [], warnings = []) {
  return {
    status,
    P: null,
    L: null,
    U: null,
    y: null,
    x: null,
    pivoted: false,
    steps,
    verification: null,
    error,
    warnings
  };
}

/**
 * Valida que A sea una matriz cuadrada n x n finita y b un vector finito de longitud n.
 * @param {unknown} A
 * @param {unknown} b
 * @returns {string | null} Mensaje de error en español o null si es válido.
 */
function validateLinearSystem(A, b) {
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

  return null;
}

/**
 * Resuelve el sistema lineal A · x = b mediante factorización LU de Doolittle con pivoteo parcial.
 *
 * @param {number[][]} A Matriz cuadrada de coeficientes (n x n).
 * @param {number[]} b Vector de términos independientes (n).
 * @returns {{
 *   status: 'ok' | 'singular' | 'invalid',
 *   P: number[][] | null,
 *   L: number[][] | null,
 *   U: number[][] | null,
 *   y: number[] | null,
 *   x: number[] | null,
 *   pivoted: boolean,
 *   steps: Array<{
 *     col: number,
 *     pivotRow: number,
 *     swapped: boolean,
 *     multipliers: number[],
 *     matrixSnapshot: number[][]
 *   }>,
 *   verification: {
 *     PA: number[][],
 *     LU: number[][],
 *     factorResidual: number,
 *     solutionResidual: number,
 *     ok: boolean
 *   } | null,
 *   error: string | null,
 *   warnings: string[]
 * }}
 */
export function luDecomposition(A, b) {
  const validationError = validateLinearSystem(A, b);
  if (validationError !== null) {
    return buildFailureResult('invalid', validationError);
  }

  const n = A.length;
  const ACopy = cloneMatrix(A);
  const bCopy = cloneVector(b);
  const maxAbs = maxAbsMatrix(ACopy);
  const pivotThreshold = EPSILON * maxAbs;

  const U = cloneMatrix(ACopy);
  const L = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? 1 : 0))
  );
  const P = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? 1 : 0))
  );

  let pivoted = false;
  const steps = [];
  const warnings = [];

  for (let col = 0; col < n; col += 1) {
    // 1. Selección de pivote parcial en la columna actual (filas col .. n-1)
    let pivotRow = col;
    let maxColAbs = Math.abs(U[col][col]);

    for (let i = col + 1; i < n; i += 1) {
      const candidateAbs = Math.abs(U[i][col]);
      if (candidateAbs > maxColAbs) {
        maxColAbs = candidateAbs;
        pivotRow = i;
      }
    }

    // 2. Intercambio de filas si el pivote máximo está debajo de la diagonal
    let swapped = false;
    if (pivotRow !== col) {
      swapped = true;
      pivoted = true;

      const tempU = U[col];
      U[col] = U[pivotRow];
      U[pivotRow] = tempU;

      const tempP = P[col];
      P[col] = P[pivotRow];
      P[pivotRow] = tempP;

      // Permutar únicamente los multiplicadores ya calculados en columnas previas (0 .. col-1)
      for (let j = 0; j < col; j += 1) {
        const tempL = L[col][j];
        L[col][j] = L[pivotRow][j];
        L[pivotRow][j] = tempL;
      }
    }

    // 3. Verificación de singularidad relativa a la escala de la matriz A
    const pivotVal = U[col][col];
    if (maxAbs === 0 || Math.abs(pivotVal) <= pivotThreshold) {
      steps.push({
        col,
        pivotRow,
        swapped,
        multipliers: [],
        matrixSnapshot: cloneMatrix(U)
      });

      const singularMsg =
        maxAbs === 0
          ? 'La matriz A es nula (todos sus coeficientes son cero); el sistema es singular y no admite solución única.'
          : `Matriz singular detectada en la columna ${col + 1}: tras evaluar el pivoteo parcial, |pivote| ≤ ε · máx|A|. El sistema no admite solución única.`;

      return buildFailureResult('singular', singularMsg, steps, warnings);
    }

    // 4. Eliminación hacia adelante debajo del pivote (filas col+1 .. n-1)
    const multipliers = [];
    for (let i = col + 1; i < n; i += 1) {
      const factor = cleanZero(U[i][col] / pivotVal);
      if (!isRealFiniteNumber(factor)) {
        steps.push({
          col,
          pivotRow,
          swapped,
          multipliers: [],
          matrixSnapshot: cloneMatrix(U)
        });
        return buildFailureResult(
          'singular',
          `Desbordamiento numérico al calcular los multiplicadores en la columna ${col + 1}.`,
          steps,
          warnings
        );
      }

      L[i][col] = factor;
      multipliers.push(factor);
      U[i][col] = 0;

      for (let j = col + 1; j < n; j += 1) {
        const updated = cleanZero(U[i][j] - factor * U[col][j]);
        if (!isRealFiniteNumber(updated)) {
          steps.push({
            col,
            pivotRow,
            swapped,
            multipliers,
            matrixSnapshot: cloneMatrix(U)
          });
          return buildFailureResult(
            'singular',
            `Desbordamiento numérico al actualizar la matriz U en la columna ${col + 1}.`,
            steps,
            warnings
          );
        }
        U[i][j] = updated;
      }
    }

    steps.push({
      col,
      pivotRow,
      swapped,
      multipliers,
      matrixSnapshot: cloneMatrix(U)
    });
  }

  // 5. Sustitución hacia adelante: L · y = P · b (diagonal de L unitaria)
  const pb = multiplyMatrixVector(P, bCopy);
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    let sum = 0;
    for (let j = 0; j < i; j += 1) {
      sum += L[i][j] * y[j];
    }
    const yi = cleanZero(pb[i] - sum);
    if (!isRealFiniteNumber(yi)) {
      return buildFailureResult(
        'singular',
        'Desbordamiento numérico durante la sustitución hacia adelante (L · y = P · b).',
        steps,
        warnings
      );
    }
    y[i] = yi;
  }

  // 6. Sustitución hacia atrás: U · x = y
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) {
    let sum = 0;
    for (let j = i + 1; j < n; j += 1) {
      sum += U[i][j] * x[j];
    }
    const xi = cleanZero((y[i] - sum) / U[i][i]);
    if (!isRealFiniteNumber(xi)) {
      return buildFailureResult(
        'singular',
        'Desbordamiento numérico durante la sustitución hacia atrás (U · x = y).',
        steps,
        warnings
      );
    }
    x[i] = xi;
  }

  // 7. Verificación relativa de la factorización y residuo de la solución
  const PA = multiplyMatrices(P, ACopy);
  const LU = multiplyMatrices(L, U);
  const factorResidual = normInfMatrix(subtractMatrices(PA, LU));
  const solutionResidual = computeResidualInf(ACopy, x, bCopy);
  const normPA = normInfMatrix(PA);

  const ok =
    isRealFiniteNumber(factorResidual) &&
    isRealFiniteNumber(solutionResidual) &&
    factorResidual <= 1e-9 * normPA;

  if (!ok) {
    warnings.push(
      'El residuo relativo de la factorización supera 10⁻⁹ · ‖P·A‖∞; el sistema puede estar mal condicionado.'
    );
  }

  return {
    status: 'ok',
    P,
    L,
    U,
    y,
    x,
    pivoted,
    steps,
    verification: {
      PA,
      LU,
      factorResidual,
      solutionResidual,
      ok
    },
    error: null,
    warnings
  };
}
