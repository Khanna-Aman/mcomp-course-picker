/** Site-wide constants. One place to change when the repository or the term moves. */

export const SITE = {
  title: 'MComp Course Picker',
  repoUrl: 'https://github.com/Khanna-Aman/mcomp-course-picker',
  /** Opens a new issue with the page and the claim already filled in. */
  issueUrl: 'https://github.com/Khanna-Aman/mcomp-course-picker/issues/new',
  programme: 'NUS Master of Computing, General Track',
  intake: 'August 2026 intake, full-time',
  acadYear: 'AY2026/27',
  semester: 2 as const,
  /** Error reports are not read before this date (ISO, Singapore time). The footer says so until then. */
  awayUntil: '2026-12-28',
  author: 'Aman Khanna',
};

/** Builds a prefilled "report an error" link for one page or one claim. */
export function reportUrl(where: string, claim?: string): string {
  const q = new URLSearchParams({
    title: `Error on ${where}`,
    body: [
      `Page: ${where}`,
      claim ? `What the site says: ${claim}` : 'What the site says: ',
      'What is correct: ',
      'Source (link to an NUS, SoC or NUSMods page): ',
    ].join('\n'),
  });
  return `${SITE.issueUrl}?${q.toString()}`;
}
