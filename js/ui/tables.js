/**
 * Componente reutilizable para renderizar tablas de iteraciones desde k = 0.
 * Emplea exclusivamente creación segura de nodos DOM y textContent (sin innerHTML),
 * con encabezados fijos, última iteración destacada y soporte para filas desplegables.
 */

import { formatNumber, formatMetric } from '../utils.js';
import { toSubscript } from './matrixInput.js';

/**
 * Obtiene el conjunto de claves de filas desplegables actualmente abiertas en un contenedor,
 * útil para preservar el estado visual al cambiar los decimales visibles.
 * @param {HTMLElement} container
 * @returns {Set<string>}
 */
export function getExpandedRowKeys(container) {
  const expanded = new Set();
  if (!container) {
    return expanded;
  }
  const openRows = container.querySelectorAll('tr.expandable-row[aria-expanded="true"]');
  openRows.forEach((tr) => {
    const key = tr.dataset.rowKey;
    if (key !== undefined) {
      expanded.add(key);
    }
  });
  return expanded;
}

/**
 * Renderiza una tabla genérica de iteraciones con encabezado fijo, resaltado de la última
 * iteración y filas de detalle desplegables opcionales (p. ej. para Newton-Raphson).
 *
 * @template T
 * @param {HTMLElement} container Contenedor DOM destino (p. ej. .table-scroll-container).
 * @param {{
 *   columns: Array<{ header: string, getValue: (row: T, index: number) => string }>,
 *   rows: T[],
 *   emptyMessage?: string,
 *   getRowKey?: (row: T, index: number) => string,
 *   isRowExpandable?: ((row: T, index: number) => boolean) | null,
 *   renderDetailContent?: ((row: T, index: number) => HTMLElement | null) | null,
 *   initialExpandedKeys?: Set<string> | null
 * }} options
 */
export function renderIterationsTable(container, options) {
  const {
    columns = [],
    rows = [],
    emptyMessage = 'No hay iteraciones registradas para mostrar.',
    getRowKey = (row, idx) => String(row?.k ?? idx),
    isRowExpandable = null,
    renderDetailContent = null,
    initialExpandedKeys = null
  } = options ?? {};

  container.replaceChildren();

  if (!Array.isArray(rows) || rows.length === 0 || columns.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = emptyMessage;
    container.appendChild(empty);
    return;
  }

  const table = document.createElement('table');
  table.className = 'iterations-table';

  const thead = document.createElement('thead');
  const headerTr = document.createElement('tr');
  columns.forEach((col) => {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = col.header;
    headerTr.appendChild(th);
  });
  thead.appendChild(headerTr);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');

  rows.forEach((row, idx) => {
    const tr = document.createElement('tr');
    if (idx === rows.length - 1) {
      tr.classList.add('is-last-iteration');
    }

    const rowKey = getRowKey(row, idx);
    const canExpand =
      typeof isRowExpandable === 'function' &&
      typeof renderDetailContent === 'function' &&
      Boolean(isRowExpandable(row, idx));

    const isInitiallyOpen = canExpand && Boolean(initialExpandedKeys?.has(rowKey));
    let indicatorSpan = null;

    columns.forEach((col, colIdx) => {
      const td = document.createElement('td');
      const cellText = String(col.getValue(row, idx));

      if (colIdx === 0 && canExpand) {
        indicatorSpan = document.createElement('span');
        indicatorSpan.setAttribute('aria-hidden', 'true');
        indicatorSpan.textContent = isInitiallyOpen ? '▾ ' : '▸ ';
        td.appendChild(indicatorSpan);
        td.appendChild(document.createTextNode(cellText));
      } else {
        td.textContent = cellText;
      }

      tr.appendChild(td);
    });

    tbody.appendChild(tr);

    if (canExpand) {
      const detailNode = renderDetailContent(row, idx);
      if (detailNode) {
        tr.classList.add('expandable-row');
        tr.dataset.rowKey = rowKey;
        tr.tabIndex = 0;
        tr.setAttribute('role', 'button');
        tr.setAttribute('aria-expanded', isInitiallyOpen ? 'true' : 'false');
        tr.setAttribute(
          'aria-label',
          `Iteración k = ${rowKey}: pulsa para desplegar u ocultar detalles del paso`
        );

        const detailTr = document.createElement('tr');
        detailTr.className = 'detail-row';
        detailTr.dataset.detailFor = rowKey;
        detailTr.hidden = !isInitiallyOpen;

        const detailTd = document.createElement('td');
        detailTd.colSpan = columns.length;
        detailTd.appendChild(detailNode);
        detailTr.appendChild(detailTd);

        const toggleDetail = () => {
          const willOpen = detailTr.hidden;
          detailTr.hidden = !willOpen;
          tr.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
          if (indicatorSpan) {
            indicatorSpan.textContent = willOpen ? '▾ ' : '▸ ';
          }
        };

        tr.addEventListener('click', toggleDetail);
        tr.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            toggleDetail();
          }
        });

        tbody.appendChild(detailTr);
      }
    }
  });

  table.appendChild(tbody);
  container.appendChild(table);
}

/**
 * Renderiza la tabla estándar de métodos iterativos lineales (Jacobi y Gauss-Seidel)
 * desde k = 0 mostrando k, cada componente x_i y el error de la iteración.
 *
 * @param {HTMLElement} container Contenedor DOM destino.
 * @param {Array<{ k: number, x: number[], error: number | null }>} history Historial desde k = 0.
 * @param {number} decimals Cantidad de decimales visibles para el vector x.
 * @param {{ errorLabel?: string }} [options={}]
 */
export function renderLinearIterationsTable(container, history, decimals, options = {}) {
  const { errorLabel = 'Error' } = options;

  if (!Array.isArray(history) || history.length === 0) {
    renderIterationsTable(container, { columns: [], rows: [] });
    return;
  }

  const dim = Array.isArray(history[0].x) ? history[0].x.length : 0;
  const columns = [
    {
      header: 'k',
      getValue: (entry) => String(entry.k)
    }
  ];

  for (let i = 0; i < dim; i += 1) {
    columns.push({
      header: `x${toSubscript(i + 1)}`,
      getValue: (entry) => formatNumber(entry.x?.[i], decimals)
    });
  }

  columns.push({
    header: errorLabel,
    getValue: (entry) => formatMetric(entry.error)
  });

  renderIterationsTable(container, {
    columns,
    rows: history,
    getRowKey: (entry) => String(entry.k)
  });
}
