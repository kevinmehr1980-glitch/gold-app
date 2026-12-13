/* اشتراک‌گذاری نرخ‌های فعلی؛ اگر اشتراک‌گذاری نبود، متن در کلیپ‌بورد کپی می‌شود */
import { state } from './config.js';
import { $ } from './util.js';
import { fa, fmt, timeFa } from './format.js';
import { rates, coinPrice } from './rates.js';
import { ICON_OK, ICON_WARN } from './icons.js';

function shareText() {
  const r = rates();
  const now = Date.now();
  const day = new Date(now).toLocaleDateString('fa-IR',
    { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' });
  return [
    'طلایاب',
    `گرم ۱۸ عیار: ${fa(fmt(r.geram18))} تومان`,
    `گرم ۲۴ عیار: ${fa(fmt(r.geram24))} تومان`,
    `سکه امامی: ${fa(fmt(coinPrice('emami')))} تومان`,
    `${day} · ${timeFa(now)}`,
  ].join('\n');
}

function setStatus(text, ok) {
  $('share-status').innerHTML = `${ok ? ICON_OK : ICON_WARN}<span>${text}</span>`;
}

export function initShare() {
  $('shareBtn').addEventListener('click', async () => {
    const text = shareText();
    if (navigator.share) {
      try {
        await navigator.share({ title: 'طلایاب', text });
        $('share-status').innerHTML = '';
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setStatus('متن نرخ‌ها کپی شد.', true);
    } catch (e) {
      setStatus('اشتراک‌گذاری در این مرورگر ممکن نبود.', false);
    }
  });
}
