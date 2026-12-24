import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Rule = { tag: string; className: string; declarations: [string, string][] };

function parseRules(css: string): Rule[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) => {
    const declarations = body.split(';').filter(part => part.trim()).map(part => {
      const colon = part.indexOf(':');
      return [part.slice(0, colon).trim(), part.slice(colon + 1).trim()] as [string, string];
    });
    return selectors.split(',').map(selector => {
      const [tag, className = ''] = selector.trim().split('.');
      return { tag, className, declarations };
    });
  });
}

/**
 * Prepare a file from public/diagrams for use inside a page.
 *
 * The downloadable SVGs style themselves with a <style> block. The site's
 * content security policy blocks inline styles, so those rules are written onto
 * the elements as attributes. Every ID gets a prefix, because one page can hold
 * more than a hundred diagrams.
 */
export function inlineSvg(path: string, prefix: string): string {
  let svg = readFileSync(join(process.cwd(), 'public', path), 'utf8');
  const style = svg.match(/<style>([\s\S]*?)<\/style>/);
  if (style) {
    const rules = parseRules(style[1]);
    svg = svg.replace(style[0], '');
    svg = svg.replace(/<([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")*)(\s*)(\/?)>/g, (_, tag, source, space, slash) => {
      const attributes = new Map<string, string>([...source.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
      const classes = (attributes.get('class') ?? '').split(/\s+/);
      const styles = new Map<string, string>();
      for (const rule of rules) {
        if ((rule.tag && rule.tag !== tag) || (rule.className && !classes.includes(rule.className))) continue;
        for (const [name, value] of rule.declarations) styles.set(name, value);
      }
      for (const name of styles.keys()) attributes.delete(name);
      const write = (entries: Map<string, string>) => [...entries].map(([name, value]) => ` ${name}="${value.replaceAll('"', '&quot;')}"`).join('');
      return `<${tag}${write(attributes)}${space}${write(styles)}${slash}>`;
    });
  }
  const ids = new Set([...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  const rename = (id: string) => (ids.has(id) ? `${prefix}-${id}` : id);
  return svg
    .replace(/(\s)id="([^"]+)"/g, (_, space, id) => `${space}id="${rename(id)}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${rename(id)})`)
    .replace(/(aria-labelledby|aria-describedby)="([^"]+)"/g, (_, name, value) => `${name}="${value.split(/\s+/).map(rename).join(' ')}"`);
}
