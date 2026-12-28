import { History } from '../../ui/icons';
import Safety from './Safety';
import Versions, { Version } from './Versions';
import Bin from './Bin';
import Log from './Log';
import Backups from './Backups';
import Restore from './Restore';

export default {
  id: 'safety', name: 'Backups and history', hint: 'Older versions, backups and the log', group: 'you', icon: History,
  screens: { main: Safety, versions: Versions, version: Version, bin: Bin, log: Log, backups: Backups, restore: Restore },
};
