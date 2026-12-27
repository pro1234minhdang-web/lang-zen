export type SpotId = 'courtyard' | 'gate' | 'market' | 'bridge' | 'fields' | 'finale';

export interface Spot {
  id: SpotId;
  index: string;
  /** Short label used in the tour rail and pointer tooltip. */
  label: string;
  kicker: string;
  title: string;
  description: string;
  meta: string[];
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  fov: number;
  /** Inner markup for a 24×24 stroke icon. */
  icon: string;
}

const flowerIcon =
  '<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">' +
  '<path d="M12 2.8c1.8 1.7 1.8 4 0 5.7-1.8-1.7-1.8-4 0-5.7Z"/>' +
  '<path d="M12 2.8c1.8 1.7 1.8 4 0 5.7-1.8-1.7-1.8-4 0-5.7Z" transform="rotate(72 12 12)"/>' +
  '<path d="M12 2.8c1.8 1.7 1.8 4 0 5.7-1.8-1.7-1.8-4 0-5.7Z" transform="rotate(144 12 12)"/>' +
  '<path d="M12 2.8c1.8 1.7 1.8 4 0 5.7-1.8-1.7-1.8-4 0-5.7Z" transform="rotate(216 12 12)"/>' +
  '<path d="M12 2.8c1.8 1.7 1.8 4 0 5.7-1.8-1.7-1.8-4 0-5.7Z" transform="rotate(288 12 12)"/>' +
  '<circle cx="12" cy="12" r="1.5"/></g>';

const gateIcon =
  '<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M3.2 8.6C6.2 6.6 9 6 12 6s5.8.6 8.8 2.6"/>' +
  '<path d="M4.4 11.2h15.2M6.4 11.2v8M17.6 11.2v8M10 11.2v8M14 11.2v8M3.4 19.2h17.2"/></g>';

const marketIcon =
  '<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M4.2 10 5.6 4.9h12.8L19.8 10"/>' +
  '<path d="M4.2 10c0 1.3 1.1 2.2 2.5 2.2s2.5-.9 2.5-2.2c0 1.3 1.1 2.2 2.6 2.2s2.6-.9 2.6-2.2c0 1.3 1.1 2.2 2.5 2.2s2.5-.9 2.5-2.2"/>' +
  '<path d="M5.6 12.6v6.8h12.8v-6.8M9.6 19.4v-4.1h4.8v4.1"/></g>';

const bridgeIcon =
  '<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M2.4 17.2c4.3 0 5.7-8.2 9.6-8.2s5.3 8.2 9.6 8.2"/>' +
  '<path d="M2.8 14.4h18.4M4.4 20h15.2M5.8 11.6v4.8M9.1 9.2v6M12 8v6.4M14.9 9.2v6M18.2 11.6v4.8"/></g>';

const fieldIcon =
  '<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M12 21V8.2M12 14.2c-3.4 0-5-2-5.4-4.6 3.3-.2 5 1.8 5.4 4.6ZM12 11.2c3.4 0 5-2 5.4-4.6-3.3-.2-5 1.8-5.4 4.6Z"/>' +
  '<path d="M12 17.8c-2.6 0-4-1.4-4.4-3.6 2.6-.1 4 1.4 4.4 3.6ZM12 15.4c2.6 0 4-1.4 4.4-3.6-2.6-.1-4 1.4-4.4 3.6ZM5.6 21h12.8"/></g>';

const fireworkIcon =
  '<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M12 12V3.6M12 12l5.9-5.9M12 12l6.5 2.1M12 12l2.4 6.4M12 12l-3 6.2M12 12l-6.3 2.1M12 12 6.1 6.1"/>' +
  '<circle cx="12" cy="12" r="1.5"/>' +
  '<path d="m4.2 4.4 1.4 1.4M19.8 4.4 18.4 5.8M3.2 19.2l1.4-1.4M20.8 19.2l-1.4-1.4"/></g>';

export const SPOTS: readonly Spot[] = [
  {
    id: 'courtyard',
    index: '01',
    label: 'Sân mai',
    kicker: 'Sân đình',
    title: 'Mùa xuân gọi nắng về trên cành mai',
    description:
      'Giữa sân đình, cây mai cổ bung nở vàng rực dưới muôn ngọn đèn. Tiếng cười, mùi bánh chưng và hương trầm quyện vào nhau — Tết bắt đầu từ đây.',
    meta: ['Mai cổ', 'Đèn lồng', 'Hương Tết'],
    position: [0.7, 5.6, 20.7],
    target: [0, 5.6, -0.4],
    fov: 48,
    icon: flowerIcon,
  },
  {
    id: 'gate',
    index: '02',
    label: 'Cổng làng',
    kicker: 'Cổng làng',
    title: 'Qua cổng làng, là về nhà',
    description:
      'Nếp nhà ngói cũ, câu đối son và những chùm đèn đỏ dẫn lối. Ngoài ngõ, hàng tre khẽ thì thầm như đang gọi người xa trở lại.',
    meta: ['Tam quan', 'Câu đối', 'Hàng tre'],
    position: [1.4, 4.4, 39.0],
    target: [0, 5.0, 12.0],
    fov: 42,
    icon: gateIcon,
  },
  {
    id: 'market',
    index: '03',
    label: 'Chợ Tết',
    kicker: 'Chợ Tết',
    title: 'Chợ phiên ngày cuối năm',
    description:
      'Sạp hàng đỏ rực bánh chưng, quả bưởi, cành đào và phong bao may mắn. Người bán, người mua, ai cũng mang theo một chút xuân về nhà.',
    meta: ['Bánh chưng', 'Cành đào', 'Lì xì'],
    position: [-3.0, 3.0, 15.2],
    target: [5.7, 2.0, 10.7],
    fov: 44,
    icon: marketIcon,
  },
  {
    id: 'bridge',
    index: '04',
    label: 'Cầu nguyệt',
    kicker: 'Cầu nguyệt',
    title: 'Nhịp cầu soi bóng đèn hoa',
    description:
      'Chiếc cầu vòm bắc qua dòng sông nhỏ, bóng đèn lồng nghiêng trên mặt nước. Gió đưa hương bưởi từ bờ bên kia, làm chậm lại bước chân ngày Tết.',
    meta: ['Cầu vòm', 'Sông trăng', 'Sen'],
    position: [-21.95, 5.35, 18.8],
    target: [-24.85, 1.68, 6.6],
    fov: 46,
    icon: bridgeIcon,
  },
  {
    id: 'fields',
    index: '05',
    label: 'Đồng lúa',
    kicker: 'Đồng lúa',
    title: 'Vàng ươm một vụ mùa no ấm',
    description:
      'Những thửa lúa chín trải dài tới chân núi, đón ánh trăng và hơi ấm của làng. Một mùa gặt mới đang chờ, hứa hẹn năm sang đủ đầy.',
    meta: ['Lúa chín', 'Núi xa', 'Đom đóm'],
    position: [15.5, 11.8, 5.2],
    target: [29, 1.8, -21],
    fov: 46,
    icon: fieldIcon,
  },
  {
    id: 'finale',
    index: '06',
    label: 'Giao thừa',
    kicker: 'Giao thừa',
    title: 'Khoảnh khắc năm cũ sang trang',
    description:
      'Từ trên cao, cả làng bừng sáng trong sắc vàng và đỏ. Pháo hoa nở trên mái ngói, tiếng chuông vọng xa — chào năm mới an khang, thịnh vượng.',
    meta: ['Pháo hoa', 'Toàn cảnh', 'Đêm ba mươi'],
    position: [9, 20, 34],
    target: [0, 6.9, 0],
    fov: 48,
    icon: fireworkIcon,
  },
];

export const DEFAULT_SPOT: SpotId = 'courtyard';

export function spotById(id: SpotId): Spot {
  return SPOTS.find((spot) => spot.id === id) ?? SPOTS[0];
}
