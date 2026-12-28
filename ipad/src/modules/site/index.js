import { Globe } from '../../ui/icons';
import Site, { PanelPage } from './Site';
import { useUnsaved } from './draft';

export default { id: 'site', name: 'Edit website', short: 'Website', hint: 'Texts, pages, colours and switches', group: 'web', icon: Globe, screens: { main: Site, panel: PanelPage }, useCount: () => (useUnsaved() ? 1 : 0) };
