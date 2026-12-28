// Everything the pages of Billing read, asked once and shared (core/live.js).
import { useEffect, useMemo } from 'react';
import { useContent } from '../../core/content';
import { useLive } from '../../core/live';
import { catalogue } from './shelf';
import { setTerms } from './rules';
import { follow, OFTEN, ORDERS, SETUP, TABS } from './actions';

export function useShop() {
  const content = useContent(60);
  const setup = useLive(SETUP, 60);
  const tabs = useLive(TABS, 6);
  const orders = useLive(ORDERS, 10);
  const often = useLive(OFTEN, 300);
  const wheel = useLive('/api/spin', 300);
  useEffect(() => { follow(tabs.data); }, [tabs.data]);
  const loyalty = content.data && content.data.loyalty;
  useMemo(() => setTerms(loyalty), [loyalty]); // before anything on this page is summed up
  const all = useMemo(() => (content.data && setup.data ? catalogue(content.data, setup.data) : []), [content.data, setup.data]);
  return { lives: [content, setup, tabs, orders], content: content.data, setup: setup.data, tabs: tabs.data, orders: orders.data, often: often.data, wheel: wheel.data, all, live: content.data ? setup : content };
}
