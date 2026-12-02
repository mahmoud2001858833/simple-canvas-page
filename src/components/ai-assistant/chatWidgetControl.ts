// Lets any page open the AI chat widget without importing the widget itself.
// The widget (and its markdown/math renderer) stays in its own lazily loaded chunk.
let opener: ((open: boolean) => void) | null = null;

export function registerChatWidgetOpener(fn: ((open: boolean) => void) | null) {
  opener = fn;
}

export function openChatWidget() {
  opener?.(true);
}
