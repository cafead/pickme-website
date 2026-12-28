// No rider can be chosen: because nobody has a rider's login yet, or because it is switched off.
import React from 'react';
import { useLive } from '../../core/live';
import { Empty, Icons as I } from '../../ui';
import { STAFF } from '../team/data';
import { first } from './data';

export function NoRider({ go }) {
  const off = (useLive(STAFF, 60).data || []).filter((p) => p.role === 'driver' && !p.active);
  if (off.length) return <Empty icon={I.Bike} title={off.length === 1 ? `${first(off[0].name)}'s login is switched off` : 'The rider logins are switched off'} text="Switch it on again, or add a login for another rider. Until then nobody is told about a delivery by phone." action={off.length === 1 ? `Open ${first(off[0].name)}'s login` : 'Open Team'} onAction={() => (off.length === 1 ? go('team', 'person', { id: off[0].id }) : go('team'))} />;
  return <Empty icon={I.Bike} title="No rider login yet" text="Add a login for a delivery rider under Team. Until then nobody is told about a delivery by phone." action="Open Team" onAction={() => go('team')} />;
}
