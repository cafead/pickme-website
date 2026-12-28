import { Lightbulb } from '../../ui/icons';
import Ideas from './Ideas';
import Idea from './Idea';
import Connect from './Connect';
import { useNewIdeas } from './data';

export default { id: 'ideas', name: 'New ideas', hint: 'Food, drink and design trends for you', group: 'make', icon: Lightbulb, screens: { main: Ideas, idea: Idea, connect: Connect }, useCount: useNewIdeas };
