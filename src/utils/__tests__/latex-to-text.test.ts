import { convertMath, latexToText } from '@/utils/latex-to-text';

describe('latexToText', () => {
  it('turns the photosynthesis answer from the tester screenshot into plain text', () => {
    const answer = [
      'The overall chemical equation for photosynthesis is:',
      '',
      '$$6\\text{CO}_2 + 6\\text{H}_2\\text{O} + \\text{Light Energy} \\rightarrow \\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2$$',
      '',
      'Photosynthesis is broadly divided into two stages:',
    ].join('\n');
    const out = latexToText(answer);
    expect(out).toContain('6CO₂ + 6H₂O + Light Energy → C₆H₁₂O₆ + 6O₂');
    expect(out).not.toMatch(/[\\$]|text\{/);
    expect(out.startsWith('The overall chemical equation')).toBe(true);
    expect(out).toContain('Photosynthesis is broadly divided into two stages:');
  });

  it.each([
    ['inline $...$', 'Water is $\\text{H}_2\\text{O}$.', 'Water is H₂O.'],
    ['\\( \\)', 'Energy: \\(E = mc^2\\)', 'Energy: E = mc²'],
    ['\\[ \\] over several lines', 'Roots:\n\\[\nx = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\n\\]', 'Roots:\nx = (−b ± √(b² − 4ac))/(2a)'],
  ])('converts %s', (_name, input, expected) => {
    expect(latexToText(input).replace(/-/g, '−')).toBe(expected.replace(/-/g, '−'));
  });

  it('leaves money, plain text and snake_case alone', () => {
    const plain = 'It costs $5 and $10 today. Use the user_id field. **Bold** stays.';
    expect(latexToText(plain)).toBe(plain);
  });

  it('converts stray commands outside delimiters', () => {
    expect(latexToText('CO2 \\rightarrow O2 and 2 \\times 3')).toBe('CO2 → O2 and 2 × 3');
  });

  it('keeps Markdown around the maths', () => {
    expect(latexToText('- **Glucose** ($\\text{C}_6\\text{H}_{12}\\text{O}_6$): sugar')).toBe('- **Glucose** (C₆H₁₂O₆): sugar');
  });

  it('leaves code alone, also while it is still being written', () => {
    const code = 'Run `cd C:\\to\\in` then:\n```sh\necho $a_1 $b_2$ \\times\n```';
    expect(latexToText(code)).toBe(code);
    expect(latexToText('$x^2$\n```py\nprint("\\to")')).toBe('x²\n```py\nprint("\\to")');
  });

  it('shows working over several lines on its own lines', () => {
    expect(latexToText('\\[\\begin{aligned} 2x &= 6 \\\\ x &= 3 \\end{aligned}\\]')).toBe('2x = 6\nx = 3');
  });

  it('is a no-op for text without LaTeX', () => {
    expect(latexToText('')).toBe('');
    expect(latexToText('Hello, Jason!')).toBe('Hello, Jason!');
  });
});

describe('convertMath', () => {
  it.each([
    ['\\Delta H < 0', 'ΔH < 0'],
    ['a \\leq b \\neq c \\geq d', 'a ≤ b ≠ c ≥ d'],
    ['\\pi r^2', 'πr²'],
    ['25^\\circ C', '25°C'],
    ['x^{n+1}', 'xⁿ⁺¹'],
    ['x_{max}', 'xₘₐₓ'],
    ['v_{final}', 'v_(final)'], // no subscript f in Unicode: readable fallback
    ['\\frac{1}{2}', '1/2'],
    ['\\boxed{x = 5}', 'x = 5'],
    ['\\sqrt[3]{27} = 3', '∛27 = 3'],
    ['\\vec{F} = m\\vec{a}', 'F = ma'],
    ['\\int_0^1 x^2 dx', '∫₀¹ x² dx'],
    ['\\sqrt{2} \\approx 1.41', '√2 ≈ 1.41'],
    ['\\text{Fe}^{3+}', 'Fe³⁺'],
    ['2\\text{H}_2 + \\text{O}_2 \\rightleftharpoons 2\\text{H}_2\\text{O}', '2H₂ + O₂ ⇌ 2H₂O'],
    ['\\left( a + b \\right)^2', '( a + b )²'],
  ])('%s → %s', (input, expected) => {
    expect(convertMath(input)).toBe(expected);
  });
});
