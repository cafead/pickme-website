import { Icons } from '../../ui';
import { Chat, Chats, useWaiting } from './Chats';

// The edge swipe goes back; the full-width one is off because sliding a message to the right answers it.
export default { id: 'chats', name: 'Chats', hint: 'Customers, the team and private chats', group: 'cafe', icon: Icons.MessageCircle, screens: { main: Chats, chat: Chat }, options: { chat: { fullScreenGestureEnabled: false } }, useCount: useWaiting };
