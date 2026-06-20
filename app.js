// ═══════════════════════════════════
// Zaaach's Planner — 浏览器版 v3.7.0
// 数据层: IndexedDB | 图表: Canvas | 存储: 浏览器本地
// ═══════════════════════════════════

// ── 分账人存储（localStorage） ──
const SplitPeople = {
  _key: 'zp_split_people',
  _defaults: ['张三','李四','王五','赵六'],
  getAll() {
    try { return JSON.parse(localStorage.getItem(this._key)) || [...this._defaults]; }
    catch { return [...this._defaults]; }
  },
  add(name) {
    const list = this.getAll();
    if (!list.includes(name) && name.trim()) { list.push(name.trim()); }
    localStorage.setItem(this._key, JSON.stringify(list));
    return list;
  },
  save(list) { localStorage.setItem(this._key, JSON.stringify(list)); }
};

// ── IndexedDB 数据库层 ──
const DB = {
  _db: null,

  async open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('zaachs-planner', 5);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('expenses')) {
          const es = db.createObjectStore('expenses', { keyPath: 'id', autoIncrement: true });
          es.createIndex('date', 'date', { unique: false });
          es.createIndex('category', 'category', { unique: false });
        }
        if (!db.objectStoreNames.contains('goals')) {
          db.createObjectStore('goals', { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('plan_events')) {
          db.createObjectStore('plan_events', { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('calendar_events')) {
          const cs = db.createObjectStore('calendar_events', { keyPath: 'id', autoIncrement: true });
          cs.createIndex('start_time', 'start_time', { unique: false });
        }
        if (!db.objectStoreNames.contains('splits')) {
          const ss = db.createObjectStore('splits', { keyPath: 'id', autoIncrement: true });
          ss.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains('anniversaries')) {
          const as = db.createObjectStore('anniversaries', { keyPath: 'id', autoIncrement: true });
          as.createIndex('calendar_type', 'calendar_type', { unique: false });
        }
        if (!db.objectStoreNames.contains('goal_updates')) {
          const gu = db.createObjectStore('goal_updates', { keyPath: 'id', autoIncrement: true });
          gu.createIndex('goal_id', 'goal_id', { unique: false });
        }
        // v4: 订阅管理 + API 钱包
        if (!db.objectStoreNames.contains('subscriptions')) {
          const sub = db.createObjectStore('subscriptions', { keyPath: 'id', autoIncrement: true });
          sub.createIndex('next_payment', 'next_payment', { unique: false });
        }
        if (!db.objectStoreNames.contains('api_wallets')) {
          db.createObjectStore('api_wallets', { keyPath: 'id', autoIncrement: true });
        }
        // v5: 还款记录
        if (!db.objectStoreNames.contains('repayments')) {
          const rp = db.createObjectStore('repayments', { keyPath: 'id', autoIncrement: true });
          rp.createIndex('debtor_name', 'debtor_name', { unique: false });
        }
      };
      req.onsuccess = (e) => { this._db = e.target.result; resolve(); };
      req.onerror = () => reject(req.error);
    });
  },

  _store(name, mode) { return this._db.transaction(name, mode).objectStore(name); },

  async getAll(storeName) {
    return new Promise((resolve) => {
      const req = this._store(storeName, 'readonly').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve([]);
    });
  },

  async getByIndex(storeName, indexName, value) {
    return new Promise((resolve) => {
      const req = this._store(storeName, 'readonly').index(indexName).getAll(value);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve([]);
    });
  },

  async getRange(storeName, indexName, lower, upper) {
    return new Promise((resolve) => {
      const range = IDBKeyRange.bound(lower, upper);
      const req = this._store(storeName, 'readonly').index(indexName).getAll(range);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve([]);
    });
  },

  async add(storeName, data) {
    return new Promise((resolve) => {
      const req = this._store(storeName, 'readwrite').add(data);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  },

  async put(storeName, data) {
    return new Promise((resolve) => {
      const req = this._store(storeName, 'readwrite').put(data);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  },

  async del(storeName, id) {
    return new Promise((resolve) => {
      this._store(storeName, 'readwrite').delete(id);
      resolve(true);
    });
  },

  async getExpenses(filters = {}) {
    let all = await this.getAll('expenses');
    if (filters.startDate) all = all.filter(e => e.date >= filters.startDate);
    if (filters.endDate) all = all.filter(e => e.date <= filters.endDate);
    if (filters.category) all = all.filter(e => e.category === filters.category);
    all.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    return all;
  },
};

// ── 工具函数 ──
const U = {
  todayStr() { return this.dateStr(new Date()); },
  dateStr(d) { const dt = new Date(d); const y = dt.getFullYear(); const m = String(dt.getMonth() + 1).padStart(2, '0'); const day = String(dt.getDate()).padStart(2, '0'); return `${y}-${m}-${day}`; },
  fmtShort(d) { const dt = new Date(d); return (dt.getMonth()+1)+'月'+dt.getDate()+'日'; },
  fmtFull(d) { const dt = new Date(d); return dt.getFullYear()+'年'+(dt.getMonth()+1)+'月'+dt.getDate()+'日'; },
  fmtTime(d) { const dt = new Date(d); return String(dt.getHours()).padStart(2,'0')+':'+String(dt.getMinutes()).padStart(2,'0'); },
  fmtYearMonth(d) { const dt = new Date(d); return dt.getFullYear()+'年'+(dt.getMonth()+1)+'月'; },
  fmtDateTime(iso) { const d=new Date(iso); return (d.getMonth()+1)+'月'+d.getDate()+'日 '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); },
  weekdays: ['星期日','星期一','星期二','星期三','星期四','星期五','星期六'],
  weekdayCN(d) { return this.weekdays[new Date(d).getDay()]; },
  isSameDay(a, b) { return this.dateStr(a) === this.dateStr(b); },
  isToday(d) { return this.dateStr(d) === this.todayStr(); },
  daysLeft(deadline) { return Math.max(0, Math.ceil((new Date(deadline) - new Date()) / 86400000)); },

  categories: ['餐饮','交通','购物','娱乐','住房','医疗','教育','其他'],
  catColors: { '餐饮':'#FF6B6B','交通':'#4D8DE6','购物':'#F2A640','娱乐':'#A673D9','住房':'#66B399','医疗':'#80BFB8','教育':'#5980B3','其他':'#8C8C99' },
  catIcons: { '餐饮':'🍽️','交通':'🚗','购物':'🛍️','娱乐':'🎬','住房':'🏠','医疗':'💊','教育':'📚','其他':'📌' },
  getColor(c) { return this.catColors[c] || '#8C8C99'; },
  getIcon(c) { return this.catIcons[c] || '📌'; },

  getPeriodRange(period) {
    const now = new Date(); let start = new Date(now), end = new Date(now);
    switch(period) {
      case 'day': start.setHours(0,0,0,0); end.setHours(23,59,59,999); break;
      case 'week': const d = start.getDay(); start.setDate(start.getDate()-(d===0?6:d-1)); start.setHours(0,0,0,0); end.setDate(start.getDate()+6); end.setHours(23,59,59,999); break;
      case 'month': start.setDate(1); start.setHours(0,0,0,0); end.setMonth(end.getMonth()+1,0); end.setHours(23,59,59,999); break;
      case 'quarter': const qm = Math.floor(start.getMonth()/3)*3; start.setMonth(qm,1); start.setHours(0,0,0,0); end.setMonth(qm+3,0); end.setHours(23,59,59,999); break;
      case 'year': start.setMonth(0,1); start.setHours(0,0,0,0); end.setMonth(11,31); end.setHours(23,59,59,999); break;
    }
    return { start: this.dateStr(start), end: this.dateStr(end) };
  },

  esc(s) { if (!s) return ''; return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); },
  escJS(s) { if (!s) return ''; return s.replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'\\"'); },

  showTooltip(x, y, html) {
    let tt = document.getElementById('chart-tooltip');
    if (!tt) {
      tt = document.createElement('div');
      tt.id = 'chart-tooltip';
      tt.style.cssText = 'position:fixed;pointer-events:none;background:rgba(44,62,80,0.92);color:#fff;padding:6px 12px;border-radius:8px;font-size:12px;z-index:500;white-space:nowrap;display:none;line-height:1.5';
      document.body.appendChild(tt);
    }
    tt.innerHTML = html;
    tt.style.left = Math.min(x + 14, window.innerWidth - tt.offsetWidth - 10) + 'px';
    tt.style.top = Math.min(y - 30, window.innerHeight - tt.offsetHeight - 10) + 'px';
    tt.style.display = 'block';
  },
  hideTooltip() {
    const tt = document.getElementById('chart-tooltip');
    if (tt) tt.style.display = 'none';
  },

  toast(msg) {
    const t = document.createElement('div'); t.className='toast'; t.textContent=msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2500);
  },

  showModal(html) {
    const overlay = document.createElement('div'); overlay.className='modal-overlay'; overlay.id='modal-overlay';
    overlay.innerHTML = `<div class="modal">${html}</div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    return overlay;
  },

  parsePeople(str) {
    if (!str || !str.trim()) return [];
    return str.split(/[,，\s]+/).filter(s => s.trim());
  }
};

// ── 农历计算模块 ──
const Lunar = (() => {
  const LUNAR_INFO = [
    0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,
    0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,
    0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,
    0x06566,0x0d4a0,0x0ea50,0x06e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,
    0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,
    0x06ca0,0x0b550,0x15355,0x04da0,0x0a5b0,0x14573,0x052b0,0x0a9a8,0x0e950,0x06aa0,
    0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,
    0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b6a0,0x195a6,
    0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,
    0x04af5,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x05ac0,0x0ab60,0x096d5,0x092e0,
    0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,
    0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,
    0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,
    0x05aa0,0x076a3,0x096d0,0x04afb,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,
    0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0,
    0x14b63,0x09370,0x049f8,0x04970,0x064b0,0x168a6,0x0ea50,0x06aa0,0x1a6c4,0x0aae0,
    0x092e0,0x0d2e3,0x0c960,0x0d557,0x0d4a0,0x0da50,0x05d55,0x056a0,0x0a6d0,0x055d4,
    0x052d0,0x0a9b8,0x0a950,0x0b4a0,0x0b6a6,0x0ad50,0x055a0,0x0aba4,0x0a5b0,0x052b0,
    0x0b273,0x06930,0x07337,0x06aa0,0x0ad50,0x14b55,0x04b60,0x0a570,0x054e4,0x0d160,
    0x0e968,0x0d520,0x0daa0,0x16aa6,0x056d0,0x04ae0,0x0a9d4,0x0a4d0,0x0d150,0x0f252,
    0x0d520
  ];
  const BASE_YEAR = 1900;
  const TIAN_GAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
  const DI_ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  const SHENG_XIAO = ['鼠','牛','虎','兔','龙','蛇','马','羊','猴','鸡','狗','猪'];
  const MONTH_NAMES = ['','正月','二月','三月','四月','五月','六月','七月','八月','九月','十月','冬月','腊月'];
  const DAY_NAMES = ['','初一','初二','初三','初四','初五','初六','初七','初八','初九','初十','十一','十二','十三','十四','十五','十六','十七','十八','十九','二十','廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];
  const FESTIVALS = { '1,1': '春节', '1,15': '元宵', '5,5': '端午', '7,7': '七夕', '7,15': '中元', '8,15': '中秋', '9,9': '重阳', '12,30': '除夕', '12,29': '除夕' };

  function _lunarYearDays(y) { let sum=348; for(let i=0x8000;i>0x8;i>>=1) sum+=(LUNAR_INFO[y-BASE_YEAR]&i)?1:0; return sum+_leapDays(y); }
  function _leapMonth(y) { return LUNAR_INFO[y-BASE_YEAR]&0xf; }
  function _leapDays(y) { return _leapMonth(y)?((LUNAR_INFO[y-BASE_YEAR]&0x10000)?30:29):0; }
  function _monthDays(y,m) { return (LUNAR_INFO[y-BASE_YEAR]&(0x10000>>m))?30:29; }

  function solarToLunar(date) {
    const dt=new Date(date); const baseDate=new Date(1900,0,31);
    let offset=Math.floor((dt-baseDate)/86400000), lunarYear, lunarMonth, lunarDay, isLeap=false;
    for(lunarYear=BASE_YEAR;lunarYear<2101&&offset>0;lunarYear++){const days=_lunarYearDays(lunarYear);if(offset<days)break;offset-=days;}
    if(lunarYear>2100)lunarYear=2100;
    const leap=_leapMonth(lunarYear);let isLeapMonth=false;
    for(lunarMonth=1;lunarMonth<=12&&offset>0;lunarMonth++){
      if(leap>0&&lunarMonth===leap+1&&!isLeapMonth){lunarMonth--;isLeapMonth=true;const ldays=_leapDays(lunarYear);if(offset<ldays){isLeap=true;break;}offset-=ldays;isLeapMonth=false;}
      const mdays=_monthDays(lunarYear,lunarMonth);if(offset<mdays)break;offset-=mdays;
    }
    lunarDay=offset+1;
    return {year:lunarYear,month:lunarMonth>12?12:lunarMonth,day:lunarDay,isLeap,monthName:(isLeap?'闰':'')+(MONTH_NAMES[lunarMonth]||''),dayName:DAY_NAMES[lunarDay]||''};
  }

  function lunarToSolar(lunarYear,lunarMonth,lunarDay,isLeapMonth){
    const baseDate=new Date(1900,0,31);let offset=0;
    for(let y=BASE_YEAR;y<lunarYear;y++)offset+=_lunarYearDays(y);
    const leap=_leapMonth(lunarYear);
    for(let m=1;m<lunarMonth;m++){offset+=_monthDays(lunarYear,m);if(m===leap)offset+=_leapDays(lunarYear);}
    if(isLeapMonth&&leap===lunarMonth)offset+=_monthDays(lunarYear,lunarMonth);
    offset+=lunarDay-1;
    const result=new Date(baseDate);result.setDate(result.getDate()+offset);return result;
  }

  function getFestival(month,day){return FESTIVALS[month+','+day]||'';}

  function formatLunar(date){
    const lunar=solarToLunar(date);const fest=getFestival(lunar.month,lunar.day);
    if(fest)return fest;if(lunar.day===1)return lunar.monthName;return lunar.dayName;
  }

  function getYearName(year){
    return TIAN_GAN[(year-4)%10]+DI_ZHI[(year-4)%12]+'年（'+SHENG_XIAO[(year-4)%12]+'年）';
  }

  return {solarToLunar,lunarToSolar,formatLunar,getFestival,getYearName,MONTH_NAMES,DAY_NAMES};
})();

// ── Canvas 图表 ──
const Charts = {
  drawPie(canvasId, data) {
    const canvas = document.getElementById(canvasId); if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width = canvas.parentElement.clientWidth - 40;
    const H = canvas.height = 200;
    const cx = W / 2, cy = H / 2, r = Math.min(W, H) / 2 - 30;
    const total = data.reduce((s, d) => s + d.value, 0);
    if (total === 0) { ctx.fillStyle='#8A9DB5'; ctx.font='14px sans-serif'; ctx.textAlign='center'; ctx.fillText('暂无数据', cx, cy); return; }
    let angle = -Math.PI / 2;
    const slices = [];
    data.forEach(d => {
      const slice = (d.value / total) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, angle, angle + slice);
      ctx.fillStyle = d.color; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      slices.push({ startAngle: angle, endAngle: angle + slice, label: d.label, value: d.value, color: d.color, pct: total > 0 ? (d.value / total * 100) : 0 });
      angle += slice;
    });
    // inner white circle (donut hole)
    const holeR = r * 0.48;
    ctx.beginPath(); ctx.arc(cx, cy, holeR, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();

    // Store for hover tooltip
    canvas._pieData = { slices, cx, cy, r, holeR, total };

    canvas.onmousemove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const dx = mx - cx, dy = my - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < r && dist > holeR) {
        let adjAngle = Math.atan2(dy, dx);
        if (adjAngle < -Math.PI / 2) adjAngle += Math.PI * 2;
        const found = slices.find(s => adjAngle >= s.startAngle && adjAngle < s.endAngle);
        if (found) {
          U.showTooltip(e.clientX, e.clientY,
            `${found.label} ${U.getIcon(found.label)}<br>¥${found.value.toFixed(2)} · ${found.pct.toFixed(1)}%`);
          canvas.style.cursor = 'pointer';
          return;
        }
      }
      U.hideTooltip();
      canvas.style.cursor = 'default';
    };
    canvas.onmouseleave = () => { U.hideTooltip(); canvas.style.cursor = 'default'; };
  },

  drawTrendLines(canvasId, trendData, visibleCategories) {
    const canvas = document.getElementById(canvasId); if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width = canvas.parentElement.clientWidth - 40;
    const H = canvas.height = 260;
    const pad = { top: 20, right: 24, bottom: 40, left: 46 };

    if (!trendData || trendData.length === 0) {
      ctx.fillStyle='#8A9DB5'; ctx.font='14px sans-serif'; ctx.textAlign='center';
      ctx.fillText('暂无数据', W/2, H/2); return;
    }

    const cw = W - pad.left - pad.right, ch = H - pad.top - pad.bottom;
    let maxVal = 0;
    trendData.forEach(d => {
      Object.entries(d.values).forEach(([cat, v]) => {
        if (visibleCategories[cat] && v > maxVal) maxVal = v;
      });
    });
    if (maxVal === 0) maxVal = 1;
    maxVal = Math.ceil(maxVal / 100) * 100 || maxVal;

    // Grid lines + Y labels
    ctx.textAlign = 'right'; ctx.font = '10px sans-serif';
    const ySteps = 5;
    for (let i = 0; i <= ySteps; i++) {
      const y = pad.top + (ch / ySteps) * i;
      ctx.strokeStyle = i === 0 ? '#D0DAE5' : '#EDF2F7'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(W - pad.right, y); ctx.stroke();
      ctx.fillStyle = '#8A9DB5';
      ctx.fillText('¥' + Math.round(maxVal * (1 - i / ySteps)), pad.left - 6, y + 4);
    }

    // X axis labels
    ctx.textAlign = 'center'; ctx.fillStyle = '#8A9DB5'; ctx.font = '10px sans-serif';
    const xStep = trendData.length > 1 ? cw / (trendData.length - 1) : 0;
    trendData.forEach((d, i) => {
      const x = pad.left + xStep * i;
      ctx.fillText(d.label, x, pad.top + ch + 16);
    });

    // Store points for hover tooltip
    const allPoints = [];

    // Draw lines per visible category
    const catList = Object.keys(visibleCategories).filter(c => visibleCategories[c]);
    catList.forEach(cat => {
      const color = U.getColor(cat);
      const pts = [];
      trendData.forEach((d, i) => {
        const x = trendData.length > 1 ? pad.left + xStep * i : pad.left + cw / 2;
        const v = d.values[cat] || 0;
        const y = pad.top + ch - (v / maxVal) * ch;
        pts.push({ x, y, cat, v, label: d.label });
      });

      if (pts.length === 1) {
        const p = pts[0];
        ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = color; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();
        pts.forEach(p => {
          ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = color; ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        });
      }
      allPoints.push(...pts);
    });

    // In-chart legend
    let lx = pad.left, ly = pad.top + ch + 30;
    catList.forEach(cat => {
      const tw = ctx.measureText(cat).width + 18;
      if (lx + tw > W - pad.right) { lx = pad.left; ly += 14; }
      ctx.fillStyle = U.getColor(cat);
      ctx.beginPath(); ctx.arc(lx + 4, ly - 1, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5A6F85'; ctx.textAlign = 'left'; ctx.font = '10px sans-serif';
      ctx.fillText(cat, lx + 12, ly + 3);
      lx += tw + 6;
    });

    // Mouse hover for tooltip
    canvas._trendPoints = allPoints;
    canvas.onmousemove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      let closest = null, closestDist = 20;
      (canvas._trendPoints || []).forEach(p => {
        const d = Math.sqrt((mx - p.x) ** 2 + (my - p.y) ** 2);
        if (d < closestDist) { closestDist = d; closest = p; }
      });
      if (closest) {
        U.showTooltip(e.clientX, e.clientY,
          closest.cat + ' ' + (U.getIcon(closest.cat) || '') + '<br>¥' + closest.v.toFixed(2) + ' · ' + closest.label);
        canvas.style.cursor = 'pointer';
      } else { U.hideTooltip(); canvas.style.cursor = 'default'; }
    };
    canvas.onmouseleave = () => { U.hideTooltip(); canvas.style.cursor = 'default'; };
  }
};

// ── 主题颜色系统 ──
const Theme = {
  _key: 'zp_theme',
  _mq: null,
  _all: {
    '浅蓝': { primary:'#6B8FA8', primaryDark:'#557A94', primaryLight:'#A8C5D8', accent:'#E8A87C', bg:'#ffffff', bgSecondary:'#EDF2F7', bgTertiary:'#DCE6F0', text:'#2C3E50', textSecondary:'#5A6F85', textTertiary:'#8A9DB5', border:'#D0DAE5' },
    '薄荷绿': { primary:'#6BA89C', primaryDark:'#558F84', primaryLight:'#A8D5CC', accent:'#E8C87C', bg:'#ffffff', bgSecondary:'#EDF7F3', bgTertiary:'#DCEAE4', text:'#2C3E50', textSecondary:'#5A6F65', textTertiary:'#8A9D95', border:'#D0E0D8' },
    '暖橙': { primary:'#C4846B', primaryDark:'#A66A55', primaryLight:'#E0B8A8', accent:'#7BA8C8', bg:'#ffffff', bgSecondary:'#F7F2ED', bgTertiary:'#EAE0DC', text:'#3E352C', textSecondary:'#6F5A5A', textTertiary:'#9D8A8A', border:'#E0D5D0' },
    '淡紫': { primary:'#9B8FBF', primaryDark:'#7D6FA6', primaryLight:'#C8C0E0', accent:'#D4A87C', bg:'#ffffff', bgSecondary:'#F2EDF7', bgTertiary:'#E4DCEA', text:'#2C2E3E', textSecondary:'#5A5A6F', textTertiary:'#8D8A9D', border:'#D5D0E0' },
    '深色': { primary:'#8BAFC8', primaryDark:'#6B8FA8', primaryLight:'#5A7A94', accent:'#D4A87C', bg:'#1E2430', bgSecondary:'#252D3A', bgTertiary:'#2E3644', text:'#E0E4EC', textSecondary:'#A0A8B8', textTertiary:'#6A7285', border:'#3A4254' },
  },
  current() { return localStorage.getItem(this._key) || '浅蓝'; },
  names() { return [...Object.keys(this._all), '自动']; },
  _applyColors(t, name) {
    const root = document.documentElement;
    root.style.setProperty('--primary', t.primary);
    root.style.setProperty('--primary-dark', t.primaryDark);
    root.style.setProperty('--primary-light', t.primaryLight);
    root.style.setProperty('--accent', t.accent);
    root.style.setProperty('--bg', t.bg);
    root.style.setProperty('--bg-secondary', t.bgSecondary);
    root.style.setProperty('--bg-tertiary', t.bgTertiary);
    root.style.setProperty('--text', t.text);
    root.style.setProperty('--text-secondary', t.textSecondary);
    root.style.setProperty('--text-tertiary', t.textTertiary);
    root.style.setProperty('--border', t.border);
    if (name === '深色' || (name === '自动' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      root.style.setProperty('--shadow', '0 1px 3px rgba(0,0,0,.2), 0 1px 2px rgba(0,0,0,.15)');
    } else {
      root.style.setProperty('--shadow', '0 1px 3px rgba(0,0,0,.04), 0 1px 2px rgba(0,0,0,.03)');
    }
  },
  apply(name) {
    localStorage.setItem(this._key, name);
    // 清理旧的监听器
    if (this._mq) { this._mq.removeEventListener('change', this._onSystemChange); this._mq = null; }
    if (name === '自动') {
      const self = this;
      this._onSystemChange = () => {
        const t = window.matchMedia('(prefers-color-scheme: dark)').matches ? this._all['深色'] : this._all['浅蓝'];
        this._applyColors(t, '自动');
      };
      this._mq = window.matchMedia('(prefers-color-scheme: dark)');
      this._mq.addEventListener('change', this._onSystemChange);
      this._onSystemChange();
    } else {
      const t = this._all[name] || this._all['浅蓝'];
      this._applyColors(t, name);
    }
  },
  init() { this.apply(this.current()); }
};

// ═══════════════════════════════════
// 主应用
// ═══════════════════════════════════
const App = {
  page: 'today',
  monthOffset: 0,
  selDate: new Date(),
  expPeriod: 'day',
  _periodLabels: { day:'日', week:'周', month:'月', quarter:'季', year:'年' },
  expCat: null,
  expSearch: '',
  expBatchMode: false,
  expSelected: new Set(),
  _trendVisible: {},

  async init() {
    await DB.open();
    this.bindNav();
    this.checkSubscriptions(); // 检查订阅到期（后台静默）
    await this.navTo('today');
  },

  bindNav() {
    document.querySelectorAll('.nav-btn').forEach(b => {
      b.addEventListener('click', () => this.navTo(b.dataset.page));
    });
  },

  async navTo(page) {
    this.page = page;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.page===page));
    const c = document.getElementById('page-container');
    switch(page) {
      case 'today': c.innerHTML = await this.renderToday(); break;
      case 'calendar': c.innerHTML = this.renderCalendar(); this.renderCalGrid(); this.loadCalEvents(); this.loadAnniversaries(); this.loadDayExpenses(); this.loadMonthExpenseStats(); break;
      case 'expenses': c.innerHTML = await this.renderExpenses(); setTimeout(() => { this.renderCharts(); this.renderAACard(); }, 150); break;
      case 'plans': c.innerHTML = await this.renderPlans(); break;
      case 'subscriptions': c.innerHTML = await this.renderSubscriptions(); break;
      case 'settings': c.innerHTML = await this.renderSettings(); break;
    }
  },

  // ═══════════ 今日首页 — 超链接跳转 + 快速更新 ═══════════
  async renderToday() {
    const ts = U.todayStr();
    const [goals, exps, calEvs] = await Promise.all([
      DB.getAll('goals'),
      DB.getExpenses({ startDate: ts, endDate: ts }),
      DB.getRange('calendar_events', 'start_time', ts, ts + 'T23:59:59')
    ]);
    const activeGoals = goals.filter(g => !g.is_completed);
    const todayTotal = exps.reduce((s,e) => s+e.amount, 0);
    const lunarInfo = Lunar.solarToLunar(new Date());

    // 加载今日纪念日
    const allAnn = await DB.getAll('anniversaries');
    const todayAnniversaries = [];
    const today = new Date();
    allAnn.forEach(a => {
      let matchDate;
      if (a.calendar_type === 'solar') {
        matchDate = new Date(today.getFullYear(), a.month - 1, a.day);
      } else {
        matchDate = Lunar.lunarToSolar(today.getFullYear(), a.month, a.day, false);
      }
      if (U.isSameDay(matchDate, today)) {
        todayAnniversaries.push({...a, _date: matchDate});
      }
    });

    return `
      <div class="date-hero"><div class="weekday">${U.weekdayCN(new Date())}</div><div class="fulldate">${U.fmtFull(new Date())} · ${Lunar.getYearName(new Date().getFullYear())} · ${lunarInfo.monthName}${lunarInfo.dayName}</div></div>
      <div class="today-grid">
        <div class="card clickable" onclick="App.navTo('calendar')"><div class="card-header"><span class="header-icon">📆</span>今日日程 <span style="font-size:10px;color:var(--primary);margin-left:4px">→ 日程</span></div>
          ${calEvs.length===0 && todayAnniversaries.length===0 ? '<div class="empty-state"><p>暂无日程安排</p></div>' : ''}
          ${todayAnniversaries.map(a=>`<div class="event-item"><div class="event-indicator" style="background:var(--accent)"></div><div class="event-info"><div class="event-title">${a.type==='birthday'?'🎂':'💝'} ${U.esc(a.title)}</div><div class="event-time">${a.type==='birthday'?'生日':'纪念日'} · 每年${a.calendar_type==='lunar'?'农历':'阳历'}${a.month}月${a.day}日</div></div></div>`).join('')}
          ${calEvs.map(e=>`<div class="event-item"><div class="event-indicator"></div><div class="event-info"><div class="event-title">${U.esc(e.title)}</div><div class="event-time">${U.fmtTime(e.start_time)}</div></div><span class="event-cat">${U.esc(e.category)}</span></div>`).join('')}
        </div>
        <div class="card clickable" onclick="App.navTo('expenses')"><div class="card-header"><span class="header-icon">💰</span>今日支出 <span style="font-size:10px;color:var(--primary);margin-left:4px">→ 记账</span></div>
          ${exps.length===0 ? '<div class="empty-state"><p>今日暂无支出记录</p></div>' : `<div style="font-size:26px;font-weight:700;margin-bottom:10px">¥${todayTotal.toFixed(2)}</div>`+exps.map(e=>`
            <div class="expense-item"><span style="width:8px;height:8px;border-radius:50%;background:${U.getColor(e.category)};flex-shrink:0"></span><span style="flex:1;font-size:13px">${e.category}</span><span style="font-size:13px;color:var(--text-secondary)">¥${e.amount.toFixed(2)}</span></div>`).join('')}
        </div>
        <div class="card clickable" style="grid-column:1/-1" onclick="App.navTo('plans');setTimeout(()=>document.getElementById('goals-section')&&document.getElementById('goals-section').scrollIntoView({behavior:'smooth'}),200)"><div class="card-header"><span class="header-icon">🎯</span>目标进度 <span style="font-size:10px;color:var(--primary);margin-left:4px">→ 规划</span></div>
          ${activeGoals.length===0 ? '<div class="empty-state"><p>暂无进行中的目标</p></div>' : activeGoals.map(g=>{
            const pct = g.target_amount>0 ? Math.min(g.current_amount/g.target_amount,1) : 0;
            const days = U.daysLeft(g.deadline);
            return `<div style="margin-bottom:12px;display:flex;align-items:center;gap:10px"><div style="flex:1"><div style="display:flex;justify-content:space-between;margin-bottom:4px"><span style="font-size:13px;font-weight:500">${U.esc(g.title)}</span><span style="font-size:12px;color:var(--text-secondary)">${Math.round(pct*100)}%</span></div><div class="progress-bar"><div class="progress-fill" style="width:${pct*100}%"></div></div><div style="display:flex;justify-content:space-between;margin-top:4px;font-size:11px;color:var(--text-tertiary)"><span>¥${g.current_amount.toLocaleString()} / ¥${g.target_amount.toLocaleString()}</span><span>剩余 ${days} 天</span></div></div><button class="btn btn-primary btn-small" onclick="event.stopPropagation();App.showQuickUpdate(${g.id})">+</button></div>`;
          }).join('')}
        </div>
      </div>`;
  },

  // 今日快速更新目标
  async showQuickUpdate(gid) {
    const goals = await DB.getAll('goals');
    const g = goals.find(x => x.id === gid);
    if (!g) return;
    const ov = U.showModal(`
      <div class="modal-title">更新进度 · ${U.esc(g.title)}</div>
      <div style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">当前：¥${g.current_amount.toLocaleString()} / ¥${g.target_amount.toLocaleString()}</div>
      <div class="form-group"><label class="form-label">新增金额 ¥</label><input class="form-input" type="number" step="0.01" id="qu-amount" placeholder="0.00"></div>
      <div class="form-group"><label class="form-label">备注（可选）</label><input class="form-input" id="qu-note" placeholder="例如：6月存款"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="qu-save">更新</button></div>
    `);
    document.getElementById('qu-save').onclick = async () => {
      const amt = parseFloat(document.getElementById('qu-amount').value);
      if (!amt || amt <= 0) return;
      const newAmount = g.current_amount + amt;
      let surplus = 0;
      let finalAmount = newAmount;
      if (g.target_amount > 0 && newAmount > g.target_amount) {
        surplus = newAmount - g.target_amount;
        finalAmount = g.target_amount;
      }
      const isCompleted = finalAmount >= g.target_amount && g.target_amount > 0;
      await DB.put('goals', {...g, current_amount: finalAmount, is_completed: isCompleted});
      await DB.add('goal_updates', { goal_id: gid, amount: amt, note: document.getElementById('qu-note').value, created_at: new Date().toISOString() });
      ov.remove();
      let msg = '+¥' + amt.toFixed(2) + ' 已更新';
      if (surplus > 0) {
        await App._handleSurplus(surplus);
        msg += ' · 超额 ¥' + surplus.toFixed(2) + ' 已自动转入盈余';
      }
      U.toast(msg);
      await this.navTo('today');
    };
  },

  // ═══════════ 日程 — 纪念日集成 ═══════════
  renderCalendar() {
    const cm = new Date(new Date().getFullYear(), new Date().getMonth() + this.monthOffset, 1);
    return `
      <div class="page-title">日程</div>
      <div class="calendar-layout">
        <div class="cal-left">
          <div class="card">
            <div class="cal-header">
              <button class="cal-nav-btn" onclick="App.changeMonth(-1)">‹</button>
              <span class="cal-month-title">${U.fmtYearMonth(cm)}</span>
              <button class="cal-nav-btn" onclick="App.changeMonth(1)">›</button>
            </div>
            <div class="cal-grid" id="cal-grid"></div>
            <div style="display:flex;gap:8px;justify-content:flex-end">
              <button class="btn btn-secondary btn-small" onclick="App.showAnniversaryModal()">+ 纪念日</button>
              <button class="btn btn-primary btn-small" onclick="App.showCalModal()">+ 日程</button>
            </div>
          </div>
        </div>
        <div class="cal-right">
          <div class="card" id="cal-event-card">
            <div class="card-header" id="cal-label">📆 ${U.fmtFull(this.selDate)} · ${Lunar.getYearName(this.selDate.getFullYear())}</div>
            <div id="cal-event-list"></div>
          </div>
          <div class="card" id="cal-ann-card">
            <div class="card-header">💝 本月纪念日</div>
            <div id="cal-ann-list"></div>
          </div>
        </div>
      </div>
      <!-- 选中日期支出明细 -->
      <div class="card" id="cal-exp-card" style="margin-top:16px">
        <div class="card-header" id="cal-exp-label">💰 当日支出</div>
        <div id="cal-exp-list"></div>
      </div>
      <!-- 本月支出统计 -->
      <div class="card" id="cal-month-exp-card">
        <div class="card-header">📊 ${U.fmtYearMonth(cm)} 支出统计</div>
        <div id="cal-month-exp-stats"></div>
      </div>`;
  },

  renderCalGrid() {
    const cm = new Date(new Date().getFullYear(), new Date().getMonth() + this.monthOffset, 1);
    const fd = new Date(cm.getFullYear(), cm.getMonth(), 1);
    const ld = new Date(cm.getFullYear(), cm.getMonth()+1, 0);
    const sd = (fd.getDay()+6)%7;
    const grid = document.getElementById('cal-grid');
    if (!grid) return;
    let h = '';
    ['一','二','三','四','五','六','日'].forEach(d => h += `<div class="cal-day-header">${d}</div>`);
    for (let i=0;i<sd;i++) h += '<div class="cal-day"></div>';
    const todayStr = U.todayStr();
    const selStr = U.dateStr(this.selDate);
    for (let d=1;d<=ld.getDate();d++) {
      const dt = new Date(cm.getFullYear(), cm.getMonth(), d);
      const ds = U.dateStr(dt);
      const sel = ds === selStr;
      const today = ds === todayStr;
      let cls = 'cal-day';
      if (sel) cls += ' selected';
      if (today && !sel) cls += ' today';
      const lunar = Lunar.formatLunar(dt);
      const isFest = Lunar.getFestival(Lunar.solarToLunar(dt).month, Lunar.solarToLunar(dt).day) !== '';
      h += `<div class="${cls}" data-date="${ds}" onclick="App.clickDay('${ds}')"><div class="cal-day-pill"><span class="cal-num">${d}</span><span class="cal-lunar${isFest?' festival':''}">${lunar}</span></div></div>`;
    }
    grid.innerHTML = h;
    this.markCalDots();
  },

  async markCalDots() {
    const cm = new Date(new Date().getFullYear(), new Date().getMonth() + this.monthOffset, 1);
    const fd = new Date(cm.getFullYear(), cm.getMonth(), 1);
    const ld = new Date(cm.getFullYear(), cm.getMonth()+1, 0);
    const fdStr = U.dateStr(fd), ldStr = U.dateStr(ld);
    const [allEvs, anns, exps] = await Promise.all([
      DB.getAll('calendar_events'),
      DB.getAll('anniversaries'),
      DB.getRange('expenses', 'date', fdStr, ldStr)
    ]);

    document.querySelectorAll('.cal-day[data-date]').forEach(el => {
      const dd = el.dataset.date;
      // 移除旧标记
      el.querySelectorAll('.cal-dot').forEach(d => d.remove());

      if (!dd) return;
      const dt = new Date(dd);

      // 日程事件标记（含重复事件）
      if (allEvs.some(e => this._eventOccursOn(e, dd))) {
        const dot = document.createElement('div'); dot.className = 'cal-dot'; el.appendChild(dot);
      }

      // 纪念日标记
      const hasAnn = anns.some(a => {
        if (a.calendar_type === 'solar') {
          return a.month === (dt.getMonth()+1) && a.day === dt.getDate();
        } else {
          try {
            const sd = Lunar.lunarToSolar(dt.getFullYear(), a.month, a.day, false);
            return U.isSameDay(sd, dt);
          } catch { return false; }
        }
      });
      if (hasAnn) {
        const dot = document.createElement('div'); dot.className = 'cal-dot anniversary'; el.appendChild(dot);
      }

      // 支出标记
      if (exps.some(e => e.date === dd)) {
        const dot = document.createElement('div'); dot.className = 'cal-dot expense'; el.appendChild(dot);
      }
    });
  },

  async clickDay(ds) {
    this.selDate = new Date(ds);
    const lbl = document.getElementById('cal-label');
    if (lbl) lbl.innerHTML = '📆 ' + U.fmtFull(this.selDate) + ' · ' + Lunar.getYearName(this.selDate.getFullYear());
    this.renderCalGrid();
    await this.loadCalEvents();
    await this.loadDayExpenses();
  },

  changeMonth(d) { this.monthOffset += d; this.navTo('calendar'); },

  async loadCalEvents() {
    const ds = U.dateStr(this.selDate);
    const [allEvs, anns] = await Promise.all([
      DB.getAll('calendar_events'),
      DB.getAll('anniversaries')
    ]);
    // 过滤当天事件（含重复事件）
    const evs = allEvs.filter(ev => this._eventOccursOn(ev, ds));
    const list = document.getElementById('cal-event-list');
    if (!list) return;

    let items = '';

    // 当天纪念日
    const todayAnns = [];
    anns.forEach(a => {
      let matchDate;
      if (a.calendar_type === 'solar') {
        matchDate = new Date(this.selDate.getFullYear(), a.month-1, a.day);
      } else {
        try { matchDate = Lunar.lunarToSolar(this.selDate.getFullYear(), a.month, a.day, false); } catch { return; }
      }
      if (U.isSameDay(matchDate, this.selDate)) todayAnns.push(a);
    });

    todayAnns.forEach(a => {
      const icon = a.type === 'birthday' ? '🎂' : '💝';
      const typeLabel = a.type === 'birthday' ? '生日' : '纪念日';
      const calLabel = a.calendar_type === 'lunar' ? '农历' : '阳历';
      items += `<div class="event-item"><div class="event-indicator" style="background:var(--accent)"></div><div class="event-info"><div class="event-title">${icon} ${U.esc(a.title)}</div><div class="event-time">📅 全天 · ${typeLabel} · 每年${calLabel}${a.month}月${a.day}日</div></div><button class="btn btn-secondary btn-small" style="margin-left:8px" onclick="App.showAnniversaryModal(${a.id})">编辑</button><button class="btn btn-danger btn-small" onclick="App.delAnniversary(${a.id})">删除</button></div>`;
    });

    // 日程事件
    evs.forEach(e => {
      items += `<div class="event-item"><div class="event-indicator"></div><div class="event-info"><div class="event-title">${U.esc(e.title)}</div><div class="event-time">${U.fmtTime(e.start_time)} - ${U.fmtTime(e.end_time)}</div></div><span class="event-cat">${U.esc(e.category)}</span><button class="btn btn-secondary btn-small" style="margin-left:8px" onclick="App.showCalModal(${e.id})">编辑</button><button class="btn btn-danger btn-small" onclick="App.delCalEvent(${e.id})">删除</button></div>`;
    });

    if (!items) {
      list.innerHTML = '<div class="empty-state"><p>当天暂无日程</p><button class="btn btn-primary btn-small" style="margin-top:8px" onclick="App.showCalModal()">+ 添加日程</button></div>';
    } else {
      list.innerHTML = items;
    }
  },

  // 本月纪念日列表
  async loadAnniversaries() {
    const list = document.getElementById('cal-ann-list');
    if (!list) return;
    const anns = await DB.getAll('anniversaries');
    const cm = new Date(new Date().getFullYear(), new Date().getMonth() + this.monthOffset, 1);
    const curMonth = cm.getMonth() + 1;
    const curYear = cm.getFullYear();

    const monthAnns = [];
    anns.forEach(a => {
      if (a.calendar_type === 'solar') {
        if (a.month === curMonth) {
          const d = new Date(curYear, a.month-1, a.day);
          monthAnns.push({...a, _date: d, _label: U.fmtShort(d)});
        }
      } else {
        try {
          const sd = Lunar.lunarToSolar(curYear, a.month, a.day, false);
          if (sd.getMonth()+1 === curMonth) {
            monthAnns.push({...a, _date: sd, _label: U.fmtShort(sd) + '（农历' + a.month + '月' + a.day + '日）'});
          }
        } catch {}
      }
    });
    monthAnns.sort((a,b) => a._date - b._date);

    if (monthAnns.length === 0) {
      list.innerHTML = '<div class="empty-state"><p>本月暂无纪念日</p></div>';
    } else {
      list.innerHTML = monthAnns.map(a => {
        const icon = a.type === 'birthday' ? '🎂' : '💝';
        const dotCls = a.type === 'birthday' ? 'birthday' : 'memorial';
        return `<div class="anniversary-item"><span class="anniversary-dot ${dotCls}"></span><span style="flex:1">${icon} ${U.esc(a.title)}</span><span style="font-size:11px;color:var(--text-secondary)">${a._label}</span></div>`;
      }).join('');
    }
  },

  // 选中日期的支出明细（含记录时间）
  async loadDayExpenses() {
    const list = document.getElementById('cal-exp-list');
    const label = document.getElementById('cal-exp-label');
    if (!list || !label) return;
    const ds = U.dateStr(this.selDate);
    const exps = await DB.getExpenses({ startDate: ds, endDate: ds });
    // 按记录时间排序
    exps.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
    const total = exps.reduce((s, e) => s + e.amount, 0);
    label.innerHTML = `💰 ${U.fmtFull(this.selDate)} · 支出 ¥${total.toFixed(2)}`;

    if (exps.length === 0) {
      list.innerHTML = '<div class="empty-state"><p>当天暂无支出记录</p></div>';
      return;
    }
    list.innerHTML = exps.map(e => {
      const timeStr = e.created_at ? U.fmtTime(e.created_at) : '--:--';
      return `<div class="cal-exp-item">
        <span class="cal-exp-time">${timeStr}</span>
        <span class="cal-exp-icon" style="background:${U.getColor(e.category)}">${U.getIcon(e.category)}</span>
        <span class="cal-exp-cat">${U.esc(e.category)}</span>
        <span class="cal-exp-note">${U.esc(e.note || '')}${e.is_split ? ' 🔗' : ''}</span>
        <span class="cal-exp-amt">¥${e.amount.toFixed(2)}</span>
        <button class="btn btn-secondary btn-small" onclick="App.showExpModal(${e.id})" title="编辑">✏️</button>
        <button class="btn btn-danger btn-small" onclick="App.delExp(${e.id});setTimeout(()=>App.loadDayExpenses(),300)" title="删除">🗑</button>
      </div>`;
    }).join('');
  },

  // 本月支出统计（分类汇总）
  async loadMonthExpenseStats() {
    const container = document.getElementById('cal-month-exp-stats');
    if (!container) return;
    const cm = new Date(new Date().getFullYear(), new Date().getMonth() + this.monthOffset, 1);
    const startDate = U.dateStr(new Date(cm.getFullYear(), cm.getMonth(), 1));
    const endDate = U.dateStr(new Date(cm.getFullYear(), cm.getMonth() + 1, 0));
    const exps = await DB.getExpenses({ startDate, endDate });
    const total = exps.reduce((s, e) => s + e.amount, 0);

    // 分类统计
    const catMap = {};
    exps.forEach(e => { catMap[e.category] = (catMap[e.category] || 0) + e.amount; });
    const catSorted = Object.entries(catMap).sort((a, b) => b[1] - a[1]);

    if (catSorted.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>本月暂无支出</p></div>';
      return;
    }

    const maxVal = catSorted[0][1];
    container.innerHTML = `
      <div style="font-size:22px;font-weight:700;margin-bottom:12px">¥${total.toFixed(2)} <span style="font-size:12px;color:var(--text-secondary);font-weight:400">共 ${exps.length} 笔</span></div>
      ${catSorted.map(([cat, val]) => {
        const pct = total > 0 ? Math.round(val / total * 100) : 0;
        return `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:13px;cursor:pointer;padding:2px 4px;border-radius:4px" onclick="App.setCat('${U.escJS(cat)}')" onmouseover="this.style.background='var(--bg-secondary)'" onmouseout="this.style.background=''">
          <span style="width:60px;flex-shrink:0">${U.getIcon(cat)} ${U.esc(cat)}</span>
          <div style="flex:1;height:6px;background:var(--bg-secondary);border-radius:3px;overflow:hidden"><div style="height:100%;width:${pct}%;background:${U.getColor(cat)};border-radius:3px;transition:width .3s"></div></div>
          <span style="width:70px;text-align:right;flex-shrink:0;font-weight:600">¥${val.toFixed(0)}</span>
          <span style="width:36px;text-align:right;flex-shrink:0;color:var(--text-tertiary);font-size:11px">${pct}%</span>
        </div>`;
      }).join('')}
    `;
  },

  // 纪念日弹窗
  showAnniversaryModal(eid) {
    const isEdit = !!eid;
    const ov = U.showModal(`
      <div class="modal-title">${isEdit?'编辑纪念日':'新建纪念日'}</div>
      <div class="form-group"><label class="form-label">名称</label><input class="form-input" id="an-title" placeholder="例如：妈妈生日"></div>
      <div class="form-group"><label class="form-label">类型</label>
        <div class="split-toggle" id="an-type-toggle">
          <button class="active" data-type="birthday" onclick="document.querySelectorAll('#an-type-toggle button').forEach(b=>b.classList.toggle('active',b.dataset.type==='birthday'))">🎂 生日</button>
          <button data-type="memorial" onclick="document.querySelectorAll('#an-type-toggle button').forEach(b=>b.classList.toggle('active',b.dataset.type==='memorial'))">💝 纪念日</button>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">日历类型</label>
        <div class="calendar-type-toggle" id="an-cal-toggle">
          <button class="active" data-type="solar" onclick="App.switchAnnCalType('solar')">☀ 阳历</button>
          <button data-type="lunar" onclick="App.switchAnnCalType('lunar')">🌙 阴历</button>
        </div>
      </div>
      <div class="form-group" id="an-solar-date">
        <label class="form-label">日期</label><input class="form-input" type="date" id="an-date">
      </div>
      <div class="form-group" id="an-lunar-date" style="display:none">
        <label class="form-label">阴历日期</label>
        <div class="lunar-selects">
          <select class="form-input" id="an-lunar-m" style="width:auto">${Lunar.MONTH_NAMES.slice(1).map((m,i)=>`<option value="${i+1}">${m}</option>`).join('')}</select>
          <select class="form-input" id="an-lunar-d" style="width:auto">${Lunar.DAY_NAMES.slice(1,31).map((n,i)=>`<option value="${i+1}">${n}</option>`).join('')}</select>
        </div>
      </div>
      <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="an-note" placeholder="可选"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="an-save">保存</button></div>
    `);

    this._annCalType = 'solar';
    const now = new Date();
    document.getElementById('an-date').value = U.dateStr(now);

    document.getElementById('an-save').onclick = async () => {
      const title = document.getElementById('an-title').value.trim();
      if (!title) return;
      const typeBtn = document.querySelector('#an-type-toggle button.active');
      const atype = typeBtn ? typeBtn.dataset.type : 'birthday';
      let month, day;
      if (this._annCalType === 'solar') {
        const d = document.getElementById('an-date').value;
        const dt = new Date(d); month = dt.getMonth()+1; day = dt.getDate();
      } else {
        month = parseInt(document.getElementById('an-lunar-m').value);
        day = parseInt(document.getElementById('an-lunar-d').value);
      }
      const data = { title, type: atype, calendar_type: this._annCalType, month, day, note: document.getElementById('an-note').value, created_at: new Date().toISOString() };
      if (isEdit) { data.id = eid; await DB.put('anniversaries', data); }
      else await DB.add('anniversaries', data);
      ov.remove(); U.toast(isEdit?'已更新':'已创建');
      this.renderCalGrid(); await this.loadCalEvents(); await this.loadAnniversaries();
    };
  },

  switchAnnCalType(type) {
    this._annCalType = type;
    document.querySelectorAll('#an-cal-toggle button').forEach(b => b.classList.toggle('active', b.dataset.type === type));
    document.getElementById('an-solar-date').style.display = type === 'solar' ? '' : 'none';
    document.getElementById('an-lunar-date').style.display = type === 'lunar' ? '' : 'none';
  },

  async delAnniversary(id) { if(!confirm('确定删除此纪念日？')) return; await DB.del('anniversaries', id); U.toast('已删除'); this.renderCalGrid(); await this.loadCalEvents(); await this.loadAnniversaries(); },

  // 日程弹窗（支持阳历/阴历切换 + 编辑预填充）
  async showCalModal(eid) {
    const isEdit = !!eid;
    // 编辑模式：加载现有数据
    let evData = null;
    if (isEdit) {
      const allEvs = await DB.getAll('calendar_events');
      evData = allEvs.find(x => x.id === eid);
    }

    const ov = U.showModal(`
      <div class="modal-title">${isEdit?'编辑事件':'新建事件'}</div>
      <div class="form-group"><label class="form-label">标题</label><input class="form-input" id="ce-title" value="${U.esc(evData?.title||'')}"></div>
      <div class="form-group"><label class="form-label">分类</label><select class="form-input" id="ce-cat">${['个人','工作','会议','生日','纪念日','截止日期','其他'].map(c=>`<option${evData&&evData.category===c?' selected':''}>${c}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label">日期类型</label>
        <div class="calendar-type-toggle" id="ce-type-toggle">
          <button class="active" data-type="solar" onclick="App.switchCalType('solar')">☀ 阳历</button>
          <button data-type="lunar" onclick="App.switchCalType('lunar')">🌙 阴历</button>
        </div>
      </div>
      <div class="form-group" id="ce-solar-date"><label class="form-label">日期</label><input class="form-input" type="date" id="ce-date"></div>
      <div class="form-group" id="ce-lunar-date" style="display:none"><label class="form-label">阴历日期</label>
        <div class="lunar-selects">
          <select class="form-input" id="ce-lunar-y" style="width:auto">${(()=>{let o='';const cy=new Date().getFullYear();for(let y=cy-2;y<=cy+2;y++)o+=`<option value="${y}"${y===cy?' selected':''}>${y}年</option>`;return o;})()}</select>
          <select class="form-input" id="ce-lunar-m" style="width:auto">${Lunar.MONTH_NAMES.slice(1).map((m,i)=>`<option value="${i+1}">${m}</option>`).join('')}</select>
          <select class="form-input" id="ce-lunar-d" style="width:auto"></select>
        </div>
      </div>
      <div class="form-group"><label class="form-label">开始时间</label><input class="form-input" id="ce-start-time" type="time" value="${evData?evData.start_time.slice(11,16):'09:00'}"></div>
      <div class="form-group"><label class="form-label">结束时间</label><input class="form-input" id="ce-end-time" type="time" value="${evData?evData.end_time.slice(11,16):'10:00'}"></div>
      <div class="form-group"><label class="form-label">重复</label>
        <div class="calendar-type-toggle" id="ce-recur-toggle">
          <button class="active" data-type="" onclick="App._selRecur('')">不重复</button>
          <button data-type="weekly" onclick="App._selRecur('weekly')">每周</button>
          <button data-type="monthly" onclick="App._selRecur('monthly')">每月</button>
          <button data-type="yearly" onclick="App._selRecur('yearly')">每年</button>
        </div>
      </div>
      <input type="hidden" id="ce-recur-val" value="${evData?.recurring||''}">
      <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="ce-note" value="${U.esc(evData?.note||'')}"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="ce-save">保存</button></div>
    `);
    this._calType = 'solar';
    this._selRecur = (type) => {
      document.getElementById('ce-recur-val').value = type;
      document.querySelectorAll('#ce-recur-toggle button').forEach(b => b.classList.toggle('active', b.dataset.type === type));
    };
    // 预选中重复按钮
    if (evData?.recurring) {
      document.querySelectorAll('#ce-recur-toggle button').forEach(b => b.classList.toggle('active', b.dataset.type === evData.recurring));
    }
    const now = new Date();

    // 预填充日期
    if (evData) {
      document.getElementById('ce-date').value = evData.start_time.slice(0, 10);
    } else {
      document.getElementById('ce-date').value = U.dateStr(now);
    }

    this._updateLunarDaySelect();
    document.getElementById('ce-lunar-m').onchange = () => this._updateLunarDaySelect();
    document.getElementById('ce-save').onclick = async () => {
      const title = document.getElementById('ce-title').value.trim(); if (!title) return;
      let dateStr;
      if (this._calType === 'solar') { dateStr = document.getElementById('ce-date').value; }
      else {
        const ly=parseInt(document.getElementById('ce-lunar-y').value),lm=parseInt(document.getElementById('ce-lunar-m').value),ld=parseInt(document.getElementById('ce-lunar-d').value);
        const sd=Lunar.lunarToSolar(ly,lm,ld,false); if(!sd||isNaN(sd.getTime())){U.toast('阴历日期转换失败');return;}
        dateStr=U.dateStr(sd);
      }
      const data={title,category:document.getElementById('ce-cat').value,start_time:dateStr+'T'+(document.getElementById('ce-start-time').value||'09:00'),end_time:dateStr+'T'+(document.getElementById('ce-end-time').value||'10:00'),note:document.getElementById('ce-note').value,recurring:document.getElementById('ce-recur-val').value||null,reminder_minutes:30,created_at:evData?evData.created_at:new Date().toISOString()};
      if(isEdit){data.id=eid;await DB.put('calendar_events',data);}else await DB.add('calendar_events',data);
      ov.remove();U.toast(isEdit?'已更新':'已创建');
      this.renderCalGrid();await this.loadCalEvents();
    };
  },

  switchCalType(type) {
    this._calType=type;
    document.querySelectorAll('#ce-type-toggle button').forEach(b=>b.classList.toggle('active',b.dataset.type===type));
    document.getElementById('ce-solar-date').style.display=type==='solar'?'':'none';
    document.getElementById('ce-lunar-date').style.display=type==='lunar'?'':'none';
    if(type==='lunar')this._updateLunarDaySelect();
  },

  _updateLunarDaySelect() {
    const sel=document.getElementById('ce-lunar-d');if(!sel)return;
    sel.innerHTML=Lunar.DAY_NAMES.slice(1,31).map((n,i)=>`<option value="${i+1}">${n}</option>`).join('');
  },

  async delCalEvent(id){if(!confirm('确定删除？'))return;await DB.del('calendar_events',id);U.toast('已删除');this.renderCalGrid();await this.loadCalEvents();},

  // 判断事件是否在指定日期发生（含重复事件）
  _eventOccursOn(ev, dateStr) {
    const evDate = ev.start_time.slice(0, 10);
    if (!ev.recurring) return evDate === dateStr;
    if (evDate > dateStr) return false;
    const evD = new Date(evDate + 'T00:00:00');
    const d = new Date(dateStr + 'T00:00:00');
    switch (ev.recurring) {
      case 'weekly': return d.getDay() === evD.getDay();
      case 'monthly': return d.getDate() === evD.getDate();
      case 'yearly': return d.getMonth() === evD.getMonth() && d.getDate() === evD.getDate();
      default: return false;
    }
  },

  // ═══════════ 记账 — 新版分账 UI ═══════════
  // 将支出按日期分组，日内按 created_at 排序
  _groupExpensesByDate(exps) {
    const groups = new Map();
    exps.forEach(e => {
      if (!groups.has(e.date)) groups.set(e.date, []);
      groups.get(e.date).push(e);
    });
    // 每组内按记录时间升序
    for (const arr of groups.values()) {
      arr.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
    }
    // 日期升序
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  },

  // 渲染单条支出
  _renderExpenseRow(e, showTime) {
    const timeStr = showTime && e.created_at ? `<span class="exp-item-time">${U.fmtTime(e.created_at)}</span>` : '';
    const checkbox=this.expBatchMode?`<input type="checkbox" class="exp-batch-check" ${this.expSelected.has(e.id)?'checked':''} onclick="event.stopPropagation();App.toggleExpSelect(${e.id})">`:'';
    const actions=this.expBatchMode?'':`${!e.is_split?`<button class="btn btn-secondary btn-small" style="color:var(--primary);border-color:var(--primary-light)" onclick="App.showExpModalWithSplit(${e.id})">分账</button>`:''}
      <button class="btn btn-secondary btn-small" onclick="App.showExpModal(${e.id})">编辑</button>
      <button class="btn btn-danger btn-small" onclick="App.delExp(${e.id})">删除</button>`;
    return `<div class="expense-item-row">
      ${checkbox}${timeStr}
      <div class="expense-icon" style="background:${U.getColor(e.category)}">${U.getIcon(e.category)}</div>
      <div class="expense-detail"><div class="cat">${U.esc(e.category)}${e.is_split?' 🔗':''}</div><div class="note">${U.esc(e.note||'')}${e.split_total?' · 总¥'+e.split_total.toFixed(2):''}</div></div>
      <div class="expense-amount">¥${e.amount.toFixed(2)}</div>
      ${actions}
    </div>`;
  },

  async renderExpenses() {
    const periods=Object.entries(this._periodLabels); // [['day','日'],['week','周'],...]
    const {start,end}=U.getPeriodRange(this.expPeriod);
    let exps=await DB.getExpenses({startDate:start,endDate:end,category:this.expCat});
    // 客户端搜索过滤
    if(this.expSearch){
      const q=this.expSearch.toLowerCase();
      exps=exps.filter(e=>e.category.toLowerCase().includes(q)||(e.note||'').toLowerCase().includes(q)||String(e.amount).includes(q));
    }
    const total=exps.reduce((s,e)=>s+e.amount,0);

    // 构建按日/月分组的支出明细 HTML
    let listHtml = '';
    if (exps.length === 0) {
      listHtml = '<div class="empty-state"><p>暂无记录</p></div>';
    } else if (this.expPeriod === 'year') {
      // 年视图：按12个月分组 → 月内按天分组
      const monthGroups = new Map();
      exps.forEach(e => {
        const m = e.date.substring(0, 7); // '2026-06'
        if (!monthGroups.has(m)) monthGroups.set(m, []);
        monthGroups.get(m).push(e);
      });
      const sortedMonths = [...monthGroups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
      for (const [monthKey, monthExps] of sortedMonths) {
        const monthTotal = monthExps.reduce((s, e) => s + e.amount, 0);
        const [y, m] = monthKey.split('-');
        listHtml += `<div class="month-group-header">📅 ${parseInt(m)}月 · 合计 ¥${monthTotal.toFixed(2)} <span style="font-weight:400;font-size:12px;color:var(--text-secondary)">${monthExps.length}笔</span></div>`;
        const dayGroups = this._groupExpensesByDate(monthExps);
        for (const [date, dayExps] of dayGroups) {
          const dayTotal = dayExps.reduce((s, e) => s + e.amount, 0);
          const dt = new Date(date + 'T00:00:00');
          listHtml += `<div class="day-group-header">📅 ${U.fmtShort(dt)} ${U.weekdayCN(dt)} · ¥${dayTotal.toFixed(2)}</div>`;
          listHtml += dayExps.map(e => this._renderExpenseRow(e, true)).join('');
        }
      }
    } else if (this.expPeriod === 'day') {
      // 日视图：不分组，仅按时间排列
      const sorted = [...exps].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
      listHtml = sorted.map(e => this._renderExpenseRow(e, true)).join('');
    } else {
      // 周/月/季视图：按天分组
      const dayGroups = this._groupExpensesByDate(exps);
      for (const [date, dayExps] of dayGroups) {
        const dayTotal = dayExps.reduce((s, e) => s + e.amount, 0);
        const dt = new Date(date + 'T00:00:00');
        listHtml += `<div class="day-group-header">📅 ${U.fmtShort(dt)} ${U.weekdayCN(dt)} · ¥${dayTotal.toFixed(2)}</div>`;
        listHtml += dayExps.map(e => this._renderExpenseRow(e, true)).join('');
      }
    }

    return `
      <div class="page-title">记账</div>
      <div class="period-bar">${periods.map(([key,label])=>`<button class="period-btn${key===this.expPeriod?' active':''}" onclick="App.setPeriod('${key}')">${label}</button>`).join('')}</div>
      <div class="summary-bar"><div><div class="summary-label">本${this._periodLabels[this.expPeriod]}支出</div><div class="summary-amount">¥${total.toFixed(2)}</div></div><button class="btn btn-primary" onclick="App.showExpModal()">+ 记一笔</button></div>
      <div class="charts-row">
        <div class="card"><div class="card-header">支出分类占比</div><canvas id="pie-chart" style="width:100%"></canvas></div>
        <div class="card"><div class="card-header">支出趋势</div><div id="trend-toggles" class="trend-toggles"></div><canvas id="trend-chart" style="width:100%"></canvas></div>
      </div>
      <div class="chip-row"><span class="chip${!this.expCat?' active':''}" onclick="App.setCat(null)">全部</span>${U.categories.map(c=>`<span class="chip${c===this.expCat?' active':''}" onclick="App.setCat('${c}')"><span class="chip-dot" style="background:${U.getColor(c)}"></span>${c}</span>`).join('')}</div>
      <div class="card"><div class="card-header" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
        <span>支出明细 (${exps.length} 条)</span>
        <div style="display:flex;gap:8px;align-items:center">
          <input class="form-input" id="exp-search" type="search" placeholder="搜索金额/备注/分类..." value="${U.esc(this.expSearch)}" oninput="App.setSearch(this.value)" style="width:180px;font-size:12px;padding:4px 10px">
          <button class="btn btn-small ${this.expBatchMode?'btn-primary':'btn-secondary'}" onclick="App.toggleBatchMode()">${this.expBatchMode?'退出批量':'批量操作'}</button>
        </div>
      </div>
        ${this.expBatchMode?`<div class="batch-bar"><span>已选 ${this.expSelected.size} 条</span><button class="btn btn-primary btn-small" onclick="App.batchChangeCat()">改分类</button><button class="btn btn-danger btn-small" onclick="App.batchDelete()">删除所选</button><button class="btn btn-secondary btn-small" onclick="App.toggleBatchMode()">取消</button></div>`:''}
        ${listHtml}
      </div>
      <div id="aa-card-container"></div>`;
  },

  renderCharts() {
    const self=this;
    (async()=>{
      const {start,end}=U.getPeriodRange(self.expPeriod);
      const exps=await DB.getExpenses({startDate:start,endDate:end,category:self.expCat});
      const catMap={};exps.forEach(e=>{catMap[e.category]=(catMap[e.category]||0)+e.amount;});
      const catSorted=Object.entries(catMap).sort((a,b)=>b[1]-a[1]);
      Charts.drawPie('pie-chart',catSorted.map(([c,v])=>({label:c,value:v,color:U.getColor(c)})));
      self.renderTrendChart(exps);
    })();
  },

  // ── 趋势图：子区间数据 + 分类切换 ──
  _buildIntervals(period, startStr, endStr) {
    const intervals = [];
    const s = new Date(startStr + 'T00:00:00');
    const e = new Date(endStr + 'T23:59:59');
    let cur = new Date(s);
    switch (period) {
      case 'day':
        // 单日无子区间，整体一块
        intervals.push({ label: '今日', start: startStr, end: endStr });
        break;
      case 'week':
        for (let i = 0; i < 7; i++) {
          const d = new Date(s); d.setDate(s.getDate() + i);
          intervals.push({ label: (d.getMonth() + 1) + '/' + d.getDate(), start: U.dateStr(d), end: U.dateStr(d) });
        }
        break;
      case 'month':
        while (cur <= e) {
          const we = new Date(cur); we.setDate(we.getDate() + 6);
          const weEnd = we > e ? new Date(e) : we;
          intervals.push({ label: (cur.getMonth() + 1) + '/' + cur.getDate(), start: U.dateStr(cur), end: U.dateStr(weEnd) });
          cur.setDate(cur.getDate() + 7);
        }
        break;
      case 'quarter':
        for (let m = 0; m < 3; m++) {
          const ms = new Date(s.getFullYear(), s.getMonth() + m, 1);
          const me = new Date(s.getFullYear(), s.getMonth() + m + 1, 0);
          intervals.push({ label: (ms.getMonth() + 1) + '月', start: U.dateStr(ms), end: U.dateStr(me) });
        }
        break;
      case 'year':
        for (let m = 0; m < 12; m++) {
          const ms = new Date(s.getFullYear(), m, 1);
          const me = new Date(s.getFullYear(), m + 1, 0);
          intervals.push({ label: (m + 1) + '月', start: U.dateStr(ms), end: U.dateStr(me) });
        }
        break;
      default: break;
    }
    return intervals;
  },

  renderTrendChart(exps) {
    if (!exps) return;
    const { start, end } = U.getPeriodRange(this.expPeriod);
    const intervals = this._buildIntervals(this.expPeriod, start, end);
    const trendData = intervals.map(iv => {
      const vals = {};
      exps.forEach(e => {
        if (e.date >= iv.start && e.date <= iv.end) {
          vals[e.category] = (vals[e.category] || 0) + e.amount;
        }
      });
      return { label: iv.label, values: vals };
    });

    // Determine all categories present
    const allCats = {};
    trendData.forEach(d => { Object.keys(d.values).forEach(c => { allCats[c] = true; }); });

    // Init or retain visibility state
    if (Object.keys(this._trendVisible).length === 0 || this.expPeriod !== this._lastTrendPeriod) {
      this._trendVisible = { ...allCats };
      this._lastTrendPeriod = this.expPeriod;
    }
    // Ensure new cats are visible
    Object.keys(allCats).forEach(c => { if (!(c in this._trendVisible)) this._trendVisible[c] = true; });

    // Render toggle buttons
    const togglesEl = document.getElementById('trend-toggles');
    if (togglesEl) {
      togglesEl.innerHTML = Object.keys(allCats).sort().map(c => {
        const active = this._trendVisible[c];
        return `<button class="trend-toggle${active ? ' active' : ''}" style="--c:${U.getColor(c)}" onclick="App.toggleTrendCat('${c}')">${U.getIcon(c)} ${c}</button>`;
      }).join('');
    }

    Charts.drawTrendLines('trend-chart', trendData, this._trendVisible);
  },

  toggleTrendCat(cat) {
    this._trendVisible[cat] = !this._trendVisible[cat];
    const { start, end } = U.getPeriodRange(this.expPeriod);
    // Re-fetch and re-render
    (async () => {
      const exps = await DB.getExpenses({ startDate: start, endDate: end, category: this.expCat });
      this.renderTrendChart(exps);
    })();
  },

  // AA 应收（Zaaach 本人不出现）— 支持部分还款
  async renderAACard() {
    const container=document.getElementById('aa-card-container');if(!container)return;
    const splits=await DB.getAll('splits');
    if(!splits||splits.length===0){container.innerHTML='';return;}
    const balances={}; // { name: { owed, repaid } }
    splits.forEach(s=>{
      if(!s.people||s.people.length===0)return;
      let totalShares=s.people.length; // fallback：按人头平分
      if(s.shares&&Object.keys(s.shares).length>0){
        totalShares=1;Object.values(s.shares).forEach(v=>totalShares+=v);
      }
      const perShare=s.total_amount/totalShares;
      const others=s.people.filter(n=>n!=='Zaaach');
      const repaid=s.repaid||{};
      // 兼容旧数据：settled 数组视为已全额还清
      const settled=s.settled||[];
      others.forEach(name=>{
        const shares=s.shares&&s.shares[name]?s.shares[name]:1;
        const owed=perShare*shares;
        const paid=settled.includes(name)?owed:(repaid[name]||0);
        if(owed-paid>0.001){
          if(!balances[name])balances[name]={owed:0,repaid:0};
          balances[name].owed+=owed;
          balances[name].repaid+=paid;
        }
      });
    });
    const entries=Object.entries(balances).filter(([,v])=>v.owed-v.repaid>0.001);
    if(entries.length===0){container.innerHTML='<div class="card aa-card"><div class="card-header">💳 AA 应收应付</div><div class="empty-state"><p>全部已结清 ✓</p></div></div>';return;}
    let h='<div class="card aa-card"><div class="card-header">💳 AA 应收应付</div>';
    entries.forEach(([name,v])=>{
      const remaining=v.owed-v.repaid;
      h+=`<div class="aa-item">
        <div style="display:flex;flex-direction:column;gap:2px;flex:1;min-width:0">
          <span class="aa-debtor">${U.esc(name)} 欠你 <span class="aa-amount owes-you">¥${remaining.toFixed(2)}</span></span>
        </div>
        <button class="btn btn-small btn-secondary" onclick="App.showRepaymentHistory('${U.escJS(name)}')">记录</button>
        <button class="btn btn-small btn-primary" onclick="App.showRepayModal('${U.escJS(name)}')">还款</button>
      </div>`;
    });
    h+='</div>';container.innerHTML=h;
  },

  // 还款弹窗 — 输入具体还款金额
  async showRepayModal(name){
    // 计算该人当前总欠款（与 renderAACard 保持完全一致）
    const splits=await DB.getAll('splits');
    let totalOwed=0,totalRepaid=0;
    splits.forEach(s=>{
      if(!s.people||!s.people.includes(name))return;
      let totalShares=s.people.length; // fallback：按人头平分
      if(s.shares&&Object.keys(s.shares).length>0){
        totalShares=1;Object.values(s.shares).forEach(v=>totalShares+=v);
      }
      const perShare=s.total_amount/totalShares;
      const shares=s.shares&&s.shares[name]?s.shares[name]:1;
      const owed=perShare*shares;
      // 兼容旧数据：settled 数组视为已全额还清
      const settled=s.settled||[];
      const paid=settled.includes(name)?owed:((s.repaid&&s.repaid[name])||0);
      totalOwed+=owed;
      totalRepaid+=paid;
    });
    const remaining=totalOwed-totalRepaid;
    if(remaining<=0.001){U.toast(name+' 已全部还清');await this.renderAACard();return;}

    // 根据剩余金额动态生成快捷按钮
    const quickBtns=[];
    if(remaining<=10){
      quickBtns.push(remaining);
    }else{
      const candidates=[];
      [0.25,0.5,0.75,1].forEach(f=>{
        const v=+(remaining*f).toFixed(2);
        if(v>0&&v<=remaining&&!candidates.includes(v))candidates.push(v);
      });
      // 去重并确保包含全部
      const uniq=[...new Set(candidates)].sort((a,b)=>a-b);
      quickBtns.push(...uniq);
    }

    const ov=U.showModal(`
      <div class="modal-title">💳 ${U.esc(name)} 还款</div>
      <div style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
        当前欠款 <strong style="color:#E07B6C">¥${remaining.toFixed(2)}</strong>
      </div>
      <div class="form-group"><label class="form-label">还款金额 ¥</label><input class="form-input" type="number" step="0.01" id="rp-amount" placeholder="0.00" value="${remaining.toFixed(2)}" autofocus></div>
      <div class="quick-amounts" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
        ${quickBtns.map(a=>`<button class="btn btn-secondary btn-small" onclick="document.getElementById('rp-amount').value=${a};document.getElementById('rp-amount').focus()">${a===remaining?'全部 ':''}¥${a.toFixed(2)}</button>`).join('')}
      </div>
      <div class="form-group"><label class="form-label">备注（可选）</label><input class="form-input" id="rp-note" placeholder="例如：微信转账"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="rp-save">确认还款</button></div>
    `);

    document.getElementById('rp-save').onclick=async()=>{
      const amt=parseFloat(document.getElementById('rp-amount').value);
      if(!amt||amt<=0){U.toast('请输入有效金额');return;}
      if(amt>remaining+0.01){U.toast('还款金额不能超过剩余欠款 ¥'+remaining.toFixed(2));return;}
      await this.recordRepayment(name,amt,document.getElementById('rp-note').value||'');
      ov.remove();
      U.toast(name+' 已还款 ¥'+amt.toFixed(2));
      await this.renderAACard();
    };
  },

  // FIFO 分配还款到各笔分账（旧账先还）
  async recordRepayment(name,amount,note){
    const splits=await DB.getAll('splits');
    // 收集该人涉及的所有未还清分账，按日期升序
    const debts=[];
    splits.forEach(s=>{
      if(!s.people||!s.people.includes(name))return;
      let totalShares=s.people.length;
      if(s.shares&&Object.keys(s.shares).length>0){
        totalShares=1;Object.values(s.shares).forEach(v=>totalShares+=v);
      }
      const perShare=s.total_amount/totalShares;
      const shares=s.shares&&s.shares[name]?s.shares[name]:1;
      const owed=perShare*shares;
      // 兼容旧数据：settled 数组视为已全额还清，跳过
      const settled=s.settled||[];
      if(settled.includes(name))return;
      const paid=(s.repaid&&s.repaid[name])||0;
      const rem=owed-paid;
      if(rem>0.001)debts.push({split:s,remaining:rem});
    });
    debts.sort((a,b)=>a.split.date.localeCompare(b.split.date)||a.split.id-b.split.id);

    let left=amount;
    for(const d of debts){
      if(left<=0.001)break;
      const apply=Math.min(left,d.remaining);
      const s=d.split;
      const repaid={...s.repaid};
      repaid[name]=(repaid[name]||0)+apply;
      s.repaid=repaid;
      await DB.put('splits',s);
      // 记录每笔还款
      await DB.add('repayments',{
        debtor_name:name, amount:apply, note:note||'',
        split_id:s.id, created_at:new Date().toISOString()
      });
      left-=apply;
    }
  },

  // 查看某人还款历史
  async showRepaymentHistory(name){
    const all=await DB.getByIndex('repayments','debtor_name',name);
    all.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
    const items=all.length===0
      ?'<div class="empty-state"><p>暂无还款记录</p></div>'
      :all.map(r=>`<div class="repayment-item">
          <span class="repayment-dot"></span>
          <span class="repayment-date">${U.fmtDateTime(r.created_at)}</span>
          <span class="repayment-amount">¥${r.amount.toFixed(2)}</span>
          ${r.note?`<span class="repayment-note">${U.esc(r.note)}</span>`:''}
          <button class="btn btn-danger btn-small" onclick="App.undoRepayment(${r.id},'${U.escJS(name)}')">撤销</button>
        </div>`).join('');

    const ov=U.showModal(`
      <div class="modal-title">📋 ${U.esc(name)} · 还款记录</div>
      <div style="max-height:350px;overflow-y:auto">${items}</div>
      <div class="modal-actions"><button class="btn btn-primary" onclick="document.getElementById('modal-overlay').remove()">关闭</button></div>
    `);
  },

  // 撤销单笔还款
  async undoRepayment(rid,name){
    if(!confirm('确定撤销这笔还款吗？将从 '+name+' 的欠款中加回 ¥'+(await DB.getAll('repayments')).find(r=>r.id===rid)?.amount?.toFixed(2)||'?'))return;
    const allRp=await DB.getAll('repayments');
    const rp=allRp.find(r=>r.id===rid);
    if(!rp){U.toast('记录不存在');return;}
    // 从 split 中扣除
    const splits=await DB.getAll('splits');
    const s=splits.find(x=>x.id===rp.split_id);
    if(s&&s.repaid&&s.repaid[name]){
      s.repaid[name]=Math.max(0,(s.repaid[name]||0)-rp.amount);
      if(s.repaid[name]<=0.001)delete s.repaid[name];
      await DB.put('splits',s);
    }
    await DB.del('repayments',rid);
    U.toast('已撤销 ¥'+rp.amount.toFixed(2));
    // 关闭还款历史弹窗，刷新 AA 卡片
    const ov=document.getElementById('modal-overlay');if(ov)ov.remove();
    await this.renderAACard();
  },

  async setPeriod(p){this.expPeriod=p;await this.navTo('expenses');},
  async setCat(c){this.expCat=c;await this.navTo('expenses');},
  // 搜索
  async setSearch(q){this.expSearch=q;await this.navTo('expenses');},
  // 批量操作
  async toggleBatchMode(){
    this.expBatchMode=!this.expBatchMode;
    if(!this.expBatchMode)this.expSelected.clear();
    await this.navTo('expenses');
  },
  toggleExpSelect(id){
    if(this.expSelected.has(id))this.expSelected.delete(id);
    else this.expSelected.add(id);
    const bar=document.getElementById('batch-bar');
    if(bar)bar.querySelector('span').textContent='已选 '+this.expSelected.size+' 条';
  },
  async batchDelete(){
    if(this.expSelected.size===0)return;
    if(!confirm('确定删除 '+this.expSelected.size+' 条记录？此操作不可撤销。'))return;
    const exps=await DB.getAll('expenses');
    const splits=await DB.getAll('splits');
    for(const id of this.expSelected){
      await DB.del('expenses',id);
      for(const s of splits){if(s.expense_id===id)await DB.del('splits',s.id);}
    }
    U.toast('已删除 '+this.expSelected.size+' 条');
    this.expBatchMode=false;this.expSelected.clear();
    await this.navTo('expenses');
  },
  async batchChangeCat(){
    if(this.expSelected.size===0)return;
    const ov=U.showModal(`
      <div class="modal-title">批量修改分类</div>
      <div style="margin-bottom:12px">将 ${this.expSelected.size} 条记录的分类改为：</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${U.categories.map(c=>`<span style="padding:6px 12px;border-radius:14px;font-size:12px;cursor:pointer;border:1px solid var(--border)" data-cat="${c}" onclick="document.querySelectorAll('[data-cat]').forEach(s=>s.style.background='');this.style.background='${U.getColor(c)}';this.style.color='#fff';this.dataset.selected=c">${U.getIcon(c)} ${c}</span>`).join('')}</div>
      <input type="hidden" id="batch-cat-val">
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="batch-cat-save">确认</button></div>
    `);
    // 分类选择交互
    document.querySelectorAll('#modal-overlay [data-cat]').forEach(s=>{
      s.onclick=function(){
        document.querySelectorAll('#modal-overlay [data-cat]').forEach(x=>{x.style.background='';x.style.color='';x.style.borderColor='var(--border)';});
        this.style.background=U.getColor(this.dataset.cat);this.style.color='#fff';this.style.borderColor=U.getColor(this.dataset.cat);
        document.getElementById('batch-cat-val').value=this.dataset.cat;
      };
    });
    document.getElementById('batch-cat-save').onclick=async()=>{
      const cat=document.getElementById('batch-cat-val').value;
      if(!cat){U.toast('请选择一个分类');return;}
      const exps=await DB.getAll('expenses');
      for(const id of this.expSelected){
        const e=exps.find(x=>x.id===id);
        if(e){e.category=cat;await DB.put('expenses',e);}
      }
      ov.remove();U.toast('已更新 '+this.expSelected.size+' 条');
      this.expBatchMode=false;this.expSelected.clear();
      await this.navTo('expenses');
    };
  },
  // 快捷分账：打开已记录支出并自动开启分账模式
  async showExpModalWithSplit(id){
    await this.showExpModal(id);
    this.toggleSplit('on');
    this._updateSplitSummary();
  },

  async delExp(id){
    if(!confirm('确定删除？'))return;
    // 联动删除关联的分账记录（应收）
    const splits=await DB.getAll('splits');
    for(const s of splits){if(s.expense_id===id)await DB.del('splits',s.id);}
    // 兼容旧数据：按日期+金额+描述匹配
    const exps=await DB.getAll('expenses');
    const exp=exps.find(e=>e.id===id);
    if(exp&&exp.is_split&&exp.split_total){
      const desc=exp.note||exp.category;
      for(const s of splits){
        if(!s.expense_id&&s.date===exp.date&&Math.abs((s.total_amount||0)-exp.split_total)<0.001&&s.description===desc){
          await DB.del('splits',s.id);
        }
      }
    }
    await DB.del('expenses',id);U.toast('已删除');await this.navTo('expenses');
  },

  // 新版分账弹窗（支持编辑预填充）
  async showExpModal(eid) {
    const isEdit=!!eid;
    this._splitSelected={}; // {name: shares} 分账人→份数

    // 编辑模式：加载现有数据
    let evData=null;
    if(isEdit){const all=await DB.getAll('expenses');evData=all.find(x=>x.id===eid);}

    const defCat=evData?evData.category:'餐饮';
    const defAmt=evData?(evData.split_total||evData.amount):'';
    const defDate=evData?evData.date:U.todayStr();
    const defNote=evData?evData.note||'':'';

    const ov=U.showModal(`
      <div class="modal-title">${isEdit?'编辑支出':'记一笔'}</div>
      <div class="form-group"><label class="form-label">金额 ¥</label><input class="form-input" type="number" step="0.01" id="ex-amount" value="${defAmt}" placeholder="0.00"></div>
      <div class="form-group"><label class="form-label">分类</label><div style="display:flex;gap:6px;flex-wrap:wrap" id="ex-cats">${U.categories.map(c=>`<span style="padding:6px 12px;border-radius:14px;font-size:12px;cursor:pointer;border:1px solid var(--border)" data-cat="${c}" onclick="App.pickCat('${c}')">${U.getIcon(c)} ${c}</span>`).join('')}</div><input type="hidden" id="ex-cat-val" value="${defCat}"></div>
      <div class="form-group"><label class="form-label">日期</label><input class="form-input" type="date" id="ex-date" value="${defDate}"></div>
      <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="ex-note" value="${U.esc(defNote)}" placeholder="可选"></div>

      <!-- 分账开关 -->
      <div class="form-group"><label class="form-label">分账模式</label>
        <div class="split-toggle" id="ex-split-toggle">
          <button class="active" data-split="off" onclick="App.toggleSplit('off')">单人</button>
          <button data-split="on" onclick="App.toggleSplit('on')">分账</button>
        </div>
      </div>
      <div id="ex-split-section" style="display:none" class="split-section">
        <div class="split-search"><span class="split-search-icon">🔍</span><input id="ex-split-search" placeholder="搜索或输入新分账人" oninput="App.filterSplitPeople()"></div>
        <div class="split-people-list" id="ex-people-list"></div>
        <div class="split-tags" id="ex-split-tags"></div>
        <div class="split-summary" id="ex-split-summary"></div>
      </div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="ex-save">保存</button></div>
    `);

    this._splitMode=false;
    this.pickCat(defCat);

    // 渲染分账人列表
    this._renderSplitPeopleList();

    document.getElementById('ex-amount').addEventListener('input',()=>this._updateSplitSummary());

    document.getElementById('ex-save').onclick=async()=>{
      const totalAmt=parseFloat(document.getElementById('ex-amount').value);
      if(!totalAmt||totalAmt<=0)return;

      let myAmount=totalAmt;
      let splitTotal=null;
      let splitPeople=null;

      if(this._splitMode&&Object.keys(this._splitSelected).length>0){
        let totalShares=1;Object.values(this._splitSelected).forEach(v=>totalShares+=v);
        const perShare=totalAmt/totalShares;
        myAmount=perShare; // Zaaach 始终 1 份
        splitTotal=totalAmt;
        splitPeople=['Zaaach',...Object.keys(this._splitSelected)];
      }

      const data={
        amount:myAmount,
        category:document.getElementById('ex-cat-val').value,
        date:document.getElementById('ex-date').value,
        note:document.getElementById('ex-note').value,
        is_split:this._splitMode&&Object.keys(this._splitSelected).length>0,
        split_total:splitTotal,
        created_at:evData?evData.created_at:new Date().toISOString()
      };
      let expId = eid;
      if(isEdit){data.id=eid;await DB.put('expenses',data);}else{expId=await DB.add('expenses',data);}

      // 写入/替换 splits（关联 expense_id 以便删除时联动清理）
      if(this._splitMode&&Object.keys(this._splitSelected).length>0){
        // 编辑时先删除旧分账记录，避免重复
        if(isEdit){
          const allSplits=await DB.getAll('splits');
          for(const s of allSplits){if(s.expense_id===expId)await DB.del('splits',s.id);}
        }
        const allPeople=['Zaaach',...Object.keys(this._splitSelected)];
        await DB.add('splits',{
          expense_id: expId,
          description:document.getElementById('ex-note').value||document.getElementById('ex-cat-val').value,
          total_amount:totalAmt,
          people:allPeople,
          shares:this._splitSelected,
          paid_by:'Zaaach',
          date:document.getElementById('ex-date').value,
          settled:[],
          created_at:new Date().toISOString()
        });
      } else if(isEdit) {
        // 编辑后不再分账：清理旧分账记录
        const allSplits=await DB.getAll('splits');
        for(const s of allSplits){if(s.expense_id===expId)await DB.del('splits',s.id);}
      }

      ov.remove();U.toast(isEdit?'已更新':'已记录');
      await this.navTo('expenses');
    };
  },

  toggleSplit(mode){
    this._splitMode=mode==='on';
    document.querySelectorAll('#ex-split-toggle button').forEach(b=>b.classList.toggle('active',b.dataset.split===mode));
    document.getElementById('ex-split-section').style.display=mode==='on'?'':'none';
    if(mode==='on'){this._renderSplitPeopleList();this._updateSplitSummary();}
  },

  _renderSplitPeopleList(filter){
    const list=document.getElementById('ex-people-list');if(!list)return;
    const allPeople=SplitPeople.getAll();
    let people=allPeople;
    if(filter){const f=filter.toLowerCase();people=allPeople.filter(p=>p.toLowerCase().includes(f));if(!allPeople.some(p=>p===filter.trim()&&p!=='Zaaach'))people.unshift(filter.trim());}

    let h='';
    // Zaaach 置顶
    h+=`<div class="split-person pinned selected" onclick="event.stopPropagation()"><span class="sp-check">✓</span><span class="sp-name">Zaaach</span><span class="sp-badge">本人</span></div>`;
    people.filter(p=>p!=='Zaaach').forEach(p=>{
      const sel=this._splitSelected[p]!==undefined;
      h+=`<div class="split-person${sel?' selected':''}" onclick="App.toggleSplitPerson('${U.escJS(p)}')"><span class="sp-check">${sel?'✓':''}</span><span class="sp-name">${U.esc(p)}</span><span class="sp-delete" style="margin-left:auto;cursor:pointer;color:var(--text-tertiary);font-size:14px;padding:2px 6px" onclick="event.stopPropagation();App.deleteSplitPerson('${U.escJS(p)}')">🗑</span></div>`;
    });
    list.innerHTML=h;
  },

  filterSplitPeople(){
    const val=document.getElementById('ex-split-search').value;
    this._renderSplitPeopleList(val);
  },

  toggleSplitPerson(name){
    if(this._splitSelected[name]!==undefined){
      delete this._splitSelected[name];
    }else{
      this._splitSelected[name]=1;
      SplitPeople.add(name);
    }
    // 清空搜索框
    const searchEl=document.getElementById('ex-split-search');
    if(searchEl)searchEl.value='';
    this._renderSplitPeopleList('');
    this._renderSplitTags();
    this._updateSplitSummary();
  },

  deleteSplitPerson(name){
    if(!confirm('从分账人列表中删除 '+name+'？'))return;
    delete this._splitSelected[name];
    const all=SplitPeople.getAll().filter(p=>p!==name);
    SplitPeople.save(all);
    this._renderSplitPeopleList('');
    this._renderSplitTags();
    this._updateSplitSummary();
  },

  _renderSplitTags(){
    const el=document.getElementById('ex-split-tags');if(!el)return;
    const amt=parseFloat(document.getElementById('ex-amount').value)||0;
    let totalShares=1; // Zaaach always 1
    Object.values(this._splitSelected).forEach(v=>totalShares+=v);
    const perShare=totalShares>0?amt/totalShares:0;
    let h='';
    // Zaaach tag
    h+=`<span class="split-tag self"><span class="st-name">Zaaach</span><span class="st-amount">¥${perShare.toFixed(2)}</span></span>`;
    // Others with share controls
    Object.entries(this._splitSelected).forEach(([name,shares])=>{
      h+=`<span class="split-tag"><span class="st-name">${U.esc(name)}</span><button class="st-share-btn" onclick="App.changeShare('${U.escJS(name)}',-1)" style="border:none;background:var(--bg-secondary);border-radius:10px;width:18px;height:18px;cursor:pointer;font-size:12px;line-height:1">−</button><span style="font-size:11px;font-weight:600;min-width:12px;text-align:center">${shares}</span><button class="st-share-btn" onclick="App.changeShare('${U.escJS(name)}',1)" style="border:none;background:var(--bg-secondary);border-radius:10px;width:18px;height:18px;cursor:pointer;font-size:12px;line-height:1">+</button><span class="st-amount">¥${(perShare*shares).toFixed(2)}</span><span class="st-remove" onclick="App.toggleSplitPerson('${U.escJS(name)}')">×</span></span>`;
    });
    el.innerHTML=h;
  },

  changeShare(name,delta){
    if(this._splitSelected[name]!==undefined){
      this._splitSelected[name]=Math.max(1,this._splitSelected[name]+delta);
    }
    this._renderSplitTags();
    this._updateSplitSummary();
  },

  _updateSplitSummary(){
    const el=document.getElementById('ex-split-summary');if(!el)return;
    if(!this._splitMode){el.innerHTML='';return;}
    const amt=parseFloat(document.getElementById('ex-amount').value)||0;
    let totalShares=1;Object.values(this._splitSelected).forEach(v=>totalShares+=v);
    const peopleCount=1+Object.keys(this._splitSelected).length;
    const perShare=totalShares>0?amt/totalShares:0;
    el.innerHTML=`共 ${peopleCount} 人（${totalShares} 份），每份 <strong>¥${perShare.toFixed(2)}</strong> · 本人实际支出 <strong>¥${perShare.toFixed(2)}</strong>`;
  },

  pickCat(c){
    document.getElementById('ex-cat-val').value=c;
    document.querySelectorAll('#ex-cats span').forEach(s=>{
      const match=s.dataset.cat===c;
      s.style.background=match?U.getColor(c):'transparent';
      s.style.color=match?'#fff':'var(--text)';
      s.style.borderColor=match?U.getColor(c):'var(--border)';
    });
  },

  // ═══════════ 规划 — 目标更新 + 历史 ═══════════
  async renderPlans() {
    const [goals, evs]=await Promise.all([DB.getAll('goals'),DB.getAll('plan_events')]);
    const active=goals.filter(g=>!g.is_completed),done=goals.filter(g=>g.is_completed);
    const up=evs.filter(e=>new Date(e.scheduled_date)>=new Date()),past=evs.filter(e=>new Date(e.scheduled_date)<new Date());

    let h=`<div class="page-title">规划</div>
      <div class="bookmark-bar">
        <button class="bookmark-btn" onclick="document.getElementById('goals-section').scrollIntoView({behavior:'smooth'})"><span class="bm-icon">🎯</span> 目标追踪</button>
        <button class="bookmark-btn" onclick="document.getElementById('events-section').scrollIntoView({behavior:'smooth'})"><span class="bm-icon">📅</span> 长期规划</button>
      </div>

      <div id="goals-section" style="margin-bottom:24px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <span style="font-weight:600;font-size:15px">🎯 目标追踪 · 进行中 (${active.length})</span>
          <button class="btn btn-primary btn-small" onclick="App.showGoalModal()">+ 新建目标</button>
        </div>`;

    if(active.length===0)h+='<div class="card"><div class="empty-state"><p>还没有目标，设定一个吧！</p></div></div>';
    else h+=active.map(g=>{
      const pct=g.target_amount>0?Math.min(g.current_amount/g.target_amount,1):0;
      const days=U.daysLeft(g.deadline);
      const r=20,circ=2*Math.PI*r,dash=pct*circ;
      return `<div class="goal-row">
        <svg class="progress-ring draggable" viewBox="0 0 48 48" data-goal-id="${g.id}" data-pct="${pct}" data-target="${g.target_amount}" data-current="${g.current_amount}"
             onmousedown="App.startRingDrag(event,${g.id})" ontouchstart="App.startRingDrag(event,${g.id})">
          <circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--bg-secondary)" stroke-width="4"/>
          <circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--primary)" stroke-width="4" stroke-dasharray="${dash} ${circ}" stroke-linecap="round" transform="rotate(-90 24 24)"/>
          <text x="24" y="28" text-anchor="middle" font-size="10" font-weight="700" fill="var(--text)">${Math.round(pct*100)}%</text>
        </svg>
        <div class="goal-info"><div class="title">${U.esc(g.title)}</div><div class="amount">¥${g.current_amount.toLocaleString()} / ¥${g.target_amount.toLocaleString()}</div></div>
        <div class="goal-stats"><div class="pct">${Math.round(pct*100)}%</div><div class="days" style="color:${days<=7?'#E07B6C':'var(--text-tertiary)'}">剩余${days}天</div></div>
        <div class="goal-actions">
          <button class="btn btn-primary btn-small" onclick="App.showGoalUpdateModal(${g.id})">更新</button>
          <button class="btn btn-secondary btn-small" onclick="App.showGoalHistory(${g.id})">历史</button>
          <button class="btn btn-secondary btn-small" onclick="App.showGoalModal(${g.id})">编辑</button>
          <button class="btn btn-danger btn-small" onclick="App.delGoal(${g.id})">删除</button>
        </div>
      </div>`;
    }).join('');

    if(done.length>0){
      h+=`<div style="font-weight:600;margin:16px 0 8px">已完成 (${done.length})</div>`;
      h+=done.map(g=>`<div class="goal-row" style="opacity:.6"><span style="font-size:14px;font-weight:500;flex:1">✅ ${U.esc(g.title)}</span><span style="font-size:12px;color:var(--text-tertiary)">¥${g.current_amount.toLocaleString()} / ¥${g.target_amount.toLocaleString()}</span><button class="btn btn-secondary btn-small" onclick="App.showGoalHistory(${g.id})">历史</button><button class="btn btn-danger btn-small" onclick="App.delGoal(${g.id})">删除</button></div>`).join('');
    }
    // 盈余显示
    const surplus=parseFloat(localStorage.getItem('zp_surplus')||'0');
    if(surplus>0.001){
      h+=`<div class="card" style="margin-top:12px;border:1px solid var(--primary-light)"><div class="card-header">💰 盈余资金</div><div style="font-size:20px;font-weight:700;color:var(--primary)">¥${surplus.toFixed(2)}</div><div style="font-size:11px;color:var(--text-tertiary);margin-top:4px">创建新目标时自动转入</div></div>`;
    }
    h+='</div>';

    h+=`<div id="events-section">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <span style="font-weight:600;font-size:15px">📅 长期规划</span>
        <button class="btn btn-primary btn-small" onclick="App.showPlanEvModal()">+ 新建事件</button>
      </div>`;
    if(up.length===0)h+='<div class="card"><div class="empty-state"><p>还没有长期规划</p></div></div>';
    else h+=up.map(e=>{const d=new Date(e.scheduled_date);return`<div class="timeline-item"><div class="timeline-date-box"><div class="day">${d.getDate()}</div><div class="month">${d.getMonth()+1}月</div></div><div class="timeline-info"><div class="title">${U.esc(e.title)}</div><div class="desc">${U.fmtFull(d)} ${U.esc(e.note||'')}</div></div>${e.estimated_cost?`<div class="timeline-cost">¥${e.estimated_cost.toLocaleString()}</div>`:''}<button class="upgrade-btn" onclick="App.showPlanUpgradeModal(${e.id})" title="升级为目标">⬆</button><button class="btn btn-secondary btn-small" onclick="App.showPlanEvModal(${e.id})">编辑</button><button class="btn btn-danger btn-small" onclick="App.delPlanEv(${e.id})">删除</button></div>`;}).join('');

    if(past.length>0){
      h+=`<div style="font-weight:600;margin:16px 0 8px;color:var(--text-secondary)">已过期</div>`;
      h+=past.map(e=>`<div class="timeline-item" style="opacity:.5"><div class="timeline-date-box"><div class="day">${new Date(e.scheduled_date).getDate()}</div><div class="month">${new Date(e.scheduled_date).getMonth()+1}月</div></div><div class="timeline-info"><div class="title">${U.esc(e.title)}</div></div><button class="btn btn-danger btn-small" onclick="App.delPlanEv(${e.id})">删除</button></div>`).join('');
    }
    h+='</div>';
    return h;
  },

  // 目标更新弹窗（数字输入）
  async showGoalUpdateModal(gid){
    const goals=await DB.getAll('goals');const g=goals.find(x=>x.id===gid);if(!g)return;
    const pct=g.target_amount>0?Math.round(g.current_amount/g.target_amount*100):0;
    const ov=U.showModal(`
      <div class="modal-title">更新进度 · ${U.esc(g.title)}</div>
      <div style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">当前：¥${g.current_amount.toLocaleString()} / ¥${g.target_amount.toLocaleString()} (${pct}%)</div>
      <div class="form-group"><label class="form-label">新增金额 ¥</label><input class="form-input" type="number" step="0.01" id="gu-amount" placeholder="0.00" autofocus></div>
      <div class="form-group"><label class="form-label">备注（可选）</label><input class="form-input" id="gu-note" placeholder="例如：6月存款"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="gu-save">更新</button></div>
    `);
    document.getElementById('gu-save').onclick=async()=>{
      const amt=parseFloat(document.getElementById('gu-amount').value);
      if(!amt||amt<=0)return;
      const newAmount=g.current_amount+amt;
      let surplus=0;
      let finalAmount=newAmount;
      if(g.target_amount>0&&newAmount>g.target_amount){surplus=newAmount-g.target_amount;finalAmount=g.target_amount;}
      const isCompleted=finalAmount>=g.target_amount&&g.target_amount>0;
      await DB.put('goals',{...g,current_amount:finalAmount,is_completed:isCompleted});
      await DB.add('goal_updates',{goal_id:gid,amount:amt,note:document.getElementById('gu-note').value,created_at:new Date().toISOString()});
      ov.remove();
      let msg='+¥'+amt.toFixed(2)+' 已更新';
      if(surplus>0){await App._handleSurplus(surplus);msg+=' · 超额 ¥'+surplus.toFixed(2)+' 转入盈余';}
      U.toast(msg);
      await this.navTo('plans');
    };
  },

  // 目标历史弹窗
  async showGoalHistory(gid){
    const goals=await DB.getAll('goals');const g=goals.find(x=>x.id===gid);if(!g)return;
    const updates=await DB.getByIndex('goal_updates','goal_id',gid);
    updates.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));

    let items='';
    if(updates.length===0)items='<div class="empty-state"><p>暂无更新记录</p></div>';
    else{
      // 计算每次更新后的累计值
      let cumulative=g.current_amount;
      items=updates.map((u,i)=>{
        const dateStr=U.fmtDateTime(u.created_at);
        const row=`<div class="history-item"><span class="history-dot"></span><span class="history-date">${dateStr}</span><span class="history-amount" style="color:var(--primary)">+¥${u.amount.toFixed(2)}</span><span class="history-to">→ ¥${cumulative.toFixed(2)}</span>${u.note?`<span class="history-note">${U.esc(u.note)}</span>`:''}</div>`;
        cumulative-=u.amount;
        return row;
      }).join('');
      // 初始值
      const initial=cumulative;
      items+=`<div class="history-item" style="opacity:.5"><span class="history-dot" style="background:var(--text-tertiary)"></span><span class="history-date">初始</span><span class="history-amount">¥${initial.toFixed(2)}</span></div>`;
    }

    U.showModal(`
      <div class="modal-title">📋 ${U.esc(g.title)} · 更新历史</div>
      <div style="font-size:12px;color:var(--text-secondary);margin-bottom:12px">目标：¥${g.target_amount.toLocaleString()} · 当前：¥${g.current_amount.toLocaleString()}</div>
      <div style="max-height:300px;overflow-y:auto">${items}</div>
      <div class="modal-actions"><button class="btn btn-primary" onclick="document.getElementById('modal-overlay').remove()">关闭</button></div>
    `);
  },

  // 进度环拖拽
  startRingDrag(e,gid){
    e.preventDefault();const self=this;
    const svg=e.currentTarget;const rect=svg.getBoundingClientRect();
    const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2,r=rect.width/2;

    function getAngle(clientX,clientY){
      const dx=clientX-cx,dy=-(clientY-cy);
      let angle=Math.atan2(dx,dy)*180/Math.PI;
      if(angle<0)angle+=360;
      return angle;
    }

    async function onMove(ev){
      const clientX=ev.touches?ev.touches[0].clientX:ev.clientX;
      const clientY=ev.touches?ev.touches[0].clientY:ev.clientY;
      const angle=getAngle(clientX,clientY);
      const pct=Math.max(0,Math.min(1,angle/360));
      const goals=await DB.getAll('goals');const g=goals.find(x=>x.id===gid);if(!g)return;
      const newAmount=Math.round(pct*g.target_amount*100)/100;
      svg.querySelector('text').textContent=Math.round(pct*100)+'%';
    }

    async function onUp(ev){
      document.removeEventListener('mousemove',onMove);document.removeEventListener('mouseup',onUp);
      document.removeEventListener('touchmove',onMove);document.removeEventListener('touchend',onUp);
      const clientX=ev.changedTouches?ev.changedTouches[0].clientX:ev.clientX;
      const clientY=ev.changedTouches?ev.changedTouches[0].clientY:ev.clientY;
      const angle=getAngle(clientX,clientY);
      const pct=Math.round(Math.max(0,Math.min(1,angle/360))*100);
      const goals=await DB.getAll('goals');const g=goals.find(x=>x.id===gid);if(!g)return;
      const newAmount=Math.round(pct/100*g.target_amount*100)/100;
      const diff=newAmount-g.current_amount;
      if(Math.abs(diff)<0.01)return;
      const ov=U.showModal(`
        <div class="modal-title">更新进度</div>
        <div style="text-align:center;font-size:28px;font-weight:700;margin:8px 0">${pct}%</div>
        <div style="text-align:center;font-size:14px;color:var(--text-secondary)">¥${g.current_amount.toLocaleString()} → ¥${newAmount.toLocaleString()} <span style="color:var(--primary)">(+¥${diff.toFixed(2)})</span></div>
        <div class="form-group" style="margin-top:12px"><label class="form-label">备注</label><input class="form-input" id="rd-note" placeholder="可选"></div>
        <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="rd-save">确认更新</button></div>
      `);
      document.getElementById('rd-save').onclick=async()=>{
        let surplus=0;let finalAmount=newAmount;
        if(g.target_amount>0&&newAmount>g.target_amount){surplus=newAmount-g.target_amount;finalAmount=g.target_amount;}
        const isCompleted=finalAmount>=g.target_amount&&g.target_amount>0;
        await DB.put('goals',{...g,current_amount:finalAmount,is_completed:isCompleted});
        await DB.add('goal_updates',{goal_id:gid,amount:diff,note:document.getElementById('rd-note').value,created_at:new Date().toISOString()});
        ov.remove();
        let msg='已更新至 ¥'+finalAmount.toFixed(2);
        if(surplus>0){await App._handleSurplus(surplus);msg+=' · 超额 ¥'+surplus.toFixed(2)+' 转入盈余';}
        U.toast(msg);
        await self.navTo('plans');
      };
    }

    document.addEventListener('mousemove',onMove);document.addEventListener('mouseup',onUp);
    document.addEventListener('touchmove',onMove);document.addEventListener('touchend',onUp);
  },

  // 盈余处理
  async _handleSurplus(amount){
    const goals=await DB.getAll('goals');
    const nextActive=goals.find(g=>!g.is_completed);
    if(nextActive){
      const newAmount=nextActive.current_amount+amount;
      const isCompleted=newAmount>=nextActive.target_amount&&nextActive.target_amount>0;
      let finalAmount=newAmount,nextSurplus=0;
      if(isCompleted&&newAmount>nextActive.target_amount){nextSurplus=newAmount-nextActive.target_amount;finalAmount=nextActive.target_amount;}
      await DB.put('goals',{...nextActive,current_amount:finalAmount,is_completed:isCompleted});
      await DB.add('goal_updates',{goal_id:nextActive.id,amount:amount,note:'盈余转入',created_at:new Date().toISOString()});
      if(nextSurplus>0)await this._handleSurplus(nextSurplus);
    }else{
      const current=parseFloat(localStorage.getItem('zp_surplus')||'0');
      localStorage.setItem('zp_surplus',(current+amount).toString());
    }
  },

  async delGoal(id){if(!confirm('确定删除？'))return;await DB.del('goals',id);U.toast('已删除');await this.navTo('plans');},
  async delPlanEv(id){if(!confirm('确定删除？'))return;await DB.del('plan_events',id);U.toast('已删除');await this.navTo('plans');},

  async showGoalModal(eid){
    const isEdit=!!eid;
    let gData=null;
    if(isEdit){const all=await DB.getAll('goals');gData=all.find(x=>x.id===eid);}
    const ov=U.showModal(`
      <div class="modal-title">${isEdit?'编辑目标':'新建目标'}</div>
      <div class="form-group"><label class="form-label">目标名称</label><input class="form-input" id="gl-title" placeholder="例如：旅行基金" value="${U.esc(gData?.title||'')}"></div>
      <div class="form-group"><label class="form-label">目标金额 ¥</label><input class="form-input" type="number" id="gl-target" placeholder="0" value="${gData?.target_amount||''}"></div>
      ${isEdit?`<div class="form-group"><label class="form-label">当前进度 ¥</label><input class="form-input" type="number" id="gl-current" placeholder="0" value="${gData?.current_amount||0}"></div>`:''}
      <div class="form-group"><label class="form-label">截止日期</label><input class="form-input" type="date" id="gl-deadline" value="${gData?.deadline||''}"></div>
      <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="gl-note" placeholder="可选" value="${U.esc(gData?.note||'')}"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="gl-save">保存</button></div>
    `);
    if(!gData){const dd=new Date();dd.setMonth(dd.getMonth()+3);document.getElementById('gl-deadline').value=U.dateStr(dd);}
    document.getElementById('gl-save').onclick=async()=>{
      const title=document.getElementById('gl-title').value.trim();if(!title)return;
      const target=parseFloat(document.getElementById('gl-target').value)||0;
      let cur=isEdit?parseFloat(document.getElementById('gl-current').value)||0:0;
      // 新建目标时吸收盈余
      let absorbedMsg='';
      if(!isEdit){
        const surplus=parseFloat(localStorage.getItem('zp_surplus')||'0');
        if(surplus>0){cur+=surplus;localStorage.setItem('zp_surplus','0');absorbedMsg=' · 盈余 ¥'+surplus.toFixed(2)+' 已自动转入';}
      }
      const data={title,target_amount:target,current_amount:cur,deadline:document.getElementById('gl-deadline').value,note:document.getElementById('gl-note').value,is_completed:cur>=target&&target>0,created_at:gData?gData.created_at:new Date().toISOString()};
      if(isEdit){data.id=eid;await DB.put('goals',data);}else{const newId=await DB.add('goals',data);if(cur>0)await DB.add('goal_updates',{goal_id:newId,amount:cur,note:'初始进度'+(absorbedMsg?', 含盈余转入':''),created_at:new Date().toISOString()});}
      ov.remove();U.toast(isEdit?'已更新':'已创建'+absorbedMsg);
      this.navTo('plans');
    };
  },

  // 升级长期规划 → 目标追踪
  async showPlanUpgradeModal(eid) {
    const evs = await DB.getAll('plan_events');
    const ev = evs.find(x => x.id === eid);
    if (!ev) return;
    const ov = U.showModal(`
      <div class="modal-title">⬆ 升级为目标</div>
      <div class="form-group"><label class="form-label">目标名称</label><input class="form-input" id="upg-title" value="${U.esc(ev.title)}"></div>
      <div class="form-group"><label class="form-label">目标金额 ¥</label><input class="form-input" type="number" step="0.01" id="upg-target" value="${ev.estimated_cost || ''}" placeholder="0.00"></div>
      <div class="form-group"><label class="form-label">截止日期</label><input class="form-input" type="date" id="upg-deadline" value="${ev.scheduled_date}"></div>
      <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="upg-note" value="${U.esc(ev.note || '')}"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="upg-save">升级为目标</button></div>
    `);
    document.getElementById('upg-save').onclick = async () => {
      const title = document.getElementById('upg-title').value.trim();
      if (!title) return;
      const target = parseFloat(document.getElementById('upg-target').value) || 0;
      // 检查盈余
      let cur = 0;
      let absorbedMsg = '';
      const surplus = parseFloat(localStorage.getItem('zp_surplus') || '0');
      if (surplus > 0) { cur += surplus; localStorage.setItem('zp_surplus', '0'); absorbedMsg = ' · 盈余 ¥' + surplus.toFixed(2) + ' 已自动转入'; }
      const data = {
        title, target_amount: target, current_amount: cur,
        deadline: document.getElementById('upg-deadline').value,
        note: document.getElementById('upg-note').value,
        is_completed: cur >= target && target > 0,
        created_at: new Date().toISOString()
      };
      const newId = await DB.add('goals', data);
      if (cur > 0) await DB.add('goal_updates', { goal_id: newId, amount: cur, note: '初始进度' + (surplus > 0 ? ', 含盈余转入' : ''), created_at: new Date().toISOString() });
      // 删除原长期规划
      await DB.del('plan_events', eid);
      ov.remove();
      U.toast('已升级为目标' + absorbedMsg);
      await this.navTo('plans');
    };
  },

  async showPlanEvModal(eid){
    const isEdit=!!eid;
    let evData=null;
    if(isEdit){const all=await DB.getAll('plan_events');evData=all.find(x=>x.id===eid);}
    const ov=U.showModal(`
      <div class="modal-title">${isEdit?'编辑长期规划':'新建长期规划'}</div>
      <div class="form-group"><label class="form-label">事件名称</label><input class="form-input" id="pe-title" placeholder="例如：旅行计划" value="${U.esc(evData?.title||'')}"></div>
      <div class="form-group"><label class="form-label">计划日期</label><input class="form-input" type="date" id="pe-date" value="${evData?.scheduled_date||''}"></div>
      <div class="form-group"><label class="form-label">预估费用 ¥（可选）</label><input class="form-input" type="number" id="pe-cost" placeholder="0" value="${evData?.estimated_cost||''}"></div>
      <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="pe-note" placeholder="可选" value="${U.esc(evData?.note||'')}"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="pe-save">保存</button></div>
    `);
    if(!evData){const dd=new Date();dd.setDate(dd.getDate()+14);document.getElementById('pe-date').value=U.dateStr(dd);}
    document.getElementById('pe-save').onclick=async()=>{
      const title=document.getElementById('pe-title').value.trim();if(!title)return;
      const data={title,scheduled_date:document.getElementById('pe-date').value,estimated_cost:parseFloat(document.getElementById('pe-cost').value)||null,note:document.getElementById('pe-note').value,is_notified:evData?evData.is_notified:false,created_at:evData?evData.created_at:new Date().toISOString()};
      if(isEdit){data.id=eid;await DB.put('plan_events',data);}else await DB.add('plan_events',data);
      ov.remove();U.toast(isEdit?'已更新':'已创建');
      this.navTo('plans');
    };
  },

  // ═══════════ 设置 ═══════════
  // ═══════════ 订阅管理 ═══════════
  // 预设订阅模板
  _subTemplates: [
    // 音乐
    {name:'QQ音乐',icon:'🐧',category:'音乐',cycle:'monthly',amount:15},
    {name:'网易云音乐',icon:'☁️',category:'音乐',cycle:'monthly',amount:15},
    {name:'Spotify',icon:'🟢',category:'音乐',cycle:'monthly',amount:10.99,currency:'USD'},
    {name:'Apple Music',icon:'🍎',category:'音乐',cycle:'monthly',amount:11},
    // 视频
    {name:'芒果TV',icon:'🥭',category:'视频',cycle:'monthly',amount:25},
    {name:'腾讯视频',icon:'🎬',category:'视频',cycle:'monthly',amount:30},
    {name:'爱奇艺',icon:'🥝',category:'视频',cycle:'monthly',amount:30},
    {name:'优酷',icon:'▶️',category:'视频',cycle:'monthly',amount:25},
    {name:'Netflix',icon:'🔴',category:'视频',cycle:'monthly',amount:15.49,currency:'USD'},
    {name:'Disney+',icon:'🏰',category:'视频',cycle:'monthly',amount:7.99,currency:'USD'},
    {name:'YouTube Premium',icon:'▶️',category:'视频',cycle:'monthly',amount:13.99,currency:'USD'},
    {name:'B站大会员',icon:'📺',category:'视频',cycle:'yearly',amount:168},
    // AI 订阅
    {name:'ChatGPT Plus',icon:'🧠',category:'AI',cycle:'monthly',amount:20,currency:'USD'},
    {name:'Claude Pro',icon:'✴️',category:'AI',cycle:'monthly',amount:20,currency:'USD'},
    {name:'GitHub Copilot',icon:'🐙',category:'AI',cycle:'monthly',amount:10,currency:'USD'},
    {name:'Midjourney',icon:'🎨',category:'AI',cycle:'monthly',amount:10,currency:'USD'},
    // 云服务
    {name:'Apple One',icon:'',category:'云服务',cycle:'monthly',amount:108},
    {name:'iCloud+',icon:'☁️',category:'云服务',cycle:'monthly',amount:6},
  ],

  _cycleLabels: { weekly:'周', monthly:'月', quarterly:'季', yearly:'年' },
  _cycleMult: { weekly: 4.33, monthly: 1, quarterly: 1/3, yearly: 1/12 },
  _subCategoryMap: { '音乐':'娱乐', '视频':'娱乐', 'AI':'教育', '云服务':'其他' },
  _mapSubCategory(cat) { return this._subCategoryMap[cat] || '其他'; },

  _nextPaymentDate(startDate, cycle, fromDate) {
    if (!fromDate) return startDate; // initial
    const [y, m, d] = fromDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d); // local-time safe
    switch(cycle) {
      case 'weekly': dt.setDate(dt.getDate() + 7); break;
      case 'monthly': dt.setMonth(dt.getMonth() + 1); break;
      case 'quarterly': dt.setMonth(dt.getMonth() + 3); break;
      case 'yearly': dt.setFullYear(dt.getFullYear() + 1); break;
    }
    const y2 = dt.getFullYear();
    const m2 = String(dt.getMonth() + 1).padStart(2, '0');
    const d2 = String(dt.getDate()).padStart(2, '0');
    return `${y2}-${m2}-${d2}`;
  },

  // 从起始日期按周期递推到 >= 今天的最近续费日
  _calcNextPaymentFrom(startDate, cycle) {
    const today = U.todayStr();
    let d = startDate;
    let safety = 0;
    while (d <= today && safety < 500) {
      d = this._nextPaymentDate(startDate, cycle, d);
      safety++;
    }
    return d;
  },

  // 回填从起始日到今天的全部历史账单
  async _backfillSubPayments(startDate, cycle, amount, name, category) {
    const today = U.todayStr();
    let d = startDate;
    let safety = 0;
    let count = 0;
    while (d <= today && safety < 500) {
      await DB.add('expenses', {
        amount, category: this._mapSubCategory(category), date: d,
        note: '自动: ' + name + ' (' + cycle + ')',
        is_split: false, split_total: null, created_at: new Date().toISOString()
      });
      count++;
      d = this._nextPaymentDate(startDate, cycle, d);
      safety++;
    }
    return count;
  },

  _calcMonthlyAvg(subs) {
    let total = 0;
    subs.forEach(s => {
      const mult = this._cycleMult[s.cycle] || 1;
      total += (s.amount||0) * mult;
    });
    return total;
  },

  async renderSubscriptions(){
    const [subs, wallets] = await Promise.all([
      DB.getAll('subscriptions'),
      DB.getAll('api_wallets')
    ]);
    const now = new Date();
    const todayStr = U.todayStr();
    const monthlyAvg = this._calcMonthlyAvg(subs);
    const dueThisWeek = subs.filter(s => s.next_payment && s.next_payment <= U.dateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate()+7)) && s.next_payment >= todayStr);
    const catIcons = { '音乐':'🎵', '视频':'📺', 'AI':'🤖', '云服务':'☁️', '其他':'📦' };

    return `
      <div class="page-title">订阅管理</div>

      <!-- 月度概览 -->
      <div class="card sub-overview">
        <div class="overview-row">
          <div class="overview-item"><div class="ov-num">¥${monthlyAvg.toFixed(0)}</div><div class="ov-label">月均订阅支出</div></div>
          <div class="overview-item"><div class="ov-num">${subs.length}</div><div class="ov-label">订阅总数</div></div>
          <div class="overview-item"><div class="ov-num">${dueThisWeek.length}</div><div class="ov-label">本周待付</div></div>
          <div class="overview-item"><div class="ov-num">¥${dueThisWeek.reduce((s,x)=>s+(x.amount||0),0).toFixed(0)}</div><div class="ov-label">待付金额</div></div>
        </div>
      </div>

      <!-- 订阅列表 -->
      <div class="card">
        <div class="card-header">💳 订阅列表 (${subs.length})</div>
        ${subs.length===0?'<div class="empty-state"><p>还没有订阅，从下方模板或手动添加</p></div>':subs.map(s=>{
          const isDue = s.next_payment && s.next_payment <= todayStr;
          const showDue = isDue && !s.auto_renew; // 仅手动订阅显示到期
          const catIcon = catIcons[s.category] || '📦';
          return`<div class="sub-item${showDue?' due':''}">
            <span class="sub-icon">${s.icon||catIcon}</span>
            <div class="sub-info">
              <div class="sub-name">${U.esc(s.name)} ${s.auto_renew?'🔄':''}</div>
              <div class="sub-detail">${s.category||''} · ¥${s.amount} / ${this._cycleLabels[s.cycle]||s.cycle} · 下次 ${s.next_payment||'未设'}${showDue?' ⚠️ 已到期':''}</div>
            </div>
            <div class="sub-actions">
              ${showDue ? `<button class="btn btn-primary btn-small" onclick="App.confirmSubPayment(${s.id})">确认付款</button>` : ''}
              <button class="btn btn-secondary btn-small" onclick="App.showSubModal(${s.id})">编辑</button>
              <button class="btn btn-danger btn-small" onclick="App.delSubscription(${s.id})">🗑</button>
            </div>
          </div>`;
        }).join('')}
        <div style="display:flex;gap:8px;margin-top:14px;padding-top:14px;border-top:1px solid var(--bg-secondary);flex-wrap:wrap">
          <button class="btn btn-primary btn-small" onclick="App.showSubModal()">+ 自定义订阅</button>
          <button class="btn btn-secondary btn-small" onclick="App.showSubTemplatePicker()">📋 从模板添加</button>
        </div>
      </div>

      <!-- API 钱包 -->
      <div class="card">
        <div class="card-header">💰 API 钱包余额</div>
        ${wallets.length===0?'<div class="empty-state"><p>还没有 API 钱包，添加一个吧</p></div>':wallets.map(w=>`
          <div class="sub-item">
            <span class="sub-icon">🔑</span>
            <div class="sub-info">
              <div class="sub-name">${U.esc(w.platform)}</div>
              <div class="sub-detail">余额: ${w.currency||'USD'} ${(w.balance||0).toFixed(2)} · 更新于 ${(w.updated_at||'').slice(0,10)}</div>
            </div>
            <div class="sub-actions">
              <button class="btn btn-secondary btn-small" onclick="App.showWalletModal(${w.id})">更新</button>
              <button class="btn btn-danger btn-small" onclick="App.delWallet(${w.id})">🗑</button>
            </div>
          </div>`).join('')}
        <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--bg-secondary)">
          <button class="btn btn-primary btn-small" onclick="App.showWalletModal()">+ 添加钱包</button>
        </div>
      </div>`;
  },

  // 确认手动订阅付款
  async confirmSubPayment(id){
    const subs=await DB.getAll('subscriptions');
    const s=subs.find(x=>x.id===id);
    if(!s)return;
    // 创建支出记录
    await DB.add('expenses',{
      amount:s.amount, category:this._mapSubCategory(s.category),
      date:s.next_payment||U.todayStr(), note:'订阅: '+s.name+' ('+s.cycle+')',
      is_split:false, split_total:null, created_at:new Date().toISOString()
    });
    // 更新 next_payment
    const next=this._nextPaymentDate(s.start_date, s.cycle, s.next_payment);
    await DB.put('subscriptions',{...s, next_payment:next});
    U.toast('已计入支出 · 下次付款日: '+next);
    await this.navTo('subscriptions');
  },

  // 订阅弹窗
  async showSubModal(id, templateData){
    const isEdit=!!id;
    let sData=templateData||null;
    if(!sData&&isEdit){const all=await DB.getAll('subscriptions');sData=all.find(x=>x.id===id);}
    const ov=U.showModal(`
      <div class="modal-title">${isEdit?'编辑订阅':'新建订阅'}</div>
      <div class="form-group"><label class="form-label">图标</label><input class="form-input" id="sub-icon" value="${U.esc(sData?.icon||'📦')}" placeholder="📦"></div>
      <div class="form-group"><label class="form-label">名称</label><input class="form-input" id="sub-name" value="${U.esc(sData?.name||'')}" placeholder="例如：QQ音乐"></div>
      <div class="form-group"><label class="form-label">分类</label><select class="form-input" id="sub-cat">${['音乐','视频','AI','云服务','其他'].map(c=>`<option${sData&&sData.category===c?' selected':''}>${c}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label">金额 ¥</label><input class="form-input" type="number" step="0.01" id="sub-amount" value="${sData?.amount||''}" placeholder="0.00"></div>
      <div class="form-group"><label class="form-label">周期</label><select class="form-input" id="sub-cycle">${Object.entries(this._cycleLabels).map(([k,v])=>`<option value="${k}"${(sData?sData.cycle:null)===k||(!sData&&k==='monthly')?' selected':''}>${v}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label">起始日期</label><input class="form-input" type="date" id="sub-start" value="${sData?.start_date||U.todayStr()}"></div>
      <div class="form-group"><label class="form-label">自动计入</label>
        <div class="split-toggle" id="sub-auto">
          <button class="${(!sData||sData.auto_renew!==0)?'active':''}" data-v="1" onclick="document.querySelectorAll('#sub-auto button').forEach(b=>b.classList.toggle('active',b.dataset.v==='1'))">🔄 自动</button>
          <button class="${(sData&&sData.auto_renew===0)?'active':''}" data-v="0" onclick="document.querySelectorAll('#sub-auto button').forEach(b=>b.classList.toggle('active',b.dataset.v==='0'))">👆 手动</button>
        </div>
      </div>
      <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="sub-note" value="${U.esc(sData?.note||'')}"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="sub-save">保存</button></div>
    `);
    document.getElementById('sub-save').onclick=async()=>{
      const name=document.getElementById('sub-name').value.trim();if(!name)return;
      const amount=parseFloat(document.getElementById('sub-amount').value)||0;
      const cycle=document.getElementById('sub-cycle').value;
      const startDate=document.getElementById('sub-start').value;
      const autoBtn=document.querySelector('#sub-auto button.active');
      const autoRenew=autoBtn?parseInt(autoBtn.dataset.v):1;
      const cat=document.getElementById('sub-cat').value;
      // 自动订阅：智能计算下一次续费日 + 回填历史账单
      let nextPay=startDate;
      let backfilled=0;
      if(autoRenew){
        nextPay=this._calcNextPaymentFrom(startDate,cycle);
        if(!isEdit){
          backfilled=await this._backfillSubPayments(startDate,cycle,amount,name,cat);
        }else if(sData&&(sData.start_date!==startDate||sData.cycle!==cycle)){
          // 编辑改了起始日或周期：重算 next_payment 并补缺失账单
          backfilled=await this._backfillSubPayments(startDate,cycle,amount,name,cat);
        }
      }else{
        // 手动订阅：沿用原逻辑
        nextPay=this._nextPaymentDate(startDate,cycle,sData&&sData.start_date===startDate?sData.next_payment:null)||startDate;
      }
      const data={
        name,icon:document.getElementById('sub-icon').value,category:cat,
        amount,cycle,start_date:startDate,next_payment:nextPay,
        auto_renew:autoRenew,note:document.getElementById('sub-note').value,
        created_at:sData?sData.created_at:new Date().toISOString()
      };
      if(isEdit){data.id=id;await DB.put('subscriptions',data);}else await DB.add('subscriptions',data);
      ov.remove();
      U.toast((isEdit?'已更新':'已创建')+(backfilled>0?' · 已回填'+backfilled+'笔账单':''));
      await this.navTo('subscriptions');
    };
  },

  // 模板选择器
  showSubTemplatePicker(){
    const ov=U.showModal(`
      <div class="modal-title">📋 选择订阅模板</div>
      <div style="max-height:420px;overflow-y:auto">
        ${this._subTemplates.map((t,i)=>`<div class="sub-item" style="cursor:pointer" onclick="App.addSubFromTemplate(${i})">
          <span class="sub-icon">${t.icon||'📦'}</span>
          <div class="sub-info"><div class="sub-name">${t.name}</div><div class="sub-detail">${t.category||''} · ${t.currency||'¥'}${t.amount} / ${this._cycleLabels[t.cycle]||t.cycle}</div></div>
          <span style="color:var(--primary);font-size:16px">+</span>
        </div>`).join('')}
      </div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">关闭</button></div>
    `);
    // 把 ov 存到临时变量供 addSubFromTemplate 使用
    this._templateOv = ov;
  },

  async addSubFromTemplate(idx){
    const t=this._subTemplates[idx];if(!t)return;
    if(this._templateOv)this._templateOv.remove();
    // 打开编辑弹窗，预填模板数据
    this.showSubModal(null, t);
  },

  async delSubscription(id){
    if(!confirm('确定删除此订阅？'))return;
    const subs=await DB.getAll('subscriptions');
    const s=subs.find(x=>x.id===id);
    // 联动删除关联的支出记录
    if(s){
      const exps=await DB.getAll('expenses');
      const keywords=[s.name,'订阅: '+s.name,'自动: '+s.name];
      for(const e of exps){if(keywords.some(k=>e.note&&e.note.includes(k)))await DB.del('expenses',e.id);}
    }
    await DB.del('subscriptions',id);U.toast('已删除');
    await this.navTo('subscriptions');
  },

  // API 钱包弹窗
  async showWalletModal(id){
    const isEdit=!!id;
    let wData=null;
    if(isEdit){const all=await DB.getAll('api_wallets');wData=all.find(x=>x.id===id);}
    const ov=U.showModal(`
      <div class="modal-title">${isEdit?'更新钱包':'添加 API 钱包'}</div>
      <div class="form-group"><label class="form-label">平台名称</label><select class="form-input" id="wal-platform" onchange="App.walletPlatformChange()">
        ${['OpenAI','Claude (Anthropic)','DeepSeek','豆包 (字节)','通义千问 (阿里)','文心一言 (百度)','Kimi (月之暗面)','智谱清言','Google AI','其他'].map(p=>`<option${wData&&wData.platform===p?' selected':''}>${p}</option>`).join('')}
      </select></div>
      <div class="form-group"><label class="form-label">当前余额</label><input class="form-input" type="number" step="0.01" id="wal-balance" value="${wData?.balance||''}" placeholder="0.00"></div>
      <div class="form-group"><label class="form-label">币种</label><select class="form-input" id="wal-currency">${isEdit?['USD','CNY'].map(c=>`<option${wData&&wData.currency===c?' selected':''}>${c}</option>`).join(''):`<option value="USD">USD</option><option value="CNY">CNY</option>`}</select></div>
      <div class="form-group"><label class="form-label">备注</label><input class="form-input" id="wal-note" value="${U.esc(wData?.note||'')}"></div>
      <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="wal-save">保存</button></div>
    `);
    document.getElementById('wal-save').onclick=async()=>{
      const platform=document.getElementById('wal-platform').value;
      const balance=parseFloat(document.getElementById('wal-balance').value)||0;
      const data={platform,balance,currency:document.getElementById('wal-currency').value,note:document.getElementById('wal-note').value,updated_at:new Date().toISOString()};
      if(isEdit){data.id=id;await DB.put('api_wallets',data);}else await DB.add('api_wallets',data);
      ov.remove();U.toast(isEdit?'已更新':'已创建');
      await this.navTo('subscriptions');
    };
  },

  async delWallet(id){if(!confirm('确定删除？'))return;await DB.del('api_wallets',id);U.toast('已删除');await this.navTo('subscriptions');},

  // 根据平台自动切换币种
  walletPlatformChange(){
    const plat=document.getElementById('wal-platform')?.value;
    const cur=document.getElementById('wal-currency');
    if(!plat||!cur)return;
    const cnyPlatforms=['DeepSeek','豆包 (字节)','通义千问 (阿里)','文心一言 (百度)','Kimi (月之暗面)','智谱清言'];
    cur.value=cnyPlatforms.includes(plat)?'CNY':'USD';
  },

  // 启动时检查订阅到期
  async checkSubscriptions(){
    const subs=await DB.getAll('subscriptions');
    const today=U.todayStr();
    let autoAdded=0;
    for(const s of subs){
      if(!s.next_payment||s.next_payment>today)continue;
      if(s.auto_renew){
        // 逐笔补齐从 next_payment 到今天的全部遗漏账单
        let safety=0;
        while(s.next_payment<=today&&safety<500){
          await DB.add('expenses',{
            amount:s.amount,category:this._mapSubCategory(s.category),date:s.next_payment,
            note:'自动: '+s.name+' ('+s.cycle+')',
            is_split:false,split_total:null,created_at:new Date().toISOString()
          });
          s.next_payment=this._nextPaymentDate(s.start_date,s.cycle,s.next_payment);
          autoAdded++;
          safety++;
        }
        await DB.put('subscriptions',s);
      }
    }
    if(autoAdded>0)console.log('自动计入 '+autoAdded+' 笔订阅支出');
  },

  // ═══════════ 设置 ═══════════
  async renderSettings(){
    const splitPeople = SplitPeople.getAll();
    const [anniversaries, allCalEvs] = await Promise.all([
      DB.getAll('anniversaries'),
      DB.getAll('calendar_events')
    ]);
    const recurringEvs = allCalEvs.filter(e => e.recurring);
    const recurLabels = { weekly:'每周', monthly:'每月', yearly:'每年' };
    const typeLabels = { birthday: '🎂 生日', memorial: '💝 纪念日' };

    return `
      <div class="page-title">设置</div>
      <div class="card">
        <div class="card-header">🎨 主题颜色</div>
        <div class="theme-grid">${Theme.names().map(name=>{
          const t=name==='自动'?{primary:'#8C9DB5',accent:'#D4A87C'}:Theme._all[name];
          const isActive=Theme.current()===name;
          return`<div class="theme-swatch${isActive?' active':''}" onclick="Theme.apply('${name}');document.querySelectorAll('.theme-swatch').forEach(s=>s.classList.remove('active'));this.classList.add('active');U.toast('已切换至${name}主题')" title="${name}">
            <span class="theme-dot" style="background:${t.primary}"></span>
            ${name==='自动'?'<span class="theme-auto-icon">◐</span>':'<span class="theme-dot" style="background:'+t.accent+'"></span>'}
            <span class="theme-label">${name}</span>
          </div>`;
        }).join('')}</div>
      </div>

      <!-- 分账人列表（默认收起）-->
      <div class="card">
        <div class="card-header">👥 分账人列表 (${splitPeople.length}) <span class="setting-list-toggle" onclick="App.toggleSettingList('split-people-list', this)">展开 ▼</span></div>
        <div class="setting-list-wrap collapsed" id="split-people-list">
        ${splitPeople.length===0?'<div class="empty-state"><p>暂无分账人</p></div>':splitPeople.map(name=>`
          <div class="setting-item"><div class="setting-left">${U.esc(name)}</div>
            <button class="btn btn-danger btn-small" onclick="App.removeSplitPerson('${U.escJS(name)}')">🗑 删除</button>
          </div>`).join('')}
        </div>
        <div style="display:flex;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--bg-secondary)">
          <input class="form-input" id="new-split-person" placeholder="输入新分账人姓名" style="flex:1;font-size:13px">
          <button class="btn btn-primary btn-small" onclick="App.addSplitPerson()">+ 添加</button>
        </div>
      </div>

      <!-- 纪念日列表（默认收起）-->
      <div class="card">
        <div class="card-header">💝 纪念日列表 (${anniversaries.length}) <span class="setting-list-toggle" onclick="App.toggleSettingList('ann-list', this)">展开 ▼</span></div>
        <div class="setting-list-wrap collapsed" id="ann-list">
        ${anniversaries.length===0?'<div class="empty-state"><p>暂无纪念日</p></div>':anniversaries.map(a=>{
          const calLabel = a.calendar_type==='lunar'?'农历':'阳历';
          return`<div class="setting-item">
            <div class="setting-left">${a.type==='birthday'?'🎂':'💝'} ${U.esc(a.title)} <span style="font-size:11px;color:var(--text-tertiary);margin-left:6px">${typeLabels[a.type]||''} · ${calLabel}${a.month}/${a.day}</span></div>
            <div style="display:flex;gap:4px">
              <button class="btn btn-secondary btn-small" onclick="App.showAnniversaryModal(${a.id})">编辑</button>
              <button class="btn btn-danger btn-small" onclick="App.delAnniversary(${a.id});setTimeout(()=>App.navTo('settings'),300)">🗑</button>
            </div>
          </div>`;
        }).join('')}
        </div>
        <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--bg-secondary)">
          <button class="btn btn-primary btn-small" onclick="App.showAnniversaryModal()">+ 新建纪念日</button>
        </div>
      </div>

      <!-- 重复事件列表（默认收起）-->
      <div class="card">
        <div class="card-header">🔁 重复事件列表 (${recurringEvs.length}) <span class="setting-list-toggle" onclick="App.toggleSettingList('recur-list', this)">展开 ▼</span></div>
        <div class="setting-list-wrap collapsed" id="recur-list">
        ${recurringEvs.length===0?'<div class="empty-state"><p>暂无重复事件</p></div>':recurringEvs.map(e=>{
          return`<div class="setting-item">
            <div class="setting-left">🔁 ${U.esc(e.title)} <span style="font-size:11px;color:var(--text-tertiary);margin-left:6px">${recurLabels[e.recurring]||e.recurring} · ${e.category||''}</span></div>
            <div style="display:flex;gap:4px">
              <button class="btn btn-secondary btn-small" onclick="App.showCalModal(${e.id})">编辑</button>
              <button class="btn btn-danger btn-small" onclick="App.delCalEvent(${e.id});setTimeout(()=>App.navTo('settings'),300)">🗑</button>
            </div>
          </div>`;
        }).join('')}
        </div>
        <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--bg-secondary)">
          <button class="btn btn-primary btn-small" onclick="App.showCalModal()">+ 新建事件</button>
        </div>
      </div>

      <div class="card">
        <div class="setting-item"><div class="setting-left"><span>💾</span> 导出全部数据 (JSON)</div><span class="setting-right" onclick="App.exportJSON()">导出 ›</span></div>
        <div class="setting-item"><div class="setting-left"><span>📂</span> 导入全部数据 (JSON)</div><span class="setting-right" onclick="App.importJSON()">导入 ›</span></div>
        <div class="setting-item"><div class="setting-left"><span>📤</span> 导出支出数据 (CSV)</div><span class="setting-right" onclick="App.exportCSV()">导出 ›</span></div>
        <div class="setting-item"><div class="setting-left"><span>📥</span> 导入支出数据 (CSV)</div><span class="setting-right" onclick="App.importCSV()">导入 ›</span></div>
        <div class="setting-item" style="border-bottom:none"><div class="setting-left"><span>ℹ️</span> 关于 Zaaach's Planner</div><span class="setting-right" onclick="alert('Zaaach\\'s Planner v3.7.0\\n\\n个人事件管理 · 简洁高效\\n\\n完全离线 · 数据仅存储在浏览器中\\n无广告 · 无数据收集\\n\\n数据备份/恢复 · 还款追溯 · 重复事件\\n搜索/批量 · 自动深色模式 · PWA\\n技术: IndexedDB + Canvas + 纯前端')">v3.7.0 ›</span></div>
      </div>`;
  },

  // 设置页列表折叠/展开
  toggleSettingList(id, btn){
    const el=document.getElementById(id);
    if(!el)return;
    const isCollapsed=el.classList.toggle('collapsed');
    btn.textContent=isCollapsed?'展开 ▼':'收起 ▲';
  },

  // 分账人管理（从设置页调用）
  addSplitPerson(){
    const inp=document.getElementById('new-split-person');
    const name=(inp?.value||'').trim();
    if(!name)return;
    SplitPeople.add(name);
    U.toast('已添加 '+name);
    this.navTo('settings');
  },
  removeSplitPerson(name){
    if(!confirm('确定删除分账人 '+name+'？'))return;
    const list=SplitPeople.getAll().filter(p=>p!==name);
    SplitPeople.save(list);
    U.toast('已删除 '+name);
    this.navTo('settings');
  },

  async exportCSV(){
    const exps=await DB.getAll('expenses');exps.sort((a,b)=>b.date.localeCompare(a.date));
    let csv='日期,分类,金额,备注,分账,原始总额,记录时间\n';
    exps.forEach(e=>{csv+=`${e.date},${e.category},${e.amount},${(e.note||'').replace(/,/g,'，')},${e.is_split?'是':'否'},${e.split_total||''},${e.created_at||''}\n`;});
    const blob=new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=`ZPP_Expenses_${U.todayStr()}.csv`;a.click();URL.revokeObjectURL(url);
    U.toast('导出成功');
  },

  importCSV(){
    const inp=document.createElement('input');inp.type='file';inp.accept='.csv';
    inp.onchange=async(e)=>{
      const file=e.target.files[0];if(!file)return;
      const text=await file.text();const lines=text.split('\n').slice(1);let imported=0;
      for(const line of lines){
        const parts=line.trim().split(',');if(parts.length>=3&&parts[0]&&parts[2]){
          const [date,category,amountStr,...rest]=parts;const amt=parseFloat(amountStr);
          if(!isNaN(amt)&&amt>0){await DB.add('expenses',{amount:amt,category,date,note:rest.join(',')||null,created_at:new Date().toISOString()});imported++;}
        }
      }
      U.toast(`导入成功: ${imported} 条记录`);
      if(this.page==='expenses')await this.navTo('expenses');
    };
    inp.click();
  },

  // 全库 JSON 导出
  async exportJSON(){
    const stores=['expenses','goals','goal_updates','plan_events','calendar_events','anniversaries','splits','subscriptions','api_wallets','repayments'];
    const data={version:'v3.7.0',exported_at:new Date().toISOString(),stores:{}};
    let total=0;
    for(const name of stores){
      data.stores[name]=await DB.getAll(name);
      total+=data.stores[name].length;
    }
    // 附加 localStorage
    data.localStorage={zp_split_people:SplitPeople.getAll(),zp_theme:Theme.current(),zp_surplus:localStorage.getItem('zp_surplus')||'0'};
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=`ZPP_Backup_${U.todayStr()}.json`;a.click();URL.revokeObjectURL(url);
    U.toast(`导出成功: ${total} 条记录`);
  },

  // 全库 JSON 导入
  importJSON(){
    const inp=document.createElement('input');inp.type='file';inp.accept='.json';
    inp.onchange=async(e)=>{
      const file=e.target.files[0];if(!file)return;
      try{
        const text=await file.text();const data=JSON.parse(text);
        if(!data.stores){U.toast('无效的备份文件');return;}
        // 确认弹窗
        const counts=Object.entries(data.stores).map(([k,v])=>`${k}: ${v.length} 条`).join('，');
        const ov=U.showModal(`
          <div class="modal-title">确认导入数据</div>
          <div style="font-size:13px;color:var(--text-secondary);margin-bottom:8px">即将导入以下数据：</div>
          <div style="font-size:12px;color:var(--text-tertiary);margin-bottom:16px;max-height:150px;overflow-y:auto">${counts}</div>
          <div style="font-size:12px;color:#E07B6C;margin-bottom:8px">⚠ 同名 ID 的记录将被覆盖</div>
          <div class="modal-actions"><button class="btn btn-secondary" onclick="document.getElementById('modal-overlay').remove()">取消</button><button class="btn btn-primary" id="json-import-confirm">确认导入</button></div>
        `);
        document.getElementById('json-import-confirm').onclick=async()=>{
          let imported=0;
          for(const [storeName,records] of Object.entries(data.stores)){
            if(!records||!records.length)continue;
            for(const r of records){await DB.put(storeName,r);imported++;}
          }
          // 恢复 localStorage
          if(data.localStorage){
            if(data.localStorage.zp_split_people)SplitPeople.save(data.localStorage.zp_split_people);
            if(data.localStorage.zp_theme)localStorage.setItem('zp_theme',data.localStorage.zp_theme);
            if(data.localStorage.zp_surplus!==undefined)localStorage.setItem('zp_surplus',data.localStorage.zp_surplus);
          }
          ov.remove();U.toast('导入成功: '+imported+' 条记录');
          Theme.init();await this.navTo('settings');
        };
      }catch(err){U.toast('导入失败: '+err.message);}
    };
    inp.click();
  }
};

// 启动
document.addEventListener('DOMContentLoaded',()=>{Theme.init();App.init();});
