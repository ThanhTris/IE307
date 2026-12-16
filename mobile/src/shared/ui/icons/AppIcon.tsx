import { BookOpen, ExternalLink, FileText, LifeBuoy, Lock, Palette, ShieldCheck, Type, Bell, CheckCheck, CircleHelp, Heart, Undo2, Cake, CameraOff, Ellipsis, CalendarDays, Check, Citrus, CookingPot, Copy, Flame, Globe, Hand, Leaf, LogOut, Pencil, Trash2, UserPlus, Wheat, CircleCheck, CircleX, Info, TriangleAlert, ChevronDown, ChevronLeft, ChevronRight, Clock, Coins, Cookie, Hourglass, House, Infinity as InfinityIcon, LogIn, Minus, Moon, Package, Plus, QrCode, Search, Share2, Salad, Soup, Sun, User, Users, Utensils, UtensilsCrossed, Wallet, X, Zap, type LucideIcon } from 'lucide-react-native';

import { SunriseIcon } from './SunriseIcon';
import { GoogleIcon } from './GoogleIcon';
import { useTextScale } from '../../lib/textScale';

/** One vector icon set (Lucide, SVG) for the whole app: sharp at any size or zoom. */
const icons = {
  home: House,
  friends: Users,
  history: Clock,
  profile: User,
  bell: Bell,
  back: ChevronLeft,
  next: ChevronRight,
  plus: Plus,
  minus: Minus,
  check: Check,
  join: LogIn,
  lightning: Zap,
  hourglass: Hourglass,
  search: Search,
  bowl: Soup,
  noodles: Utensils,
  sunrise: SunriseIcon,
  sun: Sun,
  salad: Salad,
  meal: UtensilsCrossed,
  moon: Moon,
  snack: Cookie,
  wallet: Wallet,
  coins: Coins,
  box: Package,
  infinity: InfinityIcon,
  qr: QrCode,
  share: Share2,
  down: ChevronDown,
  close: X,
  success: CircleCheck,
  error: CircleX,
  warning: TriangleAlert,
  info: Info,
  rice: Wheat,
  pot: CookingPot,
  cake: Cake,
  globe: Globe,
  leaf: Leaf,
  citrus: Citrus,
  flame: Flame,
  hand: Hand,
  edit: Pencil,
  inviteUser: UserPlus,
  logout: LogOut,
  calendar: CalendarDays,
  trash: Trash2,
  copy: Copy,
  cameraOff: CameraOff,
  more: Ellipsis,
  undo: Undo2,
  readAll: CheckCheck,
  help: CircleHelp,
  heart: Heart,
  lock: Lock,
  palette: Palette,
  textSize: Type,
  book: BookOpen,
  lifebuoy: LifeBuoy,
  shield: ShieldCheck,
  file: FileText,
  external: ExternalLink,
  google: GoogleIcon,
} satisfies Record<string, LucideIcon>;

export type AppIconName = keyof typeof icons;

/**
 * How an icon follows the text size. `text` (default): an icon up to 32 grows exactly as much as body text, so it stays
 * in proportion with the words beside it; bigger icons are illustrations and keep their size. `title`: beside a screen
 * title, which grows less. `none`: the size is already final (bottom tabs, a caller that scaled it), or the icon sits
 * inside a frame that keeps its own size (a 56–112dp status circle, a dish picture), where a grown icon would fill it.
 */
export type IconScale = 'text' | 'title' | 'box' | 'none';

export function AppIcon({ name, size = 24, color, strokeWidth = 2, testID, scaleWith = 'text' }: { name: AppIconName; size?: number; color?: string; strokeWidth?: number; testID?: string; scaleWith?: IconScale }) {
  const Icon = icons[name];
  const { iconSize, titleIconSize, boxIconSize } = useTextScale();
  const drawn = scaleWith === 'none' ? size
    : scaleWith === 'title' ? titleIconSize(size)
      : scaleWith === 'box' ? boxIconSize(size)
        : iconSize(size);
  return <Icon testID={testID} size={drawn} color={color} strokeWidth={strokeWidth} accessible={false} importantForAccessibility="no-hide-descendants" />;
}
