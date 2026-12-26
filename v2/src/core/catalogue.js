/* The only thing v2 reads from the current app: the names of the VCE subjects. */
import { VCE_SUBJECTS } from '../../../src/data/vceSubjects.js';
import { shortSubject } from '../../../src/lib/subjectShort.js';
export const SUBJECT_NAMES = VCE_SUBJECTS.map(s => s.name).sort((a, b) => a.localeCompare(b));
export { shortSubject };
