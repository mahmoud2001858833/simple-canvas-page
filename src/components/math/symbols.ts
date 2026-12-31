import { toTex } from '@/lib/mathText';

export interface SymbolGroup { ar: string; en: string; symbols: string[] }
const list = (s: string) => s.split(' ');

export const SYMBOL_GROUPS: SymbolGroup[] = [
  { ar: 'أساسية', en: 'Basic', symbols: list('+ − × ÷ = ≠ ± ∓ √ ∛ ∜ ∞ π % ‰ ° · ∗ / | ‖ ( ) [ ] { } ! …') },
  { ar: 'مقارنة', en: 'Compare', symbols: list('< > ≤ ≥ ≪ ≫ ≮ ≯ ≈ ≅ ≡ ≢ ∼ ≃ ∝ ≺ ≻') },
  { ar: 'أسس وأدلة', en: 'Powers', symbols: list('⁰ ¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁺ ⁻ ⁿ ˣ ⁽ ⁾ ₀ ₁ ₂ ₃ ₄ ₅ ₆ ₇ ₈ ₉ ₊ ₋ ₙ ₓ ₍ ₎') },
  { ar: 'كسور جاهزة', en: 'Fractions', symbols: list('½ ⅓ ⅔ ¼ ¾ ⅕ ⅖ ⅗ ⅘ ⅙ ⅚ ⅐ ⅛ ⅜ ⅝ ⅞ ⅑ ⅒') },
  { ar: 'يونانية', en: 'Greek', symbols: list('α β γ δ ε ζ η θ ι κ λ μ ν ξ π ρ σ τ υ φ χ ψ ω ϕ ϑ Γ Δ Θ Λ Ξ Π Σ Φ Ψ Ω') },
  { ar: 'تفاضل وتكامل', en: 'Calculus', symbols: list('∫ ∬ ∭ ∮ ∑ ∏ ∂ ∇ Δ → ∞ ′ ″ ‴ dx dy dt ƒ') },
  { ar: 'مجموعات', en: 'Sets', symbols: list('∈ ∉ ∋ ⊂ ⊃ ⊆ ⊇ ⊄ ⊈ ∪ ∩ ∖ ∅ ℕ ℤ ℚ ℝ ℂ ℙ') },
  { ar: 'منطق', en: 'Logic', symbols: list('∀ ∃ ∄ ¬ ∧ ∨ ⊕ ⇒ ⇐ ⇔ ∴ ∵ ⊢ ⊨') },
  { ar: 'هندسة', en: 'Geometry', symbols: list('∠ ∡ ∟ ⊥ ∥ ∦ △ ▲ □ ▱ ○ ⌒ ° ′ ″ ≅ ∼') },
  { ar: 'أسهم', en: 'Arrows', symbols: list('→ ← ↑ ↓ ↔ ↕ ⇒ ⇐ ⇔ ⇌ ⟶ ⟵ ↦ ↗ ↘') },
  { ar: 'فيزياء وكيمياء', en: 'Science', symbols: list('℃ ℉ Å Ω μ ℏ λ ν ρ ε₀ μ₀ ⇌ ↑ ↓ ⁺ ⁻ ²⁺ ²⁻ ³⁺ ³⁻ ₂ ₃ ₄') },
];

export interface Template { id: string; ar: string; en: string; sample: string; slots: { ar: string; en: string; value?: string }[]; build: (v: string[]) => string; /** Slots are matrix cells, laid out left to right */ grid?: true }

const slot = (ar: string, en: string, value?: string) => ({ ar, en, value });
const cells = (n: number) => Array.from({ length: n * n }, (_, i) => slot(`صف ${Math.floor(i / n) + 1} عمود ${(i % n) + 1}`, `Row ${Math.floor(i / n) + 1} col ${(i % n) + 1}`));
const grid = (kind: string, n: number) => (v: string[]) =>
  `\\begin{${kind}}${Array.from({ length: n }, (_, r) => v.slice(r * n, r * n + n).join(' & ')).join(' \\\\ ')}\\end{${kind}}`;

export const TEMPLATES: Template[] = [
  { id: 'frac', ar: 'كسر', en: 'Fraction', sample: '\\frac{a}{b}', slots: [slot('البسط', 'Top'), slot('المقام', 'Bottom')], build: ([a, b]) => `\\frac{${a}}{${b}}` },
  { id: 'pow', ar: 'أس', en: 'Power', sample: 'x^{n}', slots: [slot('الأساس', 'Base', 'x'), slot('الأس', 'Exponent')], build: ([a, b]) => `{${a}}^{${b}}` },
  { id: 'sub', ar: 'دليل سفلي', en: 'Subscript', sample: 'x_{n}', slots: [slot('الرمز', 'Symbol', 'x'), slot('الدليل', 'Index')], build: ([a, b]) => `{${a}}_{${b}}` },
  { id: 'sqrt', ar: 'جذر تربيعي', en: 'Square root', sample: '\\sqrt{x}', slots: [slot('تحت الجذر', 'Inside')], build: ([a]) => `\\sqrt{${a}}` },
  { id: 'root', ar: 'جذر نوني', en: 'nth root', sample: '\\sqrt[n]{x}', slots: [slot('درجة الجذر', 'Degree', '3'), slot('تحت الجذر', 'Inside')], build: ([n, a]) => `\\sqrt[${n}]{${a}}` },
  { id: 'int', ar: 'تكامل', en: 'Integral', sample: '\\int f\\,dx', slots: [slot('الدالة', 'Function'), slot('المتغير', 'Variable', 'x')], build: ([f, x]) => `\\int ${f}\\,d${x}` },
  { id: 'defint', ar: 'تكامل محدود', en: 'Definite integral', sample: '\\int_{a}^{b}', slots: [slot('من', 'From', '0'), slot('إلى', 'To'), slot('الدالة', 'Function'), slot('المتغير', 'Variable', 'x')], build: ([a, b, f, x]) => `\\int_{${a}}^{${b}} ${f}\\,d${x}` },
  { id: 'sum', ar: 'مجموع', en: 'Sum', sample: '\\sum_{i}^{n}', slots: [slot('من', 'From', 'i=1'), slot('إلى', 'To', 'n'), slot('الحد', 'Term')], build: ([a, b, f]) => `\\sum_{${a}}^{${b}} ${f}` },
  { id: 'prod', ar: 'جداء', en: 'Product', sample: '\\prod_{i}^{n}', slots: [slot('من', 'From', 'i=1'), slot('إلى', 'To', 'n'), slot('الحد', 'Term')], build: ([a, b, f]) => `\\prod_{${a}}^{${b}} ${f}` },
  { id: 'lim', ar: 'نهاية', en: 'Limit', sample: '\\lim_{x\\to a}', slots: [slot('المتغير', 'Variable', 'x'), slot('يقترب من', 'Approaches', '0'), slot('الدالة', 'Function')], build: ([x, a, f]) => `\\lim_{${x} \\to ${a}} ${f}` },
  { id: 'diff', ar: 'مشتقة', en: 'Derivative', sample: '\\frac{dy}{dx}', slots: [slot('الدالة', 'Function', 'y'), slot('بالنسبة إلى', 'With respect to', 'x')], build: ([y, x]) => `\\frac{d${y}}{d${x}}` },
  { id: 'pdiff', ar: 'مشتقة جزئية', en: 'Partial', sample: '\\frac{\\partial f}{\\partial x}', slots: [slot('الدالة', 'Function', 'f'), slot('بالنسبة إلى', 'With respect to', 'x')], build: ([y, x]) => `\\frac{\\partial ${y}}{\\partial ${x}}` },
  { id: 'log', ar: 'لوغاريتم', en: 'Logarithm', sample: '\\log_{a} x', slots: [slot('الأساس', 'Base', '10'), slot('العدد', 'Number')], build: ([a, x]) => `\\log_{${a}} ${x}` },
  { id: 'abs', ar: 'قيمة مطلقة', en: 'Absolute value', sample: '|x|', slots: [slot('بداخلها', 'Inside', 'x')], build: ([a]) => `\\left|${a}\\right|` },
  { id: 'vec', ar: 'متجه', en: 'Vector', sample: '\\vec{v}', slots: [slot('الرمز', 'Symbol', 'v')], build: ([a]) => `\\overrightarrow{${a}}` },
  { id: 'bar', ar: 'خط فوق', en: 'Overline', sample: '\\overline{AB}', slots: [slot('الرمز', 'Symbol', 'AB')], build: ([a]) => `\\overline{${a}}` },
  { id: 'hat', ar: 'زاوية', en: 'Angle', sample: '\\widehat{ABC}', slots: [slot('الرمز', 'Symbol', 'ABC')], build: ([a]) => `\\widehat{${a}}` },
  { id: 'binom', ar: 'توافيق', en: 'Binomial', sample: '\\binom{n}{r}', slots: [slot('الأعلى', 'Top', 'n'), slot('الأسفل', 'Bottom', 'r')], build: ([a, b]) => `\\binom{${a}}{${b}}` },
  { id: 'cases', ar: 'نظام معادلتين', en: 'System', sample: '\\begin{cases}a\\\\b\\end{cases}', slots: [slot('المعادلة الأولى', 'First equation'), slot('المعادلة الثانية', 'Second equation')], build: ([a, b]) => `\\begin{cases}${a} \\\\ ${b}\\end{cases}` },
  { id: 'm2', ar: 'مصفوفة 2×2', en: 'Matrix 2×2', sample: '\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}', slots: cells(2), build: grid('bmatrix', 2), grid: true },
  { id: 'm3', ar: 'مصفوفة 3×3', en: 'Matrix 3×3', sample: '\\begin{bmatrix}a&b&c\\\\d&e&f\\\\g&h&i\\end{bmatrix}', slots: cells(3), build: grid('bmatrix', 3), grid: true },
  { id: 'd2', ar: 'محدد 2×2', en: 'Determinant 2×2', sample: '\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}', slots: cells(2), build: grid('vmatrix', 2), grid: true },
  { id: 'react', ar: 'سهم تفاعل', en: 'Reaction arrow', sample: 'A\\xrightarrow{t}B', slots: [slot('المتفاعلات', 'Reactants'), slot('فوق السهم', 'Above arrow', 'Δ'), slot('النواتج', 'Products')], build: ([a, t, b]) => `\\mathrm{${a}} \\xrightarrow{${t}} \\mathrm{${b}}` },
];

export const buildTemplate = (t: Template, values: string[]) => `$${t.build(values.map((v) => toTex(v) || '\\square'))}$`;
