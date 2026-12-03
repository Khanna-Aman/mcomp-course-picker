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
  /** Every page warns when the NUSMods snapshot is older than this. The deploy refreshes it once a day. */
  staleAfterDays: 3,
  /**
   * From this date (ISO, Singapore time) every page says the site is no longer updated: the day after the
   * last Semester 2 registration date the site lists, the Add/Change Tutorial Class appeal to 18:00 on
   * Tuesday 26 January 2027 (fact coursereg-appeal-tutorial-class).
   */
  retiredFrom: '2027-01-27',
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
