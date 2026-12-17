/** Styles of the summary. The colors come from the bubble, so they follow the theme of WhatsApp. */
export const STYLES = `
  :host { all: initial; }

  * { box-sizing: border-box; }

  .root {
    color: var(--wwu-text, #111b21);
    font: 14px/20px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    margin: 4px 0 6px;
    max-width: 420px;
  }

  button {
    background: none;
    border: 0;
    border-radius: 8px;
    color: inherit;
    cursor: pointer;
    font: inherit;
    font-size: 13px;
    padding: 4px 8px;
  }

  button:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
  button:focus-visible { outline: 2px solid #1daa61; outline-offset: 1px; }

  .start, .busy {
    align-items: center;
    background: var(--wwu-surface, #fff);
    border-radius: 16px;
    display: inline-flex;
    font-size: 13px;
    gap: 8px;
    padding: 5px 12px;
  }

  .start:hover {
    background: color-mix(in srgb, currentColor 10%, var(--wwu-surface, #fff));
  }

  .spinner {
    animation: spin 0.8s linear infinite;
    border: 2px solid color-mix(in srgb, currentColor 25%, transparent);
    border-radius: 50%;
    border-top-color: #1daa61;
    height: 14px;
    width: 14px;
  }

  .card {
    background: var(--wwu-surface, #fff);
    border-radius: 8px;
    overflow-wrap: anywhere;
    padding: 10px 12px 6px;
    user-select: text;
  }

  p, ul { margin: 0 0 8px; }
  ul { padding-left: 18px; }
  li { margin-bottom: 2px; }

  .transcript {
    border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent);
    max-height: 280px;
    overflow-y: auto;
    padding-top: 8px;
    white-space: pre-wrap;
  }

  .muted { opacity: 0.7; }
  .actions { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 -8px; }

  [hidden] { display: none; }

  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 3s; } }
`;
