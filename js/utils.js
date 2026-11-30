/**
 * Utilidades numéricas, algebraicas, de validación y de formato.
 * Módulo puro sin acceso al DOM.
 */

export const EPSILON = 1e-12;
export const DIVERGENCE_LIMIT = 1e15;

/**
 * Convierte -0 en +0 preservando cualquier otro número finito.
 * @param {number} val
 * @returns {number}
 */
export function cleanZero(val) {
  if (typeof val !== 'number' || Number.isNaN(val)) {
    return NaN;
  }
  return val === 0 ? 0 : val;
}

/**
 * Comprueba si un valor es un número real finito de JavaScript
 * (descarta NaN, Infinity, -Infinity y objetos como Complex de math.js).
 * @param {unknown} val
 * @returns {boolean}
 */
export function isRealFiniteNumber(val) {
  return typeof val === 'number' && Number.isFinite(val);
}

/**
 * Clona profundamente un vector numérico sin mutar la entrada.
 * @param {number[]} v
 * @returns {number[]}
 */
export function cloneVector(v) {
  if (!Array.isArray(v)) {
    return [];
  }
  return v.map((val) => (typeof val === 'number' ? cleanZero(val) : val));
}

/**
 * Clona profundamente una matriz bidimensional sin mutar la entrada.
 * @param {number[][]} M
 * @returns {number[][]}
 */
export function cloneMatrix(M) {
  if (!Array.isArray(M)) {
    return [];
  }
  return M.map((row) => (Array.isArray(row) ? cloneVector(row) : []));
}

/**
 * Calcula la norma infinito de un vector: ||v||_inf = max_i |v_i|.
 * @param {number[]} v
 * @returns {number}
 */
export function normInfVector(v) {
  if (!Array.isArray(v) || v.length === 0) {
    return 0;
  }
  let max = 0;
  for (let i = 0; i < v.length; i += 1) {
    const val = v[i];
    if (!isRealFiniteNumber(val)) {
      return NaN;
    }
    const abs = Math.abs(val);
    if (abs > max) {
      max = abs;
    }
  }
  return cleanZero(max);
}

/**
 * Calcula la norma infinito matricial inducida (máxima suma absoluta por fila):
 * ||M||_inf = max_i sum_j |M_{ij}|.
 * @param {number[][]} M
 * @returns {number}
 */
export function normInfMatrix(M) {
  if (!Array.isArray(M) || M.length === 0) {
    return 0;
  }
  let maxRowSum = 0;
  for (let i = 0; i < M.length; i += 1) {
    const row = M[i];
    if (!Array.isArray(row)) {
      return NaN;
    }
    let rowSum = 0;
    for (let j = 0; j < row.length; j += 1) {
      const val = row[j];
      if (!isRealFiniteNumber(val)) {
        return NaN;
      }
      rowSum += Math.abs(val);
    }
    if (rowSum > maxRowSum) {
      maxRowSum = rowSum;
    }
  }
  return cleanZero(maxRowSum);
}

/**
 * Obtiene la entrada de mayor magnitud absoluta en una matriz:
 * maxAbs = max_{i,j} |M_{ij}|.
 * @param {number[][]} M
 * @returns {number}
 */
export function maxAbsMatrix(M) {
  if (!Array.isArray(M) || M.length === 0) {
    return 0;
  }
  let maxAbs = 0;
  for (let i = 0; i < M.length; i += 1) {
    const row = M[i];
    if (!Array.isArray(row)) {
      return NaN;
    }
    for (let j = 0; j < row.length; j += 1) {
      const val = row[j];
      if (!isRealFiniteNumber(val)) {
        return NaN;
      }
      const abs = Math.abs(val);
      if (abs > maxAbs) {
        maxAbs = abs;
      }
    }
  }
  return cleanZero(maxAbs);
}

/**
 * Multiplica dos matrices compatibles A (m x p) y B (p x n).
 * @param {number[][]} A
 * @param {number[][]} B
 * @returns {number[][]}
 */
export function multiplyMatrices(A, B) {
  const m = A.length;
  const p = B.length;
  const n = p > 0 ? B[0].length : 0;
  const C = Array.from({ length: m }, () => new Array(n).fill(0));

  for (let i = 0; i < m; i += 1) {
    for (let k = 0; k < p; k += 1) {
      const aik = A[i][k];
      for (let j = 0; j < n; j += 1) {
        C[i][j] += aik * B[k][j];
      }
    }
    for (let j = 0; j < n; j += 1) {
      C[i][j] = cleanZero(C[i][j]);
    }
  }
  return C;
}

/**
 * Multiplica una matriz A (m x n) por un vector x (n).
 * @param {number[][]} A
 * @param {number[]} x
 * @returns {number[]}
 */
export function multiplyMatrixVector(A, x) {
  const m = A.length;
  const result = new Array(m).fill(0);
  for (let i = 0; i < m; i += 1) {
    let sum = 0;
    for (let j = 0; j < x.length; j += 1) {
      sum += A[i][j] * x[j];
    }
    result[i] = cleanZero(sum);
  }
  return result;
}

/**
 * Resta dos matrices del mismo tamaño: A - B.
 * @param {number[][]} A
 * @param {number[][]} B
 * @returns {number[][]}
 */
export function subtractMatrices(A, B) {
  return A.map((row, i) => row.map((val, j) => cleanZero(val - B[i][j])));
}

/**
 * Resta dos vectores del mismo tamaño: a - b.
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number[]}
 */
export function subtractVectors(a, b) {
  return a.map((val, i) => cleanZero(val - b[i]));
}

/**
 * Calcula el residuo en norma infinito ||A*x - b||_inf.
 * @param {number[][]} A
 * @param {number[]} x
 * @param {number[]} b
 * @returns {number}
 */
export function computeResidualInf(A, x, b) {
  const ax = multiplyMatrixVector(A, x);
  const diff = subtractVectors(ax, b);
  return normInfVector(diff);
}

/**
 * Verifica si una matriz cuadrada cumple dominancia diagonal estricta por filas:
 * |a_{ii}| > sum_{j != i} |a_{ij}| para toda fila i.
 * @param {number[][]} A
 * @returns {boolean}
 */
export function isStrictlyDiagonallyDominant(A) {
  const n = A.length;
  if (n === 0) {
    return false;
  }
  for (let i = 0; i < n; i += 1) {
    const diag = Math.abs(A[i][i]);
    let offDiagSum = 0;
    for (let j = 0; j < n; j += 1) {
      if (j !== i) {
        offDiagSum += Math.abs(A[i][j]);
      }
    }
    if (!(diag > offDiagSum)) {
      return false;
    }
  }
  return true;
}

const DECIMAL_SCIENTIFIC_REGEX = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Parsea una entrada numérica tolerante a coma decimal y notación científica (p. ej. "1,5e-3").
 * Rechaza cadenas vacías, espacios intermedios, separadores múltiples ("1.200,5") y valores no finitos,
 * devolviendo NaN cuando la entrada no es válida.
 * @param {string | number} raw
 * @returns {number}
 */
export function parseDecimalInput(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? cleanZero(raw) : NaN;
  }
  if (typeof raw !== 'string') {
    return NaN;
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0 || /\s/.test(trimmed)) {
    return NaN;
  }

  const commaCount = (trimmed.match(/,/g) || []).length;
  const dotCount = (trimmed.match(/\./g) || []).length;
  if (commaCount + dotCount > 1) {
    return NaN;
  }

  const normalized = commaCount === 1 ? trimmed.replace(',', '.') : trimmed;
  if (!DECIMAL_SCIENTIFIC_REGEX.test(normalized)) {
    return NaN;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return NaN;
  }

  return cleanZero(parsed);
}

/**
 * Valida una entrada numérica devolviendo un objeto descriptivo en español para la UI.
 * @param {string | number} raw
 * @param {string} [label='El valor']
 * @returns {{ valid: boolean, value: number, error: string | null }}
 */
export function validateDecimalInput(raw, label = 'El valor') {
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) {
    return {
      valid: false,
      value: NaN,
      error: `${label} no puede estar vacío.`
    };
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const commaCount = (trimmed.match(/,/g) || []).length;
    const dotCount = (trimmed.match(/\./g) || []).length;
    if (commaCount + dotCount > 1) {
      return {
        valid: false,
        value: NaN,
        error: `${label} contiene múltiples separadores decimales o de miles ("${trimmed}"). Usa un único punto o coma decimal.`
      };
    }
  }

  const value = parseDecimalInput(raw);
  if (!Number.isFinite(value)) {
    return {
      valid: false,
      value: NaN,
      error: `${label} no tiene un formato numérico real finito válido.`
    };
  }

  return { valid: true, value, error: null };
}

/**
 * Normaliza la cantidad de decimales solicitados al rango permitido [2, 10].
 * @param {number | string} decimals
 * @returns {number}
 */
export function normalizeDecimals(decimals = 6) {
  const parsed = Number.parseInt(String(decimals), 10);
  if (!Number.isFinite(parsed)) {
    return 6;
  }
  return Math.min(10, Math.max(2, parsed));
}

/**
 * Formatea valores de vectores x, F(x) y matrices con la cantidad de decimales elegida,
 * cambiando automáticamente a notación científica si 0 < |val| < 1e-4 o |val| >= 1e6,
 * y limpiando -0 tras redondear para nunca producir "-0.000000".
 * @param {number | null | undefined} val
 * @param {number} [decimals=6]
 * @returns {string}
 */
export function formatNumber(val, decimals = 6) {
  if (val === null || val === undefined) {
    return '—';
  }
  if (!isRealFiniteNumber(val)) {
    return 'No definido';
  }

  const d = normalizeDecimals(decimals);
  const cleaned = cleanZero(val);

  if (cleaned === 0) {
    return (0).toFixed(d);
  }

  const absVal = Math.abs(cleaned);
  if (absVal < 1e-4 || absVal >= 1e6) {
    return cleaned.toExponential(d);
  }

  const rounded = Number(cleaned.toFixed(d));
  const safeVal = rounded === 0 ? 0 : rounded;
  return safeVal.toFixed(d);
}

/**
 * Formatea errores, normas y residuos en notación científica fija (toExponential(3)),
 * salvo el 0 exacto que se muestra como "0".
 * @param {number | null | undefined} val
 * @returns {string}
 */
export function formatMetric(val) {
  if (val === null || val === undefined) {
    return '—';
  }
  if (!isRealFiniteNumber(val)) {
    return 'No definido';
  }

  const cleaned = cleanZero(val);
  if (cleaned === 0) {
    return '0';
  }

  return cleaned.toExponential(3);
}
