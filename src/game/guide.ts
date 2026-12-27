import './guide.css';

/**
 * "Cẩm nang đi làng" — the village field guide.
 *
 * A single, self-contained dialog that collects every way of visiting Làng Zen
 * (story tour, first-person wander, free flight) in one place. It is purely
 * additive: the toolbar button and the "?" key in tour mode open it, and its
 * primary action hands the visitor straight over to the exploration mode.
 */

export interface GuideCallbacks {
  /** Called after the guide closes when the visitor chooses "Vào dạo cảnh". */
  onExplore: () => void;
}

export interface VillageGuide {
  readonly dialog: HTMLDialogElement;
  open(): void;
  close(): void;
  dispose(): void;
}

type GuideMode = {
  id: string;
  tag: string;
  title: string;
  intro: string;
  rows: [keys: string[], text: string][];
};

const MODES: GuideMode[] = [
  {
    id: 'tour',
    tag: 'Đang mở',
    title: 'Hành trình kể chuyện',
    intro: 'Sáu địa danh nối nhau bằng những thước phim ngắn, kể chuyện làng Zen từ sân mai đến khoảnh khắc giao thừa.',
    rows: [
      [['1', '–', '6'], 'Chọn địa danh trên hành trình'],
      [['←', '→'], 'Về điểm trước hoặc điểm sau'],
      [['F'], 'Thắp pháo hoa mừng năm mới'],
      [['P'], 'Mở chế độ chụp ảnh (có ba khung tỉ lệ)'],
      [['H'], 'Ẩn hoặc hiện giao diện để ngắm trọn khung cảnh'],
    ],
  },
  {
    id: 'explore',
    tag: 'Phím G',
    title: 'Dạo cảnh trong làng',
    intro: 'Bước xuống sân đình, trò chuyện cùng dân làng, hái phong lì xì đỏ trên cây mai cổ và ghé từng ngôi nhà.',
    rows: [
      [['W', 'A', 'S', 'D'], 'Đi bộ trong làng'],
      [['Chuột'], 'Ngoái nhìn; nhấp vào khung cảnh để khóa nhìn'],
      [['Shift'], 'Chạy nhanh hơn'],
      [['E'], 'Trò chuyện, hái lì xì, mở cửa, ngồi xuống hoặc đứng dậy'],
      [['L'], 'Mở lì xì đã hái. Vào Sổ tay để đọc lại thiệp'],
      [['M'], 'Mở bản đồ làng để chọn điểm đến'],
      [['Q'], 'Giở sổ tay hành trình'],
      [['Esc'], 'Đóng bảng đang mở, rồi trở về hành trình'],
    ],
  },
  {
    id: 'freecam',
    tag: 'Phím C',
    title: 'Camera bay tự do',
    intro: 'Rời mặt đất để ngắm mái ngói, sân vườn và núi xa từ trên cao — không giới hạn va chạm.',
    rows: [
      [['W', 'A', 'S', 'D'], 'Bay tới, lui và sang ngang'],
      [['E', 'Q'], 'Bay lên hoặc hạ xuống'],
      [['Shift'], 'Tăng tốc'],
      [['Kéo chuột'], 'Nhìn quanh theo hướng kéo'],
      [['Cuộn'], 'Tăng hoặc giảm tốc độ bay'],
      [['C', 'Esc'], 'Trở về góc nhìn hành trình'],
    ],
  },
];

const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const COMPASS_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.6"/><path d="m15.4 8.6-1.9 4.9-4.9 1.9 1.9-4.9 4.9-1.9Z"/></svg>';

function keysHtml(keys: string[]): string {
  return keys
    .map((key) => (key === '–' ? '<span class="guide__sep" aria-hidden="true">–</span>' : `<kbd class="guide__key">${key}</kbd>`))
    .join('');
}

function modeHtml(mode: GuideMode): string {
  const rows = mode.rows
    .map(
      ([keys, text]) =>
        `<div class="guide__row"><dt class="guide__keys">${keysHtml(keys)}</dt><dd class="guide__what">${text}</dd></div>`,
    )
    .join('');
  return `
    <section class="guide__card" aria-labelledby="guide-${mode.id}-title">
      <header class="guide__cardhead">
        <h3 id="guide-${mode.id}-title">${mode.title}</h3>
        <span class="guide__tag">${mode.tag}</span>
      </header>
      <p class="guide__intro">${mode.intro}</p>
      <dl class="guide__rows">${rows}</dl>
    </section>`;
}

export function villageGuide(callbacks: GuideCallbacks): VillageGuide {
  const dialog = document.createElement('dialog');
  dialog.className = 'guide';
  dialog.id = 'village-guide';
  dialog.setAttribute('aria-labelledby', 'guide-title');
  dialog.setAttribute('aria-describedby', 'guide-lead');
  dialog.innerHTML = `
    <div class="guide__inner">
      <header class="guide__head">
        <div class="guide__heading">
          <span class="guide__kicker">${COMPASS_ICON}<span>Cẩm nang đi làng</span></span>
          <h2 id="guide-title">Một vòng làng Zen</h2>
          <p class="guide__lead" id="guide-lead">Ba cách để ngắm Tết: đi theo hành trình kể chuyện, tự mình dạo bước trong làng, hoặc bay lên ngắm trọn mái ngói và núi xa. Bàn phím, chuột hay màn hình cảm ứng đều dùng được.</p>
        </div>
        <button type="button" class="guide__close" aria-label="Đóng cẩm nang" title="Đóng · Esc">${CLOSE_ICON}</button>
      </header>
      <div class="guide__grid">${MODES.map(modeHtml).join('')}</div>
      <footer class="guide__foot">
        <p class="guide__tip"><span class="guide__tipmark" aria-hidden="true">✦</span><span><strong>Mẹo đầu xuân:</strong> ghé cây mai cổ giữa sân đình, trò chuyện với Bà Tư để nhận lời hẹn hái lì xì, rồi mở bản đồ làng bằng phím <kbd class="guide__key">M</kbd> khi muốn rẽ sang chợ Tết hay lên đỉnh núi.</span></p>
        <div class="guide__actions">
          <button type="button" class="guide__btn guide__btn--ghost" data-guide="close">Để sau</button>
          <button type="button" class="guide__btn guide__btn--primary" data-guide="explore">Vào dạo cảnh<span aria-hidden="true"> →</span></button>
        </div>
      </footer>
      <p class="guide__sr" role="status" aria-live="polite"></p>
    </div>`;

  document.body.append(dialog);

  const closeBtn = dialog.querySelector<HTMLButtonElement>('.guide__close')!;
  const ghostBtn = dialog.querySelector<HTMLButtonElement>('[data-guide="close"]')!;
  const exploreBtn = dialog.querySelector<HTMLButtonElement>('[data-guide="explore"]')!;
  const status = dialog.querySelector<HTMLParagraphElement>('.guide__sr')!;
  let lastFocus: HTMLElement | null = null;

  const onCloseClick = (): void => dialog.close();
  const onGhostClick = (): void => dialog.close();
  const onExploreClick = (): void => {
    dialog.close();
    callbacks.onExplore();
  };
  // Clicking the dimmed backdrop (outside the dialog box) dismisses the guide.
  const onBackdrop = (event: MouseEvent): void => {
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  };
  const onDialogClose = (): void => {
    status.textContent = '';
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  };
  const onCancel = (event: Event): void => {
    // Esc is handled natively by <dialog>; this hook only records the dismissal.
    event.preventDefault();
    dialog.close();
  };

  closeBtn.addEventListener('click', onCloseClick);
  ghostBtn.addEventListener('click', onGhostClick);
  exploreBtn.addEventListener('click', onExploreClick);
  dialog.addEventListener('click', onBackdrop);
  dialog.addEventListener('close', onDialogClose);
  dialog.addEventListener('cancel', onCancel);

  const open = (): void => {
    if (dialog.open) return;
    if (document.activeElement instanceof HTMLElement) lastFocus = document.activeElement;
    status.textContent = 'Cẩm nang đi làng đã mở.';
    dialog.showModal();
    dialog.scrollTop = 0;
    closeBtn.focus({ preventScroll: true });
  };

  const close = (): void => {
    if (dialog.open) dialog.close();
  };

  const dispose = (): void => {
    closeBtn.removeEventListener('click', onCloseClick);
    ghostBtn.removeEventListener('click', onGhostClick);
    exploreBtn.removeEventListener('click', onExploreClick);
    dialog.removeEventListener('click', onBackdrop);
    dialog.removeEventListener('close', onDialogClose);
    dialog.removeEventListener('cancel', onCancel);
    if (dialog.open) dialog.close();
    dialog.remove();
  };

  return { dialog, open, close, dispose };
}
