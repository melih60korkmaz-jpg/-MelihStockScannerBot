/* Wood Empire Tycoon - PlayCanvas sürümü (Unity prototipinin JS portu).
 * Tek dosya: sahne içeriğini kendisi kurar, "preload" script olarak çalışır. */
(function () {
    'use strict';

    // ===================== Simülasyon (Simulation.cs portu) =====================
    var CAP_OFFLINE = 8 * 3600, PLANKS_PER_LOG = 2, YARD_CAP = 50, MAX_WORKERS = 20;
    var SAVE_KEY = 'WoodEmpireSave_pc_v1';
    // Personel görevleri: her görev bir üretim aşamasına bağlıdır, çalışma alanı (slot) sayısı sınırlıdır
    var ROLES = [
        { id: 'forester', n: 'Orman İşçisi', ic: '🪓', wage: 0.30, slots: 12, area: 'Kesim alanı' },
        { id: 'hauler', n: 'Kütük Taşıyıcı', ic: '🪵', wage: 0.30, slots: 6, area: 'Orman → fabrika' },
        { id: 'operator', n: 'Makine Operatörü', ic: '⚙️', wage: 0.45, slots: 1, area: 'Testere' },
        { id: 'shipper', n: 'Sevkiyat Personeli', ic: '📦', wage: 0.35, slots: 1, area: 'Yükleme rampası' }
    ];
    var FOREST_CAP = 30, CUT_RATE = 0.4, HAUL_BASE = 0.5, HAUL_RATE = 0.9, NO_OPERATOR = 0.6, NO_SHIPPER = 0.7, IDLE_WAGE = 0.3, XP_TAU = 1800;
    function roleSlots(id) { for (var i = 0; i < ROLES.length; i++) if (ROLES[i].id === id) return ROLES[i].slots; return 0; }

    function newData() {
        return { money: 50, logs: 0, planks: 0, workers: 0, axeLevel: 0, sawLevel: 0, storageLevel: 0, truckLevel: 0,
            totalLogs: 0, totalPlanksSold: 0, totalEarned: 0, playTime: 0, lastSaveUnix: 0,
            roles: { forester: 0, hauler: 0, operator: 0, shipper: 0 }, xp: { forester: 0, hauler: 0, operator: 0, shipper: 0 }, forestLogs: 0, hireRole: 'forester',
            orderNeed: 0, orderStartSold: 0, orderReward: 0, ordersDone: 0, questIndex: 0 };
    }

    var QUESTS = [
        { text: '50 tahta sat', val: function (d) { return d.totalPlanksSold; }, target: 50, reward: 40 },
        { text: '2 işçi çalıştır', val: function (d) { return d.workers; }, target: 2, reward: 60 },
        { text: 'Testereyi seviye 2 yap', val: function (d) { return d.sawLevel; }, target: 2, reward: 120 },
        { text: '500 tahta sat', val: function (d) { return d.totalPlanksSold; }, target: 500, reward: 400 },
        { text: '5 işçi çalıştır', val: function (d) { return d.workers; }, target: 5, reward: 600 },
        { text: '3 sipariş tamamla', val: function (d) { return d.ordersDone; }, target: 3, reward: 900 },
        { text: '5000 tahta sat', val: function (d) { return d.totalPlanksSold; }, target: 5000, reward: 5000 },
        { text: 'Testereyi seviye 8 yap', val: function (d) { return d.sawLevel; }, target: 8, reward: 8000 }
    ];

    function Sim(d) {
        this.D = d; this.sawActive = false; this.bottleneck = '';
        if (!d.roles) d.roles = {}; if (!d.xp) d.xp = {};
        ROLES.forEach(function (r) { d.roles[r.id] = d.roles[r.id] | 0; d.xp[r.id] = d.xp[r.id] || 0; });
        if (d.forestLogs === undefined) d.forestLogs = 0; if (!d.hireRole) d.hireRole = 'forester';
        this.normalizeStaff();
        if (d.orderNeed <= 0) this.newOrder();
    }
    var P = Sim.prototype;
    Object.defineProperties(P, {
        logsPerTap: { get: function () { return 1 + this.D.axeLevel; } },
        sawRate: { get: function () { return 0.5 + 0.35 * this.D.sawLevel; } },
        storageCap: { get: function () { return 40 + 30 * this.D.storageLevel; } },
        sellRate: { get: function () { return 1.0 + 0.6 * this.D.truckLevel; } },
        quality: { get: function () { return 1 + 0.05 * this.D.sawLevel; } },
        assigned: { get: function () { var d = this.D, n = 0; ROLES.forEach(function (r) { n += d.roles[r.id]; }); return n; } },
        idleWorkers: { get: function () { return Math.max(0, this.D.workers - this.assigned); } },
        wage: { get: function () { var d = this.D, w = this.idleWorkers * IDLE_WAGE; ROLES.forEach(function (r) { w += d.roles[r.id] * r.wage; }); return w; } },
        cutRate: { get: function () { return this.D.roles.forester * CUT_RATE * this.eff('forester'); } },
        haulRate: { get: function () { return HAUL_BASE + this.D.roles.hauler * HAUL_RATE * this.eff('hauler'); } },
        opFactor: { get: function () { return this.D.roles.operator >= 1 ? this.eff('operator') : NO_OPERATOR; } },
        shipFactor: { get: function () { return this.D.roles.shipper >= 1 ? this.eff('shipper') : NO_SHIPPER; } },
        effSawRate: { get: function () { return this.sawRate * this.opFactor; } },
        effSellRate: { get: function () { return this.sellRate * this.shipFactor; } },
        power: { get: function () { return 0.2 * (1 + 0.25 * this.D.sawLevel); } },
        workerCost: { get: function () { return 25 * Math.pow(1.35, this.D.workers); } },
        axeCost: { get: function () { return 30 * Math.pow(1.7, this.D.axeLevel); } },
        sawCost: { get: function () { return 80 * Math.pow(1.6, this.D.sawLevel); } },
        storageCost: { get: function () { return 50 * Math.pow(1.5, this.D.storageLevel); } },
        truckCost: { get: function () { return 70 * Math.pow(1.55, this.D.truckLevel); } },
        orderProgress: { get: function () { return Math.min(this.D.orderNeed, this.D.totalPlanksSold - this.D.orderStartSold); } },
        quest: { get: function () { return QUESTS[this.D.questIndex] || null; } }
    });
    P.eff = function (id) { return 1 + 0.3 * (1 - Math.exp(-this.D.xp[id] / XP_TAU)); };   // deneyimle verimlilik %100 → en fazla %130
    P.normalizeStaff = function () {
        var d = this.D, i, sum = this.assigned;
        while (sum > d.workers) { for (i = ROLES.length - 1; i >= 0; i--) if (d.roles[ROLES[i].id] > 0) { d.roles[ROLES[i].id]--; sum--; break; } }
        while (sum < d.workers) {                                                    // eski kayıtlar: işçileri dengeli dağıt
            var R = d.roles, id;
            if (!R.operator && sum >= 2) id = 'operator'; else if (!R.shipper && sum >= 5) id = 'shipper'; else if (R.hauler < Math.floor(R.forester / 3)) id = 'hauler'; else id = 'forester';
            this.place(id); sum++;
        }
    };
    P.place = function (id) {                                                        // işçiyi görev alanına yerleştir (yer yoksa ilk boş alana)
        var d = this.D, i;
        if (d.roles[id] >= roleSlots(id)) { id = null; for (i = 0; i < ROLES.length; i++) if (d.roles[ROLES[i].id] < ROLES[i].slots) { id = ROLES[i].id; break; } }
        if (id) d.roles[id]++;
        return id;
    };
    P.moveWorker = function (from, to) {
        var d = this.D;
        if (from !== 'idle' && d.roles[from] <= 0) return false;
        if (from === 'idle' && this.idleWorkers <= 0) return false;
        if (to !== 'idle' && d.roles[to] >= roleSlots(to)) return false;
        if (from !== 'idle') d.roles[from]--; if (to !== 'idle') d.roles[to]++;
        return true;
    };
    P.chain = function () {                                                          // aşama kapasiteleri (kütük/sn eşdeğeri)
        var c = { cut: this.cutRate, haul: this.haulRate, saw: this.effSawRate, sell: this.effSellRate / PLANKS_PER_LOG }, k, best = 'cut';
        for (k in c) if (c[k] < c[best]) best = k;
        c.flow = c[best]; c.limiting = best; return c;
    };
    P.market = function (t) { return 1 + 0.2 * Math.sin(t / 120); };
    P.price = function (t) { return 4 * this.quality * this.market(t); };
    P.newOrder = function () {
        var d = this.D;
        d.orderNeed = 20 + 10 * d.ordersDone; d.orderStartSold = d.totalPlanksSold;
        d.orderReward = Math.round(d.orderNeed * 4 * this.quality * 0.5);
    };
    P.chop = function () {
        var add = Math.min(this.logsPerTap, YARD_CAP - this.D.logs);
        if (add <= 0) return;
        this.D.logs += add; this.D.totalLogs += add;
    };
    P.spend = function (c) { if (this.D.money < c) return false; this.D.money -= c; return true; };
    P.buyWorker = function () { if (this.D.workers >= MAX_WORKERS || !this.spend(this.workerCost)) return false; this.D.workers++; this.place(this.D.hireRole); return true; };
    P.buyAxe = function () { if (!this.spend(this.axeCost)) return false; this.D.axeLevel++; return true; };
    P.buySaw = function () { if (!this.spend(this.sawCost)) return false; this.D.sawLevel++; return true; };
    P.buyStorage = function () { if (!this.spend(this.storageCost)) return false; this.D.storageLevel++; return true; };
    P.buyTruck = function () { if (!this.spend(this.truckCost)) return false; this.D.truckLevel++; return true; };

    P.tick = function (dt) {
        var d = this.D; d.playTime += dt;
        // zincir: orman işçisi → (kesim alanı yığını) → taşıyıcı → kütük yığını → testere → tahta deposu → sevkiyat
        var cut = Math.min(this.cutRate * dt, FOREST_CAP - d.forestLogs);
        if (cut > 0) d.forestLogs += cut;
        var move = Math.min(d.forestLogs, this.haulRate * dt, YARD_CAP - d.logs);
        if (move > 0) { d.forestLogs -= move; d.logs += move; d.totalLogs += move; }
        var room = (this.storageCap - d.planks) / PLANKS_PER_LOG;
        var sawn = Math.max(0, Math.min(d.logs, this.effSawRate * dt, room));
        ROLES.forEach(function (r) { if (d.roles[r.id] > 0) d.xp[r.id] += dt; });                // deneyim kazanılır
        d.logs -= sawn; d.planks += sawn * PLANKS_PER_LOG; this.sawActive = sawn > 0;
        var sold = Math.min(d.planks, this.effSellRate * dt), inc = sold * this.price(d.playTime);
        d.planks -= sold; d.money += inc; d.totalPlanksSold += sold; d.totalEarned += inc;
        d.money = Math.max(0, d.money - (this.wage + (this.sawActive ? this.power : 0)) * dt);
        // siparişler ve görevler
        if (d.totalPlanksSold - d.orderStartSold >= d.orderNeed) {
            d.money += d.orderReward; d.totalEarned += d.orderReward; d.ordersDone++; this.newOrder();
        }
        var q = this.quest;
        if (q && q.val(d) >= q.target) { d.money += q.reward; d.totalEarned += q.reward; d.questIndex++; }
        if (d.planks >= this.storageCap - 0.5) this.bottleneck = 'Depo dolu: sevkiyatı veya depoyu geliştir';
        else if (d.logs < 0.5 && !this.sawActive) this.bottleneck = d.workers > 0 && d.roles.forester < 1 ? 'Orman işçisi ata: Personel ekranı' : d.forestLogs >= 1 ? 'Kütükler ormanda bekliyor: kütük taşıyıcı ata' : 'Kütük yok: işçi al veya ağaca dokun';
        else if (d.logs >= YARD_CAP - 0.5) this.bottleneck = 'Kütük yığını dolu: testereyi geliştir';
        else if (d.forestLogs >= FOREST_CAP - 0.5) this.bottleneck = 'Kesim alanı doldu: kütük taşıyıcı ata';
        else if (d.workers > 0 && d.roles.operator < 1) this.bottleneck = 'Testere yavaş: makine operatörü ata';
        else if (this.idleWorkers > 0) this.bottleneck = 'Görevsiz işçi var: Personel ekranından ata';
        else this.bottleneck = '';
    };
    P.catchUp = function (nowUnix) {
        var d = this.D, r = { seconds: 0, money: 0, planks: 0, logs: 0, capped: false };
        if (d.lastSaveUnix <= 0 || d.workers <= 0) return r;
        var away = nowUnix - d.lastSaveUnix;
        if (away < 30) return r;
        r.capped = away > CAP_OFFLINE; r.seconds = Math.min(away, CAP_OFFLINE);
        var m0 = d.money, s0 = d.totalPlanksSold, l0 = d.totalLogs;
        for (var t = 0; t < r.seconds; t += 1) this.tick(Math.min(1, r.seconds - t));
        r.money = d.money - m0; r.planks = d.totalPlanksSold - s0; r.logs = d.totalLogs - l0;
        return r;
    };

    function load() {
        try {
            var s = window.localStorage.getItem(SAVE_KEY);
            if (s) return Object.assign(newData(), JSON.parse(s));
        } catch (e) { /* ilk açılış */ }
        return newData();
    }
    function save(d) {
        d.lastSaveUnix = Math.floor(Date.now() / 1000);
        try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch (e) { /* kayıt kapalı */ }
    }

    // ===================== Yardımcılar =====================
    function fmt(v) { return v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(2) + 'K' : v.toFixed(0); }
    function fmtTime(s) { return s >= 3600 ? Math.floor(s / 3600) + ' sa ' + Math.floor(s % 3600 / 60) + ' dk' : Math.floor(s / 60) + ' dk'; }

    function getApp() {
        if (pc.AppBase && pc.AppBase.getApplication) return pc.AppBase.getApplication();
        if (pc.Application && pc.Application.getApplication) return pc.Application.getApplication();
        return pc.app;
    }

    // ===================== Görsel altyapı: doku, malzeme, mesh birleştirici =====================
    function RNG(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

    function mkTex(dev, w, h, paint, seed, clamp) {
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        paint(c.getContext('2d'), w, h, RNG(seed || 1));
        var t = new pc.Texture(dev, {
            width: w, height: h, mipmaps: true,
            format: pc.PIXELFORMAT_SRGBA8 !== undefined ? pc.PIXELFORMAT_SRGBA8 : pc.PIXELFORMAT_RGBA8,
            minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR,
            addressU: clamp ? pc.ADDRESS_CLAMP_TO_EDGE : pc.ADDRESS_REPEAT, addressV: clamp ? pc.ADDRESS_CLAMP_TO_EDGE : pc.ADDRESS_REPEAT,
            anisotropy: 4
        });
        t.setSource(c);
        return t;
    }

    function speckle(x, w, h, r, base, n, amp) {
        x.fillStyle = base; x.fillRect(0, 0, w, h);
        for (var i = 0; i < n; i++) {
            var v = r() < 0.5 ? 0 : 255;
            x.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (r() * amp).toFixed(3) + ')';
            x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
        }
    }

    var PAINT = {
        grass: function (x, w, h, r) {
            speckle(x, w, h, r, '#4d8a3b', 2600, 0.16);
            var g = ['#3f7a30', '#5a9a44', '#6aa94d', '#386c2b'];
            for (var i = 0; i < 1500; i++) { x.fillStyle = g[(r() * 4) | 0]; x.fillRect(r() * w, r() * h, 1, 2 + r() * 3); }
            for (var k = 0; k < 14; k++) { x.fillStyle = r() < 0.5 ? '#f4e36a' : '#ffffff'; x.fillRect(r() * w, r() * h, 2, 2); }
        },
        dirt: function (x, w, h, r) { speckle(x, w, h, r, '#7b6446', 2200, 0.22); },
        concrete: function (x, w, h, r) {
            speckle(x, w, h, r, '#aaa69d', 2400, 0.14);
            x.fillStyle = 'rgba(40,40,40,.35)'; x.fillRect(0, h / 2 - 1, w, 2); x.fillRect(w / 2 - 1, 0, 2, h);
            x.strokeStyle = 'rgba(30,30,30,.45)'; x.lineWidth = 1;
            for (var c = 0; c < 5; c++) { var cx = r() * w, cy = r() * h; x.beginPath(); x.moveTo(cx, cy); for (var q = 0; q < 6; q++) { cx += (r() - 0.5) * 26; cy += (r() - 0.3) * 18; x.lineTo(cx, cy); } x.stroke(); }
            for (var o = 0; o < 3; o++) { x.fillStyle = 'rgba(20,20,20,.16)'; x.beginPath(); x.ellipse(r() * w, r() * h, 8 + r() * 10, 5 + r() * 6, 0, 0, 6.3); x.fill(); }
        },
        asphalt: function (x, w, h, r) { speckle(x, w, h, r, '#393b40', 3000, 0.2); },
        bark: function (x, w, h, r) {
            x.fillStyle = '#5b3d26'; x.fillRect(0, 0, w, h);
            for (var i = 0; i < 300; i++) {
                var px = r() * w, wd = 1 + r() * 3, a = 0.25 + r() * 0.35;
                x.fillStyle = r() < 0.5 ? 'rgba(25,14,6,' + a + ')' : 'rgba(160,115,70,' + (a * 0.6) + ')';
                x.fillRect(px, 0, wd, h); x.fillRect(px - w, 0, wd, h);
            }
            for (var k = 0; k < 6; k++) {
                x.fillStyle = 'rgba(20,10,4,.55)'; x.beginPath(); x.ellipse(r() * w, r() * h, 3 + r() * 4, 6 + r() * 6, 0, 0, 6.3); x.fill();
            }
        },
        timber: function (x, w, h, r) {
            x.fillStyle = '#c9a064'; x.fillRect(0, 0, w, h);
            var bh = h / 5;
            for (var b = 0; b < 5; b++) {
                var l = (r() - 0.5) * 40;
                x.fillStyle = 'rgb(' + (201 + l) + ',' + (160 + l) + ',' + (100 + l) + ')'; x.fillRect(0, b * bh, w, bh);
                x.fillStyle = 'rgba(70,40,15,.55)'; x.fillRect(0, b * bh, w, 2);
                for (var g = 0; g < 14; g++) { x.fillStyle = 'rgba(90,55,20,' + (0.1 + r() * 0.2) + ')'; x.fillRect(r() * w, b * bh + 3 + r() * (bh - 5), 20 + r() * 60, 1); }
            }
        },
        metal: function (x, w, h, r) {
            x.fillStyle = '#9aa2a9'; x.fillRect(0, 0, w, h);
            for (var i = 0; i < 400; i++) { var v = r() < 0.5 ? 255 : 0; x.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (r() * 0.12) + ')'; x.fillRect(r() * w, r() * h, 10 + r() * 50, 1); }
        },
        corr: function (x, w, h) {
            for (var i = 0; i < w; i++) { var v = 205 + 38 * Math.sin(i / w * Math.PI * 2 * 8); x.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; x.fillRect(i, 0, 1, h); }
            x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, h / 2, w, 1);
        },
        shingle: function (x, w, h, r) {
            x.fillStyle = '#7a3a2a'; x.fillRect(0, 0, w, h);
            var rows = 8, rh = h / rows;
            for (var j = 0; j < rows; j++) {
                for (var i = 0; i < 8; i++) {
                    var off = (j % 2) * (w / 16), l = (r() - 0.5) * 24;
                    x.fillStyle = 'rgb(' + (122 + l) + ',' + (58 + l * 0.5) + ',' + (42 + l * 0.4) + ')';
                    x.fillRect(i * w / 8 + off, j * rh, w / 8 - 1, rh - 1);
                }
                x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, (j + 1) * rh - 2, w, 2);
            }
        },
        brick: function (x, w, h, r) {
            x.fillStyle = '#8a4b3a'; x.fillRect(0, 0, w, h);
            for (var j = 0; j < 8; j++) for (var i = 0; i < 4; i++) {
                var l = (r() - 0.5) * 30; x.fillStyle = 'rgb(' + (138 + l) + ',' + (75 + l * 0.5) + ',' + (58 + l * 0.4) + ')';
                x.fillRect(i * w / 4 + (j % 2) * w / 8 + 1, j * h / 8 + 1, w / 4 - 2, h / 8 - 2);
            }
        },
        foliage: function (x, w, h, r) {
            x.fillStyle = '#2f7030'; x.fillRect(0, 0, w, h);
            for (var i = 0; i < 160; i++) {
                var l = r() < 0.5 ? 'rgba(10,50,15,' : 'rgba(120,190,80,';
                x.fillStyle = l + (0.12 + r() * 0.25) + ')'; x.beginPath(); x.arc(r() * w, r() * h, 3 + r() * 8, 0, 6.3); x.fill();
            }
        },
        belt: function (x, w, h, r) {
            speckle(x, w, h, r, '#27272b', 700, 0.12);
            for (var i = 0; i < 4; i++) { x.fillStyle = '#4d4d55'; x.fillRect(i * w / 4, 0, 5, h); x.fillStyle = '#17171a'; x.fillRect(i * w / 4 + 5, 0, 2, h); }
        },
        birch: function (x, w, h, r) {
            x.fillStyle = '#e6e3da'; x.fillRect(0, 0, w, h);
            for (var i = 0; i < 40; i++) { x.fillStyle = 'rgba(30,28,25,' + (0.45 + r() * 0.4) + ')'; x.fillRect(r() * w, r() * h, 6 + r() * 22, 2 + r() * 3); }
            for (var k = 0; k < 120; k++) { x.fillStyle = 'rgba(150,140,120,.25)'; x.fillRect(r() * w, 0, 1 + r() * 2, h); }
        },
        hazard: function (x, w, h) {
            x.fillStyle = '#f2c200'; x.fillRect(0, 0, w, h); x.fillStyle = '#1a1a1a';
            for (var i = -h; i < w + h; i += 16) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + 8, h); x.lineTo(i + 8 + h, 0); x.lineTo(i + h, 0); x.fill(); }
        },
        signMaker: function (text, bg, fg) {
            return function (x, w, h) {
                x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(6, 6, w - 12, h - 12);
                x.fillStyle = fg; x.font = '800 54px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 3);
            };
        },
        sign: function (x, w, h) {
            x.fillStyle = '#1f4d2b'; x.fillRect(0, 0, w, h);
            x.strokeStyle = '#e9b84a'; x.lineWidth = 6; x.strokeRect(6, 6, w - 12, h - 12);
            x.fillStyle = '#f4c84f'; x.font = '800 64px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
            x.fillText('WOOD EMPIRE', w / 2, h / 2 + 3);
        }
    };

    function makeGeo() {
        return {
            box: new pc.BoxGeometry(),
            cyl: new pc.CylinderGeometry({ radius: 0.5, height: 1, heightSegments: 1, capSegments: 12 }),
            cone: new pc.ConeGeometry({ baseRadius: 0.5, peakRadius: 0, height: 1, heightSegments: 1, capSegments: 9 }),
            tcone: new pc.ConeGeometry({ baseRadius: 0.5, peakRadius: 0.32, height: 1, heightSegments: 1, capSegments: 9 }),
            sph: new pc.SphereGeometry({ radius: 0.5, latitudeBands: 7, longitudeBands: 10 })
        };
    }

    function makeMaterials(dev) {
        var T = {
            grass: mkTex(dev, 256, 256, PAINT.grass, 11), dirt: mkTex(dev, 128, 128, PAINT.dirt, 12), concrete: mkTex(dev, 128, 128, PAINT.concrete, 13),
            asphalt: mkTex(dev, 128, 128, PAINT.asphalt, 14), bark: mkTex(dev, 128, 128, PAINT.bark, 15), timber: mkTex(dev, 128, 128, PAINT.timber, 16),
            metal: mkTex(dev, 128, 128, PAINT.metal, 17), corr: mkTex(dev, 128, 64, PAINT.corr, 18), shingle: mkTex(dev, 128, 128, PAINT.shingle, 19),
            brick: mkTex(dev, 64, 64, PAINT.brick, 20), foliage: mkTex(dev, 128, 128, PAINT.foliage, 21), belt: mkTex(dev, 128, 64, PAINT.belt, 22),
            sign: mkTex(dev, 512, 128, PAINT.sign, 23, true), birch: mkTex(dev, 64, 128, PAINT.birch, 24), hazard: mkTex(dev, 64, 64, PAINT.hazard, 25),
            signNew: mkTex(dev, 512, 128, PAINT.signMaker('YENİ TESİS · YAKINDA', '#5a3a12', '#ffd36b'), 26, true),
            signDepo: mkTex(dev, 512, 128, PAINT.signMaker('KERESTE DEPO', '#16324a', '#e8f1f8'), 27, true),
            signForest: mkTex(dev, 512, 128, PAINT.signMaker('YENİ ORMAN · YAKINDA', '#2d4a1c', '#d7f2b0'), 28, true),
            signCut: mkTex(dev, 512, 128, PAINT.signMaker('KESİM ALANI', '#6a2a14', '#ffe3b0'), 29, true)
        };
        function mat(tex, hex, o) {
            o = o || {};
            var m = new pc.StandardMaterial();
            m.diffuse = new pc.Color().fromString(hex || '#ffffff');
            if (tex) m.diffuseMap = tex;
            m.useMetalness = true; m.metalness = o.metal || 0; m.gloss = o.gloss === undefined ? 0.15 : o.gloss;
            if (o.emissive) { m.emissive = new pc.Color().fromString(o.emissive); m.emissiveIntensity = 0; }
            m.cull = pc.CULLFACE_BACK;
            m.update();
            return m;
        }
        var M = {
            grass: mat(T.grass, '#ffffff', { gloss: 0.02 }), dirt: mat(T.dirt, '#ffffff', { gloss: 0.03 }), concrete: mat(T.concrete, '#ffffff', { gloss: 0.08 }),
            asphalt: mat(T.asphalt, '#ffffff', { gloss: 0.12 }), bark: mat(T.bark, '#ffffff', { gloss: 0.06 }), timber: mat(T.timber, '#ffffff', { gloss: 0.12 }),
            pallet: mat(T.timber, '#9c7a52', { gloss: 0.08 }), metal: mat(T.metal, '#ffffff', { metal: 0.25, gloss: 0.5 }),
            metalDark: mat(T.metal, '#5a626b', { metal: 0.2, gloss: 0.4 }), blade: mat(T.metal, '#e6ecf1', { metal: 0.3, gloss: 0.75 }),
            wall: mat(T.corr, '#b0603f', { metal: 0.05, gloss: 0.3 }), wallGrey: mat(T.corr, '#8d9aa3', { metal: 0.05, gloss: 0.3 }),
            roof: mat(T.shingle, '#ffffff', { gloss: 0.1 }), roofMetal: mat(T.corr, '#6b7782', { metal: 0.1, gloss: 0.4 }), brick: mat(T.brick, '#ffffff', { gloss: 0.05 }),
            leafA: mat(T.foliage, '#ffffff', { gloss: 0.04 }), leafB: mat(T.foliage, '#c9e8a8', { gloss: 0.04 }), leafC: mat(T.foliage, '#a9d082', { gloss: 0.04 }),
            leafD: mat(T.foliage, '#7fae6b', { gloss: 0.04 }),
            beltA: mat(T.belt, '#ffffff', { gloss: 0.1 }), beltB: mat(T.belt, '#ffffff', { gloss: 0.1 }),
            win: mat(null, '#2c3e4a', { gloss: 0.7, emissive: '#ffc766' }), lamp: mat(null, '#fff4c4', { emissive: '#ffd37a' }),
            sign: mat(T.sign, '#ffffff', { gloss: 0.3 }),
            yellow: mat(null, '#f2b705', { gloss: 0.5 }), red: mat(null, '#bf2f22', { gloss: 0.5 }), white: mat(null, '#e9e9ec', { gloss: 0.5 }),
            tire: mat(null, '#17171a', { gloss: 0.1 }), glass: mat(null, '#6c8fa5', { gloss: 0.9, metal: 0.3 }), skin: mat(null, '#e0b08a'),
            hat: mat(null, '#f6d02a', { gloss: 0.4 }), vestA: mat(null, '#f28c1c'), vestB: mat(null, '#2f7fd0'), vestC: mat(null, '#3aa655'),
            pants: mat(null, '#2d3a55'), rock: mat(T.concrete, '#8b8b86', { gloss: 0.05 }), sawdust: mat(null, '#e2c48a'), smoke: mat(null, '#c9ccd0', { gloss: 0.02 }),
            lane: mat(null, '#e9c64a', { gloss: 0.1 }), birch: mat(T.birch, '#ffffff', { gloss: 0.08 }),
            leafE: mat(T.foliage, '#6a9a68', { gloss: 0.04 }), leafF: mat(T.foliage, '#c9de8a', { gloss: 0.04 }),
            grassDark: mat(T.grass, '#b9d3a8', { gloss: 0.02 }), grassLight: mat(T.grass, '#ecffd8', { gloss: 0.02 }), gravel: mat(T.dirt, '#cfc8b8', { gloss: 0.04 }),
            water: mat(null, '#3f86ad', { gloss: 0.9, metal: 0.1 }), hazard: mat(T.hazard, '#ffffff', { gloss: 0.3 }), cone: mat(null, '#ff6a1a', { gloss: 0.3 }),
            steel: mat(T.metal, '#6a737c', { metal: 0.15, gloss: 0.45 }), signNew: mat(T.signNew, '#ffffff', { gloss: 0.3 }), signDepo: mat(T.signDepo, '#ffffff', { gloss: 0.3 }), signForest: mat(T.signForest, '#ffffff', { gloss: 0.3 }), signCut: mat(T.signCut, '#ffffff', { gloss: 0.3 }),
            beacon: mat(null, '#ffb000', { emissive: '#ff9a00' }), spark: mat(null, '#ffd27a', { emissive: '#ffb347' }), screen: mat(null, '#12303a', { emissive: '#38e8c0' }),
            redLamp: mat(null, '#ff3b30', { emissive: '#ff2a20' }), flowerP: mat(null, '#e86aa8'), tape: mat(null, '#e8412c', { gloss: 0.2 }), barrel: mat(null, '#2b6aa8', { gloss: 0.4 }), post: mat(T.timber, '#7a5a38', { gloss: 0.06 })
        };
        M.spark.emissiveIntensity = 2.2; M.screen.emissiveIntensity = 1.2; M.redLamp.emissiveIntensity = 1.5; M.beacon.emissiveIntensity = 0; M.spark.update(); M.screen.update(); M.redLamp.update(); M.beacon.update();
        return { T: T, M: M };
    }

    // Parçaları malzeme başına tek mesh'e birleştirir (draw call azaltma)
    var BID = 0;
    function Builder(dev, GEO) { this.dev = dev; this.GEO = GEO; this.buckets = []; this.cur = {}; }
    Builder.prototype.add = function (kind, mat, p, s, rot, uv) {
        var g = this.GEO[kind], key = mat._bid || (mat._bid = ++BID), bk = this.cur[key];
        if (!bk || bk.pos.length / 3 > 60000) { bk = { mat: mat, pos: [], nor: [], uv: [], idx: [] }; this.cur[key] = bk; this.buckets.push(bk); }
        rot = rot || [0, 0, 0]; uv = uv || [1, 1];
        var m = new pc.Mat4().setTRS(new pc.Vec3(p[0], p[1], p[2]), new pc.Quat().setFromEulerAngles(rot[0], rot[1], rot[2]), new pc.Vec3(s[0], s[1], s[2]));
        var nm = new pc.Mat4().copy(m).invert().transpose(), v = new pc.Vec3(), base = bk.pos.length / 3, i;
        for (i = 0; i < g.positions.length; i += 3) { v.set(g.positions[i], g.positions[i + 1], g.positions[i + 2]); m.transformPoint(v, v); bk.pos.push(v.x, v.y, v.z); }
        for (i = 0; i < g.normals.length; i += 3) { v.set(g.normals[i], g.normals[i + 1], g.normals[i + 2]); nm.transformVector(v, v).normalize(); bk.nor.push(v.x, v.y, v.z); }
        for (i = 0; i < g.uvs.length; i += 2) bk.uv.push(g.uvs[i] * uv[0], g.uvs[i + 1] * uv[1]);
        for (i = 0; i < g.indices.length; i++) bk.idx.push(base + g.indices[i]);
        return this;
    };
    Builder.prototype.build = function (name, shadows) {
        var mis = [];
        this.buckets.forEach(function (bk) {
            var mesh = new pc.Mesh(this.dev);
            mesh.setPositions(bk.pos); mesh.setNormals(bk.nor); mesh.setUvs(0, bk.uv); mesh.setIndices(bk.idx); mesh.update();
            mis.push(new pc.MeshInstance(mesh, bk.mat));
        }, this);
        var e = new pc.Entity(name);
        e.addComponent('render', { meshInstances: mis, castShadows: shadows !== false, receiveShadows: true });
        return e;
    };
    // ===================== Oyun =====================
    var TAU = Math.PI * 2;
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

    function Game(app) {
        this.app = app; this.dev = app.graphicsDevice;
        this.sim = new Sim(load());
        this.report = this.sim.catchUp(Math.floor(Date.now() / 1000));
        save(this.sim.D);
        this.dev.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        var gm = makeMaterials(this.dev); this.M = gm.M; this.GEO = makeGeo();
        this.M.axeHead = this.M.metal.clone(); this.M.bladeTier = this.M.blade.clone(); this.M.truckCab = this.M.red.clone(); this.M.lampG = this.M.beacon.clone(); this.tierSig = '';
        this.trees = []; this.logs = []; this.planksV = []; this.workers = []; this.parts = [];
        var d = this.sim.D;
        this.lastLogs = d.totalLogs; this.lastSold = d.totalPlanksSold; this.lastMade = d.planks + d.totalPlanksSold;
        this.soldSinceTruck = 0; this.saveTimer = 0; this.hudTimer = 0; this.nightTimer = 0; this.dust = 0; this.smokeT = 0;
        this.REGROW = 9; this.visRoles = []; this.OPX = 1.7; this.OPZ = 1.6; this.far = false; this.deck = []; this.pendingBelt = 0; this.dip = [0, 0, 0]; this.order3 = [0, 1, 2];
        this.SAWX = 3.5; this.BELT0 = -5.2; this.BELT1 = 4.3; this.BELT2 = 9.5; this.DOCKX = 12.4;
        this.truck = { state: 'idle', t: 0, x: 30, load: 0 };
        this.pops = []; this.puffs = []; this.motes = []; this.pop = 0; this.fpsAcc = 0; this.fpsN = 0; this.qLevel = 0; this.orderTruck = false;
        this.lastOrders = d.ordersDone; this.lastReward = d.orderReward; this.lastQuest = d.questIndex; this.lastEarned = d.totalEarned; this.puffT = 0; this.fpuffT = 0; this.sparkT2 = 0; this.fprev = [15.6, 2.4, 0];
        this.buildScene(); this.buildWorld(); this.buildDetails(); this.buildActors(); this.initCamera(); this.bindInput(); this.buildHud();
        var self = this;
        app.on('update', function (dt) { self.update(Math.min(dt, 0.1), dt); });
        window.addEventListener('beforeunload', function () { save(self.sim.D); });
        document.addEventListener('visibilitychange', function () { if (document.hidden) save(self.sim.D); });
    }
    var G = Game.prototype;

    G.B = function () { return new Builder(this.dev, this.GEO); };
    G.put = function (e, x, y, z, parent) { e.setLocalPosition(x, y, z); (parent || this.app.root).addChild(e); return e; };

    // ---- Sahne, kamera, ışıklar ----
    G.buildScene = function () {
        var app = this.app;
        app.root.children.slice().forEach(function (c) { c.destroy(); });
        var cam = this.cam = new pc.Entity('cam');
        cam.addComponent('camera', { projection: pc.PROJECTION_ORTHOGRAPHIC, orthoHeight: 10, nearClip: 1, farClip: 220, clearColor: new pc.Color(0.55, 0.75, 0.9) });
        if (pc.TONEMAP_ACES2 !== undefined) cam.camera.toneMapping = pc.TONEMAP_ACES2; else if (pc.TONEMAP_ACES !== undefined) cam.camera.toneMapping = pc.TONEMAP_ACES;
        cam.setEulerAngles(-30, 45, 0);
        app.root.addChild(cam);

        var sun = this.sun = new pc.Entity('sun');
        sun.addComponent('light', { type: 'directional', castShadows: true, shadowResolution: 2048, shadowDistance: 90, shadowBias: 0.25, normalOffsetBias: 0.05, intensity: 1.2, color: new pc.Color(1, 0.96, 0.85) });
        if (pc.SHADOW_PCF3_32F !== undefined) sun.light.shadowType = pc.SHADOW_PCF3_32F;
        sun.setEulerAngles(52, 28, 0);
        app.root.addChild(sun);
        var fill = this.fill = new pc.Entity('fill');
        fill.addComponent('light', { type: 'directional', castShadows: false, intensity: 0.3, color: new pc.Color(0.6, 0.72, 1) });
        fill.setEulerAngles(35, 210, 0);
        app.root.addChild(fill);
        this.lamps = [[0.2, 3.3, 2.8], [8.7, 3.4, 3.1]].map(function (p) {
            var l = new pc.Entity('lamp'); l.addComponent('light', { type: 'omni', range: 14, intensity: 0, castShadows: false, color: new pc.Color(1, 0.82, 0.5) });
            l.setPosition(p[0], p[1], p[2]); app.root.addChild(l); return l;
        });
    };

    // ---- Ağaç modelleri ----
    // 0: çam (dallı, katmanlı) 1: meşe 2: huş 3: ladin 4: fidan
    G.addTree = function (b, x, z, s, kind, ry) {
        var M = this.M, h = ry || 0, k, a;
        if (kind === 4) { s *= 0.5; kind = 0; }
        if (kind === 0) {
            b.add('tcone', M.bark, [x, 1.2 * s, z], [0.6 * s, 2.4 * s, 0.6 * s], [0, h, 0], [1, 2]);
            for (k = 0; k < 5; k++) {
                var r = 1.45 - k * 0.24, y = 1.5 + k * 0.82, j = Math.sin(k * 12.9 + h) * 0.12;
                b.add('cone', k % 2 ? M.leafB : M.leafA, [x + j * s, y * s, z - j * s], [2 * r * s, (1.35 - k * 0.1) * s, 2 * r * s], [0, h + k * 37, 0], [3, 2]);
                if (k < 3) for (a = 0; a < 3; a++) {
                    var ang = h * 0.017 + k * 1.3 + a * 2.1;
                    b.add('box', M.bark, [x + Math.cos(ang) * 0.5 * s, (y - 0.2) * s, z + Math.sin(ang) * 0.5 * s], [0.9 * s, 0.07 * s, 0.07 * s], [0, -ang * 57.3, 22], [1, 1]);
                }
            }
        } else if (kind === 3) {
            b.add('tcone', M.bark, [x, 1.7 * s, z], [0.5 * s, 3.4 * s, 0.5 * s], [0, h, 0], [1, 2]);
            for (k = 0; k < 7; k++) b.add('cone', M.leafE, [x, (1.4 + k * 0.72) * s, z], [(1.9 - k * 0.24) * s, 1.25 * s, (1.9 - k * 0.24) * s], [0, h + k * 51, 0], [3, 2]);
        } else if (kind === 2) {
            b.add('tcone', M.birch, [x, 1.7 * s, z], [0.3 * s, 3.4 * s, 0.3 * s], [0, h, 0], [1, 2]);
            b.add('box', M.birch, [x + 0.35 * s, 2.5 * s, z], [0.8 * s, 0.07 * s, 0.07 * s], [0, 0, 35]);
            b.add('sph', M.leafF, [x, 3.5 * s, z], [1.9 * s, 1.7 * s, 1.9 * s], [0, h, 0], [2, 2]);
            b.add('sph', M.leafC, [x + 0.7 * s, 3.0 * s, z + 0.3 * s], [1.3 * s, 1.2 * s, 1.3 * s], [0, h, 0], [2, 2]);
            b.add('sph', M.leafF, [x - 0.6 * s, 3.9 * s, z - 0.3 * s], [1.2 * s, 1.1 * s, 1.2 * s], [0, h, 0], [2, 2]);
        } else {
            b.add('cone', M.bark, [x, 0.25 * s, z], [1.0 * s, 0.5 * s, 1.0 * s], [0, h, 0], [2, 1]);
            b.add('tcone', M.bark, [x, 1.3 * s, z], [0.65 * s, 2.4 * s, 0.65 * s], [0, h, 0], [1, 2]);
            for (a = 0; a < 3; a++) { var an = h * 0.017 + a * 2.1; b.add('box', M.bark, [x + Math.cos(an) * 0.6 * s, 2.4 * s, z + Math.sin(an) * 0.6 * s], [1.3 * s, 0.14 * s, 0.14 * s], [0, -an * 57.3, 38]); }
            b.add('sph', M.leafA, [x, 3.2 * s, z], [2.8 * s, 2.3 * s, 2.8 * s], [0, h, 0], [3, 2]);
            b.add('sph', M.leafD, [x - 1.0 * s, 2.6 * s, z + 0.4 * s], [1.9 * s, 1.6 * s, 1.9 * s], [0, h, 0], [2, 2]);
            b.add('sph', M.leafB, [x + 0.9 * s, 3.6 * s, z - 0.3 * s], [1.8 * s, 1.5 * s, 1.8 * s], [0, h, 0], [2, 2]);
            b.add('sph', M.leafC, [x + 0.2 * s, 2.7 * s, z + 1.0 * s], [1.5 * s, 1.3 * s, 1.5 * s], [0, h, 0], [2, 2]);
        }
    };

    G.addLog = function (b, x, y, z, len, dia, rot) {
        var M = this.M;
        b.add('cyl', M.bark, [x, y, z], [dia, len, dia], rot, [2, 1]);
    };

    // ---- Statik dünya (malzeme başına birleştirilmiş) ----
    G.buildWorld = function () {
        var M = this.M, b = this.B(), i, x, z, rnd = RNG(99);
        // zemin ve alanlar
        b.add('box', M.grass, [0, -0.5, 0], [220, 1, 150], [0, 0, 0], [55, 38]);
        b.add('box', M.concrete, [5, 0.04, 0], [24, 0.08, 8.4], [0, 0, 0], [6, 2]);
        b.add('box', M.dirt, [-11, 0.03, 0], [10, 0.06, 13], [0, 0, 0], [3, 3.5]);
        b.add('box', M.asphalt, [14, 0.05, 5.6], [36, 0.1, 3.0], [0, 0, 0], [9, 1]);
        for (x = -2; x < 32; x += 3) b.add('box', M.lane, [x, 0.11, 5.6], [1.4, 0.01, 0.12]);
        // Kereste fabrikası (açık yan, koruma duvarları, çatı)
        var cx = 3.6;
        b.add('box', M.concrete, [cx, 0.12, 0], [5.2, 0.24, 4], [0, 0, 0], [2, 1.5]);
        b.add('box', M.wall, [cx, 1.5, -1.9], [5, 3, 0.12], [0, 0, 0], [3, 1]);
        [-1.375, 1.375].forEach(function (zz) {
            b.add('box', M.wall, [1.1, 1.5, zz], [0.12, 3, 1.05], [0, 0, 0], [0.7, 1]);
            b.add('box', M.wall, [6.1, 1.5, zz], [0.12, 3, 1.05], [0, 0, 0], [0.7, 1]);
            b.add('box', M.win, [6.18, 1.7, zz], [0.04, 0.7, 0.6]);
        });
        b.add('box', M.wall, [1.1, 2.5, 0], [0.12, 1, 1.7], [0, 0, 0], [1, 0.4]);
        b.add('box', M.wall, [6.1, 2.5, 0], [0.12, 1, 1.7], [0, 0, 0], [1, 0.4]);
        b.add('box', M.wall, [cx, 0.45, 1.9], [5, 0.9, 0.12], [0, 0, 0], [3, 0.4]);
        [1.1, 6.1].forEach(function (px) {
            b.add('box', M.post, [px, 1.5, 1.9], [0.22, 3, 0.22], [0, 0, 0], [1, 2]);
            b.add('box', M.wall, [px, 3.3, 0], [0.12, 0.6, 3.2], [0, 0, 0], [1, 0.3]);
            b.add('box', M.wall, [px, 3.8, 0], [0.12, 0.4, 1.6], [0, 0, 0], [1, 0.3]);
        });
        b.add('box', M.post, [cx, 3.05, 1.9], [5.2, 0.22, 0.22], [0, 0, 0], [4, 0.5]);
        b.add('box', M.roof, [cx, 3.55, -1.12], [5.8, 0.14, 2.45], [22, 0, 0], [3, 1.4]);
        b.add('box', M.roof, [cx, 3.55, 1.12], [5.8, 0.14, 2.45], [-22, 0, 0], [3, 1.4]);
        b.add('box', M.roofMetal, [cx, 4.07, 0], [5.8, 0.12, 0.35], [0, 0, 0], [3, 0.3]);
        b.add('box', M.brick, [5.2, 4.1, -1.3], [0.7, 2.4, 0.7], [0, 0, 0], [1, 2]);
        b.add('box', M.concrete, [5.2, 5.35, -1.3], [0.9, 0.15, 0.9]);
        b.add('box', M.sign, [cx, 3.9, 2.05], [3.6, 0.9, 0.08], [0, 0, 0], [1, 1]);
        // testere makinesi gövdesi
        b.add('box', M.metalDark, [this.SAWX, 0.62, 0], [1.5, 0.12, 1.3]);
        [-0.68, 0.68].forEach(function (zz) { b.add('box', M.metalDark, [3.5, 1.4, zz], [0.3, 2.4, 0.18]); });
        b.add('box', M.metalDark, [3.5, 2.55, 0], [0.45, 0.28, 1.6]);
        b.add('box', M.yellow, [3.5, 2.05, -0.62], [0.9, 0.7, 0.35]);
        b.add('box', M.metal, [3.5, 1.9, -0.35], [1.9, 1.0, 0.1], [0, 0, 0], [2, 1]);
        b.add('box', M.yellow, [2.2, 0.55, 1.35], [0.6, 1.1, 0.4]);
        b.add('box', M.glass, [2.2, 0.85, 1.56], [0.4, 0.3, 0.02]);
        // konveyör çerçeveleri
        [[this.BELT0, this.BELT1], [this.BELT1, this.BELT2]].forEach(function (r) {
            var len = r[1] - r[0], mx = (r[0] + r[1]) / 2;
            [-0.5, 0.5].forEach(function (zz) {
                b.add('box', M.metal, [mx, 0.5, zz], [len, 0.22, 0.06], [0, 0, 0], [len / 2, 0.2]);
                for (var k = r[0] + 0.4; k < r[1]; k += 1.6) b.add('box', M.metalDark, [k, 0.25, zz], [0.1, 0.5, 0.1]);
            });
            for (var k2 = r[0] + 0.3; k2 < r[1]; k2 += 0.9) b.add('cyl', M.metalDark, [k2, 0.52, 0], [0.12, 1.0, 0.12], [90, 0, 0]);
        });
        // depo
        var wx = 12.4;
        b.add('box', M.concrete, [wx, 0.12, 0], [6.2, 0.24, 5.2], [0, 0, 0], [2.4, 2]);
        b.add('box', M.wall, [wx, 1.8, -2.4], [6, 3.6, 0.12], [0, 0, 0], [3, 1]);
        b.add('box', M.wall, [15.4, 1.8, 0], [0.12, 3.6, 4.8], [0, 0, 0], [3, 1]);
        [-1.625, 1.625].forEach(function (zz) { b.add('box', M.wall, [9.4, 1.8, zz], [0.12, 3.6, 1.55], [0, 0, 0], [0.8, 1]); });
        b.add('box', M.wall, [9.4, 2.8, 0], [0.12, 1.6, 1.7], [0, 0, 0], [1, 0.5]);
        [9.4, 15.4].forEach(function (px) {
            b.add('box', M.post, [px, 1.8, 2.4], [0.25, 3.6, 0.25], [0, 0, 0], [1, 2]);
            b.add('box', M.wall, [px, 3.9, 0], [0.12, 0.6, 3.8], [0, 0, 0], [1, 0.3]);
            b.add('box', M.wall, [px, 4.4, 0], [0.12, 0.4, 1.9], [0, 0, 0], [1, 0.3]);
        });
        b.add('box', M.post, [wx, 3.65, 2.4], [6.2, 0.4, 0.22], [0, 0, 0], [4, 0.6]);
        b.add('box', M.roofMetal, [wx, 4.2, -1.4], [6.8, 0.14, 3.15], [18, 0, 0], [4, 2]);
        b.add('box', M.roofMetal, [wx, 4.2, 1.4], [6.8, 0.14, 3.15], [-18, 0, 0], [4, 2]);
        b.add('box', M.metalDark, [wx, 4.72, 0], [6.8, 0.14, 0.4]);
        [0.6].forEach(function (zz) { [10.7, 12.4, 14.1].forEach(function (xx) { b.add('box', M.pallet, [xx, 0.34, zz], [1.4, 0.18, 1.0], [0, 0, 0], [1, 1]); }); });
        b.add('box', M.win, [15.47, 2.3, 0.0], [0.04, 0.8, 1.6]);
        // yardımcı nesneler
        [[-0.2, 2.8], [8.7, 3.1], [16.4, 3.1]].forEach(function (p) {
            b.add('cyl', M.metalDark, [p[0], 1.7, p[1]], [0.12, 3.4, 0.12]);
            b.add('box', M.metalDark, [p[0] + 0.25, 3.35, p[1]], [0.6, 0.07, 0.07]);
            b.add('sph', M.lamp, [p[0] + 0.5, 3.28, p[1]], [0.28, 0.2, 0.28]);
        });
        [[0.3, 3.5], [0.9, 3.6], [-0.4, 3.7]].forEach(function (p, k) { b.add('cyl', M.barrel, [p[0], 0.45, p[1]], [0.55, 0.9, 0.55]); });
        [[16.6, 1.4], [16.7, -0.3]].forEach(function (p) { b.add('box', M.timber, [p[0], 0.5, p[1]], [0.9, 0.9, 0.9], [0, 12, 0], [1, 1]); });
        for (x = -18; x <= 22; x += 2) b.add('box', M.post, [x, 0.7, -7.3], [0.14, 1.4, 0.14]);
        b.add('box', M.post, [2, 0.5, -7.3], [41, 0.08, 0.06]); b.add('box', M.post, [2, 1.0, -7.3], [41, 0.08, 0.06]);
        // kütük yığını
        for (var row = 0; row < 3; row++) for (var c = 0; c < 4 - row; c++) {
            var lx = -7.0 + c * 0.5 + row * 0.25;
            b.add('cyl', M.bark, [lx, 0.25 + row * 0.42, -3.4], [0.46, 1.6, 0.46], [90, 0, 0], [2, 1]);
            b.add('cyl', M.timber, [lx, 0.25 + row * 0.42, -2.59], [0.4, 0.02, 0.4], [90, 0, 0]);
        }
        // kütük kökleri (kesilen ağaç dipleri) ve taşlar, çalılar
        this.stumpB = null;
        [[-5.2, -5.2, 0.6], [-4.1, -5.6, 0.4], [-3.3, 6.0, 0.7], [10, -4.6, 0.5], [18.5, -3, 0.8], [-9.5, 6.5, 0.5]].forEach(function (p) {
            b.add('sph', M.rock, [p[0], p[2] * 0.3, p[1]], [p[2] * 1.4, p[2] * 0.9, p[2] * 1.1], [0, p[0] * 7, 0]);
        });
        [[0.3, 4.3], [9.6, 4.4], [16.8, -2.7], [-6, 4.8], [-4.4, 5.2], [20, 2]].forEach(function (p) {
            b.add('sph', M.leafD, [p[0], 0.35, p[1]], [1.1, 0.75, 1.0], [0, 20, 0], [2, 1]);
            b.add('sph', M.leafC, [p[0] + 0.5, 0.3, p[1] + 0.3], [0.8, 0.6, 0.8], [0, 0, 0], [2, 1]);
        });
        // dekoratif orman çevresi
        var tries = 0, placed = 0;
        while (placed < 95 && tries++ < 1500) {
            x = -34 + rnd() * 62; z = -22 + rnd() * 44;
            if (x > -9 && x < 27 && z > -10 && z < 15) continue;
            if (x > -21 && x < -5 && z > -9 && z < 9) continue;
            if (x > -21 && x < -8 && z > -17.5 && z < -9) continue;
            if (z > 4 && z < 8) continue;
            var rk = rnd(); this.addTree(b, x, z, 0.75 + rnd() * 0.7, rk < 0.38 ? 0 : rk < 0.6 ? 3 : rk < 0.78 ? 1 : rk < 0.92 ? 2 : 4, rnd() * 360);
            placed++;
        }
        // kesilebilir ağaçların kütük dipleri
        this.stumpPos = [];
        var seed = RNG(7); this.treeSlots = []; var guard = 0;
        while (this.treeSlots.length < 22 && guard++ < 4000) {
            x = -19.5 + seed() * 10.5; z = -6.2 + seed() * 9.4; var ok = true;
            if (x > -11.5 && z > -3.2 && z < 2.0) ok = false;
            if (x > -9 && Math.abs(z) < 2.2) ok = false;
            if (x > -9.8 && (z > 1.4 || z < -2.6)) ok = false;
            for (i = 0; i < this.treeSlots.length && ok; i++) if (Math.hypot(this.treeSlots[i][0] - x, this.treeSlots[i][1] - z) < 2.5) ok = false;
            if (ok) this.treeSlots.push([x, z]);
        }
        this.treeSlots.forEach(function (p) {
            b.add('cyl', M.bark, [p[0], 0.17, p[1]], [0.55, 0.34, 0.55], [0, 0, 0], [2, 0.3]);
            b.add('cyl', M.timber, [p[0], 0.345, p[1]], [0.5, 0.02, 0.5]);
        });
        // eski kesimlerden kalan kütük dipleri, devrik kütükler
        var old = RNG(31), q;
        for (q = 0; q < 9; q++) {
            x = -17 + old() * 11; z = -6.5 + old() * 13; var big = 0.5 + old() * 0.4;
            b.add('cyl', M.bark, [x, 0.14, z], [big, 0.28, big], [0, 0, 0], [2, 0.3]); b.add('cyl', M.timber, [x, 0.285, z], [big * 0.9, 0.02, big * 0.9]);
        }
        for (q = 0; q < 6; q++) {
            x = -16 + old() * 10; z = -6 + old() * 12; var ry = old() * 180;
            b.add('cyl', M.bark, [x, 0.22, z], [0.42, 1.6 + old(), 0.42], [90, ry, 0], [2, 1]);
        }
        this.world = b.build('world', true);
        this.app.root.addChild(this.world);
        this.world.render.castShadows = true;
        this.world.render.receiveShadows = true;
    };


    // ===================== Ayrıntılar: endüstriyel donanım ve çevre =====================
    G.fenceLine = function (b, x1, z1, x2, z2) {
        var M = this.M, len = Math.hypot(x2 - x1, z2 - z1), yaw = Math.atan2(x2 - x1, z2 - z1) * 57.2958, n = Math.max(1, Math.round(len / 1.7)), i;
        for (i = 0; i <= n; i++) b.add('box', M.post, [lerp(x1, x2, i / n), 0.65, lerp(z1, z2, i / n)], [0.14, 1.3, 0.14], [0, yaw, 0], [1, 2]);
        [0.45, 0.95].forEach(function (y) { b.add('box', M.post, [(x1 + x2) / 2, y, (z1 + z2) / 2], [0.06, 0.1, len], [0, yaw, 0], [len / 2, 0.3]); });
    };
    G.winFrame = function (b, cx, cy, cz, w, h, faceX) {
        var M = this.M, t = 0.06, o = 0.035;
        if (faceX) {
            b.add('box', M.glass, [cx, cy, cz], [0.04, h, w]);
            [[0, h / 2, 0.07, w + 0.14], [0, -h / 2, 0.07, w + 0.14]].forEach(function (f) { b.add('box', M.metalDark, [cx + o, cy + f[1], cz], [f[2], t, f[3]]); });
            [-w / 2, w / 2].forEach(function (zz) { b.add('box', M.metalDark, [cx + o, cy, cz + zz], [0.07, h + t, t]); });
            b.add('box', M.metalDark, [cx + o, cy, cz], [0.06, h, 0.04]); b.add('box', M.metalDark, [cx + o, cy, cz], [0.06, 0.04, w]);
        } else {
            b.add('box', M.glass, [cx, cy, cz], [w, h, 0.04]);
            [h / 2, -h / 2].forEach(function (yy) { b.add('box', M.metalDark, [cx, cy + yy, cz + o], [w + 0.14, t, 0.07]); });
            [-w / 2, w / 2].forEach(function (xx) { b.add('box', M.metalDark, [cx + xx, cy, cz + o], [t, h + t, 0.07]); });
            b.add('box', M.metalDark, [cx, cy, cz + o], [0.04, h, 0.06]); b.add('box', M.metalDark, [cx, cy, cz + o], [w, 0.04, 0.06]);
        }
    };
    G.woodPile = function (b, x, z, yaw, cols, rows, len) {
        var M = this.M, rad = yaw * 0.017453, cs = Math.cos(rad), sn = Math.sin(rad);
        for (var row = 0; row < rows; row++) for (var c = 0; c < cols - row; c++) {
            var off = (c - (cols - row - 1) / 2) * 0.5, lx = x + cs * off, lz = z - sn * off, y = 0.25 + row * 0.42;
            b.add('cyl', M.bark, [lx, y, lz], [0.46, len, 0.46], [90, yaw, 0], [2, 1]);
            b.add('cyl', M.timber, [lx + sn * len / 2, y, lz + cs * len / 2], [0.4, 0.02, 0.4], [90, yaw, 0]);
            b.add('cyl', M.timber, [lx - sn * len / 2, y, lz - cs * len / 2], [0.4, 0.02, 0.4], [90, yaw, 0]);
        }
    };
    G.cone = function (b, x, z) { b.add('cone', this.M.cone, [x, 0.3, z], [0.4, 0.6, 0.4]); b.add('box', this.M.cone, [x, 0.02, z], [0.5, 0.04, 0.5]); };

    G.buildDetails = function () {
        var M = this.M, b = this.B(), nb = this.B(), i, x, z, self = this, cx = 3.6, wx = 12.4, rnd = RNG(55);

        // ---- Zemin gerçekçiliği: çim lekeleri, çakıl, yol uzatma, kenar çizgileri
        for (i = 0; i < 46; i++) {
            x = -30 + rnd() * 66; z = -20 + rnd() * 40;
            if (x > -9 && x < 27 && z > -9 && z < 8) continue;
            b.add('box', rnd() < 0.5 ? M.grassDark : M.grassLight, [x, 0.012 + rnd() * 0.004, z], [4 + rnd() * 9, 0.01, 3 + rnd() * 7], [0, rnd() * 90, 0], [2, 2]);
        }
        b.add('box', M.asphalt, [-11.5, 0.05, 5.6], [15, 0.1, 3.0], [0, 0, 0], [4, 1]);
        for (x = -18; x < -2; x += 3) b.add('box', M.lane, [x, 0.11, 5.6], [1.4, 0.01, 0.12]);
        for (x = -19; x < 33; x += 4) { b.add('box', M.white, [x + 2, 0.115, 4.2], [4, 0.01, 0.1]); b.add('box', M.white, [x + 2, 0.115, 7.0], [4, 0.01, 0.1]); }
        for (i = 0; i < 6; i++) b.add('box', M.white, [-2.4, 0.115, 4.6 + i * 0.5], [1.6, 0.01, 0.28]);          // yaya geçidi
        b.add('box', M.asphalt, [wx, 0.06, 4.1], [4.4, 0.1, 1.2], [0, 0, 0], [1, 1]);                             // depo bağlantı rampası
        b.add('box', M.asphalt, [-6.5, 0.06, 3.9], [2.4, 0.1, 1.6], [0, 0, 0], [1, 1]);                          // orman bağlantısı
        b.add('box', M.gravel, [-6.4, 0.05, 0], [2.6, 0.04, 3.4], [0, 0, 0], [1, 1]);

        // ---- Çitler: tesis çevresi (kapı boşlukları bırakıldı)
        this.fenceLine(b, -8.5, -4.8, 20, -4.8);
        this.fenceLine(b, 20, -4.8, 20, 3.6);
        this.fenceLine(b, 20, 3.7, 14.4, 3.7); this.fenceLine(b, 10.4, 3.7, 2.6, 3.7); this.fenceLine(b, -0.6, 3.7, -4.4, 3.7);
        this.fenceLine(b, -8.5, -4.8, -8.5, -2.3); this.fenceLine(b, -8.5, 2.3, -8.5, 3.7);
        // kapı direkleri
        [14.4, 10.4].forEach(function (gx) { b.add('box', M.steel, [gx, 0.9, 3.7], [0.2, 1.8, 0.2]); });

        // ---- Fabrika: çelik taşıyıcılar, kirişler, çatı ayrıntıları
        [1.1, 3.6, 6.1].forEach(function (tx) {
            b.add('box', M.steel, [tx, 3.02, 0], [0.14, 0.16, 4.2]);
            b.add('box', M.steel, [tx, 3.52, -1.1], [0.14, 0.16, 2.5], [22, 0, 0]); b.add('box', M.steel, [tx, 3.52, 1.1], [0.14, 0.16, 2.5], [-22, 0, 0]);
            b.add('box', M.steel, [tx, 3.5, 0], [0.12, 0.9, 0.12]);
            b.add('box', M.steel, [tx, 3.3, -0.6], [0.09, 0.09, 1.3], [-30, 0, 0]); b.add('box', M.steel, [tx, 3.3, 0.6], [0.09, 0.09, 1.3], [30, 0, 0]);
        });
        [1.1, 6.1].forEach(function (px) {
            b.add('box', M.steel, [px, 1.5, 1.9], [0.27, 3, 0.27]); b.add('box', M.steel, [px, 0.06, 1.9], [0.5, 0.12, 0.5]);
            b.add('box', M.steel, [px + (px < 3 ? 0.5 : -0.5), 2.5, 1.9], [0.08, 1.4, 0.08], [0, 0, px < 3 ? -35 : 35]);
        });
        b.add('box', M.glass, [cx - 1.1, 3.67, -1.12], [1.3, 0.05, 0.8], [22, 0, 0]); b.add('box', M.glass, [cx + 1.1, 3.67, 1.12], [1.3, 0.05, 0.8], [-22, 0, 0]);
        b.add('box', M.roofMetal, [cx, 4.35, 0], [2.4, 0.28, 0.6]); for (i = 0; i < 4; i++) b.add('box', M.steel, [cx - 0.9 + i * 0.6, 4.55, 0], [0.4, 0.05, 0.64]);
        // egzoz fanı (doğu duvarı üstü)
        b.add('cyl', M.metalDark, [6.18, 3.6, 0], [0.8, 0.1, 0.8], [0, 0, 90]);
        for (i = 0; i < 4; i++) b.add('box', M.steel, [6.24, 3.6, 0], [0.03, 0.62, 0.1], [i * 45, 0, 0]);
        // pencere çerçeveleri
        [-1.375, 1.375].forEach(function (zz) { self.winFrame(b, 6.2, 1.7, zz, 0.6, 0.7, true); });
        self.winFrame(b, 15.47, 2.3, 0.0, 1.6, 0.8, true); self.winFrame(b, 15.47, 2.3, -1.6, 0.9, 0.8, true); self.winFrame(b, 15.47, 2.3, 1.6, 0.9, 0.8, true);
        self.winFrame(b, 10.2, 2.7, -2.33, 1.0, 0.7, false); self.winFrame(b, 14.6, 2.7, -2.33, 1.0, 0.7, false);
        // elektrik panosu, borular, lamba
        b.add('box', M.steel, [1.45, 1.2, 1.78], [0.7, 1.0, 0.22]); b.add('box', M.screen, [1.45, 1.5, 1.9], [0.4, 0.22, 0.02]);
        b.add('sph', M.redLamp, [1.25, 1.0, 1.9], [0.08, 0.08, 0.08]); b.add('sph', M.lamp, [1.65, 1.0, 1.9], [0.08, 0.08, 0.08]);
        b.add('cyl', M.steel, [2.7, 2.25, -1.55], [0.16, 3.0, 0.16], [0, 0, 90]); b.add('cyl', M.steel, [1.3, 1.2, -1.7], [0.14, 2.2, 0.14]);
        // testere makinesi: ray, hidrolik silindirler, uyarı bantlı koruma, motor kanatları
        b.add('box', M.steel, [cx, 0.42, -0.45], [2.6, 0.08, 0.1]); b.add('box', M.steel, [cx, 0.42, 0.45], [2.6, 0.08, 0.1]);
        [[-0.95, 0.2], [0.95, 0.2]].forEach(function (p) { b.add('cyl', M.steel, [self.SAWX + p[0] * 0.55, 1.6, 0.78], [0.14, 1.4, 0.14]); b.add('cyl', M.blade, [self.SAWX + p[0] * 0.55, 1.1, 0.78], [0.07, 0.8, 0.07]); });
        b.add('box', M.hazard, [3.5, 0.78, 0.7], [1.5, 0.14, 0.08], [0, 0, 0], [3, 1]); b.add('box', M.hazard, [3.5, 0.78, -0.7], [1.5, 0.14, 0.08], [0, 0, 0], [3, 1]);
        b.add('box', M.hazard, [3.5, 2.05, 0.74], [0.5, 0.3, 0.06], [0, 0, 0], [1, 1]);
        for (i = 0; i < 7; i++) b.add('cyl', M.steel, [3.5, 2.05, -0.82 - i * 0.002], [0.62, 0.025, 0.62], [90, 0, 0]);
        b.add('cyl', M.steel, [3.5, 2.05, -0.95], [0.6, 0.18, 0.6], [90, 0, 0]);
        b.add('box', M.metalDark, [2.6, 1.0, 0.5], [0.9, 0.06, 0.06], [0, 0, 18]);
        b.add('sph', M.beacon, [3.5, 2.83, 0], [0.22, 0.22, 0.22]);
        // yönetim konsolu
        b.add('box', M.steel, [2.2, 1.12, 1.35], [0.62, 0.06, 0.45]); b.add('box', M.screen, [2.2, 1.35, 1.2], [0.4, 0.26, 0.03], [-20, 0, 0]);
        // talaş toplama: siklon ve kanal
        b.add('cyl', M.steel, [7.5, 3.0, -1.6], [1.3, 1.4, 1.3]); b.add('cone', M.steel, [7.5, 1.4, -1.6], [1.3, 1.8, 1.3], [180, 0, 0]);
        b.add('cyl', M.steel, [7.5, 3.9, -1.6], [0.36, 0.9, 0.36]); b.add('cyl', M.steel, [5.5, 2.75, -1.6], [0.34, 4.0, 0.34], [0, 0, 90]);
        b.add('cyl', M.metalDark, [7.5, 0.45, -1.6], [0.3, 0.9, 0.3]);
        b.add('cone', M.sawdust, [7.5, 0.35, -0.7], [1.5, 0.7, 1.4]);
        // depo: rulo kapı, tampon, bolard, raflar, lambalar
        b.add('box', M.roofMetal, [wx, 3.35, 2.34], [5.9, 0.5, 0.06], [0, 0, 0], [6, 1]); b.add('box', M.steel, [wx, 3.62, 2.34], [6.0, 0.08, 0.1]);
        [[9.9, 2.75], [14.9, 2.75]].forEach(function (p) { b.add('cyl', M.yellow, [p[0], 0.5, p[1]], [0.22, 1.0, 0.22]); b.add('box', M.tire, [p[0] + (p[0] < 12 ? -0.3 : 0.3), 0.5, 2.42], [0.3, 0.9, 0.3]); });
        [10.2, 11.6, 13.0, 14.4].forEach(function (rx) {
            b.add('box', M.yellow, [rx, 1.6, -2.05], [0.1, 3.0, 0.1]); b.add('box', M.yellow, [rx, 1.6, -1.55], [0.1, 3.0, 0.1]);
        });
        [0.8, 1.75, 2.7].forEach(function (ry, k) {
            b.add('box', M.red, [12.3, ry, -2.05], [4.6, 0.09, 0.1]); b.add('box', M.red, [12.3, ry, -1.55], [4.6, 0.09, 0.1]);
            for (var s = 0; s < 3; s++) if ((s + k) % 3 !== 2) b.add('box', M.timber, [10.9 + s * 1.4, ry + 0.3, -1.8], [1.1, 0.5, 0.45], [0, 0, 0], [1, 1]);
        });
        b.add('sph', M.lamp, [15.38, 3.0, 2.2], [0.2, 0.15, 0.2]); b.add('sph', M.lamp, [9.5, 3.0, 2.28], [0.2, 0.15, 0.2]);
        b.add('box', M.signDepo, [wx, 3.95, 2.52], [3.2, 0.75, 0.07], [0, 0, 0], [1, 1]);
        // açık kereste sundurması
        [[16.4, -3.2], [19.2, -3.2], [16.4, 0.9], [19.2, 0.9]].forEach(function (p) { b.add('box', M.post, [p[0], 1.1, p[1]], [0.2, 2.2, 0.2], [0, 0, 0], [1, 2]); });
        b.add('box', M.roofMetal, [17.8, 2.35, -1.1], [3.8, 0.12, 4.9], [0, 0, 6], [3, 3]);
        [[17.0, -2.3], [17.0, -0.2], [18.7, -2.3], [18.7, -0.2]].forEach(function (p, k) {
            b.add('box', M.pallet, [p[0], 0.2, p[1]], [1.4, 0.16, 1.1], [0, 0, 0], [1, 1]); b.add('box', M.timber, [p[0], 0.2 + 0.55 + (k % 2) * 0.25, p[1]], [1.25, 1.1 + (k % 2) * 0.5, 0.95], [0, 0, 0], [1.2, 1]);
        });

        // ---- Odun depolama
        this.woodPile(b, -7.4, 3.0, 0, 5, 3, 1.7); this.woodPile(b, -12.5, 7.4, 30, 4, 3, 1.8); this.woodPile(b, -3.4, -6.1, 90, 5, 3, 1.8);
        b.add('box', M.timber, [-6.4, 0.07, 0], [2.6, 0.14, 2.7], [0, 0, 0], [2, 2]);                          // kütük platformu
        [-1.35, 1.35].forEach(function (zz) { b.add('box', M.post, [-6.4, 0.3, zz], [2.6, 0.32, 0.12]); });
        for (i = 0; i < 6; i++) b.add('cyl', M.bark, [-9.2 + (i % 3) * 0.32, 0.9 + Math.floor(i / 3) * 0.3, -4.2], [0.26, 0.5, 0.26], [0, 0, 0], [1, 1]);
        [-9.5, -9.0].forEach(function (rx) { b.add('box', M.post, [rx, 0.6, -4.2], [0.1, 1.2, 0.1]); });
        for (var fr = 0; fr < 3; fr++) for (var fc = 0; fc < 6; fc++) b.add('cyl', M.timber, [-9.45 + (fc % 2) * 0.35, 0.18 + fr * 0.3, -4.5 + fc * 0.18], [0.26, 0.5, 0.26], [0, 0, 90]);

        // ---- Genişleme alanları (ileride yeni fabrikalar)
        function pad(px, pz, w, d, signZ) {
            b.add('box', M.gravel, [px, 0.04, pz], [w, 0.08, d], [0, 0, 0], [w / 3, d / 3]);
            [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { self.cone(b, px + c[0] * (w / 2 - 0.5), pz + c[1] * (d / 2 - 0.5)); b.add('box', M.post, [px + c[0] * (w / 2 - 0.3), 0.5, pz + c[1] * (d / 2 - 0.3)], [0.08, 1.0, 0.08]); });
            [[0, -1, w - 0.6, 0], [0, 1, w - 0.6, 0]].forEach(function (e) { b.add('box', M.tape, [px, 0.85, pz + e[1] * (d / 2 - 0.3)], [e[2], 0.05, 0.02]); });
            [[-1, 0], [1, 0]].forEach(function (e) { b.add('box', M.tape, [px + e[0] * (w / 2 - 0.3), 0.85, pz], [0.02, 0.05, d - 0.6]); });
            b.add('box', M.post, [px - 1.2, 0.8, signZ], [0.12, 1.6, 0.12]); b.add('box', M.post, [px + 1.2, 0.8, signZ], [0.12, 1.6, 0.12]);
            b.add('box', M.signNew, [px, 1.45, signZ + 0.08], [2.9, 0.72, 0.07], [0, 0, 0], [1, 1]);
        }
        pad(24.5, -0.7, 8, 7.4, 3.0); pad(2.5, -11, 11, 6, -8.0);
        // ---- Kesim alanı kapısı: orman ile fabrika alanını ayırır
        [-2.5, 1.3].forEach(function (zz) { b.add('box', M.steel, [-9.9, 1.35, zz], [0.2, 2.7, 0.2]); b.add('box', M.hazard, [-9.9, 0.5, zz], [0.22, 0.9, 0.22], [0, 0, 0], [1, 1]); });
        b.add('box', M.steel, [-9.9, 2.75, -0.6], [0.2, 0.18, 4.0]);
        b.add('box', M.signCut, [-9.78, 2.2, -0.6], [2.9, 0.72, 0.07], [0, 90, 0], [1, 1]);
        [[-9.9, -2.5, -9.9, -5.2], [-9.9, 1.3, -9.9, 4.0]].forEach(function (f) { self.fenceLine(b, f[0], f[1], f[2], f[3]); });
        // ---- Bölge ve arsa altyapısı (ileride yeni orman / fabrika)
        this.regions = [{ id: 'forest1', x0: -19.5, x1: -9, z0: -6.2, z1: 3.2, unlocked: true }, { id: 'forest2', x0: -19.5, x1: -9.5, z0: -16, z1: -9.8, unlocked: false }];
        this.plots = [{ id: 'A', x: 24.5, z: -0.7, w: 8, d: 7.4, free: true }, { id: 'B', x: 2.5, z: -11, w: 11, d: 6, free: true }];
        var lb = this.B(), r2 = this.regions[1], k2;
        for (k2 = r2.x0; k2 <= r2.x1 + 0.1; k2 += 2.1) { [r2.z0, r2.z1].forEach(function (zz) { lb.add('box', M.post, [k2, 0.5, zz], [0.08, 1.0, 0.08]); }); self.cone(lb, k2 + 1, r2.z1 - 0.4); }
        for (k2 = r2.z0; k2 <= r2.z1 + 0.1; k2 += 2.1) [r2.x0, r2.x1].forEach(function (xx) { lb.add('box', M.post, [xx, 0.5, k2], [0.08, 1.0, 0.08]); });
        lb.add('box', M.tape, [(r2.x0 + r2.x1) / 2, 0.85, r2.z1], [r2.x1 - r2.x0, 0.05, 0.02]); lb.add('box', M.tape, [(r2.x0 + r2.x1) / 2, 0.85, r2.z0], [r2.x1 - r2.x0, 0.05, 0.02]);
        lb.add('box', M.tape, [r2.x0, 0.85, (r2.z0 + r2.z1) / 2], [0.02, 0.05, r2.z1 - r2.z0]); lb.add('box', M.tape, [r2.x1, 0.85, (r2.z0 + r2.z1) / 2], [0.02, 0.05, r2.z1 - r2.z0]);
        lb.add('box', M.post, [-15.5, 0.8, r2.z1 + 0.1], [0.12, 1.6, 0.12]); lb.add('box', M.post, [-12.7, 0.8, r2.z1 + 0.1], [0.12, 1.6, 0.12]);
        lb.add('box', M.signForest, [-14.1, 1.45, r2.z1 + 0.18], [2.9, 0.72, 0.07], [0, 0, 0], [1, 1]);
        r2.lock = lb.build('forest2Lock', false); this.app.root.addChild(r2.lock);
        b.add('box', M.asphalt, [24.5, 0.06, 4.0], [3.6, 0.1, 1.8], [0, 0, 0], [1, 1]);
        b.add('box', M.gravel, [8, 0.03, -8.1], [3, 0.06, 1.2]);
        // ---- Dekoratif taş, çalı, çiçek, çimen
        for (i = 0; i < 26; i++) {
            x = -28 + rnd() * 62; z = -16 + rnd() * 34;
            if (x > -9 && x < 22 && z > -6 && z < 8.5) continue;
            var k2 = rnd();
            if (k2 < 0.3) { var rs = 0.3 + rnd() * 0.7; b.add('sph', M.rock, [x, rs * 0.25, z], [rs * 1.5, rs * 0.9, rs * 1.1], [0, rnd() * 180, 0]); if (rnd() < 0.6) b.add('sph', M.rock, [x + rs, rs * 0.15, z + 0.3], [rs * 0.8, rs * 0.5, rs * 0.7]); }
            else if (k2 < 0.65) { var bs = 0.7 + rnd() * 0.7; b.add('sph', rnd() < 0.5 ? M.leafD : M.leafC, [x, bs * 0.3, z], [bs * 1.3, bs * 0.8, bs], [0, rnd() * 90, 0], [2, 1]); b.add('sph', M.leafB, [x + bs * 0.6, bs * 0.25, z + 0.2], [bs * 0.8, bs * 0.6, bs * 0.8], [0, 0, 0], [2, 1]); }
            else { for (var f = 0; f < 7; f++) b.add('box', f % 3 === 0 ? M.lane : f % 3 === 1 ? M.white : M.flowerP, [x + rnd() * 1.6, 0.14, z + rnd() * 1.6], [0.07, 0.07, 0.07]); }
        }
        [[0.2, 3.1], [9.8, 3.2], [-6, 4.4], [19.5, -4.2], [-8.7, -4.4]].forEach(function (p) { for (var t = 0; t < 5; t++) b.add('cone', M.leafC, [p[0] + (t - 2) * 0.12, 0.28, p[1] + Math.sin(t * 3) * 0.15], [0.12, 0.56, 0.12], [0, 0, (t - 2) * 6]); });
        // ---- Gölet
        b.add('box', M.water, [-21, 0.03, 10], [7, 0.05, 4.6], [0, 15, 0]);
        for (i = 0; i < 9; i++) { var a2 = i / 9 * TAU; b.add('sph', M.rock, [-21 + Math.cos(a2) * 3.8, 0.2, 10 + Math.sin(a2) * 2.6], [0.8, 0.5, 0.7], [0, a2 * 50, 0]); }
        // ---- Araç yağ lekesi, kanal kapağı
        b.add('cyl', M.metalDark, [8.8, 0.09, 1.9], [0.7, 0.02, 0.7]); b.add('cyl', M.tire, [12.6, 0.085, 2.7], [1.2, 0.01, 0.8]);

        this.detail = b.build('details', true); this.app.root.addChild(this.detail);
    };

    // ===================== Yüzen yazılar =====================
    G.popup = function (text, x, y, z, color) {
        var e = document.createElement('div'); e.className = 'we-pop'; e.textContent = text; if (color) e.style.color = color;
        document.body.appendChild(e); this.pops.push({ e: e, x: x, y: y, z: z, t: 0 });
    };
    G.animPops = function (dt) {
        var c = this.cam.camera, v = new pc.Vec3(), canvas = this.app.graphicsDevice.canvas, r = canvas.getBoundingClientRect();
        for (var i = this.pops.length - 1; i >= 0; i--) {
            var p = this.pops[i]; p.t += dt;
            c.worldToScreen(new pc.Vec3(p.x, p.y + p.t * 1.1, p.z), v);
            p.e.style.transform = 'translate(' + (v.x + r.left) + 'px,' + (v.y + r.top) + 'px) translate(-50%,-50%) scale(' + (p.t < 0.15 ? 0.6 + p.t * 2.7 : 1) + ')';
            p.e.style.opacity = p.t > 1.1 ? Math.max(0, 1 - (p.t - 1.1) / 0.5) : 1;
            if (p.t > 1.6) { p.e.remove(); this.pops.splice(i, 1); }
        }
    };

    // ---- Şablonlar ve hareketli nesneler ----
    G.buildActors = function () {
        var M = this.M, app = this.app, self = this, b, i;
        // ağaç varyantları (kopyalanarak çoğaltılır)
        this.treeProtos = [0, 3, 1, 2, 0, 2, 3].map(function (kind, k) {
            var tb = self.B(); self.addTree(tb, 0, 0, 1, kind, k * 50); return tb.build('treeProto' + k, true);
        });
        // kütük, tahta, parçacık şablonları
        b = this.B(); this.addLog(b, 0, 0, 0, 1.3, 0.46, [0, 0, 90]);
        b.add('cyl', M.timber, [0.655, 0, 0], [0.4, 0.02, 0.4], [0, 0, 90]); b.add('cyl', M.timber, [-0.655, 0, 0], [0.4, 0.02, 0.4], [0, 0, 90]);
        this.logT = b.build('logT', true);
        b = this.B(); this.addLog(b, 0, 0, 0, 3.4, 0.5, [0, 0, 90]); b.add('cyl', M.timber, [1.705, 0, 0], [0.44, 0.02, 0.44], [0, 0, 90]); b.add('cyl', M.timber, [-1.705, 0, 0], [0.44, 0.02, 0.44], [0, 0, 90]);
        this.trunkT = b.build('trunkT', true);
        b = this.B(); b.add('box', M.timber, [0, 0, 0], [0.95, 0.09, 0.28], [0, 0, 0], [1, 0.4]); b.add('box', M.timber, [0, 0.09, 0], [0.95, 0.09, 0.28], [0, 0, 0], [1, 0.4]);
        this.plankT = b.build('plankT', true);
        b = this.B(); b.add('box', M.sawdust, [0, 0, 0], [0.09, 0.09, 0.09]); this.dustT = b.build('dustT', false);
        b = this.B(); b.add('box', M.bark, [0, 0, 0], [0.14, 0.08, 0.1]); this.chipT = b.build('chipT', false);
        b = this.B(); b.add('sph', M.smoke, [0, 0, 0], [1, 1, 1]); this.smokeProto = b.build('smokeT', false);
        // partikül havuzu
        b = this.B(); b.add('box', M.spark, [0, 0, 0], [0.06, 0.06, 0.06]); this.sparkTpl = b.build('sparkT', false);
        for (i = 0; i < 84; i++) {
            var kind = i % 4 === 0 ? 'chip' : i % 4 === 3 ? 'spark' : 'dust';
            var p = (kind === 'chip' ? this.chipT : kind === 'spark' ? this.sparkTpl : this.dustT).clone(); p.enabled = false; app.root.addChild(p);
            this.parts.push({ e: p, kind: kind, life: 0, vx: 0, vy: 0, vz: 0 });
        }
        for (i = 0; i < 8; i++) { var pf = this.smokeProto.clone(); pf.enabled = false; app.root.addChild(pf); this.puffs.push({ e: pf, t: -1, x: 0, y: 0, z: 0 }); }
        for (i = 0; i < 14; i++) { var mt = this.dustT.clone(); mt.enabled = true; mt.setLocalScale(0.55, 0.55, 0.55); app.root.addChild(mt); this.motes.push({ e: mt, x: -8 + Math.random() * 30, y: 0.8 + Math.random() * 3.5, z: -5 + Math.random() * 10, ph: Math.random() * 6 }); }
        this.smoke = []; for (i = 0; i < 6; i++) { var sm = this.smokeProto.clone(); sm.enabled = false; app.root.addChild(sm); this.smoke.push({ e: sm, t: i / 6 * 3 }); }

        // konveyör bantları (kayan doku)
        b = this.B(); b.add('box', M.beltA, [0, 0, 0], [this.BELT1 - this.BELT0, 0.06, 0.9], [0, 0, 0], [(this.BELT1 - this.BELT0) / 1.4, 1]);
        this.belt1 = b.build('belt1', false); this.put(this.belt1, (this.BELT0 + this.BELT1) / 2, 0.6, 0);
        b = this.B(); b.add('box', M.beltB, [0, 0, 0], [this.BELT2 - this.BELT1, 0.06, 0.9], [0, 0, 0], [(this.BELT2 - this.BELT1) / 1.4, 1]);
        this.belt2 = b.build('belt2', false); this.put(this.belt2, (this.BELT1 + this.BELT2) / 2, 0.6, 0);

        // testere kesici
        b = this.B(); b.add('cyl', M.bladeTier, [0, 0, 0], [1.6, 0.05, 1.6], [90, 0, 0], [1, 1]); b.add('cyl', M.metalDark, [0, 0, 0], [0.3, 0.12, 0.3], [90, 0, 0]);
        for (i = 0; i < 16; i++) { var a = i / 16 * TAU; b.add('box', M.bladeTier, [Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0], [0.14, 0.1, 0.045], [0, 0, a * 57.3 + 25]); }
        this.blade = b.build('blade', true); this.put(this.blade, this.SAWX, 1.3, 0);
        this.sawLamps = []; for (i = 0; i < 6; i++) { var lbd = this.B(); lbd.add('box', M.lampG, [0, 0, 0], [0.11, 0.11, 0.11]); var le = lbd.build('sawLamp', false); le.enabled = false; this.put(le, this.SAWX - 0.5 + i * 0.2, 2.42, 0.8); this.sawLamps.push(le); }

        // kesilebilir ağaçlar
        this.treeSlots.forEach(function (s, k) { self.makeTree(s[0], s[1], k); });
        // kütük platformu üstündeki yığın: gerçek kütük stokuna bağlı (14 kütüklük havuz)
        [[5, 0.28, -1.0], [4, 0.7, -0.75], [3, 1.12, -0.5], [2, 1.54, -0.25]].forEach(function (r) {
            for (var c = 0; c < r[0]; c++) { var l = self.logT.clone(); l.enabled = false; self.put(l, -6.4, r[1] + 0.12, r[2] + c * 0.5); self.deck.push(l); }
        });

        // depo istifleri: tek sıra, 3 palet; her biri kapasitenin 1/3'ünü gösterir
        this.stacks = [];
        [10.7, 12.4, 14.1].forEach(function (xx) {
            var sb = self.B(); sb.add('box', M.timber, [0, 0.5, 0], [1.3, 1, 0.9], [0, 0, 0], [1.4, 1]);
            var e = sb.build('stack', true); self.put(e, xx, 0.43, 0.6); e.setLocalScale(1, 0.01, 1); self.stacks.push(e);
        });
        this.pile = null; this.pileLogs = [];
        [[3, 0.27, -0.5], [3, 0.69, -0.5], [2, 1.11, -0.25]].forEach(function (r) {
            for (var c = 0; c < r[0]; c++) { var l = self.logT.clone(); l.enabled = false; self.put(l, -11.9, r[1], r[2] + c * 0.5); self.pileLogs.push(l); }
        });

        // forklift
        var f = this.fork = { root: new pc.Entity('forklift'), car: new pc.Entity('carriage'), x: 15.6, z: 2.4, y: 0.35, load: false, trip: 0 };
        b = this.B();
        b.add('box', M.yellow, [0, 0.62, 0], [1.0, 0.5, 1.7]); b.add('box', M.yellow, [0, 0.8, -0.95], [1.0, 0.65, 0.45]); b.add('box', M.yellow, [0, 0.95, 0.3], [0.9, 0.2, 0.7]);
        b.add('box', M.tire, [0, 1.0, -0.15], [0.5, 0.14, 0.5]); b.add('box', M.tire, [0, 1.25, -0.4], [0.5, 0.45, 0.08]);
        [[-0.45, 0.45], [0.45, 0.45], [-0.45, -0.4], [0.45, -0.4]].forEach(function (p) { b.add('box', M.metalDark, [p[0], 1.45, p[1]], [0.07, 1.1, 0.07]); });
        b.add('box', M.metalDark, [0, 2.0, 0.02], [1.05, 0.07, 1.0]); b.add('sph', M.beacon, [0.38, 2.14, -0.36], [0.16, 0.16, 0.16]);
        [[-0.55, 0.6, 0.3], [0.55, 0.6, 0.3], [-0.55, 0.6, -0.65], [0.55, 0.6, -0.65]].forEach(function (p) { b.add('cyl', M.tire, [p[0], 0.3, p[2]], [0.62, 0.26, 0.62], [0, 0, 90]); });
        [-0.28, 0.28].forEach(function (xx) { b.add('box', M.metalDark, [xx, 1.2, 1.02], [0.08, 2.3, 0.1]); });
        b.add('box', M.metalDark, [0, 2.3, 1.02], [0.7, 0.08, 0.1]);
        f.root.addChild(b.build('forkBody', true));
        b = this.B(); b.add('box', M.metalDark, [0, 0, 0], [0.8, 0.5, 0.06]); b.add('box', M.metal, [-0.25, -0.2, 0.55], [0.1, 0.05, 1.1]); b.add('box', M.metal, [0.25, -0.2, 0.55], [0.1, 0.05, 1.1]);
        f.car.addChild(b.build('carriage', true)); f.root.addChild(f.car); f.car.setLocalPosition(0, 0.35, 1.1);
        b = this.B(); b.add('box', M.pallet, [0, 0, 0], [0.95, 0.12, 1.0]); b.add('box', M.timber, [0, 0.3, 0], [0.85, 0.5, 0.9], [0, 0, 0], [1, 1]);
        f.pallet = b.build('palletLoad', true); f.pallet.enabled = false; f.pallet.setLocalPosition(0, -0.1, 0.6); f.car.addChild(f.pallet);
        this.put(f.root, f.x, 0.08, f.z); f.root.setLocalEulerAngles(0, 0, 0);

        // kamyon
        var T = this.truckE = new pc.Entity('truck');
        b = this.B();
        b.add('box', M.truckCab, [-2.1, 1.25, 0], [1.3, 1.5, 1.8]); b.add('box', M.truckCab, [-2.95, 0.9, 0], [0.55, 0.8, 1.7]);
        b.add('box', M.glass, [-2.76, 1.55, 0], [0.06, 0.6, 1.5]); b.add('box', M.metalDark, [-3.25, 0.5, 0], [0.18, 0.28, 1.9]);
        b.add('box', M.white, [-3.2, 0.95, 0.6], [0.05, 0.18, 0.2]); b.add('box', M.white, [-3.2, 0.95, -0.6], [0.05, 0.18, 0.2]);
        b.add('box', M.metalDark, [0.3, 0.72, 0], [5.0, 0.28, 1.3]);
        b.add('box', M.timber, [0.55, 0.98, 0], [4.3, 0.12, 1.9], [0, 0, 0], [2, 1]);
        [-0.93, 0.93].forEach(function (zz) { b.add('box', M.timber, [0.55, 1.3, zz], [4.3, 0.52, 0.08], [0, 0, 0], [2, 0.3]);
            for (var s = -1.4; s <= 2.6; s += 1.35) b.add('box', M.post, [s, 1.55, zz], [0.09, 1.1, 0.09]); });
        [[-2.1, 0.92], [-2.1, -0.92], [0.0, 0.92], [0.0, -0.92], [1.7, 0.92], [1.7, -0.92]].forEach(function (p) {
            b.add('cyl', M.tire, [p[0], 0.46, p[1]], [0.92, 0.32, 0.92], [90, 0, 0]); b.add('cyl', M.metal, [p[0], 0.46, p[1] * 1.04], [0.4, 0.34, 0.4], [90, 0, 0]);
        });
        T.addChild(b.build('truckBody', true));
        T.cargo = [-0.4, 0.95, 2.3].map(function (cx) {
            var cb = self.B(); cb.add('box', M.timber, [0, 0, 0], [1.2, 0.65, 1.5], [0, 0, 0], [1.2, 1]);
            var e = cb.build('cargo', true); e.setLocalPosition(cx, 1.4, 0); e.enabled = false; T.addChild(e); return e;
        });
        b = this.B(); b.add('box', M.metalDark, [-2.1, 2.05, 0], [0.4, 0.1, 1.3]); b.add('box', M.lampG, [-2.1, 2.14, -0.4], [0.2, 0.08, 0.2]); b.add('box', M.lampG, [-2.1, 2.14, 0.4], [0.2, 0.08, 0.2]);
        T.bar = b.build('lightbar', false); T.bar.enabled = false; T.addChild(T.bar);
        this.put(T, 30, 0, 5.6);
    };

    G.makeTree = function (x, z, k) {
        var M = this.M, proto = this.treeProtos[k % 7], t = proto.clone(); t.enabled = true;
        var sc = 0.8 + ((k * 37) % 11) / 24; t.setLocalScale(sc, sc, sc);                       // farklı boylar
        var root = new pc.Entity('tree' + k); root.addChild(t); this.put(root, x, 0, z);
        var nb = this.B(); nb.add('box', M.timber, [0, 0, 0], [0.3, 0.2, 0.34], [0, 0, 0], [1, 1]); var notch = nb.build('notch', false); notch.enabled = false; notch.setLocalPosition(0.2 * sc, 0.8, 0); root.addChild(notch);
        var tr = this.trunkT.clone(); tr.enabled = false; this.put(tr, x, 0.3, z);
        var o = { e: root, m: t, x: x, z: z, regrow: 0, sc: sc, dir: (k % 2 ? 1 : -1), shake: 0, notch: notch, chop: 0, trunk: tr, tk: 0, tage: 0, tclaim: null, fall: false };
        this.trees.push(o); return o;
    };
    // Yeni orman bölgesinin kilidini aç (altyapı: ileride satın almaya bağlanır)
    G.unlockRegion = function (id) {
        var r = null, i; this.regions.forEach(function (q) { if (q.id === id) r = q; });
        if (!r || r.unlocked) return false;
        r.unlocked = true; if (r.lock) r.lock.enabled = false;
        var rn = RNG(77 + this.trees.length), n = 0, g = 0, pts = [];
        while (n < 10 && g++ < 800) {
            var x = r.x0 + 1 + rn() * (r.x1 - r.x0 - 2), z = r.z0 + 1 + rn() * (r.z1 - r.z0 - 2), ok = true;
            for (i = 0; i < pts.length && ok; i++) if (Math.hypot(pts[i][0] - x, pts[i][1] - z) < 2.5) ok = false;
            if (ok) { pts.push([x, z]); this.makeTree(x, z, this.trees.length); n++; }
        }
        return true;
    };

    G.makeWorker = function (i) {
        var M = this.M, self = this, vest = [M.vestA, M.vestB, M.vestC][i % 3];
        var w = { root: new pc.Entity('worker'), state: 'seek', t: 0, tree: null, mode: 0, hits: 0, strike: 0, x: -9 + (i % 3) * 0.7, z: -1.6 + (i % 4) * 0.5, yaw: 0, phase: i * 0.7, carry: null };
        var b = this.B();
        b.add('box', vest, [0, 1.07, 0], [0.42, 0.52, 0.26]); b.add('box', M.pants, [0, 0.76, 0], [0.4, 0.14, 0.25]);
        b.add('sph', M.skin, [0, 1.5, 0], [0.3, 0.3, 0.3]); b.add('sph', M.hat, [0, 1.6, 0], [0.36, 0.24, 0.36]); b.add('cyl', M.hat, [0, 1.55, 0.02], [0.46, 0.03, 0.46]);
        w.root.addChild(b.build('wBody', true));
        w.legs = [-0.1, 0.1].map(function (lx) {
            var lb = self.B(); lb.add('box', M.pants, [0, -0.3, 0], [0.15, 0.62, 0.17]); lb.add('box', M.tire, [0, -0.6, 0.04], [0.16, 0.1, 0.24]);
            var e = lb.build('leg', true); e.setLocalPosition(lx, 0.72, 0); w.root.addChild(e); return e;
        });
        w.arms = [-0.28, 0.28].map(function (ax) {                                 // omuzdan eklemli kollar
            var ab2 = self.B(); ab2.add('box', vest, [0, -0.2, 0], [0.12, 0.42, 0.13]); ab2.add('sph', M.skin, [0, -0.43, 0], [0.12, 0.12, 0.12]);
            var e = ab2.build('arm', true); e.setLocalPosition(ax, 1.3, 0); w.root.addChild(e); return e;
        });
        var ab = this.B(); ab.add('box', M.post, [0, 0, 0.32], [0.05, 0.05, 0.7]); ab.add('box', M.axeHead, [0, 0, 0.68], [0.04, 0.22, 0.18]);
        w.axe = ab.build('axe', true); w.axe.setLocalPosition(0.3, 1.1, 0.05); w.root.addChild(w.axe);
        w.carry = new pc.Entity('bundle');                                        // 3 kütüklük demet
        [[0, 0, 0], [0, 0.2, 0.17], [0, 0.2, -0.17]].forEach(function (o) { var l = self.logT.clone(); l.enabled = true; l.setLocalScale(0.5, 0.5, 0.5); l.setLocalPosition(o[0], o[1], o[2]); w.carry.addChild(l); });
        w.carry.enabled = false; w.carry.setLocalPosition(0, 0.95, 0.42); w.root.addChild(w.carry);
        this.put(w.root, w.x, 0, w.z); this.workers.push(w);
        return w;
    };

    // ---- Kamera ----
    G.initCamera = function () {
        var a = Math.max(0.3, window.innerWidth / Math.max(1, window.innerHeight));
        this.zMin = 5.5; this.zMax = Math.max(16, 21 / a); this.zoom = this.zoomT = clamp(Math.max(10, 14.5 / a), this.zMin, this.zMax);
        this.pan = new pc.Vec3(0, 0, 0); this.home = new pc.Vec3(0, 0, 0.8);
        this.back = this.cam.forward.clone().mulScalar(-80);
        this.applyCamera();
    };
    G.applyCamera = function () {
        var a = Math.max(0.3, window.innerWidth / Math.max(1, window.innerHeight));
        this.zMax = Math.max(16, 21 / a);
        this.zoomT = clamp(this.zoomT, this.zMin, this.zMax);
        var f = clamp((this.zMax - this.zoom) / (this.zMax - this.zMin), 0, 1);
        var hx = 12 * f + 2, hz = 7 * f + 1;
        this.pan.x = clamp(this.pan.x, -hx, hx); this.pan.z = clamp(this.pan.z, -hz, hz);
        this.cam.camera.orthoHeight = this.zoom;
        this.cam.setPosition(this.home.x + this.pan.x + this.back.x, this.back.y, this.home.z + this.pan.z + this.back.z);
    };

    G.bindInput = function () {
        var self = this, canvas = this.app.graphicsDevice.canvas, ptr = {}, count = 0, gest = { moved: 0, t0: 0, d0: 0, z0: 0 };
        canvas.style.touchAction = 'none';
        function dist() { var k = Object.keys(ptr); if (k.length < 2) return 0; var a = ptr[k[0]], b = ptr[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y); }
        canvas.addEventListener('pointerdown', function (e) {
            ptr[e.pointerId] = { x: e.clientX, y: e.clientY }; count = Object.keys(ptr).length; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* sentetik olay */ }
            if (count === 1) { gest.moved = 0; gest.t0 = performance.now(); }
            if (count === 2) { gest.d0 = dist(); gest.z0 = self.zoomT; gest.moved = 99; }
        });
        canvas.addEventListener('pointermove', function (e) {
            var p = ptr[e.pointerId]; if (!p) return;
            var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
            if (count === 1) {
                gest.moved += Math.abs(dx) + Math.abs(dy);
                if (gest.moved > 10) {
                    var upp = 2 * self.zoom / canvas.clientHeight, c = self.cam;
                    var r = c.right.clone(); r.y = 0; r.normalize(); var fw = c.forward.clone(); fw.y = 0; fw.normalize();
                    self.pan.x -= r.x * dx * upp + fw.x * dy * upp * 2 * -1; self.pan.z -= r.z * dx * upp + fw.z * dy * upp * 2 * -1;
                }
            } else if (count === 2) {
                var d = dist(); if (gest.d0 > 0 && d > 0) self.zoomT = clamp(gest.z0 * gest.d0 / d, self.zMin, self.zMax);
            }
        });
        function up(e) {
            if (!ptr[e.pointerId]) return;
            var wasOne = count === 1, tap = wasOne && gest.moved <= 10 && performance.now() - gest.t0 < 500;
            var pt = ptr[e.pointerId]; delete ptr[e.pointerId]; count = Object.keys(ptr).length;
            if (tap) self.tap(pt.x, pt.y);
        }
        canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
        canvas.addEventListener('wheel', function (e) { e.preventDefault(); self.zoomT = clamp(self.zoomT * Math.exp(e.deltaY * 0.0012), self.zMin, self.zMax); }, { passive: false });
        window.addEventListener('resize', function () { self.applyCamera(); });
    };

    G.tap = function (cx, cy) {
        var canvas = this.app.graphicsDevice.canvas, rect = canvas.getBoundingClientRect(), x = cx - rect.left, y = cy - rect.top, c = this.cam.camera;
        var a = c.screenToWorld(x, y, c.nearClip), b = c.screenToWorld(x, y, c.farClip), dir = b.clone().sub(a).normalize(), best = null, bd = 1e9;
        this.trees.forEach(function (t) {
            if (t.regrow > 0) return;
            var p = new pc.Vec3(t.x, 2.2 * t.sc, t.z), v = p.clone().sub(a), k = v.dot(dir), dist = v.sub(dir.clone().mulScalar(k)).length();
            if (dist < 1.7 && dist < bd) { bd = dist; best = t; }
        });
        if (best) { this.felled(best); this.sim.chop(); this.refreshHud(); }
    };
    G.felled = function (t) { t.regrow = this.REGROW; t.chop = 0; t.claim = null; this.burst(t.x, 0.7, t.z, 6, true); };

    // ===================== Güncelleme ve animasyonlar =====================
    G.update = function (dt, raw) {
        var s = this.sim, d = s.D;
        s.tick(Math.min(raw, 1));                       // üretim mantığı (değişmedi)
        this.saveTimer += dt; this.hudTimer += dt; this.time = (this.time || 0) + dt;
        if (this.saveTimer > 10) { this.saveTimer = 0; save(d); }
        if (this.hudTimer > 0.2) { this.hudTimer = 0; this.refreshHud(); }
        this.zoom += (this.zoomT - this.zoom) * Math.min(1, dt * 10); this.applyCamera(); this.far = this.zoom > 22;
        if (d.ordersDone > this.lastOrders) { this.lastOrders = d.ordersDone; this.orderTruck = true; this.popup('📋 Sipariş tamam! +₺' + fmt(this.lastReward), 3.5, 4.8, 2.2, '#9ff0b0'); this.burst(3.6, 2.4, 1.9, 6, 'spark'); }
        this.lastReward = d.orderReward;
        if (d.questIndex > this.lastQuest) { var qd = QUESTS[d.questIndex - 1]; this.lastQuest = d.questIndex; if (qd) this.popup('🎯 Görev tamam! +₺' + fmt(qd.reward), 3.5, 6.0, 0, '#ffe27a'); }
        this.adapt(raw);
        this.spawnVisuals(dt); this.applyTiers();
        this.animBelts(dt); this.animTrees(dt); this.animWorkers(dt); this.animSaw(dt);
        this.animTruck(dt); this.animStacks(dt); this.animParts(dt); this.dayNight(dt); this.animPops(dt);
    };

    // Uyarlanabilir kalite: kare süresi uzarsa çözünürlük ve gölge kalitesi düşer
    G.adapt = function (raw) {
        if (this.time < 5 || /noadapt/.test(location.search)) return;
        this.fpsAcc += raw; this.fpsN++;
        if (this.fpsAcc < 3) return;
        var avg = this.fpsAcc / this.fpsN; this.fpsAcc = 0; this.fpsN = 0;
        if (avg > 0.034 && this.qLevel < 2) {
            this.qLevel++;
            this.dev.maxPixelRatio = this.qLevel === 1 ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
            if (this.qLevel === 2) { this.sun.light.shadowResolution = 1024; this.sun.light.shadowDistance = 60; }
            this.app.resizeCanvas();
        }
    };

    var TIERC = ['#aab4bd', '#4fa3e8', '#f0bf3a', '#c079f5'], TIERN = ['Çelik', 'Mavi Çelik', 'Altın', 'Elmas'];
    function tierOf(l) { return Math.min(3, Math.floor(l / 3)); }
    G.applyTiers = function () {
        var d = this.sim.D, sig = d.axeLevel + '|' + d.sawLevel + '|' + d.truckLevel + '|' + this.workers.length;
        if (sig === this.tierSig) return; this.tierSig = sig;
        var M = this.M, c;
        c = new pc.Color().fromString(TIERC[tierOf(d.axeLevel)]); M.axeHead.diffuse = c; M.axeHead.update();
        var asc = 1 + 0.05 * Math.min(d.axeLevel, 8); this.workers.forEach(function (w) { w.axe.setLocalScale(asc, asc, asc); });
        var st = tierOf(d.sawLevel); c = new pc.Color().fromString(st ? TIERC[st] : '#e6ecf1'); M.bladeTier.diffuse = c; M.bladeTier.update();
        var bs = 1 + 0.012 * Math.min(d.sawLevel, 12); this.blade.setLocalScale(bs, bs, bs);
        this.sawLamps.forEach(function (l, k) { l.enabled = k < d.sawLevel; });
        M.lampG.diffuse = new pc.Color(0.2, 0.9, 0.3); M.lampG.emissive = new pc.Color(0.2, 0.95, 0.35); M.lampG.emissiveIntensity = 1.6; M.lampG.update();
        var tt = tierOf(d.truckLevel); M.truckCab.diffuse = new pc.Color().fromString(['#c8372d', '#2f6fc4', '#d9a521', '#8c4bd0'][tt]); M.truckCab.update();
        this.truckE.bar.enabled = d.truckLevel >= 3;
    };

    G.upFx = function (n) {
        var d = this.sim.D, pos = { 'İşçi Al': [-10, 2.8, 0, '👷 İşçi +' + 1], 'Balta': [-10, 2.8, 0, '🪓 Balta Sv ' + d.axeLevel], 'Testere': [3.5, 3.6, 0, '🪚 Testere Sv ' + d.sawLevel], 'Depo': [12.4, 4.6, 0, '📦 Depo Sv ' + d.storageLevel], 'Sevkiyat': [12.4, 3.0, 5.6, '🚚 Sevkiyat Sv ' + d.truckLevel] }[n];
        if (!pos) return; this.popup(pos[3], pos[0], pos[1], pos[2], '#b5f5c0'); this.burst(pos[0], pos[1] - 1.2, pos[2], 8, 'spark');
    };

    G.spawnVisuals = function (dt) {
        var s = this.sim, d = s.D, i;
        // kütük platformundaki yığın gerçek d.logs değerine bağlı
        var want = d.logs < 0.5 ? 0 : clamp(Math.ceil(d.logs / YARD_CAP * this.deck.length), 1, this.deck.length);
        for (i = 0; i < this.deck.length; i++) this.deck[i].enabled = i < want;
        // banta giren kütük = testerenin fiilen tükettiği kütük (d.totalLogs - d.logs)
        var cons = Math.max(0, d.totalLogs - d.logs);
        if (this.lastCons === undefined) this.lastCons = cons;
        this.pendingBelt = Math.min(30, this.pendingBelt + Math.max(0, cons - this.lastCons)); this.lastCons = cons;
        var tail = 1e9; for (i = 0; i < this.logs.length; i++) tail = Math.min(tail, this.logs[i].x);
        if (this.pendingBelt >= 1 && this.logs.length < 24 && tail > this.BELT0 + 1.5) {
            this.pendingBelt -= 1;
            var l = this.logT.clone(); l.enabled = true; this.put(l, this.BELT0 + 0.1, 0.9, 0);
            this.logs.push({ e: l, x: this.BELT0 + 0.1, p1: false });
            this.burst(this.BELT0 - 0.6, 0.9, 0, 1, 'dust'); this.deckPop = 1;
        }
        this.soldSinceTruck += Math.max(0, d.totalPlanksSold - this.lastSold); this.lastSold = d.totalPlanksSold;
        var R = d.roles, vr = [], nh = Math.min(R.hauler, 3);
        if (R.operator > 0) vr.push('operator'); if (R.shipper > 0) vr.push('shipper');
        for (i = 0; i < nh; i++) vr.push('hauler');
        for (i = 0; i < R.forester && vr.length < 12; i++) vr.push('forester');
        this.visRoles = vr;
        while (this.workers.length < vr.length) this.makeWorker(this.workers.length);
        var pw = d.forestLogs < 0.5 ? 0 : clamp(Math.ceil(d.forestLogs / FOREST_CAP * this.pileLogs.length), 1, this.pileLogs.length);
        for (i = 0; i < this.pileLogs.length; i++) this.pileLogs[i].enabled = i < pw;
    };

    G.scroll = function (mat, dist) {
        if (dist === 0) return;
        mat.diffuseMapOffset.x = (mat.diffuseMapOffset.x - dist / 1.4) % 1000; mat.update();
    };

    G.spawnPlank = function (dz, dx) {
        if (this.planksV.length >= 26) return;
        var p = this.plankT.clone(); p.enabled = true; var x = this.BELT1 - 0.2 + (dx || 0); this.put(p, x, 1.1, dz);
        this.planksV.push({ e: p, x: x, y: 1.1, vy: 0, z: dz });
    };

    G.animBelts = function (dt) {
        var s = this.sim, d = s.D, i, SX = this.SAWX, cutting = false, BV = 4.2;
        this.logs.sort(function (a, b) { return b.x - a.x; });
        var boost = clamp(this.pendingBelt * 0.35 + this.logs.length * 0.18, 0, 2.6);      // kütük çoksa bant ve kesim hızlanır
        for (i = 0; i < this.logs.length; i++) {
            var lg = this.logs[i], front = lg.x + 0.65, inCut = front > SX && lg.x - 0.65 < SX;
            var v = inCut ? 1.1 + boost : BV;
            if (!inCut && front > SX - 1.0 && lg.x < SX) v = Math.min(BV, 1.6 + boost);   // bıçağa yaklaşırken yavaşlar
            var nx = lg.x + v * dt;
            if (i > 0) nx = Math.min(nx, this.logs[i - 1].x - 1.45);
            lg.x = Math.max(lg.x, nx);
            lg.e.setLocalPosition(lg.x, 0.9, 0);
            if (inCut) { cutting = true; var cp = clamp((lg.x - (SX - 0.65)) / 1.3, 0, 1); lg.e.setLocalScale(1 - 0.15 * cp, 1, 1);
                if (!lg.p1 && cp > 0.5) { lg.p1 = true; this.spawnPlank(-0.2, 0); } }
            if (lg.x >= SX + 0.7) {
                if (!lg.p1) this.spawnPlank(-0.2, 0);
                for (var pn = 1; pn < PLANKS_PER_LOG; pn++) this.spawnPlank(0.2, -0.15);
                this.burst(SX + 0.5, 1.0, 0.5, 4, false); lg.e.destroy(); this.logs.splice(i, 1); i--;
            }
        }
        this.cutting = cutting;
        for (i = this.planksV.length - 1; i >= 0; i--) {
            var pk = this.planksV[i];
            if (pk.y > 0.72 || pk.vy > 0) { pk.vy -= 9.5 * dt; pk.y += pk.vy * dt; if (pk.y <= 0.72) { pk.y = 0.72; pk.vy = pk.vy < -1.5 ? -pk.vy * 0.25 : 0; } }
            pk.x += (pk.y > 0.74 ? 1.2 : 2.2) * dt;
            pk.e.setLocalPosition(pk.x, pk.y, pk.z); pk.e.setLocalEulerAngles(0, 0, pk.y > 0.74 ? -12 : 0);
            if (pk.x >= this.BELT2 - 0.3) { pk.e.destroy(); this.planksV.splice(i, 1); this.pop = 1; this.burst(this.BELT2 + 0.2, 0.9, pk.z, 1, false); }
        }
        // bant yalnızca malzeme akarken döner; üretim durunca durur
        this.scroll(this.M.beltA, this.logs.length > 0 || s.sawActive ? BV * dt : 0);
        this.scroll(this.M.beltB, this.planksV.length > 0 ? 2.2 * dt : 0);
    };

    G.animTrees = function (dt) {
        var tm = this.time || 0, self = this, R = this.REGROW, FALL = 0.8, GROW = 3.2;
        this.trees.forEach(function (t) {
            if (t.regrow > 0) t.regrow = Math.max(0, t.regrow - dt);
            var r = t.regrow;
            if (r > R - FALL) { var a = Math.pow((R - r) / FALL, 2) * 88; t.m.enabled = true; t.fall = true; t.e.setLocalEulerAngles(0, 0, t.dir * Math.min(88, a)); t.m.setLocalScale(t.sc, t.sc, t.sc); t.notch.enabled = false; }
            else if (r > GROW) {
                if (t.fall) {                                                              // yere çarpma: gövde yerde kütüğe dönüşür
                    t.fall = false; t.tk = 1; t.tage = 0; t.tclaim = t.tclaim || null;
                    t.trunk.setLocalPosition(t.x - t.dir * 1.9, 0.3, t.z); t.trunk.setLocalScale(1, 1, 1);
                    self.burst(t.x - t.dir * 2.4, 0.3, t.z, 7, false); self.burst(t.x - t.dir * 2.4, 0.5, t.z, 4, true); self.burst(t.x - t.dir * 3.2, 0.6, t.z, 3, true);
                }
                t.m.enabled = false; t.notch.enabled = false;
            }
            else if (r > 0) { var g = smooth(1 - r / GROW), k = t.sc * (0.12 + 0.88 * g); t.m.enabled = true; t.e.setLocalEulerAngles(0, 0, 0); t.m.setLocalScale(k, k, k); t.notch.enabled = false; }
            else {
                t.m.enabled = true; t.m.setLocalScale(t.sc, t.sc, t.sc);
                if (t.shake > 0) { t.shake = Math.max(0, t.shake - dt * 3); t.e.setLocalEulerAngles(0, 0, Math.sin(tm * 38) * 2.2 * t.shake); } else t.e.setLocalEulerAngles(0, 0, 0);
                t.notch.enabled = t.chop > 0;
                if (t.chop > 0) t.notch.setLocalScale(0.5 + t.chop * 1.1, 0.6 + t.chop * 0.9, 1);
            }
            if (t.tk > 0) {                                                                 // yerdeki gövde
                if (!t.tclaim) { t.tage += dt; if (t.tage > 5) t.tk = Math.max(0, t.tk - dt * 0.6); }
                if (r <= GROW) { t.tk = 0; t.tclaim = null; }
            }
            if (t.tk > 0.02) { t.trunk.enabled = true; t.trunk.setLocalScale(t.tk, 0.5 + 0.5 * t.tk, 0.5 + 0.5 * t.tk); } else t.trunk.enabled = false;
            if (t.claim && (t.claim.tree !== t)) { t.claim = null; t.chop = 0; }
        });
    };

    G.moveTo = function (w, tx, tz, speed, dt) {
        var dx = tx - w.x, dz = tz - w.z, dist = Math.hypot(dx, dz);
        if (dist < 0.08) return true;
        var st = Math.min(dist, speed * dt); w.x += dx / dist * st; w.z += dz / dist * st;
        var yaw = Math.atan2(dx, dz) * 57.2958, dy = ((yaw - w.yaw + 540) % 360) - 180; w.yaw += dy * Math.min(1, dt * 12);
        w.phase += dt * 11; w.walking = true;
        return false;
    };

    G.poseWorker = function (w, axeA, lean, mode) {
        var carrying = w.carry.enabled;
        w.axe.enabled = w.role === 'forester' && !carrying;
        w.root.setLocalPosition(w.x, w.walking ? Math.abs(Math.sin(w.phase)) * 0.06 : 0, w.z); w.root.setLocalEulerAngles(lean, w.yaw, 0);
        if (this.far) return;
        var sw = w.walking ? Math.sin(w.phase) * 34 : 0, aL, aR, st = w.state, tm = this.time || 0;
        w.legs[0].setLocalEulerAngles(sw, 0, 0); w.legs[1].setLocalEulerAngles(-sw, 0, 0);
        if (carrying) { aL = aR = -78 + Math.sin(w.phase * 0.5) * 3; }
        else if (mode === 'work') { aL = -55 + Math.sin(tm * 3 + w.phase) * 6; aR = -60 + Math.sin(tm * 2.3) * 6; }
        else if (mode === 'signal') { aL = -20; aR = -150 + Math.sin(tm * 6) * 18; }
        else if (st === 'chop' || st === 'buck') { aR = -50 + axeA * 0.6; aL = aR * 0.85; }
        else { aL = -sw * 0.8; aR = w.role === 'forester' ? -22 + sw * 0.35 : sw * 0.8; }
        w.arms[0].setLocalEulerAngles(aL, 0, 0); w.arms[1].setLocalEulerAngles(aR, 0, 0);
        w.axe.setLocalEulerAngles(axeA, 0, 0);
    };
    G.faceTo = function (w, tx, tz, dt) { var yaw = Math.atan2(tx - w.x, tz - w.z) * 57.2958; w.yaw += (((yaw - w.yaw + 540) % 360) - 180) * Math.min(1, dt * 8); };

    G.animWorkers = function (dt) {
        var d = this.sim.D, full = d.forestLogs >= FOREST_CAP - 0.5, self = this, hasH = d.roles.hauler > 0, s = this.sim;
        this.workers.forEach(function (w, idx) {
            var role = self.visRoles[idx]; w.root.enabled = !!role; if (!role) return;
            if (w.role !== role) {                                                       // görev değişti: eski işi bırak
                if (w.tree) { if (w.tree.claim === w) w.tree.claim = null; if (w.tree.tclaim === w) w.tree.tclaim = null; w.tree = null; }
                w.role = role; w.state = role === 'forester' ? 'seek' : 'hidle'; w.carry.enabled = false; w.t = 0;
            }
            w.walking = false; var axeA = -35, lean = 0, mode = '';
            if (role === 'operator') {
                if (self.moveTo(w, self.OPX, self.OPZ, 1.5, dt)) { self.faceTo(w, self.SAWX, 0.4, dt); mode = s.sawActive ? 'work' : ''; lean = s.sawActive ? -3 : 0; }
            } else if (role === 'shipper') {
                var loading = self.truck.state === 'load';
                var tx = loading ? self.truck.x + 1.0 : 16.9, tz = loading ? 7.5 : 3.6;
                if (self.moveTo(w, tx, tz, 2.2, dt)) { self.faceTo(w, loading ? self.truck.x + 1.0 : 15.6, loading ? 5.6 : 2.4, dt); mode = loading ? 'signal' : ''; }
            } else if (role === 'hauler') {
                if (w.state === 'hidle') { if (d.forestLogs >= 1 && d.logs < YARD_CAP - 0.5) w.state = 'hgo'; else self.moveTo(w, -10.4, -1.5 + (idx % 3) * 0.5, 1.2, dt); }
                if (w.state === 'hgo') { if (d.forestLogs < 0.5) w.state = 'hidle'; else if (self.moveTo(w, -11.0, -0.4 + (idx % 3) * 0.4, 2.4, dt)) { w.state = 'hload'; w.t = 0; } }
                if (w.state === 'hload') { w.t += dt; lean = 10; axeA = -20; self.faceTo(w, -11.9, 0, dt); if (w.t > 0.7) { w.carry.enabled = true; w.state = 'hhaul'; } }
                if (w.state === 'hhaul') { if (self.moveTo(w, -8.2, -0.9 + (idx % 4) * 0.55, 2.0, dt)) { w.carry.enabled = false; self.burst(-7.6, 0.4, w.z, 2, true); w.state = 'hidle'; } }
            } else {
            if (w.state === 'seek' || w.state === 'idle') {
                var best = null, bd = 1e9, mode2 = 0;
                if (!full) {
                    self.trees.forEach(function (t) { if (t.tk > 0.9 && !t.tclaim) { var dd = Math.hypot(t.x - t.dir * 1.9 - w.x, t.z - w.z); if (dd < bd) { bd = dd; best = t; mode2 = 2; } } });
                    if (!best) self.trees.forEach(function (t) { if (t.regrow <= 0 && !t.claim) { var dd = Math.hypot(t.x - w.x, t.z - w.z); if (dd < bd) { bd = dd; best = t; mode2 = 1; } } });
                }
                if (best) { if (mode2 === 2) best.tclaim = w; else best.claim = w; w.tree = best; w.mode = mode2; w.state = 'walk'; } else w.state = 'idle';
                if (w.state === 'idle') self.moveTo(w, -9.4 + (idx % 3) * 0.7, -2.0 + Math.floor(idx / 3) * 0.6, 1.2, dt);
            }
            if (w.state === 'walk') {
                var t = w.tree;
                if (!t) w.state = 'seek';
                else if (w.mode === 1) {
                    if (t.regrow > 0) { t.claim = null; w.state = 'seek'; }
                    else if (self.moveTo(w, t.x + 1.0, t.z + 0.15, 2.4, dt)) { w.state = 'chop'; w.t = 0; w.strike = 0; }
                } else {
                    if (t.tk <= 0.02) { t.tclaim = null; w.state = 'seek'; }
                    else if (self.moveTo(w, t.x - t.dir * 1.9, t.z + 0.75, 2.4, dt)) { w.state = 'buck'; w.t = 0; w.strike = 0; w.hits = 0; }
                }
            }
            if (w.state === 'chop') {
                var tr = w.tree;
                if (!tr || tr.regrow > 0) { if (tr) tr.claim = null; w.state = 'seek'; }
                else {
                    w.t += dt; var dx = tr.x - w.x, dz = tr.z - w.z; var yaw = Math.atan2(dx, dz) * 57.2958; w.yaw += (((yaw - w.yaw + 540) % 360) - 180) * Math.min(1, dt * 10);
                    var ph = (w.t % 0.5) / 0.5;
                    axeA = ph < 0.7 ? lerp(-35, -95, smooth(ph / 0.7)) : lerp(-95, 42, (ph - 0.7) / 0.3);
                    lean = ph < 0.7 ? -8 * smooth(ph / 0.7) : lerp(-8, 20, (ph - 0.7) / 0.3); tr.chop = clamp(w.t / 1.6, 0, 1);
                    if (ph < w.strike) { self.burst(tr.x + 0.4, 0.9, tr.z, 4, true); self.burst(tr.x + 0.4, 0.9, tr.z, 1, 'dust'); tr.shake = 1; }
                    w.strike = ph;
                    if (w.t > 1.6) { self.felled(tr); tr.tclaim = w; w.mode = 2; w.state = 'fallwait'; w.t = 0; }
                }
            }
            if (w.state === 'fallwait') { w.t += dt; axeA = -20; lean = -3; if (w.t > 0.95) w.state = 'walk'; }
            if (w.state === 'buck') {
                var tb = w.tree, bx = tb.x - tb.dir * 1.9;
                w.t += dt; var yb = Math.atan2(bx - w.x, tb.z - w.z) * 57.2958; w.yaw += (((yb - w.yaw + 540) % 360) - 180) * Math.min(1, dt * 10);
                var pb = (w.t % 0.55) / 0.55;
                axeA = pb < 0.7 ? lerp(-35, -95, smooth(pb / 0.7)) : lerp(-95, 42, (pb - 0.7) / 0.3);
                lean = pb < 0.7 ? -6 * smooth(pb / 0.7) : lerp(-6, 16, (pb - 0.7) / 0.3);
                if (pb < w.strike) { w.hits++; self.burst(bx + (w.hits - 2) * 0.5, 0.6, tb.z, 4, true); self.burst(bx + (w.hits - 2) * 0.5, 0.6, tb.z, 1, 'dust'); }
                w.strike = pb; tb.tk = Math.max(1 - w.hits / 3, tb.tk - dt * 1.5);
                if (w.hits >= 3) { tb.tk = 0; tb.tclaim = null; w.carry.enabled = true; w.state = 'haul'; }
            }
            if (w.state === 'haul') {
                // taşıyıcı varsa kesilen kütükler kesim alanındaki yığına, yoksa işçi kendisi fabrikaya taşır
                var dtx = hasH ? -10.9 : -8.2, dtz = hasH ? -0.5 + (idx % 4) * 0.4 : -0.9 + (idx % 4) * 0.55;
                if (self.moveTo(w, dtx, dtz, 2.0, dt)) { w.carry.enabled = false; self.burst(dtx + 0.6, 0.4, w.z, 2, true); self.burst(dtx + 0.6, 0.4, w.z, 1, 'dust'); w.state = 'seek'; }
            }
            }
            self.poseWorker(w, axeA, lean, mode);
        });
    };

    G.animSaw = function (dt) {
        var s = this.sim, tm = this.time || 0, working = s.sawActive || this.logs.length > 0, cut = this.cutting;
        var target = cut ? 1500 : (working ? 650 : 0);                                      // üretim durunca bıçak da durur
        this.bladeV = (this.bladeV || 0) + (target - (this.bladeV || 0)) * Math.min(1, dt * (target > this.bladeV ? 6 : 2.5));
        if (this.bladeV > 1) this.blade.rotateLocal(0, 0, -this.bladeV * dt);
        this.blade.setLocalPosition(this.SAWX, 1.3 + (cut ? Math.sin(tm * 70) * 0.012 : 0), cut ? Math.sin(tm * 53) * 0.008 : 0);
        if (cut) {
            var k = this.far ? 2 : 1;
            this.dust += dt;
            while (this.dust > 0.05 * k) { this.dust -= 0.05 * k; this.burst(this.SAWX + 0.05, 0.98, 0.5, 1, false); }
            this.sparkT2 += dt; if (this.sparkT2 > 0.09 * k) { this.sparkT2 = 0; this.burst(this.SAWX + 0.15, 0.9, 0.5, 1, 'spark'); }
        }
        var sm = this.smoke, i;
        for (i = 0; i < sm.length; i++) {
            var p = sm[i];
            if (s.sawActive || p.t > 0) { p.t += dt; if (p.t > 3) p.t = s.sawActive ? 0 : -1; }
            var on = p.t > 0 && p.t <= 3;
            p.e.enabled = on;
            if (on) { var kk = p.t / 3; p.e.setPosition(5.2 + kk * 1.1, 5.6 + kk * 2.8, -1.3 - kk * 0.6); var sc = (0.3 + kk * 1.0) * (1 - kk * 0.5); p.e.setLocalScale(sc, sc, sc); }
        }
    };

    G.burst = function (x, y, z, n, kind) {
        kind = kind === true ? 'chip' : (kind || 'dust');
        for (var i = 0; i < this.parts.length && n > 0; i++) {
            var p = this.parts[i]; if (p.life > 0 || p.kind !== kind) continue;
            var sp = kind === 'spark' ? 2.2 : 1;
            p.life = (kind === 'spark' ? 0.3 : 0.5) + Math.random() * 0.5; p.vx = (Math.random() - 0.3) * 2.4 * sp; p.vy = (1.4 + Math.random() * 2.2) * (kind === 'dust' ? 0.8 : 1); p.vz = (Math.random() - 0.1) * 2.6 * sp;
            p.e.enabled = true; p.e.setPosition(x, y, z); p.e.setLocalScale(1, 1, 1); n--;
        }
    };
    G.puff = function (x, y, z) {
        for (var i = 0; i < this.puffs.length; i++) { var p = this.puffs[i]; if (p.t < 0) { p.t = 0; p.x = x; p.y = y; p.z = z; p.e.enabled = true; return; } }
    };
    G.animParts = function (dt) {
        var i, tm = this.time || 0;
        for (i = 0; i < this.parts.length; i++) {
            var p = this.parts[i]; if (p.life <= 0) continue;
            p.life -= dt; p.vy -= (p.kind === 'dust' ? 3 : 9) * dt; if (p.kind === 'dust') { p.vx *= 0.97; p.vz *= 0.97; }
            var q = p.e.getPosition(); p.e.setPosition(q.x + p.vx * dt, Math.max(0.03, q.y + p.vy * dt), q.z + p.vz * dt);
            if (p.life <= 0) p.e.enabled = false; else { var k = Math.min(1, p.life * 3); p.e.setLocalScale(k, k, k); }
        }
        for (i = 0; i < this.puffs.length; i++) {
            var f = this.puffs[i]; if (f.t < 0) continue;
            f.t += dt; if (f.t > 1.1) { f.t = -1; f.e.enabled = false; continue; }
            var u = f.t / 1.1, sc = 0.12 + u * 0.5; f.e.setPosition(f.x + u * 0.6, f.y + u * 1.4, f.z); f.e.setLocalScale(sc, sc, sc);
        }
        for (i = 0; i < this.motes.length && !this.far; i++) {
            var m = this.motes[i]; m.x += Math.sin(tm * 0.3 + m.ph) * 0.25 * dt + 0.15 * dt; m.y += Math.sin(tm * 0.5 + m.ph * 2) * 0.1 * dt; if (m.x > 24) m.x = -9;
            m.e.setPosition(m.x, m.y, m.z + Math.sin(tm * 0.2 + m.ph) * 1.5);
        }
    };

    G.animTruck = function (dt) {
        var T = this.truck, te = this.truckE, f = this.fork, tm = this.time || 0, DOCK = this.DOCKX - 0.55, trips = 3, TL = 3.2, RET = 1.0, d = this.sim.D, self = this;
        var HX = 15.6, HZ = 2.4, SX = [10.7, 12.4, 14.1], CX = [-0.4, 0.95, 2.3];
        if (T.state === 'idle') {
            if (this.soldSinceTruck >= 8 || this.orderTruck) {
                this.soldSinceTruck = 0; this.orderTruck = false; T.state = 'in'; te.cargo.forEach(function (c) { c.enabled = false; });
                var fl = this.sim.D.planks / this.sim.storageCap; this.order3 = [0, 1, 2].sort(function (a, b) { return clamp(fl * 3 - b, 0, 1) - clamp(fl * 3 - a, 0, 1) || a - b; });
            }
        } else if (T.state === 'in') { T.x = Math.max(DOCK, T.x - 10 * dt); if (T.x <= DOCK) { T.state = 'load'; T.t = 0; } }
        else if (T.state === 'load') {
            T.t += dt;
            if (T.t >= trips * TL + RET + 0.2) { T.state = 'out'; var earned = d.totalEarned - this.lastEarned; this.lastEarned = d.totalEarned; this.popup('+₺' + fmt(earned), this.DOCKX, 3.6, 5.6, '#ffd35a'); this.burst(this.DOCKX, 1.2, 5.6, 4, 'spark'); }
        }
        else if (T.state === 'out') { T.x += 10 * dt; if (T.x > 31) { T.state = 'idle'; T.x = 31; te.cargo.forEach(function (c) { c.enabled = false; }); } }
        var moving = T.state === 'in' || T.state === 'out';
        te.setLocalPosition(T.x, moving ? Math.abs(Math.sin(tm * 22)) * 0.025 : 0, 5.6);
        te.enabled = T.x < 30.5;
        if (moving || T.state === 'load') { this.puffT += dt; if (this.puffT > (moving ? 0.16 : 0.45)) { this.puffT = 0; this.puff(T.x - 1.5, 2.25, 5.35); } }
        // forklift: depodan palet alır, kamyona yükler (sipariş tamamlanınca)
        var fx = HX, fz = HZ, fyaw = 0, fy = 0.35, pallet = false, ZT = 3.4, ZP = 2.3;
        if (T.state === 'load') {
            if (T.t < trips * TL) {
                var trip = Math.floor(T.t / TL), p = (T.t - trip * TL) / TL, si = this.order3[trip], sx = SX[si], bx = T.x + CX[trip];
                var x0 = trip === 0 ? HX : T.x + CX[trip - 1], z0 = trip === 0 ? HZ : ZT;
                if (p < 0.18) { var u0 = smooth(p / 0.18); fx = lerp(x0, sx, u0); fz = lerp(z0, ZT, u0); fyaw = 180 * u0; fy = 0.32; }
                else if (p < 0.32) { var u1 = smooth((p - 0.18) / 0.14); fx = sx; fz = lerp(ZT, ZP, u1); fyaw = 180; fy = 0.32; }
                else if (p < 0.44) { var u2 = smooth((p - 0.32) / 0.12); fx = sx; fz = ZP; fyaw = 180; fy = lerp(0.32, 0.7, u2); pallet = true; this.dip[si] = Math.max(this.dip[si], 1); }
                else if (p < 0.56) { var u3 = smooth((p - 0.44) / 0.12); fx = sx; fz = lerp(ZP, ZT, u3); fyaw = 180; fy = lerp(0.7, 0.55, u3); pallet = true; }
                else if (p < 0.82) { var u4 = (p - 0.56) / 0.26; fx = lerp(sx, bx, smooth(u4)); fz = ZT; fyaw = 180 * (1 - smooth(clamp(u4 / 0.6, 0, 1))); fy = 0.55; pallet = true; }
                else if (p < 0.9) { var u5 = smooth((p - 0.82) / 0.08); fx = bx; fz = ZT; fy = lerp(0.55, 1.35, u5); pallet = true; }
                else { var u6 = smooth((p - 0.9) / 0.1); fx = bx; fz = ZT; fy = lerp(1.35, 1.0, u6); pallet = false; if (!te.cargo[trip].enabled) { te.cargo[trip].enabled = true; this.burst(bx, 1.3, 5.6, 4, false); } }
            } else {                                                                         // yük bitti: forklift park yerine döner
                var q = smooth(clamp((T.t - trips * TL) / RET, 0, 1)), lx = T.x + CX[trips - 1];
                fx = lerp(lx, HX, q); fz = lerp(ZT, HZ, q); fy = lerp(1.0, 0.35, q);
            }
        }
        var fmoved = Math.abs(fx - this.fprev[0]) + Math.abs(fz - this.fprev[1]) + Math.abs(fyaw - this.fprev[2]) > 0.004; this.fprev[0] = fx; this.fprev[1] = fz; this.fprev[2] = fyaw;
        if (fmoved) { this.fpuffT += dt; if (this.fpuffT > 0.3) { this.fpuffT = 0; this.puff(fx, 1.0, fz - 1.0); } }
        f.root.setLocalPosition(fx, 0.08, fz); f.root.setLocalEulerAngles(0, fyaw, 0); f.car.setLocalPosition(0, fy, 1.1); f.pallet.enabled = pallet;
        // uyarı lambası: makineler çalışırken yanıp söner
        var on = (this.sim.sawActive || fmoved || T.state === 'load') && Math.floor(tm * 3) % 2 === 0, M = this.M;
        if (this.beaconOn !== on) { this.beaconOn = on; M.beacon.emissiveIntensity = on ? 3 : 0; M.beacon.update(); }
    };

    G.animStacks = function (dt) {
        var s = this.sim, fill = s.D.planks / s.storageCap, bounce = 1 + 0.06 * Math.sin(Math.min(1, this.pop) * Math.PI); this.pop = Math.max(0, this.pop - dt * 3);
        for (var k = 0; k < this.stacks.length; k++) {
            this.dip[k] = Math.max(0, this.dip[k] - dt * 0.35);
            var h = Math.max(0, clamp(fill * 3 - k, 0, 1) * 1.9 - 0.5 * this.dip[k]);
            if (h < 0.03) { this.stacks[k].enabled = false; continue; }
            this.stacks[k].enabled = true; this.stacks[k].setLocalScale(1, h * bounce, 1);
        }
    };

    G.dayNight = function (dt) {
        var d = this.sim.D, M = this.M;
        var day = clamp(0.55 + 0.6 * Math.sin(d.playTime / 240 * TAU), 0, 1);
        this.sun.light.intensity = 0.2 + 1.3 * day;
        this.sun.light.color = new pc.Color(0.45 + 0.55 * day, 0.52 + 0.44 * day, 0.9 - 0.05 * day);
        this.fill.light.intensity = 0.15 + 0.25 * (1 - day);
        this.cam.camera.clearColor = new pc.Color(0.04 + 0.51 * day, 0.06 + 0.69 * day, 0.14 + 0.76 * day);
        this.app.scene.ambientLight = new pc.Color(0.2 + 0.42 * day, 0.22 + 0.44 * day, 0.32 + 0.42 * day);
        this.nightTimer += dt;
        if (this.nightTimer > 0.3) {
            this.nightTimer = 0; var glow = clamp((0.6 - day) * 3, 0, 1);
            M.win.emissiveIntensity = glow * 1.6; M.win.update(); M.lamp.emissiveIntensity = glow * 2; M.lamp.update();
            this.lamps.forEach(function (l) { l.light.intensity = glow * 2.2; });
        }
    };

    // ===================== Arayüz =====================
    G.buildHud = function () {
        var self = this, sim = this.sim;
        var css = document.createElement('style');
        css.textContent =
            ':root{--bg:rgba(18,32,24,.78);--bd:rgba(255,255,255,.12);--ac:#f5b83d;--gr:#4cc072;--tx:#f4f7f2}' +
            '.we,.we *{box-sizing:border-box}' +
            '.we{position:fixed;left:0;right:0;z-index:10;color:var(--tx);font-family:ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:700;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;pointer-events:none}' +
            '#we-top{top:0;padding:calc(env(safe-area-inset-top) + 8px) 10px 0}' +
            '.we-row{display:flex;gap:6px}.we-pill{flex:1;min-width:0;background:var(--bg);border:1px solid var(--bd);border-radius:14px;padding:6px 10px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}' +
            '.we-pill.money{flex:1.3}.we-pill .v{font-size:clamp(15px,4.6vw,21px);font-variant-numeric:tabular-nums;white-space:nowrap}.we-pill .l{font-size:10px;opacity:.65;letter-spacing:.04em;text-transform:uppercase}' +
            '.we-pill.money .v{color:var(--ac)}.we-bar{height:4px;background:rgba(255,255,255,.14);border-radius:3px;margin-top:4px;overflow:hidden}.we-bar i{display:block;height:100%;background:var(--gr);width:0;border-radius:3px;transition:width .2s}' +
            '.we-goals{margin-top:6px;background:var(--bg);border:1px solid var(--bd);border-radius:14px;padding:7px 10px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);font-size:clamp(11px,3.1vw,13px)}' +
            '.we-goals .g{display:flex;justify-content:space-between;gap:8px;white-space:nowrap}.we-goals .g span:first-child{overflow:hidden;text-overflow:ellipsis}.we-goals .r{color:var(--ac)}' +
            '.we-goals .we-bar{margin:3px 0 6px}.we-goals .we-bar:last-child{margin-bottom:0}.we-goals .we-bar i{background:var(--ac)}' +
            '.we-info{margin-top:6px;display:inline-block;background:rgba(0,0,0,.38);border-radius:10px;padding:3px 9px;font-size:11px;opacity:.9}' +
            '#we-status{display:none;margin:6px 0 0 6px;background:rgba(214,90,50,.88);border-radius:10px;padding:4px 10px;font-size:12px}' +
            '#we-bot{bottom:0;padding:6px 0 calc(env(safe-area-inset-bottom) + 8px);background:linear-gradient(transparent,rgba(10,20,14,.55) 40%)}' +
            '#we-cards{display:flex;gap:8px;overflow-x:auto;padding:4px 10px;pointer-events:auto;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch;scrollbar-width:none}#we-cards::-webkit-scrollbar{display:none}' +
            '.we-card{flex:0 0 auto;width:min(160px,calc((100vw - 28px) / 2.45));scroll-snap-align:start;border:1px solid var(--bd);border-radius:18px;background:linear-gradient(#2b4b36,#1b3023);color:var(--tx);padding:8px;text-align:left;display:flex;flex-direction:column;gap:3px;box-shadow:0 4px 12px rgba(0,0,0,.35);cursor:pointer;position:relative;transition:transform .12s,box-shadow .2s}' +
            '.we-card .art{height:50px;display:flex;align-items:center;justify-content:center;border-radius:12px;background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.18),rgba(0,0,0,.18))}.we-card .art svg{height:46px;width:46px}' +
            '.we-card .n{font-size:12px;letter-spacing:.06em;margin-top:2px}.we-card .lv{font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:4px}.we-card .lv b{color:var(--ac);font-size:13px}.we-card .tr{font-size:9.5px;font-weight:700;border-radius:8px;padding:1px 6px;background:rgba(0,0,0,.35)}' +
            '.we-card .bar{height:5px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden}.we-card .bar i{display:block;height:100%;width:0;background:var(--gr);transition:width .25s}' +
            '.we-card .f{font-size:11px;opacity:.9;font-weight:600;min-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
            '.we-card .c{margin-top:2px;text-align:center;border:0;border-radius:11px;padding:7px 0;font:inherit;font-size:13px;background:linear-gradient(#f7c24f,#e09a1c);color:#2a1a00;box-shadow:0 2px 0 #9a6410;touch-action:manipulation}' +
            '.we-card .c:active{transform:translateY(1px);box-shadow:none}.we-card .c[disabled]{background:#4a4f4a;color:#b5b9b4;box-shadow:none}' +
            '.we-card.off .art svg{filter:saturate(.5)}.we-card:active{transform:scale(.98)}.we-card.warn{border-color:#ff6a50;animation:wePulse 1s infinite}.we-card .badge{display:none;position:absolute;top:-6px;right:8px;background:#e8452f;color:#fff;font-size:10px;border-radius:9px;padding:2px 7px}.we-card.warn .badge{display:block}' +
            '.we-card.flash{animation:weFlash .6s}@keyframes weFlash{0%{box-shadow:0 0 0 0 rgba(120,255,160,.9)}100%{box-shadow:0 0 0 14px rgba(120,255,160,0)}}@keyframes wePulse{50%{box-shadow:0 0 14px 2px rgba(255,90,60,.8)}}' +
            '@keyframes weShake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}.shake{animation:weShake .25s}' +
            '#we-status.crit{background:#d9381f;animation:wePulse 1s infinite;font-size:13px}' +
            '#we-modal{position:fixed;inset:0;z-index:20;display:none;background:rgba(0,0,0,.55);align-items:flex-end;justify-content:center;pointer-events:auto}#we-modal.on{display:flex}' +
            '#we-sheet{width:100%;max-width:520px;max-height:88vh;overflow-y:auto;-webkit-overflow-scrolling:touch;background:linear-gradient(#27422f,#14251a);border:1px solid var(--bd);border-radius:24px 24px 0 0;padding:16px 16px calc(env(safe-area-inset-bottom) + 16px);color:var(--tx);font-family:ui-rounded,system-ui,sans-serif;position:relative;animation:weUp .22s ease-out}@keyframes weUp{from{transform:translateY(60px);opacity:0}}' +
            '#we-sheet .x{position:absolute;right:12px;top:10px;width:36px;height:36px;border-radius:12px;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:18px}' +
            '#we-sheet .hero{display:flex;align-items:center;gap:14px}#we-sheet .big{width:96px;height:96px;border-radius:22px;background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.22),rgba(0,0,0,.25));display:flex;align-items:center;justify-content:center;flex:none}#we-sheet .big svg{width:80px;height:80px}.big.pop{animation:wePop .5s}@keyframes wePop{40%{transform:scale(1.18) rotate(-4deg)}}' +
            '#we-sheet h3{margin:0;font-size:20px}#we-sheet .sub{font-size:13px;opacity:.8;margin-top:3px}#we-sheet .tag{display:inline-block;margin-top:5px;border-radius:9px;padding:2px 9px;font-size:12px;background:rgba(0,0,0,.35)}' +
            '#we-sheet .desc{font-size:13px;opacity:.85;margin:12px 0 6px;font-weight:600;line-height:1.35}#we-sheet .bar{height:9px;border-radius:5px;background:rgba(255,255,255,.14);overflow:hidden;margin:6px 0 4px}#we-sheet .bar i{display:block;height:100%;width:0;background:var(--gr);transition:width .25s}' +
            '#we-sheet .row{display:flex;align-items:center;gap:6px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:14px}#we-sheet .row .l{flex:1;opacity:.85;font-weight:600}#we-sheet .row .a{opacity:.5}#we-sheet .row .nx{color:#7dff9d;min-width:56px;text-align:right}#we-sheet .row .nw{min-width:56px;text-align:right}' +
            '#we-sheet .chain{display:flex;gap:4px;margin-top:10px}#we-sheet .chip{flex:1;min-width:0;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:6px 4px;text-align:center;font-size:11px}#we-sheet .chip b{display:block;font-size:13px;margin-top:2px}#we-sheet .chip.bn{border-color:#ff6a50;background:rgba(232,69,47,.22)}' +
            '#we-sheet .cnote{font-size:13px;margin:8px 0 2px;opacity:.9}#we-sheet .cidle{font-size:12.5px;background:rgba(245,184,61,.18);border:1px solid #f5b83d;border-radius:10px;padding:6px 9px;margin:6px 0}#we-sheet .sec{font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.65;margin:12px 0 4px}' +
            '#we-sheet .srow{background:rgba(255,255,255,.06);border-radius:14px;padding:8px 10px;margin-bottom:6px}#we-sheet .srow.lock{opacity:.5}#we-sheet .st{display:flex;align-items:center;gap:8px}#we-sheet .nm{flex:1;display:flex;gap:8px;align-items:center;min-width:0}#we-sheet .nm span{font-size:22px}#we-sheet .nm small{display:block;font-size:11px;opacity:.65;font-weight:600}#we-sheet .nm b{font-size:14px}' +
            '#we-sheet .cnt{font-size:14px;min-width:42px;text-align:center}#we-sheet .cnt b{color:var(--ac);font-size:16px}#we-sheet .pm{width:40px;height:40px;border-radius:12px;border:0;background:rgba(255,255,255,.14);color:#fff;font-size:22px;font:700 22px system-ui;touch-action:manipulation}#we-sheet .pm:active{transform:scale(.93)}#we-sheet .pm[disabled]{opacity:.3}' +
            '#we-sheet .sstat{font-size:11.5px;opacity:.8;margin-top:5px;font-weight:600;line-height:1.35}#we-sheet .hire{display:flex;flex-wrap:wrap;gap:6px}#we-sheet .hire button{flex:1;min-width:46%;border:1px solid rgba(255,255,255,.18);border-radius:12px;background:rgba(255,255,255,.06);color:#fff;padding:9px 4px;font:inherit;font-size:13px}#we-sheet .hire button.on{background:rgba(245,184,61,.25);border-color:var(--ac);color:var(--ac)}' +
            '#we-sheet .warn{background:rgba(232,69,47,.2);border:1px solid #e8452f;border-radius:12px;padding:8px 10px;font-size:13px;margin-top:10px;display:none}#we-sheet .warn.on{display:block}' +
            '#we-sheet .slots{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin:8px 0}#we-sheet .slots span{aspect-ratio:1;border-radius:8px;background:rgba(255,255,255,.07);border:1px dashed rgba(255,255,255,.2);font-size:15px;display:flex;align-items:center;justify-content:center}#we-sheet .slots span.on{background:rgba(245,184,61,.22);border:1px solid var(--ac)}' +
            '#we-sheet .buy{margin-top:14px;width:100%;border:0;border-radius:16px;padding:14px 0;font:inherit;font-size:17px;background:linear-gradient(#f7c24f,#e09a1c);color:#2a1a00;box-shadow:0 3px 0 #9a6410;touch-action:manipulation}#we-sheet .buy:active{transform:translateY(2px);box-shadow:none}#we-sheet .buy[disabled]{background:#4a4f4a;color:#b5b9b4;box-shadow:none}' +
            '#we-sheet .ok{position:absolute;left:50%;top:14px;transform:translate(-50%,-30px);background:#2fa85a;color:#fff;border-radius:14px;padding:6px 16px;font-size:14px;opacity:0;pointer-events:none;transition:all .3s}#we-sheet .ok.on{opacity:1;transform:translate(-50%,0)}' +
            '.we-pop{position:fixed;left:0;top:0;z-index:11;pointer-events:none;font:800 clamp(15px,4.4vw,20px) ui-rounded,system-ui,sans-serif;color:#ffd35a;text-shadow:0 2px 6px rgba(0,0,0,.7),0 0 2px #000;white-space:nowrap;will-change:transform}' +
            '#we-zoom{position:fixed;right:10px;top:42%;display:flex;flex-direction:column;gap:6px;z-index:10;pointer-events:auto}' +
            '#we-zoom button{width:38px;height:38px;border-radius:12px;border:1px solid var(--bd);background:var(--bg);color:var(--tx);font:700 20px system-ui;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}' +
            '#we-rep{top:28%;left:7%;right:7%;background:linear-gradient(#27422f,#16281c);border:1px solid var(--bd);padding:22px 18px;border-radius:20px;text-align:center;display:none;font-size:clamp(14px,4vw,19px);pointer-events:auto;box-shadow:0 10px 40px rgba(0,0,0,.5);line-height:1.5}' +
            '#we-rep h2{margin:0 0 8px;color:var(--ac);font-size:1.25em}#we-rep .big{font-size:1.5em;color:var(--gr)}' +
            '#we-rep button{margin-top:14px;background:linear-gradient(#f7c24f,#e09a1c);color:#2a1a00;border:0;border-radius:14px;padding:11px 36px;font:inherit}';
        document.head.appendChild(css);
        function el(tag, cls, parent, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; (parent || document.body).appendChild(e); return e; }
        var top = el('div', 'we', null); top.id = 'we-top';
        var row = el('div', 'we-row', top);
        function pill(cls, label) { var p = el('div', 'we-pill ' + cls, row); el('div', 'l', p, label); var v = el('div', 'v', p); var bar = el('div', 'we-bar', p); var i = el('i', '', bar); return { v: v, bar: bar, fill: i }; }
        this.hMoney = pill('money', 'Para'); this.hLogs = pill('', 'Kütük'); this.hPlanks = pill('', 'Tahta');
        this.hMoney.bar.style.display = 'none';
        var goals = el('div', 'we-goals', top);
        this.gO = el('div', 'g', goals); this.gOb = el('div', 'we-bar', goals); this.gOf = el('i', '', this.gOb);
        this.gQ = el('div', 'g', goals); this.gQb = el('div', 'we-bar', goals); this.gQf = el('i', '', this.gQb);
        this.hInfo = el('div', 'we-info', top);
        this.hStatus = el('div', '', top); this.hStatus.id = 'we-status';
        var zoom = el('div', '', null); zoom.id = 'we-zoom';
        [['+', function () { self.zoomT = clamp(self.zoomT * 0.8, self.zMin, self.zMax); }], ['−', function () { self.zoomT = clamp(self.zoomT * 1.25, self.zMin, self.zMax); }],
            ['⌖', function () { self.pan.set(0, 0, 0); self.zoomT = clamp(Math.max(10, 14.5 / Math.max(0.3, innerWidth / innerHeight)), self.zMin, self.zMax); }]].forEach(function (z) {
            var b = el('button', '', zoom, z[0]); b.addEventListener('click', z[1]);
        });
        var bot = el('div', 'we', null); bot.id = 'we-bot'; var cards = el('div', '', bot); cards.id = 'we-cards';
        // geliştirme tanımları: değerler Sim'den okunur, "sonraki" değerler Sim'in kendi formülleriyle (nextSim) hesaplanır
        var WR = CUT_RATE;
        function nextSim(field) { var c = Object.assign({}, sim.D); c.roles = Object.assign({}, c.roles); c.xp = Object.assign({}, c.xp); if (field === 'workers') c.workers = Math.min(MAX_WORKERS, c.workers + 1); else c[field] = c[field] + 1; return new Sim(c); }
        var f1 = function (v) { return v.toFixed(1); }, f2 = function (v) { return v.toFixed(2); };
        this.ups = [
            { k: 'workers', fx: 'İşçi Al', n: 'İŞÇİLER', title: 'İşçiler', lvl: function () { return sim.D.workers; }, tier: function () { return Math.min(3, Math.floor(sim.D.workers / 5)); },
              lv: function () { return '<b>' + sim.D.workers + '/' + MAX_WORKERS + '</b>'; }, bar: function () { return sim.D.workers / MAX_WORKERS; }, info: function () { return 'Kesim ' + f1(sim.cutRate) + ' · Zincir ' + f1(sim.chain().flow) + '/sn'; },
              cost: function () { return sim.workerCost; }, max: function () { return sim.D.workers >= MAX_WORKERS; }, buy: function () { return sim.buyWorker(); }, btn_: function (c) { return 'İşçi al ₺' + fmt(c); },
              desc: 'İşçilere görev ata: ormanda kesim, kütük taşıma, testere operatörlüğü ve sevkiyat. Zincirin en yavaş halkası üretimi belirler.', next: 'workers', custom: true,
              rows: [] },
            { k: 'axe', fx: 'Balta', n: 'BALTA', title: 'Balta', lvl: function () { return sim.D.axeLevel; }, tier: function () { return tierOf(sim.D.axeLevel); },
              lv: function () { return '<b>Seviye ' + sim.D.axeLevel + '</b>'; }, bar: function () { return (sim.D.axeLevel % 3) / 3; }, info: function () { return sim.logsPerTap + ' kütük/dokunuş'; },
              cost: function () { return sim.axeCost; }, max: function () { return false; }, buy: function () { return sim.buyAxe(); }, btn_: function (c) { return 'Geliştir ₺' + fmt(c); },
              desc: 'Ağaçlara dokunarak kestiğin kütük miktarını artırır. Her 3 seviyede balta ve işçilerin baltası yeni aşamaya geçer.', next: 'axeLevel',
              rows: [['Kesim başına kütük', function (s) { return '+' + s.logsPerTap; }], ['Kesim verimliliği', function (s) { return Math.round(s.logsPerTap * 100) + '%'; }]] },
            { k: 'saw', fx: 'Testere', n: 'TESTERE', title: 'Testere', lvl: function () { return sim.D.sawLevel; }, tier: function () { return tierOf(sim.D.sawLevel); },
              lv: function () { return '<b>Seviye ' + sim.D.sawLevel + '</b>'; }, bar: function () { return (sim.D.sawLevel % 3) / 3; }, info: function () { return f2(sim.effSawRate) + ' kütük/sn'; },
              cost: function () { return sim.sawCost; }, max: function () { return false; }, buy: function () { return sim.buySaw(); }, btn_: function (c) { return 'Geliştir ₺' + fmt(c); },
              desc: 'Kütükleri tahtaya çeviren ana makine. Seviye arttıkça bıçak, ışıklar ve tahta kalitesi gelişir.', next: 'sawLevel',
              rows: [['Kütük işleme', function (s) { return f2(s.effSawRate) + '/sn'; }], ['Tahta üretimi', function (s) { return f2(s.effSawRate * PLANKS_PER_LOG) + '/sn'; }], ['Tahta kalitesi', function (s) { return 'x' + f2(s.quality); }], ['Elektrik gideri', function (s) { return '−₺' + f2(s.power) + '/sn'; }]] },
            { k: 'storage', fx: 'Depo', n: 'DEPO', title: 'Depo', lvl: function () { return sim.D.storageLevel; }, tier: function () { return tierOf(sim.D.storageLevel); },
              lv: function () { return '<b>Seviye ' + sim.D.storageLevel + '</b>'; }, bar: function () { return sim.D.planks / sim.storageCap; }, info: function () { return Math.floor(sim.D.planks) + '/' + sim.storageCap + ' tahta'; },
              cost: function () { return sim.storageCost; }, max: function () { return false; }, buy: function () { return sim.buyStorage(); }, btn_: function (c) { return 'Geliştir ₺' + fmt(c); },
              desc: 'Üretilen tahtalar satılana kadar depoda bekler. Depo dolarsa testere durur.', next: 'storageLevel', fill: true,
              rows: [['Kapasite', function (s) { return s.storageCap; }]] },
            { k: 'truck', fx: 'Sevkiyat', n: 'SEVKİYAT', title: 'Sevkiyat', lvl: function () { return sim.D.truckLevel; }, tier: function () { return tierOf(sim.D.truckLevel); },
              lv: function () { return '<b>Seviye ' + sim.D.truckLevel + '</b>'; }, bar: function () { return (sim.D.truckLevel % 3) / 3; }, info: function () { return f1(sim.effSellRate) + ' tahta/sn'; },
              cost: function () { return sim.truckCost; }, max: function () { return false; }, buy: function () { return sim.buyTruck(); }, btn_: function (c) { return 'Geliştir ₺' + fmt(c); },
              desc: 'Tahtaları depodan alıp satar, siparişleri teslim eder. Kamyon her 3 seviyede yenilenir.', next: 'truckLevel',
              rows: [['Taşıma / yükleme hızı', function (s) { return f1(s.effSellRate) + '/sn'; }], ['Sipariş teslim süresi', function (s) { var left = Math.max(0, s.D.orderNeed - s.orderProgress); return Math.ceil(left / s.effSellRate) + ' sn'; }]] }
        ];
        function doBuy(u, card) {
            var c = u.cost(), ok = !u.max() && sim.D.money >= c && u.buy();
            if (ok) {
                self.upFx(u.fx); self.refreshHud(); try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* titreşim yok */ }
                card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
                var f = el('div', 'we-pop', null, '−₺' + fmt(c)); var r = card.getBoundingClientRect(); f.style.transform = 'translate(' + (r.left + r.width / 2 - 24) + 'px,' + (r.top - 6) + 'px)'; f.style.color = '#ff9d8a';
                f.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 -40px' }], { duration: 800 }).onfinish = function () { f.remove(); };
            } else { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
            return ok;
        }
        function artSvg(k, tier, lvl) {
            var tc = TIERC[tier], s = '<svg viewBox="0 0 64 64">', i;
            if (k === 'workers') s += '<rect x="16" y="34" width="32" height="24" rx="9" fill="' + tc + '"/><rect x="29" y="34" width="6" height="24" fill="#f5b83d" opacity=".7"/><circle cx="32" cy="25" r="10" fill="#f1c9a0"/><path d="M20 24a12 11 0 0 1 24 0z" fill="#f5b83d"/><rect x="17" y="23" width="30" height="4" rx="2" fill="#e09a1c"/><circle cx="28" cy="28" r="1.5" fill="#333"/><circle cx="36" cy="28" r="1.5" fill="#333"/>';
            else if (k === 'axe') s += '<g transform="rotate(35 32 32)"><rect x="29.5" y="6" width="5" height="52" rx="2.5" fill="#9a6a35"/><path d="M34 8c14-2 18 8 16 18-3 4-10 4-16 2z" fill="' + tc + '"/><path d="M34 10c9-1 13 5 12 11" stroke="#fff" stroke-opacity=".6" stroke-width="2" fill="none"/></g>';
            else if (k === 'saw') { s += '<circle cx="32" cy="32" r="19" fill="' + tc + '"/>'; for (i = 0; i < 14; i++) { var a = i / 14 * 6.2832; s += '<polygon points="' + (32 + Math.cos(a) * 18).toFixed(1) + ',' + (32 + Math.sin(a) * 18).toFixed(1) + ' ' + (32 + Math.cos(a + .2) * 26).toFixed(1) + ',' + (32 + Math.sin(a + .2) * 26).toFixed(1) + ' ' + (32 + Math.cos(a + .4) * 18).toFixed(1) + ',' + (32 + Math.sin(a + .4) * 18).toFixed(1) + '" fill="' + tc + '"/>'; } s += '<circle cx="32" cy="32" r="12" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2"/><circle cx="32" cy="32" r="5" fill="#4a525a"/>'; }
            else if (k === 'storage') s += '<path d="M6 28L32 10l26 18v28H6z" fill="#b5533c"/><path d="M4 29L32 8l28 21" stroke="' + tc + '" stroke-width="4" fill="none"/><rect x="18" y="34" width="28" height="22" rx="2" fill="#5a2c20"/><g fill="#d7a35a"><rect x="21" y="48" width="22" height="3"/><rect x="21" y="43" width="22" height="3"/><rect x="21" y="38" width="22" height="3"/></g>';
            else s += '<rect x="26" y="26" width="34" height="22" rx="2" fill="#c89a5a"/><rect x="26" y="24" width="34" height="4" fill="#8a5a2b"/><path d="M4 48V34l8-9h14v23z" fill="' + ['#c8372d', '#2f6fc4', '#d9a521', '#8c4bd0'][tier] + '"/><path d="M9 34l5-6h9v6z" fill="#bfe4f2"/><circle cx="15" cy="50" r="6" fill="#2a2a2a"/><circle cx="48" cy="50" r="6" fill="#2a2a2a"/><circle cx="15" cy="50" r="2.5" fill="#999"/><circle cx="48" cy="50" r="2.5" fill="#999"/>';
            return s + '</svg>';
        }
        this.ups.forEach(function (u) {
            u.card = el('div', 'we-card', cards); u.card.setAttribute('role', 'button');
            u.eBadge = el('div', 'badge', u.card, 'DOLU!');
            u.eArt = el('div', 'art', u.card); u.eN = el('div', 'n', u.card, u.n);
            u.eLv = el('div', 'lv', u.card); u.eBar = el('div', 'bar', u.card); u.eBarI = el('i', '', u.eBar); u.eF = el('div', 'f', u.card);
            u.btn = el('button', 'c', u.card);
            u.btn.addEventListener('click', function (e) { e.stopPropagation(); doBuy(u, u.card); });
            u.card.addEventListener('click', function () { openModal(u); });
        });
        // ---- Detay penceresi (bir kez kurulur, değerler yerinde güncellenir)
        var modal = el('div', '', null); modal.id = 'we-modal'; var sheet = el('div', '', modal); sheet.id = 'we-sheet'; var cur = null;
        function closeModal() { modal.classList.remove('on'); cur = null; }
        modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
        function staffUI(u, sheet) {
            var chain = el('div', 'chain', sheet);
            u.cChips = [['cut', '🪓', 'Kesim'], ['haul', '🪵', 'Taşıma'], ['saw', '⚙️', 'Testere'], ['sell', '🚚', 'Satış']].map(function (c) {
                var e = el('div', 'chip', chain); el('span', '', e, c[1] + ' ' + c[2]); var v = el('b', '', e); return { k: c[0], e: e, v: v };
            });
            u.cNote = el('div', 'cnote', sheet); u.cIdle = el('div', 'cidle', sheet);
            el('div', 'sec', sheet, 'Görev dağılımı');
            u.cRows = ROLES.map(function (r) {
                var row = el('div', 'srow', sheet), top = el('div', 'st', row), nm = el('div', 'nm', top, '<span>' + r.ic + '</span><div><b>' + r.n + '</b><small>' + r.area + '</small></div>');
                var cnt = el('div', 'cnt', top), mi = el('button', 'pm', top, '−'), pl = el('button', 'pm', top, '+'), stat = el('div', 'sstat', row);
                mi.addEventListener('click', function () { if (sim.moveWorker(r.id, 'idle')) self.refreshHud(); });
                pl.addEventListener('click', function () { if (sim.moveWorker('idle', r.id)) self.refreshHud(); });
                return { r: r, cnt: cnt, mi: mi, pl: pl, stat: stat };
            });
            [['Depo Çalışanı', '📚', 'Depo ve stok sistemi eklenince açılacak'], ['Forklift Operatörü', '🚜', 'Depo ve stok sistemi eklenince açılacak']].forEach(function (l) {
                el('div', 'srow lock', sheet, '<div class="st"><div class="nm"><span>🔒</span><div><b>' + l[0] + '</b><small>' + l[2] + '</small></div></div></div>');
            });
            el('div', 'sec', sheet, 'Yeni işçi görevi');
            var hr = el('div', 'hire', sheet); u.cHire = ROLES.map(function (r) {
                var b = el('button', '', hr, r.ic + ' ' + r.n.split(' ')[0]); b.addEventListener('click', function () { sim.D.hireRole = r.id; self.refreshHud(); }); return { r: r, b: b };
            });
        }
        function staffUpd(u) {
            var ch = sim.chain(), d = sim.D, nm = { cut: 'Kesim', haul: 'Taşıma', saw: 'Testere', sell: 'Satış' };
            u.cChips.forEach(function (c) { c.v.textContent = f1(ch[c.k]) + '/sn'; c.e.classList.toggle('bn', c.k === ch.limiting); });
            u.cNote.innerHTML = 'Zincir hızı: <b>' + f1(ch.flow) + ' kütük/sn</b> · Darboğaz: <b>' + nm[ch.limiting] + '</b>';
            u.cIdle.textContent = sim.idleWorkers > 0 ? '⚠ Görevsiz ' + sim.idleWorkers + ' işçi var (maaş alıyor, üretmiyor)' : ''; u.cIdle.style.display = sim.idleWorkers > 0 ? 'block' : 'none';
            u.cRows.forEach(function (x) {
                var id = x.r.id, n = d.roles[id], e = Math.round(sim.eff(id) * 100), spd, con;
                if (id === 'forester') { spd = f1(CUT_RATE) + ' kütük/sn'; con = f1(sim.cutRate) + ' kütük/sn'; }
                else if (id === 'hauler') { spd = f1(HAUL_RATE) + ' kütük/sn'; con = f1(sim.haulRate) + ' kütük/sn (taban ' + f1(HAUL_BASE) + ')'; }
                else if (id === 'operator') { spd = 'testere ×' + f2(sim.opFactor); con = f2(sim.effSawRate) + ' kütük/sn' + (n < 1 ? ' (operatörsüz %' + Math.round(NO_OPERATOR * 100) + ')' : ''); }
                else { spd = 'yükleme ×' + f2(sim.shipFactor); con = f2(sim.effSellRate) + ' tahta/sn' + (n < 1 ? ' (personelsiz %' + Math.round(NO_SHIPPER * 100) + ')' : ''); }
                x.cnt.innerHTML = '<b>' + n + '</b>/' + x.r.slots; x.mi.disabled = n <= 0; x.pl.disabled = sim.idleWorkers <= 0 || n >= x.r.slots;
                x.stat.textContent = 'Maaş ₺' + f2(x.r.wage) + '/sn · Hız ' + spd + ' · Verim %' + e + ' · Katkı ' + con;
            });
            u.cHire.forEach(function (h) { h.b.classList.toggle('on', d.hireRole === h.r.id); });
        }
        function openModal(u) {
            cur = u; sheet.innerHTML = '';
            var x = el('button', 'x', sheet, '✕'); x.addEventListener('click', closeModal);
            u.mOk = el('div', 'ok', sheet, '✔ Geliştirildi!');
            var hero = el('div', 'hero', sheet); u.mArt = el('div', 'big', hero); var ht = el('div', '', hero); el('h3', '', ht, u.title); u.mSub = el('div', 'sub', ht); u.mTag = el('span', 'tag', ht);
            el('div', 'desc', sheet, u.desc);
            u.mBar = null; u.mRows = [];
            if (u.custom) staffUI(u, sheet);
            else {
                u.mBar = el('div', 'bar', sheet); u.mBarI = el('i', '', u.mBar); u.mBarT = el('div', '', sheet); u.mBarT.style.cssText = 'font-size:12px;opacity:.75;font-weight:600';
                var hd = el('div', 'row', sheet); el('span', 'l', hd, ''); el('span', 'nw', hd, 'Şimdi'); el('span', 'a', hd, ' '); el('span', 'nx', hd, 'Sonraki'); hd.style.fontSize = '11px'; hd.style.opacity = '.7';
                u.mRows = u.rows.map(function (r) { var row = el('div', 'row', sheet); el('span', 'l', row, r[0]); var a = el('span', 'nw', row), ar = el('span', 'a', row, '→'), b = el('span', 'nx', row); return { f: r[1], a: a, b: b, ar: ar }; });
            }
            u.mWarn = el('div', 'warn', sheet); u.mBuy = el('button', 'buy', sheet);
            u.mBuy.addEventListener('click', function () { if (doBuy(u, u.card)) { u.mArt.classList.remove('pop'); void u.mArt.offsetWidth; u.mArt.classList.add('pop'); u.mOk.classList.add('on'); setTimeout(function () { u.mOk.classList.remove('on'); }, 900); } else { u.mBuy.classList.remove('shake'); void u.mBuy.offsetWidth; u.mBuy.classList.add('shake'); } });
            modal.classList.add('on'); self.refreshHud();
        }
        this.updModal = function () {
            var u = cur; if (!u) return; var d = sim.D, nx = nextSim(u.next), mx = u.max(), c = u.cost(), t = u.tier();
            var key = u.lvl() + '|' + t; if (u.mKey !== key) { u.mKey = key; u.mArt.innerHTML = artSvg(u.k, t, u.lvl()); }
            u.mSub.textContent = u.k === 'workers' ? d.workers + '/' + MAX_WORKERS + ' çalışan · ' + sim.idleWorkers + ' görevsiz' : 'Seviye ' + u.lvl(); u.mTag.textContent = 'Aşama: ' + TIERN[t]; u.mTag.style.color = TIERC[t];
            if (u.custom) staffUpd(u);
            else {
                u.mBarI.style.width = Math.min(100, u.bar() * 100) + '%';
                u.mBarT.textContent = u.k === 'storage' ? 'Doluluk: ' + Math.floor(d.planks) + ' / ' + sim.storageCap + ' tahta' : 'Sonraki aşamaya: ' + (3 - u.lvl() % 3) + ' seviye';
                u.mRows.forEach(function (r) { r.a.textContent = r.f(sim); r.b.textContent = mx ? '—' : r.f(nx); r.ar.style.visibility = mx ? 'hidden' : 'visible'; });
            }
            var w = '';
            if (u.k === 'storage' && d.planks >= sim.storageCap - 0.5) w = '⚠ Depo dolu! Testere durdu. Sevkiyatı veya depoyu geliştir.';
            u.mWarn.textContent = w; u.mWarn.classList.toggle('on', !!w);
            u.mBuy.textContent = mx ? 'MAKSİMUM SEVİYE' : u.btn_(c); u.mBuy.disabled = mx || d.money < c;
        };
        this.artSvg = artSvg;
        var rep = this.elRep = el('div', 'we', null); rep.id = 'we-rep'; var r = this.report;
        if (r.seconds > 0) {
            rep.style.display = 'block';
            rep.innerHTML = '<h2>Tekrar hoş geldin!</h2>' + fmtTime(r.seconds) + (r.capped ? ' (üst sınır 8 sa)' : '') + ' çalıştın<br><span class="big">+₺' + fmt(r.money) + '</span><br>' +
                Math.floor(r.planks) + ' tahta satıldı · ' + Math.floor(r.logs) + ' kütük kesildi<br>';
            var ok = el('button', '', rep, 'Tamam'); ok.addEventListener('click', function () { rep.style.display = 'none'; });
        }
        this.refreshHud();
    };

    G.refreshHud = function () {
        var self2 = this, s = this.sim, d = s.D, q = s.quest;
        this.hMoney.v.textContent = '₺ ' + fmt(d.money);
        this.hLogs.v.textContent = Math.floor(d.logs) + '/' + YARD_CAP; this.hLogs.fill.style.width = (d.logs / YARD_CAP * 100) + '%';
        this.hPlanks.v.textContent = Math.floor(d.planks) + '/' + s.storageCap; this.hPlanks.fill.style.width = (d.planks / s.storageCap * 100) + '%';
        this.gO.innerHTML = '<span>📋 Sipariş #' + (d.ordersDone + 1) + ': ' + Math.floor(s.orderProgress) + '/' + d.orderNeed + ' tahta</span><span class="r">+₺' + fmt(d.orderReward) + '</span>';
        this.gOf.style.width = (s.orderProgress / d.orderNeed * 100) + '%';
        if (q) {
            var cur = Math.min(q.val(d), q.target);
            this.gQ.innerHTML = '<span>🎯 ' + q.text + ' (' + Math.floor(cur) + '/' + q.target + ')</span><span class="r">+₺' + fmt(q.reward) + '</span>'; this.gQf.style.width = (cur / q.target * 100) + '%';
        } else { this.gQ.innerHTML = '<span>🏆 Tüm görevler tamam!</span>'; this.gQf.style.width = '100%'; }
        this.hInfo.textContent = 'Piyasa x' + s.market(d.playTime).toFixed(2) + '  ·  Gider −' + (s.wage + (s.sawActive ? s.power : 0)).toFixed(1) + '/sn';
        var msg = s.bottleneck || (d.totalLogs < 3 ? 'Ağaçlara dokun: kütük kes' : '');
        this.hStatus.style.display = msg ? 'inline-block' : 'none'; this.hStatus.textContent = msg;
        var full = d.planks >= s.storageCap - 0.5;
        this.ups.forEach(function (u) {
            var c = u.cost(), t = u.tier(), key = u.lvl() + '|' + t;
            if (u.cKey !== key) { u.cKey = key; u.eArt.innerHTML = self2.artSvg(u.k, t, u.lvl()); }
            u.eLv.innerHTML = u.lv() + '<span class="tr" style="color:' + TIERC[t] + '">' + TIERN[t] + '</span>'; u.eBarI.style.width = Math.min(100, u.bar() * 100) + '%';
            u.eBarI.style.background = (u.k === 'storage' && u.bar() > 0.9) ? '#e8452f' : '';
            u.eF.textContent = u.info(); u.btn.textContent = u.max() ? 'MAKS' : u.btn_(c); u.btn.disabled = u.max() || d.money < c;
            u.card.classList.toggle('off', d.money < c); if (u.k === 'storage') u.card.classList.toggle('warn', full);
            if (u.k === 'workers') { u.eBadge.textContent = 'ATA!'; u.card.classList.toggle('warn', s.idleWorkers > 0); }
        });
        if (full && !this.wasFull) this.popup('⚠ DEPO DOLU!', 12.4, 4.6, 0, '#ff8a70');
        this.wasFull = full;
        this.hStatus.classList.toggle('crit', full);
        if (this.updModal) this.updModal();
    };

    // ===================== Başlatma =====================
    var started = false;
    function begin(app) {
        if (started) return; started = true;
        window.__we = new Game(app);
    }
    (function waitForApp() {
        var app = getApp();
        if (!app || !app.root) { setTimeout(waitForApp, 30); return; }
        var launched = false;
        app.once('start', function () { launched = true; begin(app); });
        setTimeout(function () { if (!launched) begin(app); }, 4000);
    })();
})();
