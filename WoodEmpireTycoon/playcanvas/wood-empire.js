/* Wood Empire Tycoon - PlayCanvas sürümü (Unity prototipinin JS portu).
 * Tek dosya: sahne içeriğini kendisi kurar, "preload" script olarak çalışır. */
(function () {
    'use strict';

    // ===================== Simülasyon (Simulation.cs portu) =====================
    var CAP_OFFLINE = 8 * 3600, PLANKS_PER_LOG = 2, YARD_CAP = 50, MAX_WORKERS = 20;
    var SAVE_KEY = 'WoodEmpireSave_pc_v1';

    function newData() {
        return { money: 50, logs: 0, planks: 0, workers: 0, axeLevel: 0, sawLevel: 0, storageLevel: 0, truckLevel: 0,
            totalLogs: 0, totalPlanksSold: 0, totalEarned: 0, playTime: 0, lastSaveUnix: 0,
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
        if (d.orderNeed <= 0) this.newOrder();
    }
    var P = Sim.prototype;
    Object.defineProperties(P, {
        logsPerTap: { get: function () { return 1 + this.D.axeLevel; } },
        sawRate: { get: function () { return 0.5 + 0.35 * this.D.sawLevel; } },
        storageCap: { get: function () { return 40 + 30 * this.D.storageLevel; } },
        sellRate: { get: function () { return 1.0 + 0.6 * this.D.truckLevel; } },
        quality: { get: function () { return 1 + 0.05 * this.D.sawLevel; } },
        wage: { get: function () { return this.D.workers * 0.3; } },
        power: { get: function () { return 0.2 * (1 + 0.25 * this.D.sawLevel); } },
        workerCost: { get: function () { return 25 * Math.pow(1.35, this.D.workers); } },
        axeCost: { get: function () { return 30 * Math.pow(1.7, this.D.axeLevel); } },
        sawCost: { get: function () { return 80 * Math.pow(1.6, this.D.sawLevel); } },
        storageCost: { get: function () { return 50 * Math.pow(1.5, this.D.storageLevel); } },
        truckCost: { get: function () { return 70 * Math.pow(1.55, this.D.truckLevel); } },
        orderProgress: { get: function () { return Math.min(this.D.orderNeed, this.D.totalPlanksSold - this.D.orderStartSold); } },
        quest: { get: function () { return QUESTS[this.D.questIndex] || null; } }
    });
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
    P.buyWorker = function () { if (this.D.workers >= MAX_WORKERS || !this.spend(this.workerCost)) return false; this.D.workers++; return true; };
    P.buyAxe = function () { if (!this.spend(this.axeCost)) return false; this.D.axeLevel++; return true; };
    P.buySaw = function () { if (!this.spend(this.sawCost)) return false; this.D.sawLevel++; return true; };
    P.buyStorage = function () { if (!this.spend(this.storageCost)) return false; this.D.storageLevel++; return true; };
    P.buyTruck = function () { if (!this.spend(this.truckCost)) return false; this.D.truckLevel++; return true; };

    P.tick = function (dt) {
        var d = this.D; d.playTime += dt;
        var cut = Math.min(d.workers * 0.4 * dt, YARD_CAP - d.logs);
        if (cut > 0) { d.logs += cut; d.totalLogs += cut; }
        var room = (this.storageCap - d.planks) / PLANKS_PER_LOG;
        var sawn = Math.max(0, Math.min(d.logs, this.sawRate * dt, room));
        d.logs -= sawn; d.planks += sawn * PLANKS_PER_LOG; this.sawActive = sawn > 0;
        var sold = Math.min(d.planks, this.sellRate * dt), inc = sold * this.price(d.playTime);
        d.planks -= sold; d.money += inc; d.totalPlanksSold += sold; d.totalEarned += inc;
        d.money = Math.max(0, d.money - (this.wage + (this.sawActive ? this.power : 0)) * dt);
        // siparişler ve görevler
        if (d.totalPlanksSold - d.orderStartSold >= d.orderNeed) {
            d.money += d.orderReward; d.totalEarned += d.orderReward; d.ordersDone++; this.newOrder();
        }
        var q = this.quest;
        if (q && q.val(d) >= q.target) { d.money += q.reward; d.totalEarned += q.reward; d.questIndex++; }
        if (d.planks >= this.storageCap - 0.5) this.bottleneck = 'Depo dolu: sevkiyatı veya depoyu geliştir';
        else if (d.logs < 0.5 && !this.sawActive) this.bottleneck = 'Kütük yok: işçi al veya ağaca dokun';
        else if (d.logs >= YARD_CAP - 0.5) this.bottleneck = 'Kütük yığını dolu: testereyi geliştir';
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

    // ===================== Oyun =====================
    function Game(app) {
        this.app = app;
        this.sim = new Sim(load());
        this.report = this.sim.catchUp(Math.floor(Date.now() / 1000));
        save(this.sim.D);
        this.trees = []; this.logs = []; this.workers = [];
        this.lastLogs = this.sim.D.totalLogs; this.lastSold = this.sim.D.totalPlanksSold;
        this.soldSinceTruck = 0; this.truckT = -1; this.saveTimer = 0; this.hudTimer = 0;
        this.BELT0 = -5; this.BELT1 = 1.2; this.TRUCK_FAR = 18; this.TRUCK_DOCK = 8.5;
        this.build(); this.buildHud(); this.bindInput();
        var self = this;
        app.on('update', function (dt) { self.update(Math.min(dt, 1)); });
        window.addEventListener('beforeunload', function () { save(self.sim.D); });
        document.addEventListener('visibilitychange', function () { if (document.hidden) save(self.sim.D); });
    }
    var G = Game.prototype;

    G.mat = function (hex) {
        var c = new pc.Color().fromString(hex), m = new pc.StandardMaterial();
        m.diffuse = c; m.useMetalness = false; m.gloss = 0.2; m.update();
        return m;
    };
    G.prim = function (type, pos, scale, hex, parent) {
        var e = new pc.Entity();
        e.addComponent('render', { type: type, material: this.mat(hex), castShadows: true, receiveShadows: true });
        e.setLocalPosition(pos[0], pos[1], pos[2]); e.setLocalScale(scale[0], scale[1], scale[2]);
        (parent || this.app.root).addChild(e);
        return e;
    };

    G.build = function () {
        var app = this.app, self = this;
        // Sahnedeki mevcut her şeyi temizle (şablon sahnesi dahil)
        app.root.children.slice().forEach(function (c) { c.destroy(); });

        var cam = this.cam = new pc.Entity('cam');
        cam.addComponent('camera', { projection: pc.PROJECTION_ORTHOGRAPHIC, orthoHeight: 9.5, nearClip: 0.1, farClip: 120, clearColor: new pc.Color(0.55, 0.75, 0.9) });
        cam.setEulerAngles(-30, 45, 0);
        var back = cam.forward.clone().mulScalar(-40);
        cam.setPosition(back.x - 1, back.y, back.z + 1);
        app.root.addChild(cam);
        // dikey ekranda daha geniş görüş: görünür genişlik en az ~26 birim
        function fit() {
            var a = Math.max(0.3, window.innerWidth / Math.max(1, window.innerHeight));
            cam.camera.orthoHeight = Math.max(9.5, 13 / a);
        }
        fit(); window.addEventListener('resize', fit);

        var sun = this.sun = new pc.Entity('sun');
        sun.addComponent('light', { type: 'directional', castShadows: true, shadowResolution: 2048, shadowDistance: 80, intensity: 1.2, color: new pc.Color(1, 0.96, 0.85) });
        sun.setEulerAngles(50, 30, 0);
        app.root.addChild(sun);

        this.prim('box', [3, -0.5, 0], [40, 1, 22], '#598c47');
        this.prim('box', [5, 0.02, 0], [12, 0.1, 8], '#9a8c73');
        // Orman
        var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
        for (var i = 0; i < 16; i++) {
            var x = -12 + (i % 4) * 1.8 + rnd(), z = -4 + Math.floor(i / 4) * 2.2 + rnd();
            var root = new pc.Entity('tree' + i); root.setLocalPosition(x, 0, z); app.root.addChild(root);
            this.prim('cylinder', [0, 1, 0], [0.45, 2, 0.45], '#664324', root);
            this.prim('sphere', [0, 2.6, 0], [2, 2.2, 2], '#1f6629', root);
            this.trees.push({ e: root, regrow: 0, x: x, z: z });
        }
        // Bant, testere, depo, yol
        this.prim('box', [(this.BELT0 + this.BELT1) / 2, 0.25, 0], [this.BELT1 - this.BELT0, 0.5, 1.2], '#333338');
        this.prim('box', [3.2, 1.25, 0], [4, 2.5, 3.2], '#8c4d33');
        this.prim('box', [3.2, 2.8, 0], [4.4, 0.4, 3.6], '#4d4d59');
        this.blade = this.prim('cylinder', [1.1, 1.2, 0], [1.6, 0.05, 1.6], '#bfc7d1');
        this.blade.setLocalEulerAngles(0, 0, 90);
        this.prim('box', [8, 0.9, -2.5], [4, 1.8, 3], '#80808c');
        this.pile = this.prim('box', [8, 2.0, -2.5], [3.4, 0.1, 2.4], '#d9b373');
        this.prim('box', [8, 0.03, 4], [30, 0.06, 2.6], '#40404a');
        var truck = this.truck = new pc.Entity('truck'); app.root.addChild(truck);
        this.prim('box', [0, 0.9, 0], [3.2, 0.6, 1.6], '#b32620', truck);
        this.prim('box', [-2, 1.2, 0], [1.2, 1.2, 1.6], '#d9d9e0', truck);
        truck.setPosition(this.TRUCK_FAR, 0, 4);
    };

    // ---- HTML arayüz ----
    G.buildHud = function () {
        var self = this, sim = this.sim;
        var css = document.createElement('style');
        css.textContent =
            '.we{position:fixed;left:0;right:0;font-family:system-ui,sans-serif;color:#fff;z-index:10;user-select:none;-webkit-user-select:none}' +
            '.we .p{background:rgba(0,0,0,.45);padding:8px 14px;font-size:clamp(13px,3.6vw,20px);line-height:1.35}' +
            '#we-top{top:0}#we-bot{bottom:0;display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px;background:rgba(0,0,0,.45)}' +
            '#we-bot button{background:#2e7340;color:#fff;border:0;border-radius:10px;padding:10px 6px;font-size:clamp(12px,3.4vw,18px);font-family:inherit;line-height:1.3}' +
            '#we-bot button:disabled{background:#4a4f4a;color:#999}' +
            '#we-rep{top:30%;left:8%;right:8%;background:rgba(10,25,10,.96);padding:20px;border-radius:14px;text-align:center;display:none;font-size:clamp(14px,4vw,22px)}' +
            '#we-rep button{margin-top:14px;background:#2e8c40;color:#fff;border:0;border-radius:10px;padding:10px 30px;font-size:inherit}';
        document.head.appendChild(css);
        function el(id, cls) { var d = document.createElement('div'); d.id = id; d.className = 'we ' + (cls || ''); document.body.appendChild(d); return d; }
        var top = el('we-top'); this.elTop = document.createElement('div'); this.elTop.className = 'p'; top.appendChild(this.elTop);
        this.elStatus = document.createElement('div'); this.elStatus.className = 'p'; this.elStatus.style.background = 'rgba(0,0,0,.3)'; top.appendChild(this.elStatus);
        this.elGoals = document.createElement('div'); this.elGoals.className = 'p'; this.elGoals.style.background = 'rgba(0,0,0,.3)'; top.appendChild(this.elGoals);
        var bot = el('we-bot');
        this.ups = [
            { n: 'İşçi Al', cost: function () { return sim.workerCost; }, info: function () { return sim.D.workers + '/' + MAX_WORKERS + ' · +0.4 kütük/sn'; }, buy: function () { return sim.buyWorker(); } },
            { n: 'Balta', cost: function () { return sim.axeCost; }, info: function () { return 'Sv ' + sim.D.axeLevel + ' · dokunuş +' + sim.logsPerTap; }, buy: function () { return sim.buyAxe(); } },
            { n: 'Testere', cost: function () { return sim.sawCost; }, info: function () { return 'Sv ' + sim.D.sawLevel + ' · ' + sim.sawRate.toFixed(2) + ' kütük/sn'; }, buy: function () { return sim.buySaw(); } },
            { n: 'Depo', cost: function () { return sim.storageCost; }, info: function () { return 'Sv ' + sim.D.storageLevel + ' · kapasite ' + sim.storageCap; }, buy: function () { return sim.buyStorage(); } },
            { n: 'Sevkiyat', cost: function () { return sim.truckCost; }, info: function () { return 'Sv ' + sim.D.truckLevel + ' · ' + sim.sellRate.toFixed(1) + ' tahta/sn'; }, buy: function () { return sim.buyTruck(); } }
        ];
        this.ups.forEach(function (u) {
            u.btn = document.createElement('button');
            u.btn.addEventListener('click', function () { u.buy(); self.refreshHud(); });
            bot.appendChild(u.btn);
        });
        var rep = this.elRep = el('we-rep'), r = this.report;
        if (r.seconds > 0) {
            rep.style.display = 'block';
            rep.innerHTML = 'Tekrar hoş geldin!<br>' + fmtTime(r.seconds) + (r.capped ? ' (üst sınır 8 sa)' : '') + ' çalıştın<br>+₺' + fmt(r.money) + ' kazanç · ' +
                Math.floor(r.planks) + ' tahta satıldı · ' + Math.floor(r.logs) + ' kütük kesildi<br>';
            var ok = document.createElement('button'); ok.textContent = 'Tamam';
            ok.addEventListener('click', function () { rep.style.display = 'none'; });
            rep.appendChild(ok);
        }
        this.refreshHud();
    };

    G.refreshHud = function () {
        var s = this.sim, d = s.D, q = s.quest;
        this.elTop.innerHTML = '₺ ' + fmt(d.money) + ' &nbsp; Kütük ' + Math.floor(d.logs) + '/' + YARD_CAP + ' &nbsp; Tahta ' + Math.floor(d.planks) + '/' + s.storageCap +
            '<br>Piyasa x' + s.market(d.playTime).toFixed(2) + ' &nbsp; Gider -' + (s.wage + (s.sawActive ? s.power : 0)).toFixed(1) + '/sn';
        this.elStatus.textContent = s.bottleneck || 'Ağaçlara dokun: kütük kes';
        this.elGoals.innerHTML = 'Sipariş #' + (d.ordersDone + 1) + ': ' + Math.floor(s.orderProgress) + '/' + d.orderNeed + ' tahta → ₺' + fmt(d.orderReward) + '<br>' +
            (q ? 'Görev: ' + q.text + ' (' + Math.floor(Math.min(q.val(d), q.target)) + '/' + q.target + ') → ₺' + fmt(q.reward) : 'Tüm görevler tamam!');
        this.ups.forEach(function (u) {
            var c = u.cost();
            u.btn.innerHTML = u.n + ' — ₺' + fmt(c) + '<br><small>' + u.info() + '</small>';
            u.btn.disabled = d.money < c;
        });
    };

    // ---- Dokunma: ağaç seçimi (ışın - küre) ----
    G.bindInput = function () {
        var self = this, canvas = this.app.graphicsDevice.canvas;
        canvas.addEventListener('pointerdown', function (ev) {
            var rect = canvas.getBoundingClientRect(), x = ev.clientX - rect.left, y = ev.clientY - rect.top;
            var c = self.cam.camera;
            var a = c.screenToWorld(x, y, c.nearClip), b = c.screenToWorld(x, y, c.farClip);
            var dir = b.clone().sub(a).normalize(), best = null, bd = 1e9;
            self.trees.forEach(function (t) {
                if (t.regrow > 0) return;
                var p = new pc.Vec3(t.x, 2, t.z), v = p.clone().sub(a), k = v.dot(dir);
                var dist = v.sub(dir.clone().mulScalar(k)).length();
                if (dist < 1.7 && dist < bd) { bd = dist; best = t; }
            });
            if (best) { best.regrow = 6; self.sim.chop(); self.refreshHud(); }
        });
    };

    // ---- Güncelleme ----
    G.update = function (dt) {
        var s = this.sim, d = s.D;
        s.tick(dt);
        this.saveTimer += dt; this.hudTimer += dt;
        if (this.saveTimer > 10) { this.saveTimer = 0; save(d); }
        if (this.hudTimer > 0.2) { this.hudTimer = 0; this.refreshHud(); }

        // yeni kütük görselleri
        var nl = Math.min(5, Math.max(0, Math.floor(d.totalLogs - this.lastLogs)));
        if (d.totalLogs > this.lastLogs) this.lastLogs = Math.floor(d.totalLogs);
        for (var i = 0; i < nl && this.logs.length < 30; i++) {
            var l = this.prim('cylinder', [this.BELT0 - i * 0.8, 0.8, 0], [0.45, 1.2, 0.45], '#734d29');
            l.setLocalEulerAngles(0, 0, 90); this.logs.push(l);
        }
        this.soldSinceTruck += Math.max(0, d.totalPlanksSold - this.lastSold); this.lastSold = d.totalPlanksSold;
        while (this.workers.length < Math.min(d.workers, 12))
            this.workers.push(this.prim('capsule', [0, 0.8, 0], [0.6, 1.6, 0.6], '#f2991a'));

        // bant
        for (var j = this.logs.length - 1; j >= 0; j--) {
            var lg = this.logs[j], p = lg.getLocalPosition();
            lg.setLocalPosition(p.x + 3.2 * dt, p.y, p.z);
            if (p.x + 3.2 * dt >= this.BELT1) { lg.destroy(); this.logs.splice(j, 1); }
        }
        // ağaçlar
        this.trees.forEach(function (t) {
            if (t.regrow > 0) t.regrow -= dt;
            var k = t.regrow > 0 ? Math.max(0.15, 0.15 + 0.85 * (1 - Math.min(1, t.regrow / 6))) : 1;
            t.e.setLocalScale(k, k, k);
        });
        // işçiler
        var T = this.trees, tm = performance.now() / 1000;
        for (var w = 0; w < this.workers.length; w++) {
            var k2 = 0.5 + 0.5 * Math.sin(tm * 0.6 + w * 0.9), tr = T[w % T.length];
            var fx = tr.x + 1, fz = tr.z, tx = this.BELT0, tz = ((w % 3) - 1) * 0.35;
            this.workers[w].setLocalPosition(fx + (tx - fx) * k2, 0.8, fz + (tz - fz) * k2);
        }
        if (s.sawActive) this.blade.rotateLocal(0, 720 * dt, 0);
        // kamyon
        var tk = this.truck, pos = tk.getPosition();
        if (this.truckT < 0) {
            if (this.soldSinceTruck >= 8) { this.soldSinceTruck = 0; this.truckT = 0; }
        } else {
            this.truckT += dt;
            var nx = pos.x;
            if (this.truckT < 2.5) nx = Math.max(this.TRUCK_DOCK, pos.x - 9 * dt);
            else if (this.truckT > 3.5) nx = pos.x + 9 * dt;
            tk.setPosition(nx, 0, 4);
            if (this.truckT > 3.5 && nx > this.TRUCK_FAR) { this.truckT = -1; tk.setPosition(this.TRUCK_FAR, 0, 4); }
        }
        // tahta yığını
        var f = d.planks / s.storageCap, h = 0.1 + f * 1.6;
        this.pile.setLocalScale(3.4, h, 2.4); this.pile.setLocalPosition(8, 1.8 + h / 2, -2.5);
        // gündüz/gece (4 dk)
        var day = Math.min(1, Math.max(0, 0.55 + 0.6 * Math.sin(d.playTime / 240 * Math.PI * 2)));
        this.sun.light.intensity = 0.15 + 1.05 * day;
        this.sun.light.color = new pc.Color(0.4 + 0.6 * day, 0.5 + 0.46 * day, 0.9 - 0.05 * day);
        var bg = new pc.Color(0.04 + 0.51 * day, 0.06 + 0.69 * day, 0.14 + 0.76 * day);
        this.cam.camera.clearColor = bg;
        this.app.scene.ambientLight = new pc.Color(0.08 + 0.42 * day, 0.1 + 0.45 * day, 0.18 + 0.42 * day);
    };

    // ===================== Başlatma =====================
    var started = false;
    function begin(app) {
        if (started) return; started = true;
        new Game(app);
    }
    (function waitForApp() {
        var app = getApp();
        if (!app || !app.root) { setTimeout(waitForApp, 30); return; }
        // Sahne yüklendikten sonra kur ('start' olayı); zaten başlamışsa hemen
        var launched = false;
        app.once('start', function () { launched = true; begin(app); });
        setTimeout(function () { if (!launched) begin(app); }, 4000);
    })();
})();
