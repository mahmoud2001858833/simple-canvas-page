import { useEffect, useRef, useState, type RefObject } from 'react';
import { ChevronDown, ChevronUp, Sigma, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { clipboardToMathText } from '@/lib/mathClipboard';
import { MathText } from './MathText';
import { SYMBOL_GROUPS, TEMPLATES, buildTemplate, type Template } from './symbols';

type Field = HTMLInputElement | HTMLTextAreaElement;

/** Spread on any text field that should receive symbols. */
export const mathField = { 'data-math-field': '' } as const;
const asField = (t: EventTarget | null) =>
  t instanceof HTMLElement && t.matches('[data-math-field]') ? (t as Field) : null;

/** Types text at the caret the way a keyboard would, so React state and undo keep working. */
export function insertAtCaret(el: Field, text: string) {
  el.focus({ preventScroll: true });
  if (document.execCommand('insertText', false, text)) return;
  const start = el.selectionStart ?? el.value.length;
  const next = el.value.slice(0, start) + text + el.value.slice(el.selectionEnd ?? start);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, next);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  requestAnimationFrame(() => el.setSelectionRange(start + text.length, start + text.length));
}

/**
 * Symbol and equation buttons for the fields inside `scope`. Drawn inline rather than in a
 * popover: a popover inside a modal dialog cannot be scrolled and steals the caret.
 */
export function MathPalette({ scope, isRTL }: { scope: RefObject<HTMLElement>; isRTL: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const target = useRef<Field | null>(null);
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState(-1);
  const [template, setTemplate] = useState<Template | null>(null);
  const [values, setValues] = useState<string[]>([]);

  useEffect(() => {
    const el = scope.current;
    if (!el) return;
    const onFocus = (e: FocusEvent) => {
      const field = asField(e.target);
      if (field && !root.current?.contains(field)) target.current = field;
    };
    const onPaste = (e: ClipboardEvent) => {
      const field = asField(e.target);
      const data = e.clipboardData;
      if (!field || !data) return;
      const text = data.getData('text/plain');
      const converted = clipboardToMathText(data.getData('text/html'), text);
      if (converted) {
        e.preventDefault();
        insertAtCaret(field, converted);
      } else if (!text && Array.from(data.items).some((i) => i.type.startsWith('image/'))) {
        e.preventDefault();
        toast.error(isRTL ? 'هذه صورة وليست معادلة. اكتبها من أزرار الرموز.' : 'That is a picture, not an equation. Use the symbol buttons.');
      }
    };
    el.addEventListener('focusin', onFocus);
    el.addEventListener('paste', onPaste);
    return () => {
      el.removeEventListener('focusin', onFocus);
      el.removeEventListener('paste', onPaste);
    };
  }, [scope, isRTL]);

  /** The focused palette slot, if any; a focused question field is remembered as the target. */
  const readFocus = () => {
    const active = asField(document.activeElement);
    if (!active || !scope.current?.contains(active)) return null;
    if (root.current?.contains(active)) return active;
    target.current = active;
    return null;
  };

  const insert = (text: string, preferSlot: boolean) => {
    const inSlot = readFocus();
    const field = (preferSlot && inSlot) || (target.current?.isConnected ? target.current : null);
    if (!field) {
      toast.info(isRTL ? 'اضغط داخل السؤال أو الخيار أولاً، ثم اختر الرمز.' : 'Click inside a question or option first, then pick a symbol.');
      return false;
    }
    insertAtCaret(field, text);
    return true;
  };

  const pickTemplate = (t: Template) => {
    readFocus();
    setTemplate(t);
    setValues(t.slots.map((s) => s.value ?? ''));
  };
  const insertTemplate = () => {
    if (template && insert(buildTemplate(template, values), false)) setTemplate(null);
  };

  // Keeps the caret in the question while a button is pressed.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();
  const tabClass = (on: boolean) =>
    `shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${on ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`;

  return (
    <div ref={root} className="sticky top-0 z-20 rounded-xl border bg-card shadow-md" dir={isRTL ? 'rtl' : 'ltr'}>
      <button
        type="button"
        onMouseDown={keepFocus}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-sm font-bold"
      >
        <Sigma className="h-4 w-4 text-primary" />
        {isRTL ? 'الرموز والمعادلات الرياضية' : 'Math symbols and equations'}
        {open ? <ChevronUp className="ms-auto h-4 w-4" /> : <ChevronDown className="ms-auto h-4 w-4" />}
      </button>

      {open && (
        <div className="space-y-2 border-t p-2">
          <div className="flex gap-1 overflow-x-auto pb-1 sm:flex-wrap" onMouseDown={keepFocus}>
            <button type="button" className={tabClass(tab === -1)} onClick={() => setTab(-1)}>
              {isRTL ? 'معادلات' : 'Equations'}
            </button>
            {SYMBOL_GROUPS.map((g, i) => (
              <button key={g.en} type="button" className={tabClass(tab === i)} onClick={() => setTab(i)}>
                {isRTL ? g.ar : g.en}
              </button>
            ))}
          </div>

          {/* While an equation is being filled in, its boxes take the place of the equation list. */}
          <div className={`flex max-h-28 flex-wrap gap-1 overflow-y-auto ${template && tab === -1 ? 'hidden' : ''}`} onMouseDown={keepFocus}>
            {tab === -1
              ? TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => pickTemplate(t)}
                    className={`flex h-12 items-center gap-2 rounded-lg border px-2.5 text-xs transition-colors hover:border-primary ${template?.id === t.id ? 'border-primary bg-primary/10' : 'bg-background'}`}
                  >
                    <MathText text={`$${t.sample}$`} className="pointer-events-none text-[11px]" />
                    <span className="font-medium">{isRTL ? t.ar : t.en}</span>
                  </button>
                ))
              : SYMBOL_GROUPS[tab].symbols.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    dir="ltr"
                    onClick={() => insert(s, true)}
                    className="h-10 min-w-10 rounded-lg border bg-background px-2 text-lg transition-colors hover:border-primary hover:bg-primary/10"
                  >
                    {s}
                  </button>
                ))}
          </div>

          {template && (
            <div
              className="space-y-3 rounded-lg border border-primary/40 bg-primary/5 p-3"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
                  e.preventDefault();
                  insertTemplate();
                }
              }}
            >
              <div className={`grid gap-2 ${template.slots.length === 9 ? 'grid-cols-3' : template.slots.length === 1 ? '' : 'grid-cols-2'}`} dir={template.grid ? 'ltr' : undefined}>
                {template.slots.map((s, i) => (
                  <div key={`${template.id}-${i}`} className="space-y-1">
                    <Label htmlFor={`math-slot-${i}`} className="text-xs">{isRTL ? s.ar : s.en}</Label>
                    <Input
                      id={`math-slot-${i}`}
                      {...mathField}
                      autoFocus={i === 0}
                      autoComplete="off"
                      dir="ltr"
                      className="h-9"
                      value={values[i] ?? ''}
                      onChange={(e) => setValues((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
                    />
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <MathText text={buildTemplate(template, values)} className="min-w-0 flex-1 text-lg" />
                <Button type="button" size="sm" onMouseDown={keepFocus} onClick={insertTemplate}>
                  {isRTL ? 'أضف المعادلة' : 'Insert'}
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-9 w-9" onClick={() => setTemplate(null)} aria-label={isRTL ? 'إغلاق' : 'Close'}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
