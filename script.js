// Энхжингийн өдөр бүрийн зурхай: "Амьд тэнгэр" загвар. 3D тэнгэр нь sky.js-д.
const $ = (selector) => document.querySelector(selector);
const WEEKDAYS = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
const app = $('#app');
const mascot = $('#mascot');

// Улаанбаатарын цаг, UTC+8 (хөтчийн цагийн бүсээс үл хамаарна)
const localNow = () => {
  const d = new Date(Date.now() + 8 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return { weekday: d.getUTCDay(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` };
};
const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

// ── Тэнгэр: цаг, цаг агаараас хамаарна ──
let sun = { rise: 7 * 60, set: 16 * 60 + 40 };
let nightNow = false; // шөнө муур унтана (хичээл хийж байгаа үед биш)
let starsOut = true; // од харагдах цаг (өдрөөс бусад үе)
let realWeather = { cloud: 0.25, precip: 'none' };
const override = { phase: 'auto', weather: 'auto' };
const moonPhase = () => {
  const synodic = 29.530588853;
  const days = (Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  return ((days % synodic) + synodic) % synodic / synodic;
};
const applySky = () => {
  const m = localNow().minutes;
  let phase = m < sun.rise - 50 || m >= sun.set + 50 ? 'night' : m < sun.rise + 50 ? 'dawn' : m < sun.set - 60 ? 'day' : 'dusk';
  let isMoon = m < sun.rise - 15 || m > sun.set + 15;
  let p = isMoon ? ((m - sun.set + 1440) % 1440) / ((sun.rise - sun.set + 1440) % 1440) : (m - sun.rise) / (sun.set - sun.rise);
  if (override.phase !== 'auto') {
    phase = override.phase;
    isMoon = phase === 'night';
    p = { dawn: 0.06, day: 0.5, dusk: 0.95, night: 0.45 }[phase];
  }
  p = Math.max(0, Math.min(1, p));
  Sky.setPhase(phase);
  Sky.setOrb(0.64 + 0.22 * p, 0.86 + 0.06 * Math.sin(Math.PI * p), isMoon);
  nightNow = phase === 'night';
  starsOut = phase !== 'day';
  mascot.classList.toggle('sleeping', nightNow && !mascot.classList.contains('reading'));
  const w = override.weather === 'auto' ? realWeather : { clear: { cloud: 0.05, precip: 'none' }, clouds: { cloud: 0.95, precip: 'none' }, snow: { cloud: 0.8, precip: 'snow' }, rain: { cloud: 0.95, precip: 'rain' } }[override.weather];
  Sky.setWeather(w);
  mascot.classList.toggle('rainy', w.precip === 'rain');
  mascot.classList.toggle('snowy', w.precip === 'snow');
};
Sky.setMoonPhase(moonPhase());
applySky();
setInterval(applySky, 60000);

// Туршилтын удирдлага (?demo): цаг, цаг агаарыг гараар сольж үзнэ
const params = new URLSearchParams(location.search);
if (params.has('demo')) $('#demoPanel').classList.remove('hidden');
$('#demoToggle').addEventListener('click', () => $('#demoPanel').classList.toggle('open'));
document.querySelectorAll('.demo-row').forEach((row) => row.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  row.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === button));
  override[row.dataset.group] = button.dataset.value;
  applySky();
}));
// ?phase=day&weather=snow гэж хаягаар ч сольж болно
for (const group of ['phase', 'weather']) {
  const value = params.get(group);
  const button = value && document.querySelector(`.demo-row[data-group="${group}"] button[data-value="${value}"]`);
  if (button) button.click();
}

// ── Хуудас солих ──
const PAGES = ['home', 'zodiac', 'music', 'weather', 'reply'];
const tabbar = $('#tabbar');
let current = 0;
let busy = false;
const go = (index) => {
  if (locked || busy || index === current || index < 0 || index >= PAGES.length) return;
  busy = true;
  const direction = index > current ? 1 : -1;
  app.style.setProperty('--dir', direction);
  app.classList.add('out');
  tabbar.style.setProperty('--tab', index);
  tabbar.querySelectorAll('.tab').forEach((tab, i) => tab.classList.toggle('active', i === index));
  Sky.boost(direction);
  Sky.setPage(index, PAGES.length);
  setTimeout(() => {
    $(`#p-${PAGES[current]}`).classList.remove('active');
    $(`#p-${PAGES[index]}`).classList.add('active');
    current = index;
    window.scrollTo(0, 0);
    app.classList.remove('out');
    app.classList.add('in');
    if (PAGES[index] === 'weather') animateTemp();
    setTimeout(() => { app.classList.remove('in'); busy = false; }, 520);
  }, 260);
};
document.querySelectorAll('[data-go]').forEach((button) => button.addEventListener('click', () => go(PAGES.indexOf(button.dataset.go))));
window.addEventListener('keydown', (event) => {
  if (event.target.closest('textarea, input')) return;
  if (event.key === 'ArrowRight') go(current + 1);
  if (event.key === 'ArrowLeft') go(current - 1);
});
Sky.setPage(0, PAGES.length);

// Хуруугаар гүйлгэх
let swipe = null;
app.addEventListener('touchstart', (event) => {
  Sky.enableTilt();
  swipe = event.target.closest('textarea, input, .hours') || busy ? null : { x: event.touches[0].clientX, y: event.touches[0].clientY, dx: 0, moved: false };
}, { passive: true });
app.addEventListener('touchmove', (event) => {
  if (!swipe) return;
  const dx = event.touches[0].clientX - swipe.x;
  const dy = event.touches[0].clientY - swipe.y;
  if (!swipe.moved && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) swipe.moved = true;
  if (!swipe.moved) return;
  swipe.dx = dx;
  app.classList.add('dragging');
  app.style.transform = `translateX(${dx * 0.45}px)`;
  app.style.opacity = String(1 - Math.min(0.5, Math.abs(dx) / 500));
}, { passive: true });
const endSwipe = () => {
  if (!swipe) return;
  const { dx, moved } = swipe;
  swipe = null;
  app.classList.remove('dragging');
  app.style.transform = '';
  app.style.opacity = '';
  if (moved && Math.abs(dx) > 60) go(current + (dx < 0 ? 1 : -1));
};
app.addEventListener('touchend', endSwipe);
app.addEventListener('touchcancel', endSwipe);

// ── Нүүр ──
{
  const now = localNow();
  const hour = Math.floor(now.minutes / 60);
  const greeting = hour < 5 ? 'Сайхан амраарай' : hour < 11 ? 'Өглөөний мэнд' : hour < 17 ? 'Өдрийн мэнд' : 'Оройн мэнд';
  const [, month, day] = now.date.split('-');
  $('#todayLine').textContent = `${WEEKDAYS[now.weekday]} · ${month}.${day} · ${greeting}`;
}

// ── Зурхай ──
let storyEntry = null;
// Өдрийн өнгө: зурхайн азын өнгөөр онцлох өнгийг сольно (цагаан, саарал бол алтлаг хэвээр)
const applyLuckyColor = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (d < 0.12) return;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = Math.round(((max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360);
  document.documentElement.style.setProperty('--accent-dark', `hsl(${h} ${Math.round(Math.min(95, s * 100 + 15))}% 80%)`);
  document.documentElement.style.setProperty('--accent-light', `hsl(${h} 58% 40%)`);
};
const revealLines = (element, text) => {
  element.textContent = '';
  (text.match(/[^.!?]+[.!?]*\s*/g) || [text]).forEach((sentence, i) => {
    const span = document.createElement('span');
    span.className = 'line';
    span.style.setProperty('--i', i);
    span.textContent = sentence;
    element.appendChild(span);
  });
};
const starsHtml = (n) => Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? '' : 'off'}" style="--i:${i}">★</i>`).join('');
fetch(`horoscope.json?t=${Date.now()}`).then((r) => r.json()).then(({ days }) => {
  const today = localNow().date;
  const entry = days.find((d) => d.date === today) || days.filter((d) => d.date <= today).pop();
  if (!entry) return;
  storyEntry = entry;
  const [year, month, day] = entry.date.split('-').map(Number);
  $('#zodiacDate').textContent = `Хумх · ${String(month).padStart(2, '0')}.${String(day).padStart(2, '0')}, ${WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]}`;
  revealLines($('#horoscopeText'), entry.text);
  if (entry.advice) revealLines($('#adviceText'), entry.advice);
  if (entry.ratings) {
    const rows = [['Ерөнхий', entry.ratings.overall], ['Сэтгэл санаа', entry.ratings.mood], ['Амжилт', entry.ratings.success]];
    $('#ratings').innerHTML = rows.map(([label, value]) => `<div><span>${label}</span><strong>${starsHtml(value)}</strong></div>`).join('');
    $('#tileZodiac').innerHTML = '★'.repeat(entry.ratings.overall) + `<span class="off">${'★'.repeat(5 - entry.ratings.overall)}</span>`;
    $('#tileZodiac').classList.add('small');
  }
  if (entry.lucky) {
    applyLuckyColor(entry.lucky.hex);
    $('#luckyChip').innerHTML = `Азын тоо <strong>${entry.lucky.number}</strong> · <span class="dot" style="background:${entry.lucky.hex}"></span><strong>${entry.lucky.color}</strong>`;
    $('#tileZodiacSub').textContent = `Азын тоо ${entry.lucky.number} · ${entry.lucky.color}`;
  }
}).catch(() => { $('#horoscopeText').textContent = 'Зурхай ачаалагдсангүй'; });
{
  const phase = moonPhase();
  const names = ['шинэ сар', 'өсөж буй хавирган сар', 'эхний улирал', 'өсөж буй дүүрэн сар', 'бүтэн сар', 'хорогдож буй дүүрэн сар', 'сүүлийн улирал', 'хорогдож буй хавирган сар'];
  const shift = phase <= 0.5 ? -(phase * 2) * 16 : (1 - (phase - 0.5) * 2) * 16;
  $('#moonChip .moon-disc').style.setProperty('--shadow', `${shift.toFixed(1)}px`);
  $('#moonText').innerHTML = `<strong>${names[Math.round(phase * 8) % 8]}</strong> · ${Math.round((1 - Math.cos(phase * 2 * Math.PI)) / 2 * 100)}%`;
}
// Зураг дээр дарахад дараагийн зураг руу солигдоно (3 зураг ээлжлэнэ)
const PHOTOS = ['enkhjin-photo.jpg', 'enkhjin-photo-2.jpg', 'enkhjin-photo-3.jpg'];
{
  const avatar = $('#avatar');
  const photoMain = avatar.querySelector('img:not(.alt)');
  const photoAlt = avatar.querySelector('img.alt');
  PHOTOS.forEach((src) => { const img = new Image(); img.src = src; });
  let photoIndex = 0, photoBusy = false;
  avatar.addEventListener('click', () => {
    if (photoBusy) return;
    photoBusy = true;
    avatar.classList.add('flipped');
    setTimeout(() => {
      photoIndex = (photoIndex + 1) % PHOTOS.length;
      photoMain.src = PHOTOS[photoIndex];
      avatar.classList.remove('flipped');
      setTimeout(() => { photoAlt.src = PHOTOS[(photoIndex + 1) % PHOTOS.length]; photoBusy = false; }, 700);
    }, 700);
  });
}

// ── Дуу: плейлист, YouTube-ээс хайх, өөрийн дуунууд ──
// Google Cloud-ийн "YouTube Data API v3" түлхүүр. Зөвхөн энэ сайтын хаягаас ажиллахаар хязгаарласан тул ил байж болно.
const YT_API_KEY = 'AIzaSyDyO3UtT3kL3kR4oiSsWe9Wu7jvPn0TeEA';
const PLAYLIST = [
  { id: 'qjW5YMM8RBA', title: 'Bilguun (The Pips) — Гүн цэнхэр нүд' }, { id: 'pWu6-LhGyeI', title: 'Choi Joo — Огт оргүй' },
  { id: 'glscfhJyZHo', title: 'Daniel Caesar — Who Knows' }, { id: 'MDgPnYneeJA', title: 'A-Sound — Unexpected Answer' },
  { id: 'mMfLzzHmN7g', title: 'The Pips — Thousand One Flowers' },
];
const player = $('#player');
const songHint = $('#songHint');
// Түүний хадгалсан дуунууд зөвхөн энэ утасны хөтөч дээр хадгалагдана
let saved = [];
try { saved = JSON.parse(localStorage.getItem('enkhjin-songs')) || []; } catch { saved = []; }
const storeSaved = () => { try { localStorage.setItem('enkhjin-songs', JSON.stringify(saved)); } catch { /* хувийн горимд хадгалагдахгүй */ } };
const queue = () => [...PLAYLIST, ...saved];
let nowPlaying = PLAYLIST[0];
let yt = null, ytReady = false, pendingPlay = false, playing = false, started = false, progressTimer = null;
const decodeHtml = (text) => { const el = document.createElement('textarea'); el.innerHTML = text; return el.value; };
const formatTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

const showSong = () => {
  const list = queue();
  const index = list.findIndex((s) => s.id === nowPlaying.id);
  $('#albumArt').src = `https://i.ytimg.com/vi/${nowPlaying.id}/hqdefault.jpg`;
  $('#songTitle').textContent = nowPlaying.title;
  $('#songIndex').textContent = index >= 0 ? `${index + 1} / ${list.length}` : 'хайлтаас';
  $('#musicEyebrow').textContent = `Плейлист · ${list.length} дуу`;
  $('#songBar').style.width = '0';
  renderResults(); renderSaved();
};
const setPlaying = (value) => {
  playing = value;
  player.classList.toggle('playing', value);
  mascot.classList.toggle('dancing', value);
  if (!value) $('#songState').textContent = 'дарж тоглуулаарай';
  clearInterval(progressTimer);
  if (value) progressTimer = setInterval(() => {
    const duration = yt.getDuration();
    if (!duration) return;
    $('#songBar').style.width = `${(yt.getCurrentTime() / duration) * 100}%`;
    $('#songState').textContent = `${formatTime(yt.getCurrentTime())} / ${formatTime(duration)}`;
  }, 500);
};
const playSong = (song) => {
  nowPlaying = song;
  started = true;
  showSong();
  if (!ytReady) { pendingPlay = true; $('#songState').textContent = 'ачаалж байна…'; return; }
  yt.loadVideoById(song.id);
};
const stepSong = (step) => {
  const list = queue();
  const index = list.findIndex((s) => s.id === nowPlaying.id);
  const next = list[index < 0 ? 0 : (index + step + list.length) % list.length];
  if (playing) playSong(next); else { nowPlaying = next; started = false; showSong(); }
};
player.addEventListener('click', () => {
  if (!ytReady) { pendingPlay = true; $('#songState').textContent = 'ачаалж байна…'; return; }
  if (playing) yt.pauseVideo();
  else if (started) yt.playVideo();
  else playSong(nowPlaying);
});
$('#prevSong').addEventListener('click', () => stepSong(-1));
$('#nextSong').addEventListener('click', () => stepSong(1));

// YouTube тоглуулагч (нуугдмал)
window.onYouTubeIframeAPIReady = () => {
  yt = new YT.Player('ytPlayer', {
    width: 320, height: 180, playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady: () => { ytReady = true; if (pendingPlay) { pendingPlay = false; playSong(nowPlaying); } },
      onStateChange: ({ data }) => {
        if (data === YT.PlayerState.PLAYING) {
          const title = yt.getVideoData().title;
          if (nowPlaying.untitled && title) {
            nowPlaying.title = title; delete nowPlaying.untitled; $('#songTitle').textContent = title;
            const kept = saved.find((song) => song.id === nowPlaying.id);
            if (kept) { kept.title = title; storeSaved(); }
            renderResults(); renderSaved();
          }
          if (songHint.dataset.error) { songHint.textContent = ''; delete songHint.dataset.error; }
          setPlaying(true);
        } else if (data === YT.PlayerState.PAUSED) setPlaying(false);
        else if (data === YT.PlayerState.ENDED) { setPlaying(false); playing = true; stepSong(1); }
      },
      onError: () => { setPlaying(false); songHint.dataset.error = '1'; songHint.textContent = 'Энэ дуу сайт дотор тоглохгүй юм байна, өөр хувилбарыг нь сонгоорой ✦'; },
    },
  });
};
{
  const api = document.createElement('script');
  api.src = 'https://www.youtube.com/iframe_api';
  api.onerror = () => { songHint.textContent = 'YouTube ачаалагдсангүй (VPN эсвэл ad blocker шалгаарай)'; };
  document.head.appendChild(api);
}

// Дууны мөр: дарахад тоглоно, баруун талын товчоор хадгална / хасна
let results = [];
const songRow = (song, inSaved) => {
  const row = document.createElement('div');
  row.className = `song${song.id === nowPlaying.id ? ' current' : ''}`;
  const main = document.createElement('button');
  main.type = 'button'; main.className = 'song-main';
  const img = document.createElement('img');
  img.src = `https://i.ytimg.com/vi/${song.id}/mqdefault.jpg`; img.alt = ''; img.loading = 'lazy';
  const text = document.createElement('span');
  const title = document.createElement('strong'); title.textContent = song.title;
  const channel = document.createElement('small'); channel.textContent = song.channel || 'YouTube';
  text.append(title, channel);
  main.append(img, text);
  main.addEventListener('click', () => { playSong(song); renderResults(); renderSaved(); });
  const isSaved = saved.some((s) => s.id === song.id);
  const side = document.createElement('button');
  side.type = 'button'; side.className = `song-side${isSaved && !inSaved ? ' on' : ''}`;
  side.textContent = inSaved ? '×' : isSaved ? '♥' : '♡';
  side.setAttribute('aria-label', inSaved ? 'Жагсаалтаас хасах' : 'Миний дуунд нэмэх');
  side.addEventListener('click', () => {
    if (isSaved) saved = saved.filter((s) => s.id !== song.id);
    else saved.push({ id: song.id, title: song.title, channel: song.channel });
    storeSaved(); renderResults(); renderSaved(); showSong();
  });
  row.append(main, side);
  return row;
};
const renderResults = () => { $('#songResults').replaceChildren(...results.map((song) => songRow(song, false))); };
const renderSaved = () => {
  $('#mySongsBlock').classList.toggle('hidden', !saved.length);
  $('#mySongs').replaceChildren(...saved.map((song) => songRow(song, true)));
};
renderSaved();
showSong();

$('#songSearch').addEventListener('submit', async (event) => {
  event.preventDefault();
  const query = $('#songQuery').value.trim();
  if (!query) return;
  $('#songQuery').blur();
  const link = query.match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/)([\w-]{11})/);
  if (link) {
    const song = { id: link[1], title: 'YouTube дуу', untitled: true };
    results = [song];
    playSong(song); renderResults();
    songHint.textContent = 'Холбоосоор тоглуулж байна ✦';
    return;
  }
  if (!YT_API_KEY) { songHint.textContent = 'Нэрээр хайх удахгүй нээгдэнэ. Одоохондоо YouTube-ийн холбоосоо энд буулгаад сонсоорой ✦'; return; }
  songHint.textContent = 'Хайж байна…';
  try {
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=8&q=${encodeURIComponent(query)}&key=${YT_API_KEY}`;
    const response = await fetch(url);
    const json = await response.json();
    if (!response.ok) throw new Error(json.error?.errors?.[0]?.reason || response.status);
    results = json.items.map((item) => ({ id: item.id.videoId, title: decodeHtml(item.snippet.title), channel: decodeHtml(item.snippet.channelTitle) }));
    renderResults();
    songHint.textContent = results.length ? 'Дарж сонсоорой, ♡ дарвал жагсаалтад чинь хадгалагдана' : 'Юу ч олдсонгүй, өөрөөр бичээд үзээрэй';
  } catch (error) {
    songHint.textContent = String(error.message).includes('quota') ? 'Өнөөдрийн хайлтын хязгаар дууслаа. YouTube холбоос буулгаад сонсож болно ✦' : 'Хайж чадсангүй, дахин оролдоорой';
  }
});

// ── Цаг агаар ──
const WEATHER_CODES = [
  [[0], 'Цэлмэг', '☀︎', 0.05, 'none'], [[1], 'Ихэвчлэн цэлмэг', '☀︎', 0.2, 'none'], [[2], 'Үүлэрхэг', '⛅︎', 0.6, 'none'], [[3], 'Бүрхэг', '☁︎', 0.95, 'none'],
  [[45, 48], 'Манантай', '≋', 0.9, 'none'], [[51, 53, 55, 56, 57], 'Шиврээ бороо', '☂︎', 0.85, 'rain'], [[61, 63, 65, 66, 67], 'Бороотой', '☂︎', 0.95, 'rain'],
  [[71, 73, 75, 77], 'Цастай', '❄︎', 0.8, 'snow'], [[80, 81, 82], 'Аадар бороо', '☂︎', 0.95, 'rain'], [[85, 86], 'Цасан шуурга', '❄︎', 0.9, 'snow'], [[95, 96, 99], 'Аянга цахилгаантай', '⚡︎', 1, 'rain'],
];
const describe = (code) => { const f = WEATHER_CODES.find(([codes]) => codes.includes(code)); return f ? { text: f[1], icon: f[2], cloud: f[3], precip: f[4] } : { text: 'Тодорхойгүй', icon: '☁︎', cloud: 0.5, precip: 'none' }; };
const outfitFor = (code, temp, wind) => {
  const items = temp <= 0 ? ['дулаан куртка', 'ороолт', 'малгай, бээлий'] : temp <= 10 ? ['куртка', 'зузаан цамц', 'ороолт'] : temp <= 17 ? ['хүрэм', 'урт ханцуйтай цамц'] : temp <= 24 ? ['хөнгөн хүрэм', 'футболк'] : ['хөнгөн хувцас', 'нарны шил'];
  if ((code >= 51 && code <= 67) || code >= 80) items.push('шүхэр');
  if (code >= 71 && code <= 86) items.push('гулгахгүй гутал');
  if (wind >= 30) items.push('салхины хүрэм');
  return items.slice(0, 4).join(', ');
};
let targetTemp = null;
const renderTemp = (value) => { $('#weatherTemp').innerHTML = `${Math.round(value)}<span class="deg">°</span>`; };
const animateTemp = () => {
  if (targetTemp === null) return;
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / 1200);
    renderTemp(targetTemp * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=47.9184&longitude=106.9177'
  + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m'
  + '&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=Asia%2FUlaanbaatar&forecast_days=4';
fetch(WEATHER_URL).then((r) => r.json()).then(({ current, hourly, daily }) => {
  const now = describe(current.weather_code);
  targetTemp = current.temperature_2m;
  renderTemp(targetTemp);
  $('#weatherDesc').textContent = now.text;
  $('#weatherFeels').textContent = `Мэдрэгдэх ${Math.round(current.apparent_temperature)}°`;
  $('#weatherTime').textContent = current.time.slice(11, 16);
  $('#tileWeather').innerHTML = `${Math.round(targetTemp)}°`;
  $('#tileWeatherSub').textContent = `${now.text} · ${Math.round(daily.temperature_2m_min[0])}°…${Math.round(daily.temperature_2m_max[0])}°`;
  $('#weatherMeta').innerHTML = [
    `Дээд <strong>${Math.round(daily.temperature_2m_max[0])}°</strong> · доод <strong>${Math.round(daily.temperature_2m_min[0])}°</strong>`,
    `Салхи <strong>${Math.round(current.wind_speed_10m)} км/ц</strong>`,
    `Чийгшил <strong>${current.relative_humidity_2m}%</strong>`,
    `Нар <strong>${daily.sunrise[0].slice(11, 16)} – ${daily.sunset[0].slice(11, 16)}</strong>`,
  ].map((item) => `<span class="chip">${item}</span>`).join('');
  $('#weatherOutfit').textContent = outfitFor(current.weather_code, current.temperature_2m, current.wind_speed_10m);
  const startIndex = Math.max(0, hourly.time.findIndex((t) => t >= current.time.slice(0, 13)));
  $('#weatherHours').innerHTML = hourly.time.slice(startIndex, startIndex + 10).map((time, i) => `<div><span class="t">${i === 0 ? 'Одоо' : time.slice(11, 16)}</span><span class="ic">${describe(hourly.weather_code[startIndex + i]).icon}</span><strong>${Math.round(hourly.temperature_2m[startIndex + i])}°</strong></div>`).join('');
  $('#weatherDays').innerHTML = daily.time.slice(1).map((date, i) => {
    const [y, m, d] = date.split('-').map(Number);
    return `<div><span class="name">${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}</span><span class="ic">${describe(daily.weather_code[i + 1]).icon}</span><span class="range">${Math.round(daily.temperature_2m_max[i + 1])}° / ${Math.round(daily.temperature_2m_min[i + 1])}°</span></div>`;
  }).join('');
  // Тэнгэр жинхэнэ цаг агаар, нар мандах жаргах цагийг дагана
  sun = { rise: toMinutes(daily.sunrise[0].slice(11, 16)), set: toMinutes(daily.sunset[0].slice(11, 16)) };
  realWeather = { cloud: now.cloud, precip: now.precip };
  mascot.classList.toggle('cold', current.temperature_2m <= 0); // хүйтэнд ороолттой
  applySky();
}).catch(() => { $('#weatherDesc').textContent = 'Цаг агаар татаж чадсангүй'; $('#tileWeather').textContent = '--°'; });

// ── Муур ──
const MASCOT_LINES = ['Сайн уу хүүхдээ?', 'Өдрийг гоё өнгөрүүлээрэй', 'Эрч хүчтэй байгаарай', 'Хоолоо сайн идээрэй', 'Даарч болохгүй шүү'];
let bubbleTimer = null;
const mascotSay = (text) => {
  const bubble = $('#mascotBubble');
  bubble.textContent = text;
  bubble.classList.remove('show'); void bubble.offsetWidth; bubble.classList.add('show');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.remove('show'), 2400);
};
const mascotBounce = () => { mascot.classList.remove('bouncing'); void mascot.offsetWidth; mascot.classList.add('bouncing'); };
mascot.addEventListener('click', () => {
  mascotBounce();
  mascotSay(mascot.classList.contains('sleeping') ? 'zzz…' : MASCOT_LINES[Math.floor(Math.random() * MASCOT_LINES.length)]);
});
const showMascot = () => {
  mascot.classList.remove('hidden');
  setTimeout(() => mascotSay('сайн уу, Энхжин ✦'), 900);
};
// Нөхцөл мэдэрч хааяа өөрөө ярина (нэг нөхцөлд нэг л удаа)
const mascotSaid = new Set();
const mascotContext = () => {
  if (locked) return;
  const now = localNow();
  const lines = [];
  if (realWeather.precip === 'rain') lines.push([`rain-${now.date}`, 'гадаа бороотой, шүхрээ ав ☂']);
  if (realWeather.precip === 'snow') lines.push([`snow-${now.date}`, 'цас орж байна, дулаан хувцасла ❄']);
  if (now.minutes >= 22 * 60 + 30) lines.push([`sleep-${now.date}`, 'орой боллоо, сайн унтаарай ✦']);
  const fresh = lines.find(([key]) => !mascotSaid.has(key));
  if (!fresh) return;
  mascotSaid.add(fresh[0]);
  mascotBounce();
  mascotSay(fresh[1]);
};
setInterval(mascotContext, 30000);

// ── Имэйл: Google Apps Script-ээр Чойн имэйл рүү шууд очно (Content-Type нь text/plain байх ёстой, үгүй бол CORS хаана) ──
const MAIL_ENDPOINT = 'https://script.google.com/macros/s/AKfycbz0Pf6rypud-RHXUafMVTQBIHH5_yAmGWAz-y0YvPB_ZiSdGFV4S1a6Y8zvSjv8M7md/exec';
const sendMail = async (subject, fields) => {
  const response = await fetch(MAIL_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ subject, ...fields }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success !== true) throw new Error(result.message || `HTTP ${response.status}`);
  return result;
};
// Энхжин орох бүрт Чойн имэйл рүү мэдэгдэл явуулна
const notifyVisit = () => {
  const local = new Date().toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar', hour12: false });
  const device = /iPhone|iPad|Android/i.test(navigator.userAgent) ? 'утаснаас' : 'компьютерээс';
  sendMail('Энхжин орлоо ✦', { 'Мэдээлэл': `Энхжин ${device} орлоо`, 'Орсон цаг': `${local} (Улаанбаатарын цагаар)`, 'Төхөөрөмж': device }).catch(() => {});
};

// ── Push мэдэгдэл: утсыг бүртгэж, бүртгэлийг Чойн имэйл рүү явуулна ──
const VAPID_PUBLIC_KEY = 'BJQhjyjXhAnfAUgag836h1oKp3shMMvRhQa2WAJy8431fjMLYe6jBplJuNmnlWmys0ZsXpBf2bOVt-Qiosbkj0g';
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const urlBase64ToUint8Array = (base64) => {
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((ch) => ch.charCodeAt(0)));
};
let swRegistration = null;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then((reg) => { swRegistration = reg; }).catch(() => {});
const enableNotifications = async () => {
  if (isIOS && !isStandalone) return; // iPhone дээр зөвхөн нүүр дэлгэцэнд нэмсэн үед боломжтой
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  try {
    const reg = swRegistration || await navigator.serviceWorker.ready;
    if (await reg.pushManager.getSubscription()) return;
    if ((await Notification.requestPermission()) !== 'granted') return;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
    await sendMail('Push бүртгэл ✦', { 'Мэдээлэл': 'Энхжин push мэдэгдлийг зөвшөөрлөө', 'Төхөөрөмж': navigator.userAgent, 'Бүртгэл': JSON.stringify(sub.toJSON()) });
  } catch { /* дараагийн удаа дахин оролдоно */ }
};

// ── Нууц код: SHA-256 hash-тай харьцуулна, код өөрөө кодонд байхгүй ──
let locked = true;
const CODE_HASH = '6711597a2bc4e5878638c2115353f0792a9bec6ff55a84f283c4be5d897fe110';
const lockForm = $('#lockForm');
const codeInput = $('#codeInput');
const lockStatus = $('#lockStatus');
const sha256 = async (text) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};
const unlock = () => {
  if (!locked) return;
  locked = false;
  // Төвөөс гэрэл тэлж нээгдэнэ
  const burst = document.createElement('div');
  burst.className = 'sunburst';
  document.body.appendChild(burst);
  burst.addEventListener('animationend', () => burst.remove());
  Sky.boost(1);
  app.classList.add('out');
  setTimeout(() => {
    $('#p-lock').classList.remove('active');
    $('#p-home').classList.add('active');
    tabbar.classList.remove('hidden');
    app.classList.remove('out');
    app.classList.add('in');
    setTimeout(() => app.classList.remove('in'), 520);
    setTimeout(showMascot, 600);
    setTimeout(mascotContext, 6000);
  }, 260);
};
codeInput.addEventListener('input', () => {
  codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 4);
  lockStatus.textContent = '';
  if (codeInput.value.length === 4) lockForm.requestSubmit();
});
lockForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const code = codeInput.value.trim();
  if (code.length < 4) { lockStatus.textContent = '4 оронтой тоо оруулаарай'; return; }
  Sky.enableTilt(); // iPhone дээр хазайлтын зөвшөөрлийг товшилтын үед л асууж болно
  let ok = false;
  try { ok = (await sha256(code)) === CODE_HASH; } catch { lockStatus.textContent = 'Хөтөч дэмжихгүй байна, өөр хөтчөөр нээгээрэй'; return; }
  if (!ok) {
    lockForm.classList.remove('shake'); void lockForm.offsetWidth; lockForm.classList.add('shake');
    lockStatus.textContent = 'Буруу код байна, дахин бодоод үзээрэй ✦';
    codeInput.select();
    return;
  }
  codeInput.blur();
  notifyVisit();
  enableNotifications();
  unlock();
});

// ── Хариу бичих: имэйлээр илгээнэ ──
const replyForm = $('#replyForm');
const replyText = $('#replyText');
const replyStatus = $('#replyStatus');
replyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const message = replyText.value.trim();
  if (!message) { replyStatus.textContent = 'Юм бичээрэй'; replyText.focus(); return; }
  $('#sendButton').disabled = true;
  replyStatus.textContent = 'Илгээж байна…';
  try {
    const date = new Date().toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar' }) + ' (Улаанбаатар)';
    await sendMail('Энхжингээс захиа ✦', { 'Захиа': message, 'Огноо': date });
    replyStatus.textContent = '';
    replyForm.classList.add('hidden');
    $('#replyDone').classList.remove('hidden');
  } catch {
    replyStatus.textContent = 'Илгээж чадсангүй, интернэтээ шалгаад дахин дараарай';
  } finally {
    $('#sendButton').disabled = false;
  }
});
$('#replyAgainButton').addEventListener('click', () => {
  replyText.value = '';
  $('#replyDone').classList.add('hidden');
  replyForm.classList.remove('hidden');
  replyText.focus();
});

// ── Нууц од ──
$('#secretStar').addEventListener('click', () => $('#secretNote').classList.toggle('hidden'));

// ── Харвадаг од: хааяа од харвана, амжиж дарвал хүсэл бодно ──
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wish = document.createElement('div');
wish.className = 'wish';
document.body.appendChild(wish);
let wishTimer = null;
const launchStar = () => {
  if (document.hidden || !starsOut || reduceMotion) return;
  const star = document.createElement('button');
  star.type = 'button';
  star.className = 'shooting-star';
  star.setAttribute('aria-label', 'Харвасан од');
  const fromLeft = Math.random() < 0.5;
  const dx = (fromLeft ? 1 : -1) * (45 + Math.random() * 25);
  const dy = 16 + Math.random() * 16;
  star.style.setProperty('--sx', `${fromLeft ? 5 + Math.random() * 28 : 67 + Math.random() * 28}vw`);
  star.style.setProperty('--sy', `${6 + Math.random() * 22}vh`);
  star.style.setProperty('--dx', `${dx}vw`);
  star.style.setProperty('--dy', `${dy}vh`);
  star.style.setProperty('--a', `${Math.atan2(dy * window.innerHeight, dx * window.innerWidth)}rad`);
  star.addEventListener('animationend', (event) => { if (event.target === star) star.remove(); });
  star.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (star.classList.contains('caught')) return;
    star.classList.add('caught');
    setTimeout(() => star.remove(), 700);
    let count = 1;
    try { count = Number(localStorage.getItem('enkhjin-stars') || 0) + 1; localStorage.setItem('enkhjin-stars', String(count)); } catch { /* хувийн горим */ }
    wish.innerHTML = `Хүслээ бодоорой ✦<small>${count} дэх од чинь</small>`;
    wish.classList.remove('show'); void wish.offsetWidth; wish.classList.add('show');
    clearTimeout(wishTimer);
    wishTimer = setTimeout(() => wish.classList.remove('show'), 3600);
    if (!locked) mascotBounce();
  });
  document.body.appendChild(star);
};
const scheduleStar = (delay) => setTimeout(() => { launchStar(); scheduleStar(35000 + Math.random() * 40000); }, delay);
scheduleStar(9000);

// ── Шинэ жил: салют, шөнө дунд хүртэлх тоолуур ──
const startFireworks = () => {
  const fx = document.createElement('canvas');
  fx.id = 'fx';
  document.body.insertBefore(fx, app);
  const ctx = fx.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let W = 0, H = 0;
  const resize = () => { W = window.innerWidth; H = window.innerHeight; fx.width = W * dpr; fx.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  window.addEventListener('resize', resize);
  resize();
  const HUES = [42, 18, 335, 200, 275, 150];
  let sparks = [], rockets = [], last = performance.now(), nextAt = 600;
  const explode = (x, y, hue, scale) => {
    const n = Math.round(70 * scale);
    for (let i = 0; i < n; i++) {
      // Бөмбөрцөг дээрх санамсаргүй чиглэл: 3D бөмбөг шиг дэлбэрнэ
      const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, q = Math.sqrt(1 - u * u);
      const speed = (150 + Math.random() * 60) * scale;
      sparks.push({ x, y, vx: q * Math.cos(t) * speed, vy: u * speed, life: 0, max: 1.1 + Math.random() * 0.7, hue: hue + Math.random() * 24 - 12, size: (1.2 + Math.random() * 1.4) * scale });
    }
  };
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden) return;
    const dark = document.body.dataset.scheme !== 'light';
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0, 0, 0, .2)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    nextAt -= dt * 1000;
    if (nextAt <= 0) {
      const scale = 0.6 + Math.random() * 0.8;
      rockets.push({ x: (0.12 + Math.random() * 0.76) * W, y: H + 10, ty: (0.1 + Math.random() * 0.32) * H, hue: HUES[Math.floor(Math.random() * HUES.length)], scale });
      nextAt = fireworkFast() ? 350 + Math.random() * 600 : 1800 + Math.random() * 2400;
    }
    rockets = rockets.filter((r) => {
      r.y -= (H * 0.9) * dt;
      ctx.fillStyle = dark ? 'rgba(255, 236, 205, .9)' : `hsl(${r.hue} 80% 55%)`;
      ctx.beginPath(); ctx.arc(r.x, r.y, 1.6 * r.scale, 0, Math.PI * 2); ctx.fill();
      if (r.y > r.ty) return true;
      explode(r.x, r.y, r.hue, r.scale);
      return false;
    });
    sparks = sparks.filter((s) => {
      s.life += dt;
      if (s.life >= s.max) return false;
      s.vx *= 1 - 1.6 * dt; s.vy = s.vy * (1 - 1.6 * dt) + 70 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const k = 1 - s.life / s.max;
      ctx.fillStyle = `hsl(${s.hue} ${dark ? 100 : 85}% ${dark ? 68 : 52}% / ${Math.min(1, k * 1.6)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.size * (0.5 + k * 0.6), 0, Math.PI * 2); ctx.fill();
      return true;
    });
  };
  requestAnimationFrame(frame);
};
let fastUntil = 0;
const fireworkFast = () => Date.now() < fastUntil;
const startNewYear = () => {
  if (!reduceMotion) startFireworks();
  const badge = $('#specialBadge');
  badge.classList.add('countdown');
  const pad = (n) => String(n).padStart(2, '0');
  let wasEve = false;
  const tick = () => {
    const d = new Date(Date.now() + 8 * 3600000); // Улаанбаатарын цаг
    if (d.getUTCMonth() === 0 && d.getUTCDate() === 1) {
      badge.textContent = 'Шинэ жилийн мэнд ✦';
      if (wasEve) { // яг шөнө дунд боллоо
        wasEve = false;
        fastUntil = Date.now() + 10 * 60000;
        [0, 700, 1400].forEach((delay) => setTimeout(dropConfetti, delay));
        if (!locked) { mascotBounce(); mascotSay('Шинэ жилийн мэнд ✦'); }
      }
      return;
    }
    wasEve = true;
    const left = Math.max(0, Math.floor((Date.UTC(d.getUTCFullYear() + 1, 0, 1) - 8 * 3600000 - Date.now()) / 1000));
    const days = Math.floor(left / 86400);
    badge.textContent = `Шинэ жил хүртэл ${days ? `${days} хоног ` : ''}${pad(Math.floor(left % 86400 / 3600))}:${pad(Math.floor(left % 3600 / 60))}:${pad(left % 60)}`;
  };
  tick();
  setInterval(tick, 1000);
};

// ── Онцгой өдрүүд (?special=birthday гэж урьдчилж үзэж болно) ──
// Энхжингийн төрсөн өдөр (сар, өдөр). Чой бөглөнө, 0 байвал баяр гарахгүй
const BIRTHDAY = { month: 0, day: 0 };
const SPECIAL_DAYS = [
  { key: 'birthday', match: (m, d) => BIRTHDAY.month > 0 && m === BIRTHDAY.month && d === BIRTHDAY.day, badge: 'Төрсөн өдрийн мэнд ✦', title: 'Төрсөн өдрийн мэнд<br /><em>Энхжин минь!</em>', effect: 'confetti', cake: true },
  { key: 'newyear', match: (m, d) => (m === 12 && d === 31) || (m === 1 && d === 1), badge: 'Шинэ жил ✦', title: 'Энхжинд<br /><em>Шинэ жилийн мэнд!</em>', effect: 'snow' },
  { key: 'tsagaansar', match: (m, d, iso) => ['2027-02-07', '2027-02-08', '2027-02-09'].includes(iso), badge: 'Цагаан сар ✦', title: 'Энхжин<br /><em>амар байна уу?</em>', effect: 'confetti' },
  { key: 'valentine', match: (m, d) => m === 2 && d === 14, badge: 'Valentine ✦', title: 'Энхжинд<br /><em>хайрын өдрийн мэнд!</em>', effect: 'confetti' },
];
const dropConfetti = () => {
  const symbols = ['✦', '✧', '★', '·'];
  const colors = ['#ffd9a0', '#ffffff', '#ffb8c9', '#c9b8ff'];
  for (let i = 0; i < 28; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.textContent = symbols[Math.floor(Math.random() * symbols.length)];
    piece.style.setProperty('--x', `${2 + Math.random() * 96}vw`);
    piece.style.setProperty('--s', `${12 + Math.random() * 14}px`);
    piece.style.setProperty('--c', colors[Math.floor(Math.random() * colors.length)]);
    piece.style.setProperty('--d', `${1.8 + Math.random() * 1.4}s`);
    piece.style.setProperty('--r', `${-540 + Math.random() * 1080}deg`);
    piece.style.animationDelay = `${Math.random() * 0.5}s`;
    document.body.appendChild(piece);
    piece.addEventListener('animationend', () => piece.remove());
  }
};
{
  const forced = params.get('special');
  const [year, month, day] = localNow().date.split('-').map(Number);
  const special = SPECIAL_DAYS.find((sd) => (forced ? sd.key === forced : sd.match(month, day, localNow().date)));
  if (special) {
    document.body.dataset.special = special.key;
    $('#specialBadge').textContent = special.badge;
    $('#specialBadge').classList.remove('hidden');
    $('#homeTitle').innerHTML = special.title;
    if (special.cake) {
      const cake = document.createElement('div');
      cake.className = 'cake';
      cake.innerHTML = '<div class="layer b"></div><div class="layer m"></div><div class="layer t"></div><div class="candle"></div><div class="flame"></div>';
      $('#homeTitle').before(cake);
    }
    // Цасыг 3D тэнгэрээр оруулна
    if (special.effect === 'snow' && override.weather === 'auto') { override.weather = 'snow'; applySky(); }
    if (special.key === 'newyear') startNewYear();
    if (special.effect === 'confetti') setInterval(() => { if (!locked && current === 0 && !document.hidden) dropConfetti(); }, 4500);
  }
}

// ── Instagram story зураг: өнөөдрийн зурхайг 1080x1920 зураг болгоно ──
const shareButton = $('#shareButton');
const wrapText = (ctx, text, maxWidth) => {
  const lines = [];
  let line = '';
  text.split(' ').forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; } else line = test;
  });
  if (line) lines.push(line);
  return lines;
};
const buildStoryImage = async () => {
  try { await Promise.all([document.fonts.load('italic 500 96px "Cormorant Garamond"'), document.fonts.load('500 96px "Cormorant Garamond"'), document.fonts.load('600 34px Manrope'), document.fonts.load('700 28px Manrope')]); } catch { /* фонт ачаалагдаагүй ч зурна */ }
  const entry = storyEntry || { text: $('#horoscopeText').textContent, ratings: null, lucky: null };
  const W = 1080, H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a0f26'); sky.addColorStop(0.55, '#1a2150'); sky.addColorStop(1, '#3b3068');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 110; i++) {
    ctx.fillStyle = `rgba(255, 236, 205, ${0.25 + Math.random() * 0.75})`;
    ctx.beginPath(); ctx.arc(Math.random() * W, Math.random() * H, 0.8 + Math.random() * 2.4, 0, Math.PI * 2); ctx.fill();
  }
  const cx = 80, cw = W - 160, r = 56;
  ctx.font = '500 36px Manrope';
  const bodyLines = wrapText(ctx, entry.text, cw - 150);
  let contentHeight = 470 + bodyLines.length * 56 + 70;
  if (entry.ratings) contentHeight += 160;
  if (entry.lucky) contentHeight += 80;
  const ch = Math.min(H - 320, contentHeight);
  const cy = Math.max(150, Math.round((H - ch) / 2) - 30);
  ctx.fillStyle = 'rgba(22, 26, 64, 0.62)';
  ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd9a0'; ctx.font = '500 56px "Cormorant Garamond"'; ctx.fillText('✦', W / 2, cy + 100);
  ctx.fillStyle = '#f6f3ff'; ctx.font = '500 92px "Cormorant Garamond"'; ctx.fillText('Энхжингийн', W / 2, cy + 215);
  ctx.fillStyle = '#ffd9a0'; ctx.font = 'italic 500 92px "Cormorant Garamond"'; ctx.fillText('өнөөдрийн зурхай', W / 2, cy + 310);
  ctx.fillStyle = 'rgba(246, 243, 255, 0.6)'; ctx.font = '700 26px Manrope'; ctx.fillText($('#zodiacDate').textContent.toUpperCase(), W / 2, cy + 385);
  ctx.fillStyle = 'rgba(246, 243, 255, 0.86)'; ctx.font = '500 36px Manrope';
  let y = cy + 470;
  bodyLines.forEach((line) => { ctx.fillText(line, W / 2, y); y += 56; });
  if (entry.ratings) {
    y += 44;
    [['Ерөнхий', entry.ratings.overall], ['Сэтгэл санаа', entry.ratings.mood], ['Амжилт', entry.ratings.success]].forEach(([label, value], i) => {
      const x = cx + 160 + i * ((cw - 320) / 2);
      ctx.fillStyle = 'rgba(246, 243, 255, 0.55)'; ctx.font = '700 22px Manrope'; ctx.fillText(label.toUpperCase(), x, y);
      ctx.fillStyle = '#ffd9a0'; ctx.font = '700 40px Manrope'; ctx.fillText('★'.repeat(value), x, y + 54);
    });
    y += 116;
  }
  if (entry.lucky) {
    y += 44;
    const luckyText = `Азын тоо: ${entry.lucky.number}   ·   Азын өнгө: ${entry.lucky.color}`;
    ctx.fillStyle = 'rgba(246, 243, 255, 0.8)'; ctx.font = '600 30px Manrope';
    ctx.fillText(luckyText, W / 2 - 16, y);
    ctx.fillStyle = entry.lucky.hex; ctx.beginPath(); ctx.arc(W / 2 - 16 + ctx.measureText(luckyText).width / 2 + 28, y - 10, 12, 0, Math.PI * 2); ctx.fill();
  }
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
};
shareButton.addEventListener('click', async () => {
  shareButton.disabled = true;
  const original = shareButton.textContent;
  shareButton.textContent = 'Зураг бэлдэж байна…';
  try {
    const blob = await buildStoryImage();
    const file = new File([blob], 'enkhjin-zurhai.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: 'Энхжингийн өнөөдрийн зурхай' });
    else {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'enkhjin-zurhai.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    }
  } catch { /* хэрэглэгч цуцалсан эсвэл дэмжихгүй */ }
  shareButton.textContent = original;
  shareButton.disabled = false;
});
