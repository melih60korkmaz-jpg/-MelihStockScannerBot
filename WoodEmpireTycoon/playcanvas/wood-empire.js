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
            sign: mkTex(dev, 512, 128, PAINT.sign, 23, true)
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
            lane: mat(null, '#e9c64a', { gloss: 0.1 }), barrel: mat(null, '#2b6aa8', { gloss: 0.4 }), post: mat(T.timber, '#7a5a38', { gloss: 0.06 })
        };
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
        this.trees = []; this.logs = []; this.planksV = []; this.workers = []; this.parts = [];
        var d = this.sim.D;
        this.lastLogs = d.totalLogs; this.lastSold = d.totalPlanksSold; this.lastMade = d.planks + d.totalPlanksSold;
        this.soldSinceTruck = 0; this.saveTimer = 0; this.hudTimer = 0; this.nightTimer = 0; this.dust = 0; this.smokeT = 0;
        this.SAWX = 3.5; this.BELT0 = -5.2; this.BELT1 = 4.3; this.BELT2 = 9.5; this.DOCKX = 12.4;
        this.truck = { state: 'idle', t: 0, x: 30, load: 0 };
        this.buildScene(); this.buildWorld(); this.buildActors(); this.initCamera(); this.bindInput(); this.buildHud();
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
    G.addTree = function (b, x, z, s, kind, ry) {
        var M = this.M, h = ry || 0;
        b.add('tcone', M.bark, [x, 0.9 * s, z], [0.55 * s, 1.8 * s, 0.55 * s], [0, h, 0], [1, 1]);
        if (kind === 0) {
            b.add('cone', M.leafA, [x, 2.2 * s, z], [2.5 * s, 2.1 * s, 2.5 * s], [0, h, 0], [3, 2]);
            b.add('cone', M.leafB, [x, 3.3 * s, z], [2.0 * s, 1.9 * s, 2.0 * s], [0, h + 20, 0], [3, 2]);
            b.add('cone', M.leafC, [x, 4.3 * s, z], [1.4 * s, 1.7 * s, 1.4 * s], [0, h + 40, 0], [3, 2]);
        } else {
            b.add('sph', M.leafA, [x, 3.0 * s, z], [2.7 * s, 2.3 * s, 2.7 * s], [0, h, 0], [3, 2]);
            b.add('sph', M.leafD, [x - 0.8 * s, 2.5 * s, z + 0.4 * s], [1.8 * s, 1.6 * s, 1.8 * s], [0, h, 0], [2, 2]);
            b.add('sph', M.leafB, [x + 0.7 * s, 3.5 * s, z - 0.3 * s], [1.7 * s, 1.5 * s, 1.7 * s], [0, h, 0], [2, 2]);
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
        [-1.2, 0.3].forEach(function (zz) { [10.7, 12.4, 14.1].forEach(function (xx) { b.add('box', M.pallet, [xx, 0.34, zz], [1.4, 0.18, 1.0], [0, 0, 0], [1, 1]); }); });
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
        while (placed < 55 && tries++ < 800) {
            x = -34 + rnd() * 62; z = -22 + rnd() * 44;
            if (x > -9 && x < 27 && z > -10 && z < 15) continue;
            if (x > -19 && x < -5 && z > -9 && z < 9) continue;
            if (z > 4 && z < 8) continue;
            this.addTree(b, x, z, 0.8 + rnd() * 0.6, rnd() < 0.7 ? 0 : 1, rnd() * 360);
            placed++;
        }
        // kesilebilir ağaçların kütük dipleri
        this.stumpPos = [];
        var seed = RNG(7), r = this.GEO; this.treeSlots = [];
        for (i = 0; i < 18; i++) {
            x = -14.5 + (i % 3) * 2.9 + (seed() - 0.5) * 0.9; z = -5.2 + Math.floor(i / 3) * 2.1 + (seed() - 0.5) * 0.7;
            this.treeSlots.push([x, z]);
            b.add('cyl', M.bark, [x, 0.17, z], [0.55, 0.34, 0.55], [0, 0, 0], [2, 0.3]);
            b.add('cyl', M.timber, [x, 0.345, z], [0.5, 0.02, 0.5]);
        }
        this.world = b.build('world', true);
        this.app.root.addChild(this.world);
        this.world.render.castShadows = true;
        this.world.render.receiveShadows = true;
    };

    // ---- Şablonlar ve hareketli nesneler ----
    G.buildActors = function () {
        var M = this.M, app = this.app, self = this, b, i;
        // ağaç varyantları (kopyalanarak çoğaltılır)
        this.treeProtos = [0, 1, 0].map(function (kind, k) {
            var tb = self.B(); self.addTree(tb, 0, 0, 1, kind, k * 50); return tb.build('treeProto' + k, true);
        });
        // kütük, tahta, parçacık şablonları
        b = this.B(); this.addLog(b, 0, 0, 0, 1.3, 0.46, [0, 0, 90]);
        b.add('cyl', M.timber, [0.655, 0, 0], [0.4, 0.02, 0.4], [0, 0, 90]); b.add('cyl', M.timber, [-0.655, 0, 0], [0.4, 0.02, 0.4], [0, 0, 90]);
        this.logT = b.build('logT', true);
        b = this.B(); b.add('box', M.timber, [0, 0, 0], [0.95, 0.09, 0.28], [0, 0, 0], [1, 0.4]); b.add('box', M.timber, [0, 0.09, 0], [0.95, 0.09, 0.28], [0, 0, 0], [1, 0.4]);
        this.plankT = b.build('plankT', true);
        b = this.B(); b.add('box', M.sawdust, [0, 0, 0], [0.09, 0.09, 0.09]); this.dustT = b.build('dustT', false);
        b = this.B(); b.add('box', M.bark, [0, 0, 0], [0.14, 0.08, 0.1]); this.chipT = b.build('chipT', false);
        b = this.B(); b.add('sph', M.smoke, [0, 0, 0], [1, 1, 1]); this.smokeProto = b.build('smokeT', false);
        // partikül havuzu
        for (i = 0; i < 48; i++) { var p = (i % 3 === 0 ? this.chipT : this.dustT).clone(); p.enabled = false; app.root.addChild(p); this.parts.push({ e: p, life: 0, vx: 0, vy: 0, vz: 0 }); }
        this.smoke = []; for (i = 0; i < 6; i++) { var sm = this.smokeProto.clone(); sm.enabled = false; app.root.addChild(sm); this.smoke.push({ e: sm, t: i / 6 * 3 }); }

        // konveyör bantları (kayan doku)
        b = this.B(); b.add('box', M.beltA, [0, 0, 0], [this.BELT1 - this.BELT0, 0.06, 0.9], [0, 0, 0], [(this.BELT1 - this.BELT0) / 1.4, 1]);
        this.belt1 = b.build('belt1', false); this.put(this.belt1, (this.BELT0 + this.BELT1) / 2, 0.6, 0);
        b = this.B(); b.add('box', M.beltB, [0, 0, 0], [this.BELT2 - this.BELT1, 0.06, 0.9], [0, 0, 0], [(this.BELT2 - this.BELT1) / 1.4, 1]);
        this.belt2 = b.build('belt2', false); this.put(this.belt2, (this.BELT1 + this.BELT2) / 2, 0.6, 0);

        // testere kesici
        b = this.B(); b.add('cyl', M.blade, [0, 0, 0], [1.6, 0.05, 1.6], [90, 0, 0], [1, 1]); b.add('cyl', M.metalDark, [0, 0, 0], [0.3, 0.12, 0.3], [90, 0, 0]);
        for (i = 0; i < 16; i++) { var a = i / 16 * TAU; b.add('box', M.blade, [Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0], [0.14, 0.1, 0.045], [0, 0, a * 57.3 + 25]); }
        this.blade = b.build('blade', true); this.put(this.blade, this.SAWX, 1.3, 0);

        // kesilebilir ağaçlar
        this.treeSlots.forEach(function (s, k) {
            var proto = self.treeProtos[k % 3], t = proto.clone(); t.enabled = true;
            var sc = 0.9 + ((k * 37) % 10) / 40; t.setLocalScale(sc, sc, sc);
            var root = new pc.Entity('tree' + k); root.addChild(t); self.put(root, s[0], 0, s[1]);
            self.trees.push({ e: root, m: t, x: s[0], z: s[1], regrow: 0, sc: sc, dir: (k % 2 ? 1 : -1), shake: 0 });
        });

        // depo istifleri
        this.stacks = [];
        [-1.2, 0.3].forEach(function (zz) { [10.7, 12.4, 14.1].forEach(function (xx) {
            var sb = self.B(); sb.add('box', M.timber, [0, 0.5, 0], [1.3, 1, 0.9], [0, 0, 0], [1.4, 1]);
            var e = sb.build('stack', true); self.put(e, xx, 0.43, zz); e.setLocalScale(1, 0.01, 1); self.stacks.push(e);
        }); });
        this.pile = null;

        // forklift
        var f = this.fork = { root: new pc.Entity('forklift'), car: new pc.Entity('carriage'), x: this.DOCKX, z: 1.2, y: 0.35, load: false, trip: 0 };
        b = this.B();
        b.add('box', M.yellow, [0, 0.62, 0], [1.0, 0.5, 1.7]); b.add('box', M.yellow, [0, 0.8, -0.95], [1.0, 0.65, 0.45]); b.add('box', M.yellow, [0, 0.95, 0.3], [0.9, 0.2, 0.7]);
        b.add('box', M.tire, [0, 1.0, -0.15], [0.5, 0.14, 0.5]); b.add('box', M.tire, [0, 1.25, -0.4], [0.5, 0.45, 0.08]);
        [[-0.45, 0.45], [0.45, 0.45], [-0.45, -0.4], [0.45, -0.4]].forEach(function (p) { b.add('box', M.metalDark, [p[0], 1.45, p[1]], [0.07, 1.1, 0.07]); });
        b.add('box', M.metalDark, [0, 2.0, 0.02], [1.05, 0.07, 1.0]);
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
        b.add('box', M.red, [-2.1, 1.25, 0], [1.3, 1.5, 1.8]); b.add('box', M.red, [-2.95, 0.9, 0], [0.55, 0.8, 1.7]);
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
        this.put(T, 30, 0, 5.6);
    };

    G.makeWorker = function (i) {
        var M = this.M, self = this, vest = [M.vestA, M.vestB, M.vestC][i % 3];
        var w = { root: new pc.Entity('worker'), state: 'seek', t: 0, tree: null, x: -5, z: 1, yaw: 0, phase: i * 0.7, carry: null };
        var b = this.B();
        b.add('box', vest, [0, 1.07, 0], [0.42, 0.52, 0.26]); b.add('box', M.pants, [0, 0.76, 0], [0.4, 0.14, 0.25]);
        b.add('box', vest, [-0.28, 1.04, 0], [0.12, 0.46, 0.13]); b.add('box', vest, [0.28, 1.04, 0], [0.12, 0.46, 0.13]);
        b.add('sph', M.skin, [0, 1.5, 0], [0.3, 0.3, 0.3]); b.add('sph', M.hat, [0, 1.6, 0], [0.36, 0.24, 0.36]); b.add('cyl', M.hat, [0, 1.55, 0.02], [0.46, 0.03, 0.46]);
        w.root.addChild(b.build('wBody', true));
        w.legs = [-0.1, 0.1].map(function (lx) {
            var lb = self.B(); lb.add('box', M.pants, [0, -0.3, 0], [0.15, 0.62, 0.17]); lb.add('box', M.tire, [0, -0.6, 0.04], [0.16, 0.1, 0.24]);
            var e = lb.build('leg', true); e.setLocalPosition(lx, 0.72, 0); w.root.addChild(e); return e;
        });
        var ab = this.B(); ab.add('box', M.post, [0, 0, 0.32], [0.05, 0.05, 0.7]); ab.add('box', M.metal, [0, 0, 0.68], [0.04, 0.22, 0.18]);
        w.axe = ab.build('axe', true); w.axe.setLocalPosition(0.3, 1.25, 0.05); w.root.addChild(w.axe);
        w.carry = this.logT.clone(); w.carry.enabled = false; w.carry.setLocalScale(0.55, 0.55, 0.55); w.carry.setLocalPosition(0, 1.45, -0.05); w.root.addChild(w.carry);
        this.put(w.root, w.x, 0, w.z); this.workers.push(w);
        return w;
    };

    // ---- Kamera ----
    G.initCamera = function () {
        var a = Math.max(0.3, window.innerWidth / Math.max(1, window.innerHeight));
        this.zMin = 5.5; this.zMax = Math.max(16, 21 / a); this.zoom = this.zoomT = clamp(Math.max(10, 16 / a), this.zMin, this.zMax);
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
    G.felled = function (t) { t.regrow = 6.5; this.burst(t.x, 0.7, t.z, 6, true); };

    // ===================== Güncelleme ve animasyonlar =====================
    G.update = function (dt, raw) {
        var s = this.sim, d = s.D;
        s.tick(Math.min(raw, 1));                       // üretim mantığı (değişmedi)
        this.saveTimer += dt; this.hudTimer += dt; this.time = (this.time || 0) + dt;
        if (this.saveTimer > 10) { this.saveTimer = 0; save(d); }
        if (this.hudTimer > 0.2) { this.hudTimer = 0; this.refreshHud(); }
        this.zoom += (this.zoomT - this.zoom) * Math.min(1, dt * 10); this.applyCamera();
        this.spawnVisuals(dt);
        this.animBelts(dt); this.animTrees(dt); this.animWorkers(dt); this.animSaw(dt);
        this.animTruck(dt); this.animStacks(); this.animParts(dt); this.dayNight(dt);
    };

    G.spawnVisuals = function (dt) {
        var s = this.sim, d = s.D, i;
        var nl = Math.min(5, Math.max(0, Math.floor(d.totalLogs - this.lastLogs)));
        if (d.totalLogs > this.lastLogs) this.lastLogs = Math.floor(d.totalLogs);
        for (i = 0; i < nl && this.logs.length < 24; i++) {
            var l = this.logT.clone(); l.enabled = true; this.put(l, this.BELT0 + 0.2 - i * 0.9, 0.9, (i % 2) * 0.06);
            this.logs.push({ e: l, x: this.BELT0 + 0.2 - i * 0.9 });
        }
        var made = d.planks + d.totalPlanksSold; this.plankAcc = (this.plankAcc || 0) + Math.max(0, made - this.lastMade); this.lastMade = made;
        while (this.plankAcc >= 1) {
            this.plankAcc -= 1;
            if (this.planksV.length < 26) {
                var p = this.plankT.clone(); p.enabled = true; this.put(p, this.BELT1 + 0.1, 0.72, ((this.planksV.length % 3) - 1) * 0.2);
                this.planksV.push({ e: p, x: this.BELT1 + 0.1 });
            }
        }
        this.soldSinceTruck += Math.max(0, d.totalPlanksSold - this.lastSold); this.lastSold = d.totalPlanksSold;
        while (this.workers.length < Math.min(d.workers, 12)) this.makeWorker(this.workers.length);
    };

    G.scroll = function (mat, dist) {
        if (dist === 0) return;
        mat.diffuseMapOffset.x = (mat.diffuseMapOffset.x - dist / 1.4) % 1000; mat.update();
    };

    G.animBelts = function (dt) {
        var s = this.sim, moved = false, moved2 = false, limit = this.SAWX - 0.8, i;
        this.logs.sort(function (a, b) { return b.x - a.x; });
        for (i = 0; i < this.logs.length; i++) {
            var lg = this.logs[i], nx = lg.x + 3.2 * dt;
            if (!s.sawActive && nx > limit) nx = Math.max(lg.x, Math.min(nx, limit));
            if (nx > lg.x + 1e-4) moved = true;
            lg.x = nx; lg.e.setLocalPosition(nx, 0.9, lg.e.getLocalPosition().z);
            if (nx >= this.SAWX && s.sawActive) { this.burst(this.SAWX + 0.2, 1.0, 0.5, 5, false); lg.e.destroy(); this.logs.splice(i, 1); i--; }
            else limit = Math.min(limit, lg.x) - 0.85;
        }
        for (i = this.planksV.length - 1; i >= 0; i--) {
            var pk = this.planksV[i]; pk.x += 2.2 * dt; moved2 = true; pk.e.setLocalPosition(pk.x, 0.72, pk.e.getLocalPosition().z);
            if (pk.x >= this.BELT2 - 0.3) { pk.e.destroy(); this.planksV.splice(i, 1); }
        }
        this.scroll(this.M.beltA, moved || s.sawActive ? 3.2 * dt : 0);
        this.scroll(this.M.beltB, moved2 ? 2.2 * dt : 0);
    };

    G.animTrees = function (dt) {
        var tm = this.time || 0;
        this.trees.forEach(function (t) {
            if (t.regrow > 0) t.regrow = Math.max(0, t.regrow - dt);
            var r = t.regrow;
            if (r > 5.7) { var a = Math.pow((6.5 - r) / 0.8, 2) * 88; t.m.enabled = true; t.e.setLocalEulerAngles(0, 0, t.dir * Math.min(88, a)); t.m.setLocalScale(t.sc, t.sc, t.sc); }
            else if (r > 1.8) t.m.enabled = false;
            else if (r > 0) { var g = smooth(1 - r / 1.8), k = t.sc * (0.12 + 0.88 * g); t.m.enabled = true; t.e.setLocalEulerAngles(0, 0, 0); t.m.setLocalScale(k, k, k); }
            else {
                t.m.enabled = true; t.m.setLocalScale(t.sc, t.sc, t.sc);
                if (t.shake > 0) { t.shake = Math.max(0, t.shake - dt * 3); t.e.setLocalEulerAngles(0, 0, Math.sin(tm * 38) * 2.2 * t.shake); } else t.e.setLocalEulerAngles(0, 0, 0);
            }
            if (t.claim && (t.claim.tree !== t)) t.claim = null;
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

    G.animWorkers = function (dt) {
        var d = this.sim.D, full = d.logs >= YARD_CAP - 0.5, self = this;
        this.workers.forEach(function (w, idx) {
            w.walking = false; var axeA = -35, bob = 0;
            if (w.state === 'seek' || w.state === 'idle') {
                if (!full) {
                    var best = null, bd = 1e9;
                    self.trees.forEach(function (t) { if (t.regrow <= 0 && !t.claim) { var dd = Math.hypot(t.x - w.x, t.z - w.z); if (dd < bd) { bd = dd; best = t; } } });
                    if (best) { best.claim = w; w.tree = best; w.state = 'walk'; } else w.state = 'idle';
                } else w.state = 'idle';
                if (w.state === 'idle') self.moveTo(w, self.BELT0 - 0.5, -1.3 + (idx % 4) * 0.8, 1.2, dt);
            }
            if (w.state === 'walk') {
                var t = w.tree;
                if (!t || t.regrow > 0) { w.state = 'seek'; }
                else if (self.moveTo(w, t.x + 1.0, t.z + 0.15, 2.4, dt)) { w.state = 'chop'; w.t = 0; w.strike = 0; }
            }
            if (w.state === 'chop') {
                var tr = w.tree;
                if (!tr || tr.regrow > 0) { w.state = 'seek'; }
                else {
                    w.t += dt; var dx = tr.x - w.x, dz = tr.z - w.z; var yaw = Math.atan2(dx, dz) * 57.2958; w.yaw += (((yaw - w.yaw + 540) % 360) - 180) * Math.min(1, dt * 10);
                    var ph = (w.t % 0.5) / 0.5;
                    axeA = ph < 0.7 ? lerp(-35, -85, smooth(ph / 0.7)) : lerp(-85, 38, (ph - 0.7) / 0.3);
                    if (ph < w.strike) { self.burst(tr.x + 0.4, 0.9, tr.z, 3, true); tr.shake = 1; }
                    w.strike = ph;
                    if (w.t > 1.6) { self.felled(tr); tr.claim = null; w.carry.enabled = true; w.state = 'haul'; }
                }
            }
            if (w.state === 'haul') {
                axeA = -10;
                if (self.moveTo(w, self.BELT0 - 0.45, -0.8 + (idx % 4) * 0.5, 2.2, dt)) { w.carry.enabled = false; w.state = 'seek'; }
            }
            bob = w.walking ? Math.abs(Math.sin(w.phase)) * 0.06 : 0;
            w.root.setLocalPosition(w.x, bob, w.z); w.root.setLocalEulerAngles(0, w.yaw, 0);
            var sw = w.walking ? Math.sin(w.phase) * 34 : 0;
            w.legs[0].setLocalEulerAngles(sw, 0, 0); w.legs[1].setLocalEulerAngles(-sw, 0, 0);
            w.axe.setLocalEulerAngles(axeA, 0, 0);
        });
    };

    G.animSaw = function (dt) {
        var s = this.sim, target = s.sawActive ? 1000 : 0;
        this.bladeV = (this.bladeV || 0) + (target - (this.bladeV || 0)) * Math.min(1, dt * (s.sawActive ? 6 : 2.5));
        if (this.bladeV > 1) this.blade.rotateLocal(0, 0, -this.bladeV * dt);
        if (s.sawActive) {
            this.dust += dt;
            while (this.dust > 0.06) { this.dust -= 0.06; this.burst(this.SAWX + 0.1, 0.95, 0.55, 1, false); }
        }
        var sm = this.smoke, i;
        for (i = 0; i < sm.length; i++) {
            var p = sm[i];
            if (s.sawActive || p.t > 0) { p.t += dt; if (p.t > 3) p.t = s.sawActive ? 0 : -1; }
            var on = p.t > 0 && p.t <= 3;
            p.e.enabled = on;
            if (on) { var k = p.t / 3; p.e.setPosition(5.2 + k * 1.1, 5.6 + k * 2.8, -1.3 - k * 0.6); var sc = (0.3 + k * 1.0) * (1 - k * 0.5); p.e.setLocalScale(sc, sc, sc); }
        }
    };

    G.burst = function (x, y, z, n, chips) {
        for (var i = 0; i < this.parts.length && n > 0; i++) {
            var p = this.parts[i]; if (p.life > 0) continue;
            p.life = 0.5 + Math.random() * 0.5; p.vx = (Math.random() - 0.3) * 2.4; p.vy = 1.6 + Math.random() * 2.2; p.vz = (Math.random() - 0.2) * 2.6;
            p.e.enabled = true; p.e.setPosition(x, y, z); p.e.setLocalScale(1, 1, 1); n--;
        }
    };
    G.animParts = function (dt) {
        for (var i = 0; i < this.parts.length; i++) {
            var p = this.parts[i]; if (p.life <= 0) continue;
            p.life -= dt; p.vy -= 9 * dt;
            var q = p.e.getPosition(); p.e.setPosition(q.x + p.vx * dt, Math.max(0.03, q.y + p.vy * dt), q.z + p.vz * dt);
            if (p.life <= 0) p.e.enabled = false; else p.e.setLocalScale(Math.min(1, p.life * 3), Math.min(1, p.life * 3), Math.min(1, p.life * 3));
        }
    };

    G.animTruck = function (dt) {
        var T = this.truck, te = this.truckE, f = this.fork, tm = this.time || 0, DOCK = this.DOCKX - 0.55, trips = 3, TL = 1.6;
        if (T.state === 'idle') { if (this.soldSinceTruck >= 8) { this.soldSinceTruck = 0; T.state = 'in'; T.cargoN = 0; te.cargo.forEach(function (c) { c.enabled = false; }); } }
        else if (T.state === 'in') { T.x = Math.max(DOCK, T.x - 10 * dt); if (T.x <= DOCK) { T.state = 'load'; T.t = 0; } }
        else if (T.state === 'load') { T.t += dt; if (T.t >= trips * TL + 0.3) T.state = 'out'; }
        else if (T.state === 'out') { T.x += 10 * dt; if (T.x > 31) { T.state = 'idle'; T.x = 31; te.cargo.forEach(function (c) { c.enabled = false; }); } }
        var moving = T.state === 'in' || T.state === 'out';
        te.setLocalPosition(T.x, moving ? Math.abs(Math.sin(tm * 22)) * 0.025 : 0, 5.6);
        te.enabled = T.x < 30.5;
        // forklift: yükleme animasyonu
        var fx = this.DOCKX, fz = 1.2, fy = 0.35, pallet = false;
        if (T.state === 'load' && T.t < trips * TL) {
            var trip = Math.floor(T.t / TL), p = (T.t % TL) / TL, bx = T.x + [-0.4, 0.95, 2.3][trip];
            pallet = p < 0.6;
            if (p < 0.15) { /* bekle */ }
            else if (p < 0.5) { var u = smooth((p - 0.15) / 0.35); fx = lerp(this.DOCKX, bx, u); fz = lerp(1.2, 3.1, u); fy = lerp(0.35, 1.25, u); }
            else if (p < 0.6) { fx = bx; fz = 3.1; fy = 1.25; }
            else { var v = smooth((p - 0.6) / 0.4); fx = lerp(bx, this.DOCKX, v); fz = lerp(3.1, 1.2, v); fy = lerp(1.25, 0.35, v); if (!te.cargo[trip].enabled) te.cargo[trip].enabled = true; }
            if (p >= 0.6 && p < 0.62) pallet = false;
        } else if (T.state === 'out' || T.state === 'idle') { /* truck loaded stays */ }
        f.root.setLocalPosition(fx, 0.08, fz); f.car.setLocalPosition(0, fy, 1.1); f.pallet.enabled = pallet;
    };

    G.animStacks = function () {
        var s = this.sim, fill = s.D.planks / s.storageCap;
        for (var k = 0; k < this.stacks.length; k++) {
            var h = clamp(fill * 6 - k, 0, 1) * 1.4;
            if (h < 0.03) { this.stacks[k].enabled = false; continue; }
            this.stacks[k].enabled = true; this.stacks[k].setLocalScale(1, h, 1);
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
            '.we-card{flex:0 0 auto;width:112px;scroll-snap-align:start;border:1px solid var(--bd);border-radius:16px;background:linear-gradient(#2b4b36,#1d3425);color:var(--tx);padding:8px 8px 7px;text-align:left;font:inherit;display:flex;flex-direction:column;gap:2px;box-shadow:0 4px 10px rgba(0,0,0,.3)}' +
            '.we-card .ic{font-size:22px;line-height:1}.we-card .n{font-size:13px}.we-card .lv{font-size:10px;opacity:.65;font-weight:600}.we-card .f{font-size:10.5px;opacity:.85;font-weight:600;min-height:26px}' +
            '.we-card .c{margin-top:3px;text-align:center;border-radius:10px;padding:5px 0;font-size:13px;background:linear-gradient(#f7c24f,#e09a1c);color:#2a1a00}' +
            '.we-card.off{filter:saturate(.35) brightness(.75)}.we-card.off .c{background:#4a4f4a;color:#b5b9b4}.we-card:active{transform:scale(.97)}' +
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
            ['⌖', function () { self.pan.set(0, 0, 0); self.zoomT = clamp(Math.max(10, 16 / Math.max(0.3, innerWidth / innerHeight)), self.zMin, self.zMax); }]].forEach(function (z) {
            var b = el('button', '', zoom, z[0]); b.addEventListener('click', z[1]);
        });
        var bot = el('div', 'we', null); bot.id = 'we-bot'; var cards = el('div', '', bot); cards.id = 'we-cards';
        this.ups = [
            { n: 'İşçi Al', ic: '👷', lv: function () { return sim.D.workers + '/' + MAX_WORKERS; }, cost: function () { return sim.workerCost; }, info: function () { return '+0.4 kütük/sn'; }, buy: function () { return sim.buyWorker(); } },
            { n: 'Balta', ic: '🪓', lv: function () { return 'Sv ' + sim.D.axeLevel; }, cost: function () { return sim.axeCost; }, info: function () { return 'Dokunuş +' + sim.logsPerTap + ' kütük'; }, buy: function () { return sim.buyAxe(); } },
            { n: 'Testere', ic: '🪚', lv: function () { return 'Sv ' + sim.D.sawLevel; }, cost: function () { return sim.sawCost; }, info: function () { return sim.sawRate.toFixed(2) + ' kütük/sn'; }, buy: function () { return sim.buySaw(); } },
            { n: 'Depo', ic: '📦', lv: function () { return 'Sv ' + sim.D.storageLevel; }, cost: function () { return sim.storageCost; }, info: function () { return 'Kapasite ' + sim.storageCap; }, buy: function () { return sim.buyStorage(); } },
            { n: 'Sevkiyat', ic: '🚚', lv: function () { return 'Sv ' + sim.D.truckLevel; }, cost: function () { return sim.truckCost; }, info: function () { return sim.sellRate.toFixed(1) + ' tahta/sn'; }, buy: function () { return sim.buyTruck(); } }
        ];
        this.ups.forEach(function (u) {
            u.btn = el('button', 'we-card', cards);
            u.eIc = el('div', 'ic', u.btn, u.ic); u.eN = el('div', 'n', u.btn, u.n); u.eLv = el('div', 'lv', u.btn); u.eF = el('div', 'f', u.btn); u.eC = el('div', 'c', u.btn);
            u.btn.addEventListener('click', function () { u.buy(); self.refreshHud(); });
        });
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
        var s = this.sim, d = s.D, q = s.quest;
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
        this.ups.forEach(function (u) {
            var c = u.cost(); u.eLv.textContent = u.lv(); u.eF.textContent = u.info(); u.eC.textContent = '₺' + fmt(c);
            u.btn.classList.toggle('off', d.money < c);
        });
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
