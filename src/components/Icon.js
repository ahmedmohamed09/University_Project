import { ReactComponent as Chat } from '../icons/chat.svg';
import { ReactComponent as Users } from '../icons/users.svg';
import { ReactComponent as Books } from '../icons/books.svg';
import { ReactComponent as Calendar } from '../icons/calendar.svg';
import { ReactComponent as Muted } from '../icons/muted.svg';
import { ReactComponent as User } from '../icons/user.svg';
import { ReactComponent as Clock } from '../icons/clock.svg';
import { ReactComponent as Prohibited } from '../icons/prohibited.svg';
import { ReactComponent as Warning } from '../icons/warning.svg';
import { ReactComponent as Bolt } from '../icons/bolt.svg';
import { ReactComponent as Check } from '../icons/check.svg';
import { ReactComponent as X } from '../icons/x.svg';
import { ReactComponent as Clipboard } from '../icons/clipboard.svg';
import { ReactComponent as Broadcast } from '../icons/broadcast.svg';
import { ReactComponent as Stop } from '../icons/stop.svg';
import { ReactComponent as ChevronLeft } from '../icons/chevron-left.svg';
import { ReactComponent as ChevronRight } from '../icons/chevron-right.svg';
import { ReactComponent as ChevronUp } from '../icons/chevron-up.svg';
import { ReactComponent as Plus } from '../icons/plus.svg';
import { ReactComponent as Home } from '../icons/home.svg';

const icons = {
  chat: Chat,
  users: Users,
  books: Books,
  calendar: Calendar,
  muted: Muted,
  user: User,
  clock: Clock,
  prohibited: Prohibited,
  warning: Warning,
  bolt: Bolt,
  check: Check,
  x: X,
  close: X,
  clipboard: Clipboard,
  broadcast: Broadcast,
  stop: Stop,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  plus: Plus,
  home: Home,
};

export default function Icon({ name, size = 20, style, ...props }) {
  const Component = icons[name];
  if (!Component) return null;
  return (
    <Component
      width={size}
      height={size}
      style={{ verticalAlign: 'middle', ...style }}
      {...props}
    />
  );
}
