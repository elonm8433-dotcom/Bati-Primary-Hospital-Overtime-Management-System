import React, { useCallback, useRef, useState } from 'react';

export function Panel({ title, actions, children, className = '' }) {
  return <section className={`panel ${className}`}>
    {(title || actions) && <div className="panel-heading"><h2>{title}</h2><div>{actions}</div></div>}
    {children}
  </section>;
}

export function Field({ label, children, hint, className = '' }) {
  return <label className={`field ${className}`}>
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>;
}

export function Button({ children, variant = 'primary', className = '', ...props }) {
  return <button className={`button ${variant} ${className}`} {...props}>{children}</button>;
}

export function Notice({ type = 'info', children, onClose }) {
  if (!children) return null;
  return <div className={`notice ${type}`} role="status"><span>{children}</span>{onClose && <button className="notice-close" onClick={onClose} aria-label="Close">×</button>}</div>;
}

export function StatCard({ label, value, hint }) {
  return <div className="stat-card"><span>{label}</span><strong>{value ?? '—'}</strong>{hint && <small>{hint}</small>}</div>;
}

export function DataTable({ columns, rows, empty = 'No records found. Adjust your filters or add a record to see it here.' }) {
  const [visibleKeys, setVisibleKeys] = useState(() => columns.map((column) => column.key));
  const visibleColumns = columns.filter((column) => visibleKeys.includes(column.key));
  if (!rows?.length) return <div className="empty-state">{empty}</div>;
  return <div className="data-table-wrap">
    <details className="column-visibility"><summary>Table columns</summary><div className="column-visibility-menu">
      {columns.map((column) => <label key={column.key}><input type="checkbox" checked={visibleKeys.includes(column.key)} onChange={(event) => setVisibleKeys((old) => event.target.checked ? [...old, column.key] : old.filter((key) => key !== column.key))} /> {column.label}</label>)}
      <button type="button" onClick={() => setVisibleKeys(columns.map((column) => column.key))}>Show all</button>
    </div></details>
    {visibleColumns.length ? <div className="table-scroll"><table><thead><tr>{visibleColumns.map((col) => <th key={col.key}>{col.label}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={row.id || row._id || row.recordId || index}>
        {visibleColumns.map((col) => <td key={col.key}>{col.render ? col.render(row) : (row[col.key] ?? '')}</td>)}
      </tr>)}</tbody></table></div> : <div className="empty-state">All columns are hidden. Select at least one column above.</div>}
  </div>;
}

export function Modal({ title, children, onClose, footer }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}>
    <div className="modal" role="dialog" aria-modal="true"><div className="modal-title"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close">×</button></div>
      <div className="modal-body">{children}</div>{footer && <div className="modal-footer">{footer}</div>}
    </div>
  </div>;
}

export function StatusPill({ status }) {
  const state = String(status || '').toUpperCase();
  const label = state === 'SUBMITTED' ? 'PENDING' : state;
  return <span className={`status-pill ${state.toLowerCase()}`}>{label || '—'}</span>;
}

export function Loading({ label = 'Loading…' }) { return <div className="loading">{label}</div>; }

export function useConfirmDialog() {
  const [config, setConfig] = useState(null);
  const resolver = useRef(null);
  const confirm = useCallback((message, title = 'Please confirm', confirmLabel = 'Confirm') => new Promise((resolve) => {
    resolver.current = resolve; setConfig({ message, title, confirmLabel });
  }), []);
  const finish = (value) => { resolver.current?.(value); resolver.current = null; setConfig(null); };
  const dialog = config ? <Modal title={config.title} onClose={() => finish(false)} footer={<><Button variant="secondary" onClick={() => finish(false)}>Cancel</Button><Button variant="danger" onClick={() => finish(true)}>{config.confirmLabel}</Button></>}>
    <p>{config.message}</p>
  </Modal> : null;
  return { confirm, confirmDialog: dialog };
}
