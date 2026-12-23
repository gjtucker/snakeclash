type Child = Node | string | number | null | undefined | false;
type Props = { [k: string]: unknown };
/** Tiny element builder: h('button.big', { onclick }, 'Play'). Props starting with "on" are listeners, "style" takes an object, `html` sets trusted markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K | `${K}.${string}`, props?: Props | null, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const [name, ...cls] = (tag as string).split('.');
  const e = document.createElement(name!) as HTMLElementTagNameMap[K];
  if (cls.length) e.className = cls.join(' ');
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') Object.assign(e.style, v);
    else if (k === 'html') e.innerHTML = v as string;
    else if (k === 'class') e.className += ' ' + (v as string);
    else if (k in e && k !== 'list' && typeof v !== 'string') (e as unknown as Props)[k] = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
export function clear(e: Element): void { e.replaceChildren(); }
export function setText(e: HTMLElement, s: string): void { if (e.textContent !== s) e.textContent = s; }
export const css = (n: number): string => '#' + n.toString(16).padStart(6, '0');
