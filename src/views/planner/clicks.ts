/**
 * True for the second and later clicks of a double click.
 *
 * Add and Remove take their own row out of a list, so the next row slides
 * under the pointer. Without this check the second half of a double click
 * would add or remove a course the reader never looked at. A keyboard press
 * reports a detail of 0 and is never held back.
 */
export function isRepeatClick(event: { detail: number }): boolean {
  return event.detail > 1;
}
