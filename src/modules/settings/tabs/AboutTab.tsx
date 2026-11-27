import { APP_VERSION, DEVANYWHERE_WORDMARK_FONT_FAMILY } from '@/shared/constants';

/** Rendered by Settings for the "about" tab, showing version and license info. */
export default function AboutTab() {
  return (
    <div className="space-y-6">
      {/* Logo + name + version */}
      <div className="flex items-center gap-3">
        <img src="/logo.svg" alt="DevAnyWhere" className="h-10 w-10 flex-shrink-0" />
        <div>
          <div className="flex items-center gap-2">
            <span
              className="text-base font-semibold text-foreground"
              style={{ fontFamily: DEVANYWHERE_WORDMARK_FONT_FAMILY }}
            >
              DevAnyWhere
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              v{APP_VERSION}
            </span>
          </div>
        </div>
      </div>

      {/* License */}
      <div className="border-t border-border/50 pt-4">
        <p className="text-xs text-muted-foreground/60">
          DevAnyWhere. All rights reserved.
        </p>
      </div>
    </div>
  );
}
