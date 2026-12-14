import { Fragment, type ReactNode } from 'react';
import { tMaybe, type Key } from './index';

/**
 * Like t(), but placeholders may be React nodes: `rich('lot.payNow', { price: <b>{money(x)}</b> })`.
 * Strings and numbers are substituted (and formatted) by t(); the rest are inserted as nodes.
 */
export function rich(key: Key, params: Record<string, ReactNode>): ReactNode {
  const plain: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) if (typeof v === 'string' || typeof v === 'number') plain[k] = v;
  const text = tMaybe(key, plain) ?? key;
  const parts = text.split(/\{(\w+)\}/);
  return parts.map((part, i) => (i % 2 ? <Fragment key={i}>{params[part] ?? `{${part}}`}</Fragment> : part));
}
