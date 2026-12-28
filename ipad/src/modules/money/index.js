import { Wallet } from '../../ui/icons';
import Money from './Money';
import Bank from './Bank';
import Fonepay from './Fonepay';
import Day from './Day';
import History from './History';
import Log from './Log';
import { useCount } from './data';

export default { id: 'money', name: 'Money and Fonepay', hint: 'Cash drawer, bank, deposits, expenses', group: 'money', icon: Wallet, useCount, screens: { main: Money, bank: Bank, fonepay: Fonepay, day: Day, history: History, log: Log } };
