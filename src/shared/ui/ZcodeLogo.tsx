type ZcodeLogoProps = {
  className?: string;
};

/** Rendered by the shared LLMProviderLogo when the provider is ZCode. */
const ZcodeLogo = ({ className = 'w-5 h-5' }: ZcodeLogoProps) => (
  <svg
    viewBox="0 0 24 24"
    role="img"
    aria-label="ZCode"
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect x="2.5" y="2.5" width="19" height="19" rx="4" className="fill-foreground" />
    <path
      d="M7.5 8.5h9l-9 7h9"
      className="stroke-background"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default ZcodeLogo;
