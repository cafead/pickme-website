import { NotebookPen } from '../../ui/icons';
import { late, useNotes } from '../../core/notes';
import Notes from './Notes';

export default { id: 'notes', name: 'Notes and tasks', hint: 'Write anything down, also without internet', group: 'top', icon: NotebookPen, screens: { main: Notes }, useCount: () => useNotes().tasks.filter(late).length };
