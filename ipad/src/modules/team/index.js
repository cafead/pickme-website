import { ShieldCheck } from '../../ui/icons';
import { useWaiting } from './data';
import Team from './Team';
import Person from './Person';
import Record from './Record';
import Ringing from './Ringing';
import Phones from './Phones';
import Problems, { Problem } from './Problems';
import Security from './Security';

export default {
  id: 'team', name: 'Team', hint: 'Logins, riders, phones and working hours', group: 'you', icon: ShieldCheck, useCount: useWaiting,
  screens: { main: Team, person: Person, record: Record, ringing: Ringing, phones: Phones, problems: Problems, problem: Problem, security: Security },
};
