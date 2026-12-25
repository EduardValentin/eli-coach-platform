import { cn } from "~/shared/design-system/lib";
import { Link, linkVariants } from "~/shared/design-system/primitives";
import { useRecordingPreferences } from "~/surfaces/public-site/shell/recording-notice/recording-preferences";

type LegalNavProps = {
  className?: string;
};

export function LegalNav(props: LegalNavProps) {
  const recordingPreferences = useRecordingPreferences();

  return (
    <nav
      aria-label="Legal"
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-6 text-sm",
        props.className,
      )}
    >
      <Link reach="touch" reloadDocument to="/privacy" variant="subtle">
        Privacy Policy
      </Link>
      <Link reach="touch" reloadDocument to="/terms" variant="subtle">
        Terms &amp; Conditions
      </Link>
      {recordingPreferences && (
        <button
          className={cn(
            linkVariants({ reach: "touch", variant: "subtle" }),
            "text-sm",
          )}
          onClick={recordingPreferences.open}
          ref={recordingPreferences.control}
          type="button"
        >
          Analytics preferences
        </button>
      )}
    </nav>
  );
}
