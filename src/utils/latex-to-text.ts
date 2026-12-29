/**
 * Turn LaTeX maths in an AI answer into readable plain text, e.g.
 *   $$6\text{CO}_2 + 6\text{H}_2\text{O} \rightarrow \text{C}_6\text{H}_{12}\text{O}_6$$
 *   → 6CO₂ + 6H₂O → C₆H₁₂O₆
 *
 * The chat bubble (MarkdownText) only renders simple Markdown, so raw LaTeX
 * showed up as symbols. The backend now asks the model for plain text; this is
 * the safety net for answers that still contain LaTeX (and for old answers).
 *
 * Only text inside maths delimiters ($$…$$, \[…\], \(…\), and $…$ that looks
 * like maths) gets sub/superscripts converted, so "$5 and $10" and snake_case
 * stay as they are. Stray commands such as \rightarrow are converted anywhere.
 */

const SUB: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
  a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', h: 'ₕ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', p: 'ₚ', s: 'ₛ', t: 'ₜ', i: 'ᵢ', j: 'ⱼ', r: 'ᵣ', u: 'ᵤ', v: 'ᵥ',
};

const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ', x: 'ˣ', y: 'ʸ', a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', k: 'ᵏ', m: 'ᵐ', T: 'ᵀ',
};

const SYMBOLS: [RegExp, string][] = [
  [/\\(?:longrightarrow|rightarrow|to)(?![a-zA-Z])/g, '→'],
  [/\\(?:longleftarrow|leftarrow|gets)(?![a-zA-Z])/g, '←'],
  [/\\(?:rightleftharpoons|rightleftarrows|leftrightarrows|leftrightarrow)(?![a-zA-Z])/g, '⇌'],
  [/\\(?:Rightarrow|implies)(?![a-zA-Z])/g, '⇒'],
  [/\\(?:Leftrightarrow|iff)(?![a-zA-Z])/g, '⇔'],
  [/\\times(?![a-zA-Z])/g, '×'],
  [/\\cdot(?![a-zA-Z])/g, '·'],
  [/\\div(?![a-zA-Z])/g, '÷'],
  [/\\pm(?![a-zA-Z])/g, '±'],
  [/\\mp(?![a-zA-Z])/g, '∓'],
  [/\\(?:leq|le)(?![a-zA-Z])/g, '≤'],
  [/\\(?:geq|ge)(?![a-zA-Z])/g, '≥'],
  [/\\(?:neq|ne)(?![a-zA-Z])/g, '≠'],
  [/\\approx(?![a-zA-Z])/g, '≈'],
  [/\\equiv(?![a-zA-Z])/g, '≡'],
  [/\\propto(?![a-zA-Z])/g, '∝'],
  [/\\infty(?![a-zA-Z])/g, '∞'],
  [/\\partial(?![a-zA-Z])/g, '∂'],
  [/\\nabla(?![a-zA-Z])/g, '∇'],
  [/\\sum(?![a-zA-Z])/g, 'Σ'],
  [/\\prod(?![a-zA-Z])/g, 'Π'],
  [/\\int(?![a-zA-Z])/g, '∫'],
  [/\\in(?![a-zA-Z])/g, '∈'],
  [/\\therefore(?![a-zA-Z])/g, '∴'],
  [/\\angle(?![a-zA-Z])/g, '∠'],
  [/\\(?:ldots|dots|cdots)(?![a-zA-Z])/g, '…'],
  [/\^\s*\{?\s*\\circ\s*\}?/g, '°'],
  [/\\(?:circ|degree)(?![a-zA-Z])/g, '°'],
  [/\\%/g, '%'],
  [/\\(?:quad|qquad|,|;|:|!| )/g, ' '],
  [/\\(?:left|right|big|Big|bigg|Bigg)(?![a-zA-Z])/g, ''],
];

const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
  upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};

/** Replace \name{…} (no nesting inside) with what `fn` returns, until none are left. */
function replaceCommand(s: string, names: string, args: 1 | 2, fn: (...a: string[]) => string): string {
  const re = new RegExp(`\\\\(?:${names})\\s*${'\\{([^{}]*)\\}'.repeat(args)}`, 'g');
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(re, (_m, a: string, b: string) => fn(a, b));
  }
  return s;
}

function script(body: string, map: Record<string, string>, mark: '_' | '^'): string {
  const chars = [...body.replace(/\s+/g, '')];
  if (chars.length && chars.every((c) => map[c])) return chars.map((c) => map[c]).join('');
  return mark === '^' ? `^(${body.trim()})` : `_(${body.trim()})`;
}

/** A single number or letter stands alone; anything else gets brackets: 1/2, √x, (b² − 4ac), (2a). */
function group(s: string): string {
  const t = s.trim();
  return /^(\d+(\.\d+)?|[A-Za-zα-ωΑ-Ω])$/.test(t) ? t : `(${t})`;
}

/** Convert one piece of LaTeX maths (without its delimiters) to plain text. */
export function convertMath(src: string): string {
  let s = src
    .replace(/\s*\n\s*/g, ' ')
    // Working over several lines: \begin{aligned} a &= b \\ &= c \end{aligned}
    .replace(/\\(?:begin|end)\{[^{}]*\}/g, '')
    .replace(/\s*\\\\\s*/g, '\n')
    .replace(/(^|[^\\])&/g, '$1');
  // Innermost first, so \frac{-b \pm \sqrt{b^2-4ac}}{2a} works: each pass
  // replaces commands whose arguments contain no more braces.
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = replaceCommand(s, 'text|textrm|textbf|textit|mathrm|mathbf|mathit|mathsf|mathbb|mathcal|operatorname|mbox|ce|boxed|vec|hat|bar|overline|underline', 1, (a) => a);
    s = replaceCommand(s, 'sqrt', 1, (a) => `√${group(a)}`);
    s = replaceCommand(s, 'd?frac|tfrac', 2, (a, b) => `${group(a)}/${group(b)}`);
  }
  s = s.replace(/\\sqrt\[3\]\{([^{}]*)\}/g, (_m, a: string) => `∛${group(a)}`);
  s = s.replace(/\\sqrt\s*(\w)/g, '√$1');
  for (const [re, out] of SYMBOLS) s = s.replace(re, out);
  // A space after a command word doesn't print in LaTeX: "\Delta H" is ΔH.
  s = s.replace(/\\([a-zA-Z]+)(?: (?=[A-Za-z]))?/g, (m, name: string) => GREEK[name] ?? m);
  s = s.replace(/_\{([^{}]*)\}/g, (_m, b: string) => script(b, SUB, '_'));
  s = s.replace(/\^\{([^{}]*)\}/g, (_m, b: string) => script(b, SUP, '^'));
  s = s.replace(/_([A-Za-z0-9])/g, (_m, b: string) => script(b, SUB, '_'));
  s = s.replace(/\^([A-Za-z0-9+\-])/g, (_m, b: string) => script(b, SUP, '^'));
  s = s.replace(/\\([a-zA-Z]+)/g, '$1'); // any command we don't know: keep its name
  s = s.replace(/[{}]/g, '');
  return s.replace(/[ \t]{2,}/g, ' ').trim();
}

const looksLikeMath = (s: string) => /\\[a-zA-Z]|[_^]\{?|\\[()[\]]/.test(s);

/** Convert every LaTeX maths span in `text`, leaving code and the rest of the Markdown alone. */
export function latexToText(text: string): string {
  if (!text || !/[\\$]/.test(text)) return text;
  // Odd pieces are code (also a block that is still being written): a backslash or $ there is meant.
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]+`)/)
    .map((piece, i) => (i % 2 ? piece : convertProse(piece)))
    .join('');
}

function convertProse(text: string): string {
  let out = text
    // Display maths: its own line.
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, m: string) => convertMath(m))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, m: string) => convertMath(m))
    // Inline maths.
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, m: string) => convertMath(m))
    .replace(/(^|[^\\$\w])\$([^$\n]+?)\$(?!\w)/g, (m, pre: string, body: string) =>
      looksLikeMath(body) ? pre + convertMath(body) : m
    );
  // Stray commands outside any delimiters (e.g. "CO2 \rightarrow O2").
  if (/\\[a-zA-Z]/.test(out)) {
    out = replaceCommand(out, 'text|textbf|mathrm|mathbf', 1, (a) => a);
    for (const [re, rep] of SYMBOLS) out = out.replace(re, rep);
  }
  return out;
}
