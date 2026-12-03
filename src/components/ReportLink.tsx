import { reportUrl } from '../config';

interface Props {
  /** Where the reader is, in plain words: "the CS5242 card", "rule: level-4000 limit". */
  where: string;
  /** The statement being disputed, copied into the report so the reader need not retype it. */
  claim?: string;
  label?: string;
}

/** Opens a prefilled GitHub issue. The link leaves the site, so it opens in a new tab. */
export function ReportLink({ where, claim, label = 'Report an error' }: Props) {
  return (
    <a className="report small" href={reportUrl(where, claim)} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}
