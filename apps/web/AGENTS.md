<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Button System & UI Primitives (Strict Governance)

All interactive buttons and button-like links in `apps/web` MUST adhere to the following rules:

1. **NO RAW `<button>` TAGS**:
   - Never write raw `<button>` or `<Link className="...">` to build buttons.
   - Always import and use the polymorphic `<Button>` primitive from `@/components/ui/button`.

2. **POLYMORPHIC USAGE**:
   - Action / Submit button: `<Button variant="..." size="..." type="button|submit">Label</Button>`
   - Navigation Link button: `<Button href="/path" variant="..." size="...">Label</Button>` (automatically renders Next.js `<Link>`).

3. **STANDARD VARIANTS & SIZES**:
   - Do NOT write custom CSS classes, unstyled buttons, or inline styles for buttons.
   - `variant`:
     - `"primary"`: Primary action (Submit, Create, Save, Checkout, Confirm).
     - `"secondary"`: Secondary action (Cancel, Back, Close modal, Secondary filters).
     - `"danger"`: Destructive action (Delete, Revoke, Reject, Ban).
     - `"ghost"`: Borderless flat action (View all, Quick close, Simple icon button).
     - `"outline"`: Transparent bordered button.
   - `size`:
     - `"sm"`: 36px height (compact toolbars, data tables).
     - `"md"`: 44px height (default, meets touch-target standard on Mobile/Tablet).
     - `"lg"`: 52px height (prominent CTA, login forms).

4. **ICONS & SPACING**:
   - Always use Phosphor icons from `@phosphor-icons/react`.
   - Pass icons via `iconLeft` or `iconRight` props to ensure standard `8px` spacing (`gap: 8px`).
   - Do NOT use raw Unicode characters (e.g. `✕`) as icon substitutes.

5. **LOADING & ACCESSIBILITY**:
   - When triggering an async mutation, use `loading={isSubmitting}` to activate the built-in spinner and auto-disable the button (`aria-busy="true"`).
   - Icon-only buttons MUST specify `aria-label="Action description"`.
