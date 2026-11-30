/**
 * Componente reutilizable de interfaz para generación, actualización y lectura validada
 * de matrices cuadradas (A) y vectores columna (b, x^(0)).
 */

import { parseDecimalInput, validateDecimalInput } from '../utils.js';

const SUBSCRIPT_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];

/**
 * Convierte un entero no negativo a subíndice Unicode (p. ej. 1 -> "₁").
 * @param {number} num
 * @returns {string}
 */
export function toSubscript(num) {
  return String(num)
    .split('')
    .map((ch) => {
      const code = ch.charCodeAt(0) - 48;
      return code >= 0 && code <= 9 ? SUBSCRIPT_DIGITS[code] : ch;
    })
    .join('');
}

/**
 * Limpia el estado visual de error de un campo de entrada.
 * @param {HTMLInputElement} input
 */
function clearFieldInvalidState(input) {
  input.classList.remove('input-invalid');
  input.removeAttribute('aria-invalid');
}

/**
 * Marca visual y accesiblemente un campo de entrada como inválido.
 * @param {HTMLInputElement} input
 */
function markFieldInvalidState(input) {
  input.classList.add('input-invalid');
  input.setAttribute('aria-invalid', 'true');
}

/**
 * Lee los textos crudos actuales de una cuadrícula matricial para conservarlos al redimensionar.
 * @param {HTMLElement} container
 * @returns {string[][]}
 */
export function readRawMatrixStrings(container) {
  const raw = [];
  const inputs = container.querySelectorAll('input.matrix-cell-input');
  inputs.forEach((input) => {
    const r = Number.parseInt(input.dataset.row ?? '', 10);
    const c = Number.parseInt(input.dataset.col ?? '', 10);
    if (Number.isInteger(r) && Number.isInteger(c)) {
      if (!raw[r]) {
        raw[r] = [];
      }
      raw[r][c] = input.value;
    }
  });
  return raw;
}

/**
 * Lee los textos crudos actuales de un panel vectorial para conservarlos al redimensionar.
 * @param {HTMLElement} container
 * @returns {string[]}
 */
export function readRawVectorStrings(container) {
  const raw = [];
  const inputs = container.querySelectorAll('input.vector-cell-input');
  inputs.forEach((input) => {
    const idx = Number.parseInt(input.dataset.index ?? '', 10);
    if (Number.isInteger(idx)) {
      raw[idx] = input.value;
    }
  });
  return raw;
}

/**
 * Genera dinámicamente una cuadrícula n x n de entradas numéricas tolerantes a coma decimal.
 *
 * @param {HTMLElement} container Contenedor DOM destino.
 * @param {number} size Dimensión n de la matriz cuadrada.
 * @param {{
 *   title?: string,
 *   symbol?: string,
 *   prefix?: string,
 *   values?: Array<Array<number | string>> | null,
 *   defaultValue?: string,
 *   placeholder?: string,
 *   onInput?: (() => void) | null
 * }} [options={}]
 */
export function renderMatrixInput(container, size, options = {}) {
  const {
    title = `Matriz A (${size} × ${size})`,
    symbol = 'A',
    prefix = 'matrix-a',
    values = null,
    defaultValue = '',
    placeholder = '0',
    onInput = null
  } = options;

  container.replaceChildren();

  const panelTitle = document.createElement('span');
  panelTitle.className = 'panel-label';
  panelTitle.textContent = title;
  container.appendChild(panelTitle);

  const grid = document.createElement('div');
  grid.className = 'matrix-grid';
  grid.style.gridTemplateColumns = `repeat(${size}, auto)`;

  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size; j += 1) {
      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = 'decimal';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.className = 'matrix-cell-input';
      input.id = `${prefix}-${i}-${j}`;
      input.dataset.row = String(i);
      input.dataset.col = String(j);
      input.placeholder = placeholder;
      input.setAttribute(
        'aria-label',
        `Celda ${symbol}[${i + 1},${j + 1}], fila ${i + 1}, columna ${j + 1}`
      );

      const cellVal = values?.[i]?.[j];
      input.value = cellVal !== undefined && cellVal !== null ? String(cellVal) : String(defaultValue);

      input.addEventListener('input', () => {
        clearFieldInvalidState(input);
        if (typeof onInput === 'function') {
          onInput();
        }
      });

      grid.appendChild(input);
    }
  }

  container.appendChild(grid);
}

/**
 * Genera dinámicamente un vector columna de longitud n con etiquetas accesibles.
 *
 * @param {HTMLElement} container Contenedor DOM destino.
 * @param {number} size Dimensión n del vector.
 * @param {{
 *   title?: string,
 *   symbol?: string,
 *   prefix?: string,
 *   rowLabels?: string[] | null,
 *   values?: Array<number | string> | null,
 *   defaultValue?: string,
 *   placeholder?: string,
 *   onInput?: (() => void) | null
 * }} [options={}]
 */
export function renderVectorInput(container, size, options = {}) {
  const {
    title = 'Vector b',
    symbol = 'b',
    prefix = 'vector-b',
    rowLabels = null,
    values = null,
    defaultValue = '',
    placeholder = defaultValue !== '' ? String(defaultValue) : '0',
    onInput = null
  } = options;

  container.replaceChildren();

  const panelTitle = document.createElement('span');
  panelTitle.className = 'panel-label';
  panelTitle.textContent = title;
  container.appendChild(panelTitle);

  const grid = document.createElement('div');
  grid.className = 'vector-grid';

  for (let i = 0; i < size; i += 1) {
    const row = document.createElement('div');
    row.className = 'vector-row';

    const inputId = `${prefix}-${i}`;
    const labelText = rowLabels?.[i] ?? `${symbol}${toSubscript(i + 1)}`;

    const label = document.createElement('label');
    label.className = 'vector-row-label';
    label.htmlFor = inputId;
    label.textContent = labelText;

    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.className = 'vector-cell-input';
    input.id = inputId;
    input.dataset.index = String(i);
    input.placeholder = placeholder;
    input.setAttribute('aria-label', `Componente ${labelText} (${i + 1} de ${size})`);

    const itemVal = values?.[i];
    input.value = itemVal !== undefined && itemVal !== null ? String(itemVal) : String(defaultValue);

    input.addEventListener('input', () => {
      clearFieldInvalidState(input);
      if (typeof onInput === 'function') {
        onInput();
      }
    });

    row.appendChild(label);
    row.appendChild(input);
    grid.appendChild(row);
  }

  container.appendChild(grid);
}

/**
 * Rellena o limpia los valores de una cuadrícula matricial existente.
 * @param {HTMLElement} container
 * @param {Array<Array<number | string>> | null} values
 * @param {string} [fallback='']
 */
export function setMatrixValues(container, values, fallback = '') {
  const inputs = container.querySelectorAll('input.matrix-cell-input');
  inputs.forEach((input) => {
    const r = Number.parseInt(input.dataset.row ?? '', 10);
    const c = Number.parseInt(input.dataset.col ?? '', 10);
    const val = values?.[r]?.[c];
    input.value = val !== undefined && val !== null ? String(val) : fallback;
    clearFieldInvalidState(input);
  });
}

/**
 * Rellena o limpia los valores de un panel vectorial existente.
 * @param {HTMLElement} container
 * @param {Array<number | string> | null} values
 * @param {string} [fallback='']
 */
export function setVectorValues(container, values, fallback = '') {
  const inputs = container.querySelectorAll('input.vector-cell-input');
  inputs.forEach((input) => {
    const idx = Number.parseInt(input.dataset.index ?? '', 10);
    const val = values?.[idx];
    input.value = val !== undefined && val !== null ? String(val) : fallback;
    clearFieldInvalidState(input);
  });
}

/**
 * Lee y valida todas las celdas de una matriz cuadrada n x n empleando parseDecimalInput.
 *
 * @param {HTMLElement} container
 * @param {number} size
 * @param {string} [symbol='A']
 * @returns {{
 *   valid: boolean,
 *   matrix: number[][] | null,
 *   errors: string[],
 *   firstInvalidInput: HTMLInputElement | null
 * }}
 */
export function readMatrixInput(container, size, symbol = 'A') {
  const matrix = Array.from({ length: size }, () => new Array(size).fill(0));
  const errors = [];
  let firstInvalidInput = null;

  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size; j += 1) {
      const input = container.querySelector(
        `input.matrix-cell-input[data-row="${i}"][data-col="${j}"]`
      );

      if (!input) {
        errors.push(`No se encontró la celda ${symbol}[${i + 1},${j + 1}].`);
        continue;
      }

      const cellName = `La celda ${symbol}[${i + 1},${j + 1}]`;
      const check = validateDecimalInput(input.value, cellName);
      const parsed = parseDecimalInput(input.value);

      if (!check.valid || !Number.isFinite(parsed)) {
        markFieldInvalidState(input);
        if (!firstInvalidInput) {
          firstInvalidInput = input;
        }
        errors.push(check.error ?? `${cellName} no contiene un número válido.`);
      } else {
        clearFieldInvalidState(input);
        matrix[i][j] = parsed;
      }
    }
  }

  return {
    valid: errors.length === 0,
    matrix: errors.length === 0 ? matrix : null,
    errors,
    firstInvalidInput
  };
}

/**
 * Lee y valida todas las componentes de un vector de dimensión n empleando parseDecimalInput.
 *
 * @param {HTMLElement} container
 * @param {number} size
 * @param {string} [symbol='b']
 * @param {string[] | null} [componentLabels=null]
 * @returns {{
 *   valid: boolean,
 *   vector: number[] | null,
 *   errors: string[],
 *   firstInvalidInput: HTMLInputElement | null
 * }}
 */
export function readVectorInput(container, size, symbol = 'b', componentLabels = null) {
  const vector = new Array(size).fill(0);
  const errors = [];
  let firstInvalidInput = null;

  for (let i = 0; i < size; i += 1) {
    const input = container.querySelector(`input.vector-cell-input[data-index="${i}"]`);
    const compLabel = componentLabels?.[i] ?? `${symbol}[${i + 1}]`;

    if (!input) {
      errors.push(`No se encontró la componente ${compLabel}.`);
      continue;
    }

    const fieldLabel = `La componente ${compLabel}`;
    const check = validateDecimalInput(input.value, fieldLabel);
    const parsed = parseDecimalInput(input.value);

    if (!check.valid || !Number.isFinite(parsed)) {
      markFieldInvalidState(input);
      if (!firstInvalidInput) {
        firstInvalidInput = input;
      }
      errors.push(check.error ?? `${fieldLabel} no contiene un número válido.`);
    } else {
      clearFieldInvalidState(input);
      vector[i] = parsed;
    }
  }

  return {
    valid: errors.length === 0,
    vector: errors.length === 0 ? vector : null,
    errors,
    firstInvalidInput
  };
}
