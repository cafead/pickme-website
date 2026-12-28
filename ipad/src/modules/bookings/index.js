import { CalendarDays } from '../../ui/icons';
import Bookings from './Bookings';
import { BookingPage } from './Booking';
import { MessagePage } from './Messages';
import { AlbumPage } from './Album';
import { useCount } from './data';

export default { id: 'bookings', name: 'Bookings and guests', hint: 'Tables, what is coming, reviews and messages', group: 'cafe', icon: CalendarDays, screens: { main: Bookings, booking: BookingPage, message: MessagePage, album: AlbumPage }, useCount };
