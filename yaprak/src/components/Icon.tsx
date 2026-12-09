import React from 'react';
import type { LucideIcon } from 'lucide-react-native';
import L_house from 'lucide-react-native/icons/house';
import L_compass from 'lucide-react-native/icons/compass';
import L_pen_line from 'lucide-react-native/icons/pen-line';
import L_library from 'lucide-react-native/icons/library';
import L_user_round from 'lucide-react-native/icons/user-round';
import L_search from 'lucide-react-native/icons/search';
import L_bell from 'lucide-react-native/icons/bell';
import L_messages_square from 'lucide-react-native/icons/messages-square';
import L_heart from 'lucide-react-native/icons/heart';
import L_bookmark from 'lucide-react-native/icons/bookmark';
import L_message_circle from 'lucide-react-native/icons/message-circle';
import L_share_2 from 'lucide-react-native/icons/share-2';
import L_settings from 'lucide-react-native/icons/settings';
import L_arrow_left from 'lucide-react-native/icons/arrow-left';
import L_arrow_right from 'lucide-react-native/icons/arrow-right';
import L_pencil from 'lucide-react-native/icons/pencil';
import L_trash_2 from 'lucide-react-native/icons/trash-2';
import L_users from 'lucide-react-native/icons/users';
import L_calendar_days from 'lucide-react-native/icons/calendar-days';
import L_panels_top_left from 'lucide-react-native/icons/panels-top-left';
import L_file_down from 'lucide-react-native/icons/file-down';
import L_library_big from 'lucide-react-native/icons/library-big';
import L_leaf from 'lucide-react-native/icons/leaf';
import L_feather from 'lucide-react-native/icons/feather';
import L_moon from 'lucide-react-native/icons/moon';
import L_sun from 'lucide-react-native/icons/sun';
import L_sparkles from 'lucide-react-native/icons/sparkles';
import L_eye from 'lucide-react-native/icons/eye';
import L_clock from 'lucide-react-native/icons/clock';
import L_check from 'lucide-react-native/icons/check';
import L_plus from 'lucide-react-native/icons/plus';
import L_book_open from 'lucide-react-native/icons/book-open';
import L_pin from 'lucide-react-native/icons/pin';
import L_list from 'lucide-react-native/icons/list';
import L_scroll_text from 'lucide-react-native/icons/scroll-text';
import L_drama from 'lucide-react-native/icons/drama';
import L_rocket from 'lucide-react-native/icons/rocket';
import L_clipboard_list from 'lucide-react-native/icons/clipboard-list';
import L_refresh_cw from 'lucide-react-native/icons/refresh-cw';
import L_flame from 'lucide-react-native/icons/flame';
import L_trophy from 'lucide-react-native/icons/trophy';
import L_lock from 'lucide-react-native/icons/lock';
import L_star from 'lucide-react-native/icons/star';
import L_quote from 'lucide-react-native/icons/quote';
import L_download from 'lucide-react-native/icons/download';
import L_mic from 'lucide-react-native/icons/mic';
import L_flag from 'lucide-react-native/icons/flag';
import L_network from 'lucide-react-native/icons/network';
import L_map from 'lucide-react-native/icons/map';
import L_target from 'lucide-react-native/icons/target';
import L_glasses from 'lucide-react-native/icons/glasses';
import L_link from 'lucide-react-native/icons/link';
import L_volume_2 from 'lucide-react-native/icons/volume-2';
import L_chart_column from 'lucide-react-native/icons/chart-column';
import L_graduation_cap from 'lucide-react-native/icons/graduation-cap';
import L_save from 'lucide-react-native/icons/save';
import L_x from 'lucide-react-native/icons/x';
import L_chevron_right from 'lucide-react-native/icons/chevron-right';
import L_chevron_up from 'lucide-react-native/icons/chevron-up';
import L_chevron_down from 'lucide-react-native/icons/chevron-down';
import L_undo_2 from 'lucide-react-native/icons/undo-2';
import L_redo_2 from 'lucide-react-native/icons/redo-2';
import L_triangle_alert from 'lucide-react-native/icons/triangle-alert';
import L_party_popper from 'lucide-react-native/icons/party-popper';
import L_megaphone from 'lucide-react-native/icons/megaphone';
import L_wifi_off from 'lucide-react-native/icons/wifi-off';
import L_mail from 'lucide-react-native/icons/mail';
import L_inbox from 'lucide-react-native/icons/inbox';
import L_folder from 'lucide-react-native/icons/folder';
import L_file_text from 'lucide-react-native/icons/file-text';
import L_palette from 'lucide-react-native/icons/palette';
import L_hourglass from 'lucide-react-native/icons/hourglass';
import L_arrow_up_down from 'lucide-react-native/icons/arrow-up-down';
import L_send from 'lucide-react-native/icons/send';
import L_camera from 'lucide-react-native/icons/camera';
import L_globe from 'lucide-react-native/icons/globe';
import L_shield from 'lucide-react-native/icons/shield';
import L_info from 'lucide-react-native/icons/info';
import L_circle_check from 'lucide-react-native/icons/circle-check';
import L_trees from 'lucide-react-native/icons/trees';
import L_award from 'lucide-react-native/icons/award';
import L_zap from 'lucide-react-native/icons/zap';
import L_square_check from 'lucide-react-native/icons/square-check';
import L_square from 'lucide-react-native/icons/square';
import L_image from 'lucide-react-native/icons/image';
import L_type from 'lucide-react-native/icons/type';
import L_ellipsis from 'lucide-react-native/icons/ellipsis';
import L_sliders_horizontal from 'lucide-react-native/icons/sliders-horizontal';
import L_tag from 'lucide-react-native/icons/tag';
import L_log_out from 'lucide-react-native/icons/log-out';
import L_copy from 'lucide-react-native/icons/copy';
import L_user_plus from 'lucide-react-native/icons/user-plus';
import L_history from 'lucide-react-native/icons/history';
import L_grip_vertical from 'lucide-react-native/icons/grip-vertical';

/** Sayfiye ikon sistemi: tek kütüphane (Lucide), tek çizgi stili. Dosya başına içe aktarma (paketi şişirmez). */
const MAP: Record<string, LucideIcon> = {
  home: L_house,
  compass: L_compass,
  pen: L_pen_line,
  library: L_library,
  user: L_user_round,
  search: L_search,
  bell: L_bell,
  messages: L_messages_square,
  heart: L_heart,
  bookmark: L_bookmark,
  message: L_message_circle,
  share: L_share_2,
  settings: L_settings,
  back: L_arrow_left,
  next: L_arrow_right,
  edit: L_pencil,
  trash: L_trash_2,
  users: L_users,
  calendar: L_calendar_days,
  plan: L_panels_top_left,
  export: L_file_down,
  series: L_library_big,
  leaf: L_leaf,
  feather: L_feather,
  moon: L_moon,
  sun: L_sun,
  sparkle: L_sparkles,
  eye: L_eye,
  clock: L_clock,
  check: L_check,
  plus: L_plus,
  book: L_book_open,
  pin: L_pin,
  list: L_list,
  scroll: L_scroll_text,
  mask: L_drama,
  rocket: L_rocket,
  clipboard: L_clipboard_list,
  swirl: L_refresh_cw,
  flame: L_flame,
  trophy: L_trophy,
  lock: L_lock,
  star: L_star,
  quote: L_quote,
  download: L_download,
  mic: L_mic,
  flag: L_flag,
  network: L_network,
  map: L_map,
  target: L_target,
  glasses: L_glasses,
  link: L_link,
  volume: L_volume_2,
  chart: L_chart_column,
  cap: L_graduation_cap,
  save: L_save,
  close: L_x,
  chevron: L_chevron_right,
  up: L_chevron_up,
  down: L_chevron_down,
  undo: L_undo_2,
  redo: L_redo_2,
  warning: L_triangle_alert,
  party: L_party_popper,
  megaphone: L_megaphone,
  offline: L_wifi_off,
  mail: L_mail,
  inbox: L_inbox,
  folder: L_folder,
  file: L_file_text,
  palette: L_palette,
  hourglass: L_hourglass,
  sort: L_arrow_up_down,
  send: L_send,
  camera: L_camera,
  globe: L_globe,
  shield: L_shield,
  info: L_info,
  ok: L_circle_check,
  tree: L_trees,
  award: L_award,
  zap: L_zap,
  checkbox: L_square_check,
  square: L_square,
  image: L_image,
  type: L_type,
  more: L_ellipsis,
  sliders: L_sliders_horizontal,
  tag: L_tag,
  logout: L_log_out,
  copy: L_copy,
  userplus: L_user_plus,
  history: L_history,
  grip: L_grip_vertical,
};
export type IconName = 'home' | 'compass' | 'pen' | 'library' | 'user' | 'search' | 'bell' | 'messages' | 'heart' | 'bookmark' | 'message' | 'share' | 'settings' | 'back' | 'next' | 'edit' | 'trash' | 'users' | 'calendar' | 'plan' | 'export' | 'series' | 'leaf' | 'feather' | 'moon' | 'sun' | 'sparkle' | 'eye' | 'clock' | 'check' | 'plus' | 'book' | 'pin' | 'list' | 'scroll' | 'mask' | 'rocket' | 'clipboard' | 'swirl' | 'flame' | 'trophy' | 'lock' | 'star' | 'quote' | 'download' | 'mic' | 'flag' | 'network' | 'map' | 'target' | 'glasses' | 'link' | 'volume' | 'chart' | 'cap' | 'save' | 'close' | 'chevron' | 'up' | 'down' | 'undo' | 'redo' | 'warning' | 'party' | 'megaphone' | 'offline' | 'mail' | 'inbox' | 'folder' | 'file' | 'palette' | 'hourglass' | 'sort' | 'send' | 'camera' | 'globe' | 'shield' | 'info' | 'ok' | 'tree' | 'award' | 'zap' | 'checkbox' | 'square' | 'image' | 'type' | 'more' | 'sliders' | 'tag' | 'logout' | 'copy' | 'userplus' | 'history' | 'grip';
export const ICON_NAMES = Object.keys(MAP);

/** size: 20–24 px önerilir. fill: seçili/dolu durum (kalp, yer imi, yıldız). */
export function Icon({ name, size = 22, color = '#30251F', fill = false, stroke = 1.8 }: { name: IconName; size?: number; color?: string; fill?: boolean; stroke?: number }) {
  const C = MAP[name] ?? MAP.leaf;
  return <C size={size} color={color} strokeWidth={stroke} fill={fill ? color : 'none'} />;
}
