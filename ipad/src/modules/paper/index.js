import { Mail } from '../../ui/icons';
import Paper from './Paper';
import MenuPage from './menu/MenuPage';
import Saved from './menu/Saved';
import Letters from './letters/Letters';
import Letter from './letters/Letter';
import Tables from './tables/Tables';

export default { id: 'paper', name: 'Print menu and letters', short: 'Paper', hint: 'The paper menu, letters and table QR codes', group: 'make', icon: Mail, screens: { main: Paper, menu: MenuPage, saved: Saved, letters: Letters, letter: Letter, tables: Tables } };
