/* Wood Empire Tycoon - PlayCanvas sürümü (Unity prototipinin JS portu).
 * Tek dosya: sahne içeriğini kendisi kurar, "preload" script olarak çalışır. */
(function () {
    'use strict';

    // ===================== Simülasyon (Simulation.cs portu) =====================
    var CAP_OFFLINE = 8 * 3600, PLANKS_PER_LOG = 2, YARD_CAP = 50, MAX_WORKERS = 40;
    var SAVE_KEY = 'WoodEmpireSave_pc_v1', SET_KEY = 'WoodEmpireSet_v1', FROZEN = false;
    // Personel görevleri: her görev bir üretim aşamasına bağlıdır, çalışma alanı (slot) sayısı sınırlıdır
    var ROLES = [
        { id: 'forester', n: 'Orman İşçisi', ic: 'axe', wage: 0.30, slots: 12, area: 'Kesim alanı' },
        { id: 'hauler', n: 'Kütük Taşıyıcı', ic: 'cart', wage: 0.30, slots: 6, area: 'Orman → fabrika' },
        { id: 'operator', n: 'Makine Operatörü', ic: 'gear', wage: 0.45, slots: 1, area: 'Testere' },
        { id: 'depot', n: 'Depo Çalışanı', ic: 'shelf', wage: 0.35, slots: 2, area: 'Tahta deposu', req: ['storageLevel', 1, 'Depo Sv 1'] },
        { id: 'packer', n: 'Paketleme İşçisi', ic: 'plank', wage: 0.35, slots: 2, area: 'Paketleme istasyonu', req: ['packStation', 1, 'Paketleme istasyonu'] },
        { id: 'shipper', n: 'Sevkiyat Personeli', ic: 'box', wage: 0.35, slots: 1, area: 'Yükleme rampası' },
        { id: 'forklift', n: 'Forklift Operatörü', ic: 'forklift', wage: 0.50, slots: 1, area: 'Yükleme rampası', req: ['storageLevel', 2, 'Depo Sv 2'] },
        { id: 'techop', n: 'Bakım Teknisyeni', ic: 'gear', wage: 0.60, slots: 2, area: 'Tüm tesisler', req: ['fac_kiln', 1, 'Kurutma tesisi'] },
        { id: 'kilnop', n: 'Fırın Operatörü', ic: 'gear', wage: 0.50, slots: 2, area: 'Kurutma tesisi', req: ['fac_kiln', 1, 'Kurutma tesisi'] },
        { id: 'planeop', n: 'Planya Operatörü', ic: 'gear', wage: 0.55, slots: 2, area: 'Planya tesisi', req: ['fac_planer', 1, 'Planya tesisi'] },
        { id: 'plyop', n: 'Pres Operatörü', ic: 'gear', wage: 0.60, slots: 2, area: 'Kontrplak tesisi', req: ['fac_ply', 1, 'Kontrplak tesisi'] },
        { id: 'mdfop', n: 'Lif Hattı Operatörü', ic: 'gear', wage: 0.60, slots: 2, area: 'MDF tesisi', req: ['fac_mdf', 1, 'MDF tesisi'] },
        { id: 'furnop', n: 'Mobilya Ustası', ic: 'gear', wage: 0.70, slots: 2, area: 'Mobilya fabrikası', req: ['fac_furn', 1, 'Mobilya fabrikası'] },
        { id: 'doorop', n: 'Kapı Hattı Operatörü', ic: 'gear', wage: 0.65, slots: 2, area: 'Kapı ve panel fabrikası', req: ['fac_door', 1, 'Kapı ve panel fabrikası'] },
        { id: 'packop', n: 'Paketleme Tesisi Operatörü', ic: 'box', wage: 0.55, slots: 2, area: 'Paketleme tesisi', req: ['fac_pack', 1, 'Paketleme tesisi'] },
        { id: 'logiop', n: 'Lojistik Koordinatörü', ic: 'forklift', wage: 0.70, slots: 2, area: 'Lojistik merkezi', req: ['fac_logi', 1, 'Lojistik merkezi'] },
        { id: 'qc', n: 'Kalite Kontrol Uzmanı', ic: 'gear', wage: 0.75, slots: 2, area: 'Tüm tesisler', req: ['fac_planer', 1, 'Planya tesisi'] },
        { id: 'driver', n: 'Kamyon Şoförü', ic: 'cart', wage: 0.50, slots: 3, area: 'Sevkiyat rotası', req: ['fac_logi', 1, 'Lojistik merkezi'] },
        { id: 'manager', n: 'Fabrika Yöneticisi', ic: 'box', wage: 1.20, slots: 1, area: 'Tüm tesisler', req: ['fac_pack', 1, 'Paketleme tesisi'] },
        { id: 'expop', n: 'İhracat Uzmanı', ic: 'box', wage: 0.85, slots: 2, area: 'İhracat terminali', req: ['fac_exp', 1, 'İhracat terminali'] }
    ];
    // MERKEZİ EKONOMİ YAPILANDIRMASI: fiyat, çarpan, sipariş ve gider sabitleri tek yerden okunur
    var ECON = {
        basePrice: 2.6, marketAmp: 0.2, marketPeriod: 120,                                   // tahta taban fiyatı ($) ve piyasa dalgalanması
        orderK: 0.5, orderBig: [[100, 0.25], [200, 0.5]],                                  // sipariş ödülü: taban katsayı, büyük sipariş primi (adet eşiği, ek katsayı)
        mulDry: 1.30, mulPlaned: 2.00,                                                     // kurutulmuş / işlenmiş tahta değer çarpanı
        fm: { ply: 6.4, mdf: 4.2, furn: 20, door: 15, pack: 1.15, logi: 1.25, exp: 1.35 },   // tesis ürün değer çarpanları
        pm: { furn: [10.5, 16, 33, 50, 48], door: [22, 10, 13, 34] },         // ürün programı çarpanları
        opWageScale: 1.15,                                                                 // tesis operatörü maaş ölçeği
        g: { saw: 1.9, axe: 1.95, truck: 1.8, storage: 1.7, yard: 1.8, worker: 1.45 },          // kademeli maliyet artış katsayıları
        facCost: { kiln: 3e4, planer: 1.2e5, mdf: 4e5, ply: 8e5, pack: 2e6, door: 4e6, logi: 1e7, furn: 2e7, exp: 5e7 },
        parcelCost: { dep1: 4e4, for3: 1.5e5, dep2: 3e5, prod1: 1e6, log1: 5e6, prod2: 1.2e7, ind1: 3e7, log2: 6e7, ind2: 1.5e8 },                                                       // tesis ve parsel yatırım maliyeti ölçekleri
        storageUpkeep: 0.0035                                                              // depo kapasitesi başına saniyelik gider ($)
    };
    // Sanayi tesisleri: gerçek hammadde zinciri (yaş tahta → kurutma → planya → satış). Yeni tesisler bu tabloya eklenir.
    var FAC_IDS = ['kiln', 'planer', 'ply', 'mdf', 'furn', 'door', 'pack', 'logi', 'exp'], NPROD = 6, KILN_CH = 30, KILN_T = 20, SHAV_CAP = 300, FAC_WEAR = 0.04;
    var FAC = {
        kiln: { n: 'Kurutma Tesisi', cost: 3000, build: 40, req: ['sawLevel', 2, 'Testere Sv 2'], role: 'kilnop', rk: 'planks', raw: 'Yaş tahta', out: 'Kurutulmuş tahta', maint: 0.08, energy: 0.35, lvlC: 1200, mC: 1500, cC: 400, maxM: 7, unit: 'Fırın',
            d: 'Testereden çıkan yaş tahtayı fırınlarda kurutur. Kurutulmuş tahta %30 daha değerli satılır ve planya tesisine hammadde olur.' },
        planer: { n: 'Planya Tesisi', cost: 8000, build: 55, req: ['fac_kiln', 1, 'Kurutma tesisi'], role: 'planeop', rk: 'dry', raw: 'Kurutulmuş tahta', out: 'İşlenmiş tahta', maint: 0.12, energy: 0.5, lvlC: 2500, mC: 3000, cC: 700, maxM: 6, unit: 'Hat',
            d: 'Kurutulmuş tahtayı yüzey düzeltip standart ölçüye getirir. İşlenmiş tahta %100 daha değerlidir; kalan talaş atık stokuna gider.' },
        ply: { n: 'Kontrplak Tesisi', cost: 20000, build: 70, req: ['fac_planer', 1, 'Planya tesisi'], role: 'plyop', raw: 'İşlenmiş tahta', out: 'Kontrplak levha', rk: 'planed', ok: 'ply', ratio: 2, ru: 'tahta', ou: 'levha', rate: 0.5, mul: ECON.fm.ply, rm: 'mulPlaned', waste: 0.05, maint: 0.2, energy: 0.9, lvlC: 5000, mC: 6000, cC: 900, maxM: 6, unit: 'Pres hattı',
            d: 'İşlenmiş tahtayı katmanlayıp yapıştırır ve sıcak preste kontrplak levhaya çevirir. 2 tahtadan 1 levha çıkar; levha tahtadan çok daha değerlidir.' },
        mdf: { n: 'MDF ve Yonga Tesisi', cost: 15000, build: 60, req: ['fac_planer', 1, 'Planya tesisi'], role: 'mdfop', raw: 'Talaş (atık)', out: 'MDF levha', rk: 'shav', ok: 'mdf', ratio: 3, ru: 'talaş', ou: 'levha', rate: 0.4, mul: ECON.fm.mdf, rm: '', waste: 0, maint: 0.25, energy: 1.1, lvlC: 4000, mC: 5000, cC: 800, maxM: 6, unit: 'Lif hattı',
            d: 'Testere ve planyadan çıkan talaşı değerlendirir: 3 birim talaştan 1 MDF levha üretilir. Atığı paraya çevirir.' },
        furn: { prods: [ { n: 'Masa', ratio: 2, rate: 1, mul: ECON.fm.furn, lvl: 1 }, { n: 'Sandalye', ratio: 1, rate: 1.5, mul: ECON.pm.furn[0], lvl: 1 }, { n: 'Raf', ratio: 1.5, rate: 1.2, mul: ECON.pm.furn[1], lvl: 2 }, { n: 'Dolap', ratio: 3, rate: 0.7, mul: ECON.pm.furn[2], lvl: 3 }, { n: 'Yatak', ratio: 4, rate: 0.55, mul: ECON.pm.furn[3], lvl: 4 }, { n: 'Ofis mobilyası', ratio: 3.5, rate: 0.6, mul: ECON.pm.furn[4], lvl: 5 } ], n: 'Mobilya Fabrikası', cost: 45000, build: 85, req: ['fac_ply', 1, 'Kontrplak tesisi'], role: 'furnop', raw: 'Kontrplak levha', out: 'Mobilya', rk: 'ply', ok: 'furn', ratio: 2, ru: 'levha', ou: 'mobilya', rate: 0.25, mul: 20, rm: 'mulPly', waste: 0.04, maint: 0.35, energy: 1.2, lvlC: 9000, mC: 11000, cC: 1500, maxM: 6, unit: 'Montaj hattı',
            d: 'Kontrplak levhaları keser, birleştirir ve boyar: 2 levhadan 1 mobilya çıkar. En yüksek katma değerli ürün.' },
        door: { prods: [ { n: 'İç kapı', ratio: 3, rate: 1, mul: ECON.fm.door, lvl: 1 }, { n: 'Panel kapı', ratio: 4, rate: 0.8, mul: ECON.pm.door[0], lvl: 2 }, { n: 'Dekoratif panel', ratio: 2, rate: 1.2, mul: ECON.pm.door[1], lvl: 2 }, { n: 'Ahşap kaplama', ratio: 2.5, rate: 1.1, mul: ECON.pm.door[2], lvl: 3 }, { n: 'Özel ölçülü kapı', ratio: 5, rate: 0.6, mul: ECON.pm.door[3], lvl: 4 } ], n: 'Kapı ve Panel Fabrikası', cost: 30000, build: 70, req: ['fac_planer', 1, 'Planya tesisi'], role: 'doorop', raw: 'İşlenmiş tahta', out: 'Kapı ve panel', rk: 'planed', ok: 'door', ratio: 3, ru: 'tahta', ou: 'kapı', rate: 0.3, mul: 9.5, rm: 'mulPlaned', waste: 0.06, maint: 0.3, energy: 1.0, lvlC: 7000, mC: 8000, cC: 1200, maxM: 6, unit: 'Kapı hattı',
            d: 'İşlenmiş tahtadan iç kapı ve duvar paneli üretir: 3 tahtadan 1 kapı çıkar. Yapı sektörüne satılır.' },
        pack: { n: 'Paketleme Tesisi', svc: 1, cost: 25000, build: 60, req: ['fac_planer', 1, 'Planya tesisi'], role: 'packop', raw: 'Değerli ürünler', out: 'Paketli ürün', rate: 2.0, mul: ECON.fm.pack, maint: 0.18, energy: 0.5, lvlC: 5000, mC: 6000, cC: 1200, maxM: 6, unit: 'Paketleme hattı', cpT: 'Paketleme kapasitesi', cpD: 'Saniyedeki paket +%20',
            d: 'Kontrplak, MDF, mobilya, kapı ve işlenmiş tahtayı paketler. Paketli ürünler %15 daha pahalı satılır. Kapasite aşılırsa fazlası paketsiz satılır.' },
        logi: { n: 'Lojistik ve Dağıtım Merkezi', svc: 1, cost: 40000, build: 75, req: ['fac_pack', 1, 'Paketleme tesisi'], role: 'logiop', raw: 'Sevkiyat kuyruğu', out: 'Dağıtılan ürün', rate: 1.0, mul: ECON.fm.logi, maint: 0.3, energy: 0.6, lvlC: 8000, mC: 9000, cC: 1800, maxM: 6, unit: 'Yükleme rampası', cpT: 'Dağıtım kapasitesi', cpD: 'Sevkiyat hızı artar',
            d: 'Depolardan sevkiyatı toplar ve dağıtır. Her rampa toplam satış ve sevkiyat hızını artırır; ürünler depoda birikmeden müşteriye gider.' },
        exp: { n: 'İhracat Terminali', svc: 1, cost: 70000, build: 90, req: ['fac_logi', 1, 'Lojistik merkezi'], role: 'expop', raw: 'Paketli ürünler', out: 'İhraç edilen ürün', rate: 0.8, mul: ECON.fm.exp, maint: 0.45, energy: 0.8, lvlC: 12000, mC: 15000, cC: 2500, maxM: 6, unit: 'Konteyner hattı', cpT: 'Gümrük kapasitesi', cpD: 'İhracat hızı +%20',
            d: 'Paketli ürünleri konteynerle yurt dışına gönderir. İhraç edilen ürün %35 daha yüksek fiyata satılır; kapasite sınırlıdır.' }
    };
    function roleFac(r) { for (var i = 0; i < FAC_IDS.length; i++) if (FAC[FAC_IDS[i]].role === r) return FAC_IDS[i]; return ''; }
    FAC_IDS.forEach(function (id) { var F = FAC[id], k0 = ECON.facCost[id] / F.cost; F.cost = ECON.facCost[id]; k0 = Math.pow(k0, 0.85); ['lvlC', 'mC', 'cC'].forEach(function (k) { F[k] = Math.round(F[k] * k0 / 100) * 100; }); });
    ROLES.forEach(function (r) { if (roleFac(r.id)) r.wage = Math.round(r.wage * ECON.opWageScale * 1000) / 1000; });
    var FAC_STAGES = ['Alan hazırlığı', 'Temel ve altyapı', 'Bina inşaatı', 'Makine kurulumu'];
    function facNew() { return { st: 0, t: 0, tot: 0, lvl: 1, m: 1, cp: 0, run: 1, load: 0, act: 0, why: '', rate: 0, vrate: 0, out: 0, rev: 0, cond: 100, rt: 0, u: 0, vacc: 0, land: 0, pi: 0 }; }
    var TOOLS = [
        { id: 'toolSaw', n: 'Motorlu Testere', cost: 400, mul: 1.5, upkeep: 0.06, req: ['axeLevel', 3, 'Balta Sv 3'], d: 'Orman işçilerinin kesim hızı ×1.5; işçi başına yakıt gideri' },
        { id: 'toolHarv', n: 'Endüstriyel Kesici', cost: 3000, mul: 2.2, upkeep: 0.15, req: ['axeLevel', 6, 'Balta Sv 6'], pre: 'toolSaw', d: 'Orman işçilerinin kesim hızı ×2.2; yüksek bakım gideri' },
        { id: 'toolAuto', n: 'Otomatik Hasat Hattı', cost: 250000, mul: 3.6, upkeep: 0.40, req: ['axeLevel', 9, 'Balta Sv 9'], pre: 'toolHarv', d: 'Orman işçilerinin kesim hızı ×3.6; çok yüksek bakım gideri' },
        { id: 'toolPlant', n: 'Fidan Dikme Makinesi', cost: 6000, mul: 1, upkeep: 0.25, flat: true, req: ['axeLevel', 5, 'Balta Sv 5'], d: 'Kesilen alan hızla yeniden ağaçlanır: kesim alanı kapasitesi +%25, kesim hızı +%10, ağaçlar daha hızlı büyür' },
        { id: 'toolTrail', n: 'Kütük Römorku', cost: 9000, mul: 1, upkeep: 0.20, flat: true, req: ['storageLevel', 2, 'Depo Sv 2'], d: 'Ormandan fabrikaya kütük taşıma hızı +%35; sabit yakıt ve bakım gideri' }
    ];
    var WEEK_N = 12, ORDER_Q_MAX = 4, REPAIR_TIME = 5, SAW_WEAR = 0.05, SAW_FLOOR = 25, YARD_MAX = 6, SAW_MAX = 3, PACK_COST = 1500;
    var VEHICLES = [{ n: 'Kamyonet', add: 0.3, upkeep: 0.15, cost: 400 }, { n: 'Kamyon', add: 0.5, upkeep: 0.25, cost: 1500 }, { n: 'Tır', add: 0.8, upkeep: 0.40, cost: 5000 }], FLEET_MAX = VEHICLES.length;
    function roleDef(id) { for (var i = 0; i < ROLES.length; i++) if (ROLES[i].id === id) return ROLES[i]; return null; }
    var FOREST_CAP = 30, CUT_RATE = 0.4, HAUL_BASE = 0.5, HAUL_RATE = 0.9, NO_OPERATOR = 0.6, NO_SHIPPER = 0.7, IDLE_WAGE = 0.3, XP_TAU = 1800;
    

    // ===== Arazi parselleri (FAZ A): veri tabanlı, kayda bağlı, gerçek etkili =====
    function builtN(d) { var n = 0; FAC_IDS.forEach(function (id) { if (d.fac[id] && d.fac[id].st === 2) n++; }); return n; }
    function pst(d, id) { var v = d.parcels[id]; return v ? (v.s || 0) : 0; }
    var PARCELS = [
        { id: 'for3', n: 'Orman parseli III', use: 'for', cost: 25000, bcost: 8000, clr: 40, bt: 30, x: 8, z: 22, w: 14, d: 9, reqT: 'İkinci orman bölgesi açık', req: function (d) { return !!d.region2; }, fx: { forest: 20, fslots: 4 }, fxT: '+12 ağaç, kesim alanı +20, +4 orman işçisi yeri', big: 0 },
        { id: 'dep1', n: 'Kereste depolama sahası', use: 'dep', cost: 6000, bcost: 3000, clr: 20, bt: 30, x: 30, z: 13, w: 10, d: 8, reqT: 'Kurutma tesisi çalışmalı', req: function (d) { return d.fac.kiln.st === 2; }, fx: { cap: 60, yard: 25 }, fxT: '+60 depo, +25 kütük alanı', big: 0 },
        { id: 'dep2', n: 'Kapalı depo kompleksi', use: 'dep', cost: 22000, bcost: 10000, clr: 30, bt: 45, x: 42, z: 13, w: 10, d: 8, reqT: 'Depolama I ve Planya tesisi', req: function (d) { return pst(d, 'dep1') === 4 && d.fac.planer.st === 2; }, fx: { cap: 120, yard: 50 }, fxT: '+120 depo, +50 kütük alanı', big: 1 },
        { id: 'log1', n: 'Lojistik parseli', use: 'log', cost: 45000, bcost: 20000, clr: 30, bt: 45, x: 54, z: 13, w: 10, d: 8, reqT: 'Paketleme merkezi çalışmalı', req: function (d) { return d.fac.pack.st === 2; }, fx: { sell: 0.08 }, fxT: 'Sevkiyat hızı +%8', big: 0 },
        { id: 'ind1', n: 'Enerji merkezi', use: 'ind', cost: 120000, bcost: 50000, clr: 45, bt: 60, x: 67, z: 13, w: 12, d: 9, reqT: '$150K toplam kazanç ve 4 tesis', req: function (d) { return d.totalEarned >= 150000 && builtN(d) >= 4; }, fx: { spd: 0.1 }, fxT: 'Tüm tesis hızı +%10', big: 1 },
        { id: 'prod1', n: 'Bakım ve onarım atölyesi', use: 'pro', cost: 30000, bcost: 18000, clr: 40, bt: 60, x: 30, z: 25, w: 10, d: 8, reqT: 'Depolama I ve 3 tesis', req: function (d) { return pst(d, 'dep1') === 4 && builtN(d) >= 3; }, fx: { mcap: 1 }, fxT: 'Tüm üretim tesislerinde +1 makine kapasitesi', big: 0 },
        { id: 'prod2', n: 'Talaş ve atık tesisi', use: 'pro', cost: 80000, bcost: 40000, clr: 50, bt: 80, x: 42, z: 25, w: 10, d: 8, reqT: 'Üretim I ve 5 tesis', req: function (d) { return pst(d, 'prod1') === 4 && builtN(d) >= 5; }, fx: { mcap: 1, spd: 0.05 }, fxT: '+1 makine kapasitesi, tesis hızı +%5', big: 1 },
        { id: 'log2', n: 'Konteyner sahası', use: 'con', cost: 150000, bcost: 70000, clr: 60, bt: 90, x: 54, z: 25, w: 10, d: 8, reqT: 'Lojistik parseli ve ihracat terminali', req: function (d) { return pst(d, 'log1') === 4 && d.fac.exp.st === 2; }, fx: { sell: 0.1 }, fxT: 'Sevkiyat hızı +%10', big: 1 },
        { id: 'ind2', n: 'Şirket yönetim kampüsü', use: 'ind', cost: 300000, bcost: 150000, clr: 75, bt: 120, x: 67, z: 25, w: 12, d: 9, reqT: 'Sanayi I ve $600K toplam kazanç', req: function (d) { return pst(d, 'ind1') === 4 && d.totalEarned >= 600000; }, fx: { spd: 0.15, sell: 0.05 }, fxT: 'Tesis hızı +%15, sevkiyat +%5', big: 1 }
    ];
    PARCELS.forEach(function (q) { q.cost = ECON.parcelCost[q.id]; q.bcost = Math.round(q.cost * 0.5); });
    function newData() {
        return { money: 50, logs: 0, planks: 0, workers: 0, axeLevel: 0, sawLevel: 0, storageLevel: 0, truckLevel: 0,
            totalLogs: 0, totalPlanksSold: 0, totalEarned: 0, playTime: 0, lastSaveUnix: 0,
            roles: { forester: 0, hauler: 0, operator: 0, shipper: 0, depot: 0, forklift: 0, packer: 0 }, xp: { forester: 0, hauler: 0, operator: 0, shipper: 0, depot: 0, forklift: 0, packer: 0 }, forestLogs: 0, hireRole: 'auto',
            toolSaw: 0, toolHarv: 0, toolAuto: 0, toolPlant: 0, toolTrail: 0, sawCond: 100, repairT: 0, yardLevel: 0, fleet: 0, sawCount: 1, packStation: 0, orderReady: false, readyQ: [], questReady: false,
            px: 0, life: 0, lvSeen: 0, chiefs: {}, bud: 1, ch: 0, gd: {}, eg: null, egN: 0, daily: null, week: null, cnt: { sp: 0, taps: 0, ev: 0, res: 0, ord: 0, rare: 0 }, sold: {}, buf: [], clk: 0, sp: 'cam', spO: {}, spS: {}, wv: 1, auM: 0, riv: {}, rvC: 0, let: 1, ms: {}, mq: [], mp: 0, mv: 0, evT: 420, badge: 0, perk: {}, br: {}, avgP: 0,
            fac: {}, dry: 0, planed: 0, shav: 0, ply: 0, mdf: 0, furn: 0, door: 0, tut: 0, guide: -1, ach: {}, dailyDay: '', dailyStreak: 0, region2: 0, prestige: 0, parcels: {}, ver: 2,
            orderNeed: 0, orderStartSold: 0, orderReward: 0, ordersDone: 0, questIndex: 0 };
    }

    // ===== RAKİPLER ve ÖZEL USTALAR =====
    // k: satın alınınca kalıcı katkı; pw: rakibin direnci (hamle etkisini böler)
    var RIVALS = [
        { id: 'kes', n: 'Kestane Kereste', c: 'Düzce', lv: 5, cost: 150000, pw: 1, k: 'wood', v: 0.10, col: '#a9602c', d: 'Aile şirketi, eski usul çalışır' },
        { id: 'boz', n: 'Bozdağ Orman', c: 'İzmir', lv: 10, cost: 5e6, pw: 1.2, k: 'haul', v: 0.12, col: '#4f7fc8', d: 'Geniş kamyon filosuyla övünür' },
        { id: 'poy', n: 'Poyraz Ahşap', c: 'Trabzon', lv: 15, cost: 1e8, pw: 1.4, k: 'fac', v: 0.10, col: '#2a9aa8', d: 'Yeni makinelerle hızlı üretir' },
        { id: 'lod', n: 'Lodos Mobilya', c: 'Bursa', lv: 20, cost: 2.5e9, pw: 1.6, k: 'furn', v: 0.15, col: '#7f5bb0', d: 'Mobilya pazarının en ünlü markası' },
        { id: 'nor', n: 'Nordika Wood', c: 'Stockholm', lv: 26, cost: 8e10, pw: 1.9, k: 'price', v: 0.15, col: '#d94f3a', d: 'Dünya çapında dev bir rakip' }
    ], RV_START = 10, RV_BUY = 80, RV_CD = 240, RV_ACT = [
        { n: 'Reklam ver', s: 'Kesin kazanç', c: 2, g: 7 }, { n: 'Fiyat kır', s: 'Satış ×0,85 · 3 dk', c: 0, g: 9 }, { n: 'Usta ayart', s: '%60 şans, tutmazsa −4', c: 4, g: 18, p: 0.6 }];
    var XN = { wood: 'Kesim ve taşıma', haul: 'Taşıma hızı', fac: 'Tesis hızı', furn: 'Mobilya ve kapı değeri', price: 'Satış fiyatı', saw: 'Testere hızı', wage: 'Giderler', order: 'Sipariş ödülü', off: 'Çevrimdışı verim', luck: 'Fırsat kazancı', board: 'Kontrplak ve MDF değeri' };
    // r: 0 kalfa, 1 usta, 2 efsane
    var MASTERS = [
        { id: 'has', n: 'Hasan Usta', r: 0, k: 'wood', v: 8, d: 'Kırk yıldır aynı baltayı kullanır' }, { id: 'zey', n: 'Zeynep Kalfa', r: 0, k: 'saw', v: 8, d: 'Testerenin sesinden arızayı anlar' },
        { id: 'riz', n: 'Rıza Kaptan', r: 0, k: 'haul', v: 12, d: 'Her orman yolunu ezbere bilir' }, { id: 'emi', n: 'Emine Hanım', r: 0, k: 'wage', v: 6, d: 'Kuruşun hesabını tutar' },
        { id: 'cem', n: 'Cem Pazarcı', r: 0, k: 'order', v: 20, d: 'Taşa bile kereste satar' }, { id: 'nur', n: 'Nuri Bekçi', r: 0, k: 'off', v: 6, d: 'Geceleri fabrikada ışık söndürmez' },
        { id: 'ays', n: 'Ayşe Mühendis', r: 1, k: 'fac', v: 12, d: 'Makineleri kendi elleriyle ayarlar' }, { id: 'kem', n: 'Kemal Presçi', r: 1, k: 'board', v: 20, d: 'Kontrplağın sırrını tutkalda bulmuş' },
        { id: 'sel', n: 'Selin Marka', r: 1, k: 'price', v: 8, d: 'Adını koyduğu ürün rafta kalmaz' }, { id: 'fal', n: 'Falcı Dursun', r: 1, k: 'luck', v: 40, d: 'Fırsatı bir gün önceden sezer' },
        { id: 'mim', n: 'Marangoz Yusuf', r: 2, k: 'furn', v: 25, d: 'Yaptığı masa üç kuşak yaşar' }, { id: 'ela', n: 'Oymacı Elif', r: 2, k: 'price', v: 15, d: 'Saraylara kapı oymuş efsane' }
    ], MS_R = [['Kalfa', '#7f9a86', 0.6], ['Usta', '#4f7fc8', 0.3], ['Efsane', '#e0a020', 0.1]], MS_STAR = 5, MS_PITY = 10;
    function msDef(id) { for (var i = 0; i < MASTERS.length; i++) if (MASTERS[i].id === id) return MASTERS[i]; return null; }
    function msVal(q, st) { return q.v * (1 + 0.25 * (st - 1)); }

    // ===== ÇEŞİTLİLİK: ağaç türleri, mevsimler, ürün talebi =====
    // cut: kesim hızı, val: kütükten çıkan her ürünün değeri, dr/rg: ağaçların tükenme ve yenilenme süresi (sn)
    var SPEC = [
        { id: 'cam', n: 'Çam', lv: 1, cost: 0, cut: 1, val: 1, dr: 0, rg: 0, c: '#3f8a4a', d: 'Her yerde yetişir, hiç bitmez' },
        { id: 'kavak', n: 'Kavak', lv: 4, cost: 25000, cut: 1.35, val: 1.1, dr: 1800, rg: 2400, c: '#8fc05a', d: 'Çabuk büyür, hızlı kesilir' },
        { id: 'mese', n: 'Meşe', lv: 8, cost: 600000, cut: 0.8, val: 1.4, dr: 1200, rg: 3000, c: '#5f7f35', d: 'Sert ve değerli, yavaş kesilir' },
        { id: 'kiraz', n: 'Kiraz', lv: 14, cost: 2.5e7, cut: 0.75, val: 1.7, dr: 800, rg: 3600, c: '#d9718a', d: 'Mobilyacıların gözdesi' },
        { id: 'ceviz', n: 'Ceviz', lv: 22, cost: 1.5e9, cut: 0.65, val: 2.2, dr: 540, rg: 4200, c: '#7a5230', d: 'En nadir ve en pahalı ağaç' }
    ], SP_MIN = 0.2;
    function spDef(id) { for (var i = 0; i < SPEC.length; i++) if (SPEC[i].id === id) return SPEC[i]; return null; }
    var SEASON_T = 1200, SEASONS = [
        { n: 'İlkbahar', ic: '🌱', cut: 1, rg: 2, kiln: 1, m: { door: 1.1 }, d: 'Ağaçlar iki kat hızlı yenilenir' },
        { n: 'Yaz', ic: '☀️', cut: 1.15, rg: 1, kiln: 1.2, m: { door: 1.25, ply: 1.15 }, d: 'Kesim ve kurutma hızlı, inşaatlar kapı ve kontrplak ister' },
        { n: 'Sonbahar', ic: '🍂', cut: 1, rg: 1, kiln: 1, m: { furn: 1.25, mdf: 1.15 }, d: 'Evler yenilenir, mobilya ve MDF değerlenir' },
        { n: 'Kış', ic: '❄️', cut: 0.85, rg: 0.5, kiln: 0.9, m: { planks: 1.4, dry: 1.35, planed: 1.15 }, d: 'Kesim yavaşlar, yakacak ve kuru tahta değerlenir' }
    ];
    var DEM_T = 480, DEM_V = [0.8, 0.9, 1, 1, 1.15, 1.35, 1.6];
    function demAt(id, i, t) { var h = (Math.floor(t / DEM_T) * 7919 + i * 104729 + id.charCodeAt(0) * 1299709 + 17) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; h = (h ^ (h >>> 16)) >>> 0; return DEM_V[h % DEM_V.length]; }

    // ===== İLERLEYİŞ: bölümler, yönetim ekibi, olaylar, ustalık, şubeler, prestij yetenekleri =====
    function fSt(id) { return function (d) { return d.fac[id].st === 2 ? 1 : 0; }; }
    function fLv(id) { return function (d) { return d.fac[id].st === 2 ? d.fac[id].lvl : 0; }; }
    function gv(k) { return function (d) { return d[k] || 0; }; }
    function nRiv(d) { var n = 0; for (var k in d.riv) if (d.riv[k].own) n++; return n; }
    function nOrd(d) { return Math.max(d.cnt ? d.cnt.ord : 0, d.ordersDone || 0); }
    function nChief(d) { var n = 0; for (var k in d.chiefs) if (d.chiefs[k].l) n++; return n; }
    function nBr(d) { var n = 0; for (var k in d.br) n += d.br[k]; return n; }
    function mastLv(q) { return q > 200 ? Math.min(30, 1 + Math.floor(Math.log(q / 200) / Math.log(2.2))) : 0; }
    function nMast(d) { var n = 0; for (var k in d.sold) n += mastLv(d.sold[k]); return n; }
    var CHAPTERS = [
        { n: 'İlk Kütük', d: 'Dedenden kalan eski testereyi yeniden çalıştır.', g: [
            ['50 tahta sat', gv('totalPlanksSold'), 50, 40], ['2 işçi çalıştır', gv('workers'), 2, 60], ['Testereyi Sv 2 yap', gv('sawLevel'), 2, 120], ['İlk siparişi teslim et', nOrd, 1, 100] ] },
        { n: 'Küçük Atölye', d: 'Küçük bir ekip kur, çevrede adını duyur.', g: [
            ['500 tahta sat', gv('totalPlanksSold'), 500, 400], ['6 işçi çalıştır', gv('workers'), 6, 500], ['Balta Sv 3', gv('axeLevel'), 3, 400], ['Depo Sv 3', gv('storageLevel'), 3, 400], ['Ustabaşı işe al', function (d) { return d.chiefs.us ? 1 : 0; }, 1, 900] ] },
        { n: 'Kereste Atölyesi', d: 'Ormanı büyüt, ekipmanı yenile.', g: [
            ['İkinci orman bölgesini aç', gv('region2'), 1, 1500], ['Testereyi Sv 6 yap', gv('sawLevel'), 6, 2500], ['Endüstriyel Kesici al', gv('toolHarv'), 1, 2000], ['8 sipariş teslim et', nOrd, 8, 2500], ['İK Müdürü işe al', function (d) { return d.chiefs.ik ? 1 : 0; }, 1, 3000] ] },
        { n: 'İlk Fabrika', d: 'Tahtayı kurut, değerini artır.', g: [
            ['Kurutma tesisini kur', fSt('kiln'), 1, 6000], ['12 işçi çalıştır', gv('workers'), 12, 5000], ['Depolama sahasını geliştir', nPar, 1, 8000], ['5.000 tahta sat', gv('totalPlanksSold'), 5000, 8000], ['1 araştırma bitir', nRes, 1, 6000] ] },
        { n: 'İşlenmiş Ahşap', d: 'Planyadan geçen tahta iki kat değerli.', g: [
            ['Planya tesisini kur', fSt('planer'), 1, 25000], ['Satış Müdürü işe al', function (d) { return d.chiefs.sa ? 1 : 0; }, 1, 15000], ['3 lojistik aracı al', nVeh, 3, 20000], ['Kurutma tesisi Sv 4', fLv('kiln'), 4, 25000], ['Testereyi Sv 9 yap', gv('sawLevel'), 9, 30000] ] },
        { n: 'Levha Üreticisi', d: 'Atığı bile paraya çevir.', g: [
            ['MDF tesisini kur', fSt('mdf'), 1, 120000], ['Kontrplak tesisini kur', fSt('ply'), 1, 250000], ['3 parseli geliştir', nPar, 3, 60000], ['20 işçi çalıştır', gv('workers'), 20, 50000], ['Ürün ustalığı toplamı 10', nMast, 10, 60000] ] },
        { n: 'Marka Olmak', d: 'Paketli ürün, düzenli sevkiyat.', g: [
            ['Paketleme tesisini kur', fSt('pack'), 1, 600000], ['Kapı ve panel fabrikasını kur', fSt('door'), 1, 1.2e6], ['Üretim Müdürü işe al', function (d) { return d.chiefs.ur ? 1 : 0; }, 1, 100000], ['8 araştırma seviyesi', nRes, 8, 120000], ['30 sipariş teslim et', nOrd, 30, 100000] ] },
        { n: 'Tam Zincir', d: 'Ormandan mobilyaya, oradan dünyaya.', g: [
            ['Lojistik merkezini kur', fSt('logi'), 1, 3e6], ['Mobilya fabrikasını kur', fSt('furn'), 1, 6e6], ['İhracat terminalini kur', fSt('exp'), 1, 1.5e7], ['Toplam $100M kazan', gv('life'), 1e8, 8e6], ['6 parseli geliştir', nPar, 6, 400000] ] },
        { n: 'Holding', d: 'Şubeler aç, işi yöneticilere bırak.', g: [
            ['İlk şubeyi aç', nBr, 1, 5e6], ['Lojistik Müdürü işe al', function (d) { return d.chiefs.lo ? 1 : 0; }, 1, 5e6], ['Mobilya fabrikası Sv 5', fLv('furn'), 5, 1e7], ['Toplam $500M kazan', gv('life'), 5e8, 3e7], ['Ürün ustalığı toplamı 35', nMast, 35, 8e6] ] },
        { n: 'Yeni Dönem', d: 'Prestij yap: daha güçlü bir başlangıç.', g: [
            ['İlk prestijini yap', gv('prestige'), 1, 3e7], ['3 yetenek seviyesi al', function (d) { var n = 0; for (var k in d.perk) n += d.perk[k]; return n; }, 3, 2e7], ['8 şube seviyesi', nBr, 8, 4e7], ['Genel Müdür işe al', function (d) { return d.chiefs.gm ? 1 : 0; }, 1, 5e7], ['20 araştırma seviyesi', nRes, 20, 4e7] ] },
        { n: 'Orman Ürünleri Devi', d: 'Rakipler artık seni izliyor.', g: [
            ['Toplam $5 Mr kazan', gv('life'), 5e9, 3e8], ['9 parselin tümünü geliştir', nPar, 9, 1e8], ['Testereyi Sv 20 yap', gv('sawLevel'), 20, 1.5e8], ['20 şube seviyesi', nBr, 20, 3e8], ['Ürün ustalığı toplamı 60', nMast, 60, 3e8] ] },
        { n: 'Ahşap İmparatorluğu', d: 'Adın dünyada ahşapla birlikte anılıyor.', g: [
            ['Toplam $100 Mr kazan', gv('life'), 1e11, 5e9], ['3 kez prestij yap', gv('prestige'), 3, 3e9], ['50 şube seviyesi', nBr, 50, 6e9], ['250 sipariş teslim et', nOrd, 250, 2e9], ['Yönetici eğitimi toplamı 25', function (d) { var n = 0; for (var k in d.chiefs) n += d.chiefs[k].l; return n; }, 25, 4e9] ] }
    ];
    CHAPTERS.forEach(function (c, i) { c.g = c.g.map(function (q, k) { return { id: i + '_' + k, text: q[0], val: q[1], target: q[2], reward: Math.round(q[3] * (i < 2 ? 0.7 : i < 9 ? 0.6 : 1)) }; }); });
    var TITLES = [[1, 'Küçük Atölye'], [4, 'Kereste Atölyesi'], [8, 'Kereste Fabrikası'], [12, 'Sanayi Şirketi'], [17, 'Holding'], [23, 'Orman Ürünleri Devi'], [30, 'Ahşap İmparatorluğu']];
    function titleOf(l) { var t = TITLES[0][1]; TITLES.forEach(function (q) { if (l >= q[0]) t = q[1]; }); return t; }
    // Yönetim ekibi: her müdürün alanı, yetkisi ve eğitimle artan kalıcı katkısı vardır
    var CHIEFS = [
        { id: 'us', n: 'Ustabaşı', area: 'Testere ve makineler', lv: 2, cost: 1200, wage: 0.5, ic: 'wrench', perm: 'Bakımı zamanında yaptırır', fx: 'Testere hızı', k: 4 },
        { id: 'ik', n: 'İK Müdürü', area: 'Personel', lv: 3, cost: 5000, wage: 0.8, ic: 'worker', perm: 'İşçi alır ve görevleri dağıtır', fx: 'Maaş gideri', k: -4 },
        { id: 'sa', n: 'Satış Müdürü', area: 'Siparişler', lv: 5, cost: 20000, wage: 1.2, ic: 'contract', perm: 'Sipariş ve hedef ödüllerini toplar', fx: 'Sipariş ödülü', k: 12 },
        { id: 'ur', n: 'Üretim Müdürü', area: 'Testere ve tesisler', lv: 9, cost: 400000, wage: 3, ic: 'saw', perm: 'Testere ve tesisleri geliştirir', fx: 'Tesis hızı', k: 4 },
        { id: 'lo', n: 'Lojistik Müdürü', area: 'Orman, depo, sevkiyat', lv: 13, cost: 5e6, wage: 8, ic: 'truck', perm: 'Balta, depo ve kamyonu geliştirir', fx: 'Kesim ve taşıma', k: 5 },
        { id: 'gm', n: 'Genel Müdür', area: 'Tüm şirket', lv: 17, cost: 6e7, wage: 30, ic: 'depot', perm: 'Araştırma, araç ve şube yatırımı yapar', fx: 'Tüm gelir', k: 3 }
    ], CHIEF_MAX = 10, BUDGETS = [0.1, 0.25, 0.5];
    function chiefDef(id) { return CHIEFS.filter(function (c) { return c.id === id; })[0]; }
    // Şubeler: kalıcı satış fiyatı artışı; geç oyunun uzun soluklu yatırımı
    var BRANCHES = [
        { id: 'bol', n: 'Bolu', lv: 14, cost: 1.5e7, p: 2 }, { id: 'ank', n: 'Ankara', lv: 16, cost: 7e7, p: 2.5 }, { id: 'bur', n: 'Bursa', lv: 18, cost: 3e8, p: 3 }, { id: 'izm', n: 'İzmir', lv: 20, cost: 1.5e9, p: 3.5 },
        { id: 'ist', n: 'İstanbul', lv: 23, cost: 8e9, p: 4 }, { id: 'ber', n: 'Berlin', lv: 26, cost: 5e10, p: 5 }, { id: 'dub', n: 'Dubai', lv: 29, cost: 3e11, p: 6 }, { id: 'nyc', n: 'New York', lv: 32, cost: 2e12, p: 8 }
    ], BR_MAX = 20;
    // Prestij yetenekleri: Usta Nişanı ile alınır, hiç sıfırlanmaz
    var PERKS = [
        { id: 'price', n: 'Pazarlık gücü', d: 'Satış fiyatı +%6 / sv', ic: 'coin' }, { id: 'fac', n: 'Usta işçilik', d: 'Tesis hızı +%6 / sv', ic: 'gear' }, { id: 'wood', n: 'Orman bilgisi', d: 'Kesim, taşıma ve testere hızı +%6 / sv', ic: 'axe' },
        { id: 'start', n: 'Başlangıç sermayesi', d: 'Prestij sonrası daha çok para', ic: 'box' }, { id: 'disc', n: 'Toptan alım', d: 'Ana ekipman geliştirmeleri −%3 / sv', ic: 'plank' }, { id: 'staff', n: 'Geniş kadro', d: 'En fazla işçi +2 / sv', ic: 'worker' },
        { id: 'off', n: 'Gece vardiyası', d: 'Çevrimdışı süre +1 sa, verim +%4 / sv', ic: 'shelf' }, { id: 'luck', n: 'Ticari sezgi', d: 'Fırsat ve günlük ödüller +%15 / sv', ic: 'target' }
    ], PERK_MAX = 10;
    // Fırsat olayları: iki seçenek, gerçek etki. m = yaklaşık bir dakikalık gelir
    var EVENTS = [
        { id: 'storm', n: 'Fırtına ormanı vurdu', d: 'Devrilen ağaçlar hemen toplanırsa kütük bol.', o: [{ t: 'Ek ekip gönder', s: 'Kesim ve taşıma ×2 · 3 dk', c: 1, b: [['wood', 2, 180]] }, { t: 'Yolu açtır, sat', s: 'Hemen nakit', r: 1.5 }] },
        { id: 'demand', n: 'Acil inşaat talebi', d: 'Bir müteahhit bugün yüksek fiyat ödüyor.', o: [{ t: 'Piyasaya sat', s: 'Satış fiyatı ×1,6 · 2 dk', b: [['price', 1.6, 120]] }, { t: 'Toptan anlaş', s: 'Garanti nakit', r: 1.0 }] },
        { id: 'fuel', n: 'Yakıta zam geldi', d: 'Giderler artacak. Önlem al ya da katlan.', o: [{ t: 'Yakıtı önden al', s: 'Zamdan etkilenme', c: 0.6 }, { t: 'Zamma katlan', s: 'Gider ×1,6 · 4 dk', b: [['wage', 1.6, 240]], bad: 1 }] },
        { id: 'fair', n: 'Ahşap fuarı', d: 'Stant açarsan yeni müşteriler gelir.', o: [{ t: 'Büyük stant', s: 'Satış fiyatı ×1,35 · 6 dk', c: 1.2, b: [['price', 1.35, 360]] }, { t: 'Broşür gönder', s: 'Satış fiyatı ×1,12 · 3 dk', b: [['price', 1.12, 180]] }] },
        { id: 'shift', n: 'Fazla mesai önerisi', d: 'Ekip bu akşam çalışmaya hazır.', o: [{ t: 'Mesai yap', s: 'Üretim ×1,6, gider ×1,5 · 3 dk', b: [['prod', 1.6, 180], ['wage', 1.5, 180]] }, { t: 'Dinlendir', s: 'Gider yarıya iner · 4 dk', b: [['wage', 0.5, 240]] }] },
        { id: 'audit', n: 'İş güvenliği denetimi', d: 'Denetçi yarım saate kapıda.', o: [{ t: 'Bakımı yaptır', s: 'Tüm makineler %100', c: 0.8, f: 'fix' }, { t: 'Riske gir', s: 'Yarı yarıya: ödül ya da ceza', risk: [0.5, 1.8, -1.2] }] },
        { id: 'whole', n: 'Toptancı kapıda', d: 'Büyük bir alım yapmak istiyor.', o: [{ t: 'Pazarlık et', s: '%55 şansla yüksek kazanç', risk: [0.55, 3, 0.2] }, { t: 'Hemen anlaş', s: 'Garanti nakit', r: 1.3 }] },
        { id: 'sapling', n: 'Fidan kampanyası', d: 'Belediye bölgeyi ağaçlandırıyor.', o: [{ t: 'Destek ol', s: '1 Usta Nişanı', c: 2.5, badge: 1 }, { t: 'Fidan ver', s: 'Kesim ×1,3 · 3 dk', b: [['wood', 1.3, 180]] }] },
        { id: 'master', n: 'Emekli usta uğradı', d: 'Kırk yıllık tecrübesini paylaşmak istiyor.', o: [{ t: 'Ekibi eğitsin', s: 'Tüm ekibe deneyim', f: 'xp' }, { t: 'Ar-Ge’ye baksın', s: 'Araştırma 5 dk kısalır', f: 'res' }] },
        { id: 'machine', n: 'Makine tanıtımı', d: 'Firma deneme makinesi bırakmak istiyor.', o: [{ t: 'Testereye tak', s: 'Testere ×1,7 · 4 dk', b: [['saw', 1.7, 240]] }, { t: 'Tesislerde dene', s: 'Tesis hızı ×1,4 · 4 dk', b: [['fac', 1.4, 240]] }] },
        { id: 'stove', se: 3, n: 'Soba zamanı', d: 'Soğuk bastırdı, köyler yakacak odun arıyor.', o: [{ t: 'Köylere dağıt', s: '1 Usta Nişanı', c: 2, badge: 1 }, { t: 'Yüksekten sat', s: 'Hemen nakit', r: 1.8 }] },
        { id: 'snow', se: 3, n: 'Yollar karla kapandı', d: 'Kamyonlar ormana çıkamıyor.', o: [{ t: 'Kar küreme aracı', s: 'Kesim ve taşıma ×1,5 · 5 dk', c: 0.8, b: [['wood', 1.5, 300]] }, { t: 'Açılmasını bekle', s: 'Kesim ×0,6 · 3 dk', b: [['wood', 0.6, 180]], bad: 1 }] },
        { id: 'fire', se: 1, n: 'Orman yangını riski', d: 'Hava çok sıcak ve kuru.', o: [{ t: 'Gözcü kulesi kur', s: 'Güvende · kesim ×1,25 · 5 dk', c: 1, b: [['wood', 1.25, 300]] }, { t: 'Şansına güven', s: '%60 sorun çıkmaz', risk: [0.6, 1.2, -1.8] }] },
        { id: 'build', se: 1, n: 'İnşaat sezonu', d: 'Şehirde yeni siteler yükseliyor.', o: [{ t: 'Tam kapasite çalış', s: 'Tesis hızı ×1,5 · 4 dk', b: [['fac', 1.5, 240]] }, { t: 'Fiyatı yükselt', s: 'Satış fiyatı ×1,3 · 4 dk', b: [['price', 1.3, 240]] }] },
        { id: 'school', se: 2, n: 'Okullar açılıyor', d: 'Belediye sıra ve masa istiyor.', o: [{ t: 'İndirimli yap', s: '1 Usta Nişanı', c: 1.8, badge: 1 }, { t: 'Normal fiyattan sat', s: 'Garanti nakit', r: 1.6 }] },
        { id: 'mush', se: 2, n: 'Mantar toplayıcılar', d: 'Ormanına girmek için izin istiyorlar.', o: [{ t: 'Rehberli tur düzenle', s: '%70 şansla iyi gelir', risk: [0.7, 2.2, 0.3] }, { t: 'Giriş ücreti al', s: 'Garanti nakit', r: 1.1 }] },
        { id: 'plant', se: 0, n: 'Fidan dikim günü', d: 'Okullar fidan dikmeye geliyor.', o: [{ t: 'Birlikte dikin', s: 'Tüm ağaç türleri yenilenir', c: 0.8, f: 'grow' }, { t: 'Fotoğraf çektir', s: 'Satış fiyatı ×1,2 · 4 dk', b: [['price', 1.2, 240]] }] },
        { id: 'flood', se: 0, n: 'Bahar yağmurları', d: 'Dere taştı, kütükler suya kapılabilir.', o: [{ t: 'Set çek', s: 'Üretim ×1,3 · 4 dk', c: 0.9, b: [['prod', 1.3, 240]] }, { t: 'Nehirle taşı', s: 'Yarı yarıya: ödül ya da kayıp', risk: [0.5, 2.4, -1] }] },
        { id: 'design', n: 'Genç tasarımcı', d: 'Yeni bir mobilya çizimi getirdi.', o: [{ t: 'Çizimi satın al', s: 'Satış fiyatı ×1,45 · 5 dk', c: 1.3, b: [['price', 1.45, 300]] }, { t: 'Ortak çalış', s: '%60 şansla büyük kazanç', risk: [0.6, 2.8, -0.4] }] },
        { id: 'film', n: 'Film ekibi geldi', d: 'Fabrikanda çekim yapmak istiyorlar.', o: [{ t: 'İzin ver', s: 'İyi para, üretim ×0,7 · 3 dk', r: 2.6, b: [['prod', 0.7, 180]] }, { t: 'Reklam karşılığı', s: 'Satış fiyatı ×1,25 · 5 dk', b: [['price', 1.25, 300]] }] }
    ], EV_LIFE = 75;
    var BUFN = { wood: 'Kesim', price: 'Fiyat', wage: 'Gider', prod: 'Üretim', saw: 'Testere', fac: 'Tesis' };
    // Günlük görev havuzu: sayaçlar gün başındaki değere göre ilerler
    var DAILY = [
        { id: 'earn', t: function (n) { return '$' + fmt(n) + ' kazan'; }, v: gv('life'), n: function (s) { return Math.max(300, s.incE * 1500); } },
        { id: 'ord', t: function (n) { return n + ' sipariş teslim et'; }, v: function (d) { return d.cnt.ord; }, n: function () { return 4; } },
        { id: 'sell', t: function (n) { return fmt(n) + ' ürün sat'; }, v: gv('soldAll'), n: function (s) { return Math.max(100, Math.round(s.incE / Math.max(1, s.D.avgP) * 150) * 10); } },
        { id: 'inv', t: function (n) { return n + ' yatırım yap'; }, v: function (d) { return d.cnt.sp; }, n: function () { return 8; } },
        { id: 'tap', t: function (n) { return n + ' kez ağaca dokun'; }, v: function (d) { return d.cnt.taps; }, n: function () { return 60; } },
        { id: 'ev', t: function (n) { return n + ' fırsatı değerlendir'; }, v: function (d) { return d.cnt.ev; }, n: function () { return 2; } },
        { id: 'rare', t: function (n) { return fmt(n) + ' kütük kes (çam dışı ağaç)'; }, v: function (d) { return d.cnt.rare; }, n: function (s) { return Math.max(100, Math.round(Math.min(s.cutRate, s.effSawRate || 1) * 36) * 10); }, ok: function (s) { return Object.keys(s.D.spO).length > 0; } },
        { id: 'riv', t: function (n) { return 'Rakiplere ' + n + ' hamle yap'; }, v: function (d) { return d.cnt.riv || 0; }, n: function () { return 2; }, ok: function (s) { return RIVALS.some(function (r) { return s.rvState(r) === ''; }); } },
        { id: 'res', t: function () { return '1 araştırma başlat'; }, v: function (d) { return d.cnt.res; }, n: function () { return 1; }, ok: function (s) { return RES.some(function (r) { var q = s.resState(r); return !q || q === 'wait' || q === 'busy'; }); } }
    ];
    function weekNo() { var t = new Date(); return Math.floor((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5 + 3) / 7); }

    var ACH = [
        { id: 'logs1', t: 'Kütükçü', d: '100 kütük kes', val: function (d) { return d.totalLogs; }, target: 100, reward: 60 },
        { id: 'logs2', t: 'Orman Ustası', d: '2000 kütük kes', val: function (d) { return d.totalLogs; }, target: 2000, reward: 900 },
        { id: 'sold1', t: 'Tahta Tüccarı', d: '200 tahta sat', val: function (d) { return d.totalPlanksSold; }, target: 200, reward: 150 },
        { id: 'sold2', t: 'Kereste Baronu', d: '5000 tahta sat', val: function (d) { return d.totalPlanksSold; }, target: 5000, reward: 4000 },
        { id: 'work1', t: 'Patron', d: '10 işçi çalıştır', val: function (d) { return d.workers; }, target: 10, reward: 700 },
        { id: 'saw1', t: 'Mühendis', d: 'Testereyi seviye 5 yap', val: function (d) { return d.sawLevel; }, target: 5, reward: 900 },
        { id: 'ord1', t: 'Sipariş Ustası', d: '10 sipariş teslim et', val: function (d) { return d.ordersDone; }, target: 10, reward: 1500 },
        { id: 'earn1', t: 'İlk Servet', d: 'Toplam $10.000 kazan', val: function (d) { return d.totalEarned; }, target: 1e4, reward: 1200 },
        { id: 'earn2', t: 'Milyoner Yolu', d: 'Toplam $250.000 kazan', val: function (d) { return d.totalEarned; }, target: 2.5e5, reward: 20000 },
        { id: 'fleet', t: 'Lojistik Patronu', d: '3 ek araç satın al', val: function (d) { return d.fleet; }, target: 3, reward: 3000 },
        { id: 'auto', t: 'Tam Otomasyon', d: 'Endüstriyel Kesici + paketleme + 2 testere', val: function (d) { return (d.toolHarv ? 1 : 0) + (d.packStation ? 1 : 0) + (d.sawCount >= 2 ? 1 : 0); }, target: 3, reward: 5000 },
        { id: 'reg', t: 'Yeni Ufuklar', d: 'İkinci orman bölgesini aç', val: function (d) { return d.region2; }, target: 1, reward: 2000 }
    ], REGION_COST = 2500;
    function nFac(d) { var n = 0; FAC_IDS.forEach(function (id) { if (d.fac[id].st === 2) n++; }); return n; }
    function nPar(d) { var n = 0; for (var k in d.parcels) if (d.parcels[k].s === 4) n++; return n; }
    function nRes(d) { var n = 0; for (var k in d.res) n += d.res[k]; return n; }
    function nVeh(d) { var n = 0; for (var k in d.veh) n += d.veh[k]; return n; }
    ACH.push(
        { id: 'm_f3', t: 'Sanayici', d: '3 tesis çalıştır', val: nFac, target: 3, reward: 15000 },
        { id: 'm_f6', t: 'Sanayi Lideri', d: '6 tesis çalıştır', val: nFac, target: 6, reward: 90000 },
        { id: 'm_f9', t: 'Sanayi İmparatoru', d: 'Tüm 9 tesisi çalıştır', val: nFac, target: 9, reward: 400000 },
        { id: 'm_p3', t: 'Toprak Sahibi', d: '3 parseli geliştir', val: nPar, target: 3, reward: 40000 },
        { id: 'm_p9', t: 'Arazi Kralı', d: 'Tüm 9 parseli geliştir', val: nPar, target: 9, reward: 600000 },
        { id: 'm_r5', t: 'Araştırmacı', d: 'Toplam 5 araştırma seviyesi', val: nRes, target: 5, reward: 30000 },
        { id: 'm_r20', t: 'Teknoloji Lideri', d: 'Toplam 20 araştırma seviyesi', val: nRes, target: 20, reward: 700000 },
        { id: 'm_v5', t: 'Filo Müdürü', d: '5 lojistik aracı al', val: nVeh, target: 5, reward: 50000 },
        { id: 'm_e1', t: 'Milyoner', d: 'Toplam $1.000.000 kazan', val: function (d) { return d.totalEarned; }, target: 1e6, reward: 80000 },
        { id: 'm_e2', t: 'Çok Milyoner', d: 'Toplam $25.000.000 kazan', val: function (d) { return d.totalEarned; }, target: 2.5e7, reward: 2e6 },
        { id: 'm_o', t: 'Büyük Tedarikçi', d: '100 sipariş teslim et', val: function (d) { return d.ordersDone; }, target: 100, reward: 150000 },
        { id: 'r1', t: 'Yutan Büyür', d: 'İlk rakip şirketi satın al', val: nRiv, target: 1, reward: 200000 }, { id: 'r5', t: 'Pazarın Hâkimi', d: 'Tüm rakipleri satın al', val: nRiv, target: 5, reward: 2e10 },
        { id: 'u5', t: 'Usta Avcısı', d: '5 farklı özel usta bul', val: function (d) { return Object.keys(d.ms || {}).length; }, target: 5, reward: 100000 }, { id: 'u12', t: 'Efsane Kadro', d: 'Tüm özel ustaları bul', val: function (d) { return Object.keys(d.ms || {}).length; }, target: 12, reward: 5e7 }
    );
    // Lojistik araçları: sahada çalışan gerçek verim bonusu + yakıt/bakım gideri
    // Araştırma: 8 alan, her biri 5 seviye; para + süre ister, bir seferde tek araştırma yapılır
    var RES = [
        { id: 'cut', n: 'Kesim Teknolojisi', d: 'Orman kesim hızı +%10 / sv', need: ['axeLevel', 2, 'Balta Sv 2'] },
        { id: 'dry', n: 'Kurutma Teknolojisi', d: 'Kurutma tesisi hızı +%8 / sv', need: ['fac_kiln', 1, 'Kurutma tesisi'] },
        { id: 'wood', n: 'Ahşap İşleme', d: 'Tüm tesis ürün kalitesi +%3 / sv', need: ['fac_planer', 1, 'Planya tesisi'] },
        { id: 'auto', n: 'Otomasyon', d: 'Tüm tesis hızı +%5 / sv', need: ['fac_ply', 1, 'Kontrplak tesisi'] },
        { id: 'stor', n: 'Depolama', d: 'Depo kapasitesi +%10 / sv', need: ['storageLevel', 2, 'Depo Sv 2'] },
        { id: 'logi', n: 'Lojistik', d: 'Sevkiyat hızı +%6 / sv', need: ['fac_logi', 1, 'Lojistik merkezi'] },
        { id: 'qual', n: 'Kalite Kontrol', d: 'Satış kalitesi +%4 / sv', need: ['fac_pack', 1, 'Paketleme tesisi'] },
        { id: 'en', n: 'Enerji Verimliliği', d: 'Tesis enerji gideri −%8 / sv', need: ['fac_kiln', 1, 'Kurutma tesisi'] }
    ], RES_MAX = 5;
    function resCost(l) { return Math.round(15000 * Math.pow(5, l)); }
    function resTime(l) { return Math.round(150 * Math.pow(2.2, l)); }
    var VEH = [
        { id: 'fl1', n: 'Küçük Forklift', cost: 18000, max: 3, upkeep: 0.08, d: 'Yükleme hızı +%10 / adet', req: ['storageLevel', 1, 'Depo Sv 1'] },
        { id: 'fl2', n: 'Büyük Forklift', cost: 1500000, max: 2, upkeep: 0.20, d: 'Yükleme hızı +%25 / adet', req: ['fac_logi', 1, 'Lojistik merkezi'] },
        { id: 'lt', n: 'Kütük Kamyonu', cost: 60000, max: 4, upkeep: 0.12, d: 'Ormandan fabrikaya taşıma +%30 / adet', req: ['region2', 1, 'İkinci orman bölgesi'] },
        { id: 'ht', n: 'Ağır Kamyon', cost: 3000000, max: 3, upkeep: 0.35, d: 'Sevkiyat hızı +%12 / adet', req: ['fac_logi', 1, 'Lojistik merkezi'] },
        { id: 'cc', n: 'Konteyner Taşıyıcı', cost: 1e7, max: 2, upkeep: 0.50, d: 'İhracat sevkiyatı +%15 / adet', req: ['fac_exp', 1, 'İhracat terminali'] }
    ];
    function today(off) { var t = new Date(Date.now() - (off || 0) * 864e5); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); }
    function Sim(d) {
        this.D = d; this.sawActive = false; this.bottleneck = '';
        if (!d.res) d.res = {}; RES.forEach(function (r) { d.res[r.id] = d.res[r.id] | 0; }); if (!d.resQ || typeof d.resQ.t !== 'number') d.resQ = { id: '', t: 0, tot: 0 };
        if (!d.veh) d.veh = {}; VEH.forEach(function (v) { d.veh[v.id] = d.veh[v.id] | 0; });
        if (!d.roles || typeof d.roles !== 'object') d.roles = {}; if (!d.xp || typeof d.xp !== 'object') d.xp = {};
        ROLES.forEach(function (r) { d.roles[r.id] = d.roles[r.id] | 0; d.xp[r.id] = d.xp[r.id] || 0; });
        if (d.forestLogs === undefined) d.forestLogs = 0; if (!d.hireRole) d.hireRole = 'forester';
        if (!d.fac) d.fac = {}; FAC_IDS.forEach(function (id) { d.fac[id] = Object.assign(facNew(), d.fac[id] || {}); if (d.fac[id].st > 0) d.fac[id].land = 1; ['rate', 'vrate', 'load', 'rt'].forEach(function (k) { if (!isFinite(d.fac[id][k])) d.fac[id][k] = 0; }); if (!isFinite(d.fac[id].cond)) d.fac[id].cond = 100; }); d.dry = d.dry || 0; d.planed = d.planed || 0; d.shav = d.shav || 0; d.ply = d.ply || 0; d.mdf = d.mdf || 0; d.furn = d.furn || 0; d.door = d.door || 0;
        if (!d.parcels || typeof d.parcels !== 'object') d.parcels = {}; for (var pk in d.parcels) { var pv = d.parcels[pk]; if (!pv || typeof pv !== 'object') d.parcels[pk] = pv ? { s: 4, t: 0, tot: 0 } : { s: 0, t: 0, tot: 0 }; if (!d.parcels[pk].s) delete d.parcels[pk]; }
        (function () { var nd = newData(); for (var k in nd) if (typeof nd[k] === 'number' && !isFinite(d[k])) d[k] = nd[k]; })();
        ['chiefs', 'gd', 'sold', 'perk', 'br'].forEach(function (k) { if (!d[k] || typeof d[k] !== 'object') d[k] = {}; }); if (!Array.isArray(d.buf)) d.buf = []; d.cnt = Object.assign({ sp: 0, taps: 0, ev: 0, res: 0, ord: 0, rare: 0 }, d.cnt || {}); if (!d.spO || typeof d.spO !== 'object') d.spO = {}; if (!d.spS || typeof d.spS !== 'object') d.spS = {}; if (!spDef(d.sp) || (d.sp !== 'cam' && !d.spO[d.sp])) d.sp = 'cam'; if (!(d.wv > 0)) d.wv = 1; ['riv', 'ms'].forEach(function (k) { if (!d[k] || typeof d[k] !== 'object') d[k] = {}; }); if (!Array.isArray(d.mq)) d.mq = []; d.mq = d.mq.filter(function (k) { return msDef(k) && d.ms[k]; }); if (!d.mv) { d.mv = 1; d.let += Math.min(10, d.ch | 0); }
        this.incE = isFinite(d.incE) ? +d.incE || 0 : 0;
        if (!d.px) {                                                                // eski kayıt: ilerlemesine uygun bölümden başlar, hak edilmiş ödül kaybolmaz
            d.px = 1; d.hireRole = 'auto'; if (d.life < d.totalEarned) d.life = d.totalEarned; d.cnt.ord = d.cnt.ord || d.ordersDone;
            if (d.playTime > 0 || d.totalEarned > 0) { d.lvSeen = this.companyLevel; while (d.ch < CHAPTERS.length && CHAPTERS[d.ch].g.filter(function (g) { return g.val(d) >= g.target || /işe al|ustalı/.test(g.text); }).length === CHAPTERS[d.ch].g.length) d.ch++; var cg = CHAPTERS[d.ch]; if (cg) cg.g.forEach(function (g) { if (g.val(d) >= g.target) d.gd[g.id] = 1; }); }
        }
        if (d.lvSeen < 1) d.lvSeen = 1;
        this.normalizeStaff();
        if (d.orderNeed <= 0) this.newOrder();
        if (d.orderReady && !d.readyQ.length) { d.readyQ.push({ reward: d.orderReward }); this.newOrder(); }        // eski kayıt: hazır sipariş kuyruğa alınır
    }
    var P = Sim.prototype;
    Object.defineProperties(P, {
        logsPerTap: { get: function () { return 1 + this.D.axeLevel; } },
        sawRate: { get: function () { return (0.5 + 0.35 * this.D.sawLevel) * this.mile(this.D.sawLevel) * (1 + 0.7 * (this.D.sawCount - 1)) * (1 + 0.04 * this.chief('us')) * (1 + 0.06 * this.perk('wood')) * this.buf('saw') * this.buf('prod') * this.xm('saw'); } },
        forestCap: { get: function () { return (FOREST_CAP + (this.D.region2 ? 20 : 0) + this.parcelFx('forest')) * (this.D.toolPlant ? 1.25 : 1); } },
        prestigeMul: { get: function () { return 1 + 0.25 * this.D.prestige; } },
        yardCap: { get: function () { return YARD_CAP + 25 * this.D.yardLevel + this.parcelFx('yard'); } },
        storageCap: { get: function () { var d = this.D; return Math.round((40 + 30 * d.storageLevel) * (1 + 0.12 * d.roles.depot * this.eff('depot') + 0.10 * d.res.stor)) + this.parcelFx('cap'); } },
        baseStorageCap: { get: function () { return 40 + 30 * this.D.storageLevel; } },
        sellRate: { get: function () { return (1.0 + 0.6 * this.D.truckLevel) * this.fleetMul; } },
        quality: { get: function () { return (1 + 0.05 * this.D.sawLevel) * (1 + 0.04 * this.D.res.qual); } },
        companyLevel: { get: function () { var l = this.lvScore; return 1 + Math.floor(l); } },
        lvScore: { get: function () { var d = this.D; return (Math.log(1 + Math.max(d.life, d.totalEarned) / 1000) * 1.2 + nFac(d) * 1.5 + nPar(d) + nRes(d) * 0.5 + nVeh(d) * 0.3 + nBr(d) * 0.15 + d.prestige * 4) / 3; } },
        maxWorkers: { get: function () { return MAX_WORKERS + 2 * this.perk('staff') + Math.min(10, 2 * Math.floor(Math.max(1, this.D.lvSeen) / 6)); } },
        offCap: { get: function () { return CAP_OFFLINE + 3600 * (this.perk('off') + (this.D.chiefs.gm ? 2 : 0)); } },
        offEff: { get: function () { return Math.min(1, 0.3 + 0.04 * this.perk('off') + (this.D.chiefs.gm ? 0.1 : 0) + this.xm('off') - 1); } },         // çevrimdışı verim: yönetim ve yetenekle artar
        branchMul: { get: function () { var d = this.D, m = 1; BRANCHES.forEach(function (b) { m += b.p / 100 * (d.br[b.id] | 0); }); return m; } },
        incMul: { get: function () { return this.branchMul * (1 + 0.03 * this.chief('gm')) * (1 + 0.06 * this.perk('price')) * this.buf('price') * this.xm('price'); } },
        assigned: { get: function () { var d = this.D, n = 0; ROLES.forEach(function (r) { n += d.roles[r.id]; }); return n; } },
        idleWorkers: { get: function () { return Math.max(0, this.D.workers - this.assigned); } },
        wage: { get: function () { var d = this.D, w = this.idleWorkers * IDLE_WAGE + this.toolUpkeep + this.vehUpkeep + this.fleetUpkeep + this.facUpkeep; ROLES.forEach(function (r) { w += d.roles[r.id] * r.wage; }); CHIEFS.forEach(function (c) { var q = d.chiefs[c.id]; if (q) w += c.wage * (1 + 0.5 * (q.l - 1)); }); return (w * (1 - 0.04 * this.chief('ik')) * (2 - this.xm('wage')) + this.storageCap * ECON.storageUpkeep) * this.buf('wage'); } },
        toolMul: { get: function () { return (this.D.toolAuto ? 3.6 : this.D.toolHarv ? 2.2 : this.D.toolSaw ? 1.5 : 1) * (this.D.toolPlant ? 1.1 : 1); } },
        toolUpkeep: { get: function () { return (this.D.toolPlant ? 0.25 : 0) + (this.D.toolTrail ? 0.20 : 0) + this.D.roles.forester * (this.D.toolAuto ? 0.40 : this.D.toolHarv ? 0.15 : this.D.toolSaw ? 0.06 : 0); } },
        sawCondFactor: { get: function () { return this.D.sawCond <= 0 ? 0 : 0.7 + 0.3 * this.D.sawCond / 100; } },
        forkFactor: { get: function () { return (this.D.roles.forklift >= 1 ? 1 + 0.25 * this.eff('forklift') : 1) * (1 + 0.10 * this.D.veh.fl1 + 0.25 * this.D.veh.fl2); } },
        vehUpkeep: { get: function () { var d = this.D, w = 0; VEH.forEach(function (v) { w += d.veh[v.id] * v.upkeep; }); return w; } },
        cutRate: { get: function () { return this.D.roles.forester * CUT_RATE * this.eff('forester') * this.toolMul * (1 + 0.10 * this.D.res.cut) * this.woodMul * (1 + 0.04 * this.D.axeLevel) * this.spec.cut * this.season.cut; } },
        woodMul: { get: function () { return (1 + 0.05 * this.chief('lo')) * (1 + 0.06 * this.perk('wood')) * this.buf('wood') * this.buf('prod') * this.xm('wood'); } },
        haulMul: { get: function () { return this.woodMul * (1 + 0.04 * this.D.truckLevel) * this.xm('haul'); } },
        haulRate: { get: function () { return (HAUL_BASE + this.D.roles.hauler * HAUL_RATE * this.eff('hauler')) * (1 + 0.30 * this.D.veh.lt) * (this.D.toolTrail ? 1.35 : 1) * this.haulMul; } },
        opFactor: { get: function () { return this.D.roles.operator >= 1 ? this.eff('operator') : NO_OPERATOR; } },
        shipFactor: { get: function () { return this.D.roles.shipper >= 1 ? this.eff('shipper') : NO_SHIPPER; } },
        effSawRate: { get: function () { return this.sawRate * this.opFactor * this.sawCondFactor; } },
        effSellRate: { get: function () { return this.sellRate * this.shipFactor * this.forkFactor * this.logiMul * (1 + this.parcelFx('sell')) * (1 + 0.06 * Math.min(3, this.D.roles.driver | 0) * this.eff('driver')) * (1 + 0.12 * this.D.veh.ht + 0.15 * this.D.veh.cc) * (1 + 0.06 * this.D.res.logi); } },
        logiMul: { get: function () { return this.svcOK('logi') ? 1 + 0.4 * this.facThru('logi') : 1; } },
        power: { get: function () { return 0.2 * (1 + 0.25 * this.D.sawLevel) * this.D.sawCount; } },
        packMul: { get: function () { return 1 + 0.10 * Math.min(2, this.D.roles.packer) * this.eff('packer') / 1.0; } },
        fleetMul: { get: function () { var m = 1; for (var i = 0; i < this.D.fleet; i++) m += VEHICLES[i].add; return m; } },
        fleetUpkeep: { get: function () { var w = 0; for (var i = 0; i < this.D.fleet; i++) w += VEHICLES[i].upkeep; return w; } },
        facEnergy: { get: function () { var d = this.D, w = 0, en0 = Math.max(0.3, 1 - 0.08 * d.res.en); FAC_IDS.forEach(function (id) { var f = d.fac[id]; if (f.st === 2) w += FAC[id].energy * f.m * f.act * en0; }); return w; } },
        facMaint: { get: function () { var d = this.D, w = 0; FAC_IDS.forEach(function (id) { var f = d.fac[id], F = FAC[id]; if (f.st === 2) w += F.maint * f.m * (1 + 0.1 * (f.lvl - 1)); }); return w; } },
        facUpkeep: { get: function () { var d = this.D, w = 0, en0 = Math.max(0.3, 1 - 0.08 * d.res.en); FAC_IDS.forEach(function (id) { var f = d.fac[id], F = FAC[id]; if (f.st === 2) w += F.maint * f.m * (1 + 0.1 * (f.lvl - 1)) + F.energy * f.m * f.act * en0; }); return w; } },
        mulDry: { get: function () { return this.facOn('kiln') ? this.sea('dry') * ECON.mulDry * this.facQ('kiln') * this.mast('dry') : 1; } },
        mulPlaned: { get: function () { return this.facOn('planer') ? this.sea('planed') * ECON.mulPlaned * this.facQ('planer') * this.mast('planed') : 1; } },
        mulPly: { get: function () { return this.facOn('ply') ? this.xm('board') * this.sea('ply') * FAC.ply.mul * this.facQ('ply') * this.mast('ply') : 1; } },
        mulFurn: { get: function () { return this.facOn('furn') ? this.xm('furn') * this.sea('furn') * this.demCur('furn') * this.fp('furn').mul * this.facQ('furn') * this.mast('furn') : 1; } },
        mulDoor: { get: function () { return this.facOn('door') ? this.xm('furn') * this.sea('door') * this.demCur('door') * this.fp('door').mul * this.facQ('door') * this.mast('door') : 1; } },
        mulMdf: { get: function () { return this.facOn('mdf') ? this.xm('board') * this.sea('mdf') * FAC.mdf.mul * this.facQ('mdf') * this.mast('mdf') : 1; } },
        totalPlanks: { get: function () { var d = this.D; return d.planks + d.dry + d.planed + d.ply + d.mdf + d.furn + d.door; } },
        totalCap: { get: function () { var s = this, c = this.storageCap; FAC_IDS.forEach(function (id) { if (s.facOn(id)) c += s.facCap(id); }); return c; } },
        sawMachineCost: { get: function () { return 600 * Math.pow(3, this.D.sawCount - 1); } },
        workerCost: { get: function () { var n = this.D.workers; return 25 * Math.pow(ECON.g.worker, Math.min(n, 20)) * Math.pow(1.2, Math.max(0, n - 20)); } },       // ilk 20 işçi eskisi gibi; sonrası daha yumuşak artar (tesis kadroları için)
        axeCost: { get: function () { return 30 * Math.pow(ECON.g.axe, this.D.axeLevel) * this.disc; } },
        sawCost: { get: function () { return 80 * Math.pow(ECON.g.saw, this.D.sawLevel) * this.disc; } },
        storageCost: { get: function () { return 50 * Math.pow(ECON.g.storage, this.D.storageLevel) * this.disc; } },
        truckCost: { get: function () { return 70 * Math.pow(ECON.g.truck, this.D.truckLevel) * this.disc; } },
        yardCost: { get: function () { return 60 * Math.pow(ECON.g.yard, this.D.yardLevel) * this.disc; } },
        fleetCost: { get: function () { return VEHICLES[Math.min(this.D.fleet, FLEET_MAX - 1)].cost; } },
        disc: { get: function () { return 1 - 0.03 * this.perk('disc'); } },
        repairCost: { get: function () { return (5 + 12 * Math.pow(1.25, this.D.sawLevel)) * (1 - this.D.sawCond / 100); } },
        orderProgress: { get: function () { return Math.min(this.D.orderNeed, this.D.totalPlanksSold - this.D.orderStartSold); } },
        chapter: { get: function () { return CHAPTERS[this.D.ch] || null; } },
        goals: { get: function () { var c = this.chapter; return c ? c.g : [this.endless()]; } },
        quest: { get: function () { var L = this.goals, d = this.D, i, f = null; for (i = 0; i < L.length; i++) { if (d.gd[L[i].id]) continue; if (L[i].val(d) >= L[i].target) return L[i]; f = f || L[i]; } return f; } }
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
    P.slots = function (id) { var b = roleDef(id).slots; return id === 'forester' ? b + (this.D.region2 ? 6 : 0) + this.parcelFx('fslots') : b; };
    P.roleOpen = function (id) { var r = roleDef(id); if (!r.req) return true; if (r.req[0].indexOf('fac_') === 0) return this.facOn(r.req[0].slice(4)); return this.D[r.req[0]] >= r.req[1]; };
    P.place = function (id) {                                                        // işçiyi görev alanına yerleştir (yer yoksa ilk boş alana)
        var d = this.D, i;
        if (!this.roleOpen(id) || d.roles[id] >= this.slots(id)) { id = null; for (i = 0; i < ROLES.length; i++) if (this.roleOpen(ROLES[i].id) && d.roles[ROLES[i].id] < this.slots(ROLES[i].id)) { id = ROLES[i].id; break; } }
        if (id) d.roles[id]++;
        return id;
    };
    P.manual = function () { var c = this.D.chiefs.ik; if (c && c.on) { c.on = 0; return true; } return false; };
    P.moveWorker = function (from, to) {
        var d = this.D;
        if (from !== 'idle' && d.roles[from] <= 0) return false;
        if (from === 'idle' && this.idleWorkers <= 0) return false;
        if (to !== 'idle' && (!this.roleOpen(to) || d.roles[to] >= this.slots(to))) return false;
        if (from !== 'idle') d.roles[from]--; if (to !== 'idle') d.roles[to]++;
        return true;
    };
    // Akıllı dağıtım: n işçiyi hattın ihtiyacına göre görevlere böler (tomruk hattı → tesis operatörleri → destek)
    P.staffPlan = function (n) {
        var d = this.D, self = this, R = {}, left = n, i;
        ROLES.forEach(function (r) { R[r.id] = 0; });
        function add(id, k) { while (k-- > 0 && left > 0 && R[id] < self.slots(id) && self.roleOpen(id)) { R[id]++; left--; } }
        var fr = CUT_RATE * this.eff('forester') * this.toolMul * (1 + 0.10 * d.res.cut) * this.woodMul * (1 + 0.04 * d.axeLevel), hm = (1 + 0.30 * d.veh.lt) * (d.toolTrail ? 1.35 : 1) * this.haulMul, hr = HAUL_RATE * this.eff('hauler') * hm, saw = this.sawRate * this.eff('operator') * this.sawCondFactor;
        var rsv = 0; for (i = 0; i < FAC_IDS.length; i++) if (d.fac[FAC_IDS[i]].run && self.roleOpen(FAC[FAC_IDS[i]].role)) rsv++; rsv = Math.min(rsv + 1, Math.floor(n * 0.4));      // tesis operatörlerine yer ayır
        function logs(k, keep) { var g = 0; while (left > keep && g++ < 60) { var c = R.forester * fr, h = HAUL_BASE * hm + R.hauler * hr, okC = c >= saw * k || R.forester >= self.slots('forester'), okH = h >= saw * k || R.hauler >= self.slots('hauler'); if (okC && okH) break; if (!okC && (c <= h || okH)) add('forester', 1); else add('hauler', 1); } }
        add('forester', 1); if (n > 2) add('operator', 1); logs(0.6, rsv); add('shipper', 1);
        for (i = 0; i < FAC_IDS.length; i++) if (d.fac[FAC_IDS[i]].run) add(FAC[FAC_IDS[i]].role, 1);
        logs(1.1, 0); add('techop', 1); add('forklift', 1); add('manager', 1); add('packer', 2); add('depot', 1);
        for (i = 0; i < FAC_IDS.length; i++) if (d.fac[FAC_IDS[i]].run) add(FAC[FAC_IDS[i]].role, 1);
        add('qc', 2); add('driver', 3); add('depot', 1); add('techop', 1); add('hauler', 9); add('forester', 40);
        return R;
    };
    P.autoStaff = function () { var R = this.staffPlan(this.D.workers), d = this.D, ch = false; ROLES.forEach(function (r) { if (d.roles[r.id] !== R[r.id]) { d.roles[r.id] = R[r.id]; ch = true; } }); return ch; };
    P.smartRole = function () { var d = this.D, R = this.staffPlan(this.D.workers), best = '', g = 0; ROLES.forEach(function (r) { var k = R[r.id] - d.roles[r.id]; if (k > 0 && (r.id === 'operator' || k > g)) { best = r.id; g = r.id === 'operator' ? 99 : k; } }); return best; };
    P.svcOK = function (id) { var f = this.D.fac[id]; return f.st === 2 && f.run && f.cond > 0 && f.rt <= 0; };
    P.facOn = function (id) { return this.D.fac[id].st === 2; };
    P.facReq = function (id) { var r = FAC[id].req; if (r[0].indexOf('fac_') === 0) return this.facOn(r[0].slice(4)) ? '' : r[2] + ' gerekli'; return this.D[r[0]] >= r[1] ? '' : r[2] + ' gerekli'; };
    P.facFinish = function (id) { var f = this.D.fac[id]; f.st = 2; f.t = 0; if (!FAC[id].svc && this.idleWorkers > 0 && this.D.roles[FAC[id].role] < 1) this.moveWorker('idle', FAC[id].role); this.facDone = (this.facDone || 0) + 1; this.facLast = id; };
    P.facLandCost = function (id) { return Math.round(FAC[id].cost * 0.75 / 100) * 100; };
    P.facLand = function (id) { var f = this.D.fac[id]; if (f.st !== 0 || f.land || this.facReq(id) || !this.spend(this.facLandCost(id))) return false; f.land = 1; this.landDone = (this.landDone || 0) + 1; return true; };
    P.parcelFx = function (k) { var s = 0, d = this.D; PARCELS.forEach(function (q) { if (pst(d, q.id) === 4) s += q.fx[k] || 0; }); return s; };
    P.parcelDef = function (id) { return PARCELS.filter(function (x) { return x.id === id; })[0]; };
    P.parcelReq = function (id) { var q = this.parcelDef(id); return q && !q.req(this.D) ? q.reqT : ''; };
    P.parcelBuy = function (id) { var q = this.parcelDef(id); if (!q || pst(this.D, id) || !q.req(this.D) || !this.spend(q.cost)) return false; this.D.parcels[id] = { s: 1, t: q.clr, tot: q.clr }; return true; };
    P.parcelBuild = function (id) { var q = this.parcelDef(id); if (!q || pst(this.D, id) !== 2 || !this.spend(q.bcost)) return false; this.D.parcels[id] = { s: 3, t: q.bt, tot: q.bt }; return true; };
    P.parcelTick = function (dt) { var d = this.D; for (var id in d.parcels) { var v = d.parcels[id]; if (v.s === 1 || v.s === 3) { v.t -= dt; if (v.t <= 0) { v.t = 0; v.s = v.s === 1 ? 2 : 4; } } } };
    P.facBuy = function (id) { var f = this.D.fac[id]; if (f.st !== 0 || !f.land || this.facReq(id) || !this.spend(FAC[id].cost)) return false; f.st = 1; f.tot = f.t = FAC[id].build; return true; };
    P.facRushCost = function (id) { return Math.ceil(this.D.fac[id].t * FAC[id].cost / 400); };
    P.facRush = function (id) { var f = this.D.fac[id]; if (f.st !== 1 || !this.spend(this.facRushCost(id))) return false; this.facFinish(id); return true; };
    P.facStage = function (id) { var f = this.D.fac[id]; if (f.st === 0) return -1; if (f.st === 2) return 4; var p = 1 - f.t / f.tot; return p < 0.2 ? 0 : p < 0.4 ? 1 : p < 0.85 ? 2 : 3; };
    P.facCost = function (id, w) { var f = this.D.fac[id], F = FAC[id]; return Math.round(w === 'lvl' ? F.lvlC * Math.pow(1.8, f.lvl - 1) : w === 'm' ? F.mC * Math.pow(1.9, f.m - 1) : F.cC * Math.pow(1.6, f.cp)); };
    P.facCan = function (id, w) { var f = this.D.fac[id]; return w === 'lvl' ? f.lvl < 20 : w === 'm' ? f.m < FAC[id].maxM + (FAC[id].svc ? 0 : this.parcelFx('mcap')) : f.cp < 15; };
    P.facUp = function (id, w) { var f = this.D.fac[id]; if (f.st !== 2 || !this.facCan(id, w) || !this.spend(this.facCost(id, w))) return false; if (w === 'lvl') f.lvl++; else if (w === 'm') f.m++; else f.cp++; return true; };
    P.facFixCost = function (id) { return Math.round((10 + FAC[id].cost * 0.012) * (1 - this.D.fac[id].cond / 100)); };
    P.facFix = function (id) { var f = this.D.fac[id]; if (f.st !== 2 || f.rt > 0 || f.cond >= 99.5 || !this.spend(this.facFixCost(id))) return false; f.rt = REPAIR_TIME; return true; };
    P.facToggle = function (id) { var f = this.D.fac[id]; if (f.st !== 2) return false; f.run = f.run ? 0 : 1; return true; };
    P.facCap = function (id) { return 60 + 40 * this.D.fac[id].cp; };
    P.facOpN = function (id) { return this.D.roles[FAC[id].role] | 0; };
    P.facOpF = function (id) { return [0.5, 1, 1.4][Math.min(2, this.facOpN(id))] * this.eff(FAC[id].role); };
    P.facSpd = function (id) { var mg = 1 + 0.08 * Math.min(1, this.D.roles.manager | 0) * this.eff('manager'); return mg * (1 + 0.04 * this.chief('ur')) * (1 + 0.06 * this.perk('fac')) * this.buf('fac') * this.xm('fac') * this.buf('prod') * this._facSpd(id) * (1 + 0.05 * this.D.res.auto + (id === 'kiln' ? 0.08 * this.D.res.dry : 0)); };
    P._facSpd = function (id) { return (1 + 0.25 * (this.D.fac[id].lvl - 1)) * (1 + this.parcelFx('spd')); };
    P.fp = function (id) { var F = FAC[id], f = this.D.fac[id]; if (!F.prods) return F; var p = F.prods[f.pi | 0]; return p && f.lvl >= p.lvl ? p : F.prods[0]; };
    P.prodOpen = function (id, i) { var p = FAC[id].prods && FAC[id].prods[i]; return !!p && this.D.fac[id].lvl >= p.lvl; };
    P.setProd = function (id, i) { if (!this.prodOpen(id, i)) return false; this.D.fac[id].pi = i; return true; };
    P.facThru = function (id) { var f = this.D.fac[id]; return (id === 'kiln' ? f.m * KILN_CH / KILN_T : f.m * (FAC[id].rate || 1.2) * (FAC[id].prods ? this.fp(id).rate : 1)) * this.facSpd(id) * this.facOpF(id) * (FAC[id].svc ? 1 + 0.2 * this.D.fac[id].cp : 1); };
    P.facQ = function (id) { return (1 + 0.04 * (this.D.fac[id].lvl - 1)) * (1 + 0.03 * this.D.res.wood) * (1 + 0.04 * Math.min(2, this.D.roles.qc | 0) * this.eff('qc')) * (this.facOpN(id) >= 1 ? 1 : (id === 'kiln' ? 0.92 : 0.9)); };
    P.facWaste = function () { return Math.max(0.02, 0.07 - 0.01 * (this.D.fac.planer.lvl - 1) - (this.facOpN('planer') ? 0.01 : 0)); };
    P.moisture = function () { return Math.max(8, 16 - (this.D.fac.kiln.lvl - 1) - (this.facOpN('kiln') ? 3 : 0)); };
    P.facStat = function (id) {                                               // yönetim paneli için saatlik değerler
        var d = this.D, f = d.fac[id], F = FAC[id], n = this.facOpN(id), wages = n * roleDef(F.role).wage;
        var maint = F.maint * f.m * (1 + 0.1 * (f.lvl - 1)), en = F.energy * f.m * f.act * Math.max(0.3, 1 - 0.08 * this.D.res.en);
        var cost = (maint + en + wages) * 3600, inc = f.vrate * 3600;
        return { maint: maint, energy: en, wages: wages, cost: cost, inc: inc, net: inc - cost, hour: f.rate * 3600, back: inc - cost > 0 ? F.cost / (inc - cost) : 0 };
    };

    // ---- FAZ B: makine başına birleşik durum / giriş-çıkış stoku (gerçek oyun verisinden hesaplanır) ----
    var MS = { off: ['Kapalı', 'lock'], maint: ['Bakım gerekiyor', 'bad'], full: ['Çıkış deposu dolu', 'warn'], mat: ['Malzeme bekliyor', 'warn'], op: ['Operatör eksik', 'warn'], run: ['Çalışıyor', 'ok'], wait: ['Bekliyor', 'idle'] };
    var FAC_OUT = { kiln: 'dry', planer: 'planed' };
    P.machInfo = function (id) {
        var d = this.D, r = { id: id, st: 'wait', inV: 0, inCap: 0, outV: 0, outCap: 0, op: 0, opNeed: 1, cond: 100, lvl: 1, n: 1, spd: 0, en: 0, inN: '', outN: '' }, f, F;
        if (id === 'saw') {
            r.name = 'Testere'; r.inN = 'Kütük'; r.outN = 'Yaş tahta'; r.inV = d.logs; r.inCap = this.yardCap; r.outV = d.planks; r.outCap = this.storageCap; r.op = d.roles.operator | 0;
            r.cond = d.sawCond; r.lvl = d.sawLevel; r.n = d.sawCount; r.spd = this.effSawRate * PLANKS_PER_LOG; r.en = this.sawActive ? this.power : 0;
            if (d.repairT > 0 || d.sawCond <= 0) r.st = 'maint'; else if (r.outV >= r.outCap - 0.5) r.st = 'full'; else if (d.logs < 0.5 && !this.sawActive) r.st = 'mat'; else if (this.sawActive) r.st = r.op < 1 ? 'op' : 'run'; else r.st = 'wait';
        } else {
            f = d.fac[id]; F = FAC[id]; r.name = F.n; r.lvl = f.lvl; r.n = f.m; r.cond = f.cond; r.op = this.facOpN(id); r.spd = f.rate; r.en = F.energy * f.m * f.act;
            if (F.svc) { r.inN = ''; r.outN = F.out; } else { r.inN = F.raw; r.outN = F.out; var ik = F.rk, ok = FAC_OUT[id] || F.ok; r.inV = d[ik] || 0; r.outV = (ok ? d[ok] : 0) || 0; r.outCap = this.facCap(id); r.inCap = id === 'kiln' ? this.storageCap : this.facCap(id === 'planer' ? 'kiln' : id); if (id === 'kiln') r.load = f.load; }
            if (f.st !== 2 || !f.run) r.st = 'off'; else if (f.why === 'repair' || f.why === 'broken') r.st = 'maint'; else if (f.why === 'noop') r.st = 'op'; else if (f.why === 'full') r.st = 'full'; else if (f.why === 'raw') r.st = 'mat'; else if (f.act) r.st = r.op < 1 && !F.svc ? 'op' : 'run'; else r.st = F.svc ? (this.svcOK(id) ? 'run' : 'wait') : 'wait';
        }
        r.label = MS[r.st][0]; r.cls = MS[r.st][1]; r.needMaint = r.cond < 35 && r.st !== 'off'; return r;
    };
    P.logiTasks = function () {                                                     // lojistik görev panosu: gerçek stok ve görevlilerden
        var d = this.D, T = [], fk = d.roles.forklift | 0, lifts = (d.veh.fl1 | 0) + (d.veh.fl2 | 0), kil = d.fac.kiln.st === 2, pl = d.fac.planer.st === 2;
        function add(n, fr, to, q, who, st) { T.push({ n: n, fr: fr, to: to, q: q, who: who, st: st }); }
        add('Kütük taşıma', 'Kesim alanı', 'Kütük yığını', d.forestLogs, d.roles.hauler | 0, d.forestLogs < 0.5 ? 'Bekliyor' : (d.roles.hauler | 0) < 1 && this.haulRate <= 0 ? 'Taşıyıcı yok' : 'Taşınıyor');
        if (kil) add('Yaş tahta taşıma', 'Depo', 'Kurutma', d.planks, 1, d.planks < 6 ? 'Bekliyor' : !d.fac.kiln.run ? 'Hedef kapalı' : d.dry >= this.facCap('kiln') - 1 ? 'Hedef dolu' : 'Taşınıyor');
        if (pl) add('Kuru tahta taşıma', 'Kurutma', 'Planya', d.dry, 1, d.dry < 4 ? 'Bekliyor' : !d.fac.planer.run ? 'Hedef kapalı' : 'Taşınıyor');
        add('Ürün yükleme', 'Depo', 'Sevkiyat', d.planks + d.dry + d.planed, fk + lifts, d.planks + d.dry + d.planed < 1 ? 'Bekliyor' : fk + lifts < 1 ? 'Forklift yok' : fk < 1 ? 'Yavaş (operatör yok)' : 'Yükleniyor');
        return T;
    };
    P.warnings = function () {                                                      // oyuncuya gösterilecek darboğaz uyarıları (en ciddi önce)
        var d = this.D, W = [], sc = this.storageCap, fk = d.fac.kiln, fp = d.fac.planer, w;
        function add(sev, t, h) { W.push({ sev: sev, t: t, h: h }); }
        if (d.sawCond <= 0 || d.repairT > 0) add(3, 'Testere makinesi bakım bekliyor', 'Üretim durdu · Testere ekranından bakım yap');
        FAC_IDS.forEach(function (id) { var f = d.fac[id]; if (f.st === 2 && (f.why === 'broken' || f.why === 'repair')) add(3, FAC[id].n + ' bakım bekliyor', 'Panelden tamir et'); else if (f.st === 2 && f.cond < 30 && f.run) add(1, FAC[id].n + ' aşınmış', 'Verim düşüyor · bakım yap'); });
        if (d.sawCond > 0 && d.sawCond < 30) add(1, 'Testere aşınmış', 'Bakım geciktikçe verim düşer');
        w = d.planks / sc; if (w >= 0.95) add(3, 'Depo doluluk oranı %' + Math.round(w * 100), 'Üretim duracak · depoyu geliştir veya sevkiyatı artır');
        else if (w >= 0.8) add(2, 'Depo doluluk oranı %' + Math.round(w * 100), 'Depo dolmak üzere');
        if (d.logs >= this.yardCap * 0.9) add(2, 'Testere kapasitesi yetersiz', 'Kütükler yığılıyor · testereyi geliştir');
        if (d.forestLogs >= this.forestCap * 0.9) add(2, 'Kütük taşıma yetersiz', 'Kesim alanı doluyor · kütük taşıyıcı ata');
        if (fk.st === 2 && fk.run && d.planks >= sc * 0.6 && fk.load >= fk.m * KILN_CH * 0.9) add(2, 'Kurutma tesisi kapasitesi yetersiz', 'Yaş tahta yığılıyor · fırın ekle veya seviye yükselt');
        if (fp.st === 2 && fp.run && fk.st === 2 && d.dry >= this.facCap('kiln') * 0.7) add(2, 'Planya kapasitesi yetersiz', 'Kuru tahta bekliyor · planya hattı ekle');
        if (d.roles.forklift < 1 && this.roleOpen('forklift') && d.planks >= sc * 0.5) add(1, 'Forklift yetersiz', 'Sevkiyat yavaş · forklift operatörü ata');
        if (d.workers > 0 && d.roles.operator < 1) add(1, 'Testere operatörü eksik', 'Testere %' + Math.round(NO_OPERATOR * 100) + ' hızla çalışıyor');
        FAC_IDS.forEach(function (id) { var f = d.fac[id], F = FAC[id]; if (f.st === 2 && f.run && !F.svc && this.facOpN(id) < 1) add(3, F.n + ': operatör eksik', 'Üretim durdu · Personel ekranından operatör ata'); }, this);
        W.sort(function (a, b) { return b.sev - a.sev; }); return W;
    };
    P.facTick = function (dt) {
        if (!(dt > 0)) return;
        var d = this.D, i, id, f, out = 0, va = 0, k = Math.min(1, 0.2 * dt), pr;
        for (i = 0; i < FAC_IDS.length; i++) { id = FAC_IDS[i]; f = d.fac[id]; if (f.st === 1) { f.t -= dt; if (f.t <= 0) this.facFinish(id); } }
        pr = this.price(d.playTime); f = d.fac.kiln; f.act = 0; f.why = '';
        if (f.st === 2 && f.rt > 0) { f.rt -= dt; if (f.rt <= 0) { f.rt = 0; f.cond = 100; this.facFixed = (this.facFixed || 0) + 1; } }
        if (f.st === 2) {
            if (f.rt > 0) f.why = 'repair'; else if (f.cond <= 0) f.why = 'broken';
            else if (!f.run) f.why = 'stop'; else if (this.facOpN('kiln') < 1) f.why = 'noop';
            else {
                var cap = f.m * KILN_CH, room = this.facCap('kiln') - d.dry, take = Math.min(d.planks, cap - f.load, this.facThru('kiln') * 2 * dt);
                if (take > 0) { d.planks -= take; f.load += take; }
                out = Math.min(f.load, f.load / (KILN_T / (this.facSpd('kiln') * this.facOpF('kiln') * this.season.kiln)) * dt, Math.max(0, room));
                if (out > 0) { f.load -= out; d.dry += out; f.out += out; va = out * pr * (this.mulDry - 1); f.rev += va; }
                if (f.load > 0.5) f.act = 1;
                f.why = room <= 0.01 && f.load > 0.5 ? 'full' : (f.load < 0.5 && d.planks < 0.5 ? 'raw' : '');
                if (f.act) f.cond = Math.max(0, f.cond - FAC_WEAR * (this.facOpN('kiln') ? 0.5 : 1) * dt);
            }
        }
        f.rate += (out / dt - f.rate) * k; f.vrate += (va / dt - f.vrate) * k;
        f = d.fac.planer; f.act = 0; f.why = ''; out = 0; va = 0;
        if (f.st === 2 && f.rt > 0) { f.rt -= dt; if (f.rt <= 0) { f.rt = 0; f.cond = 100; this.facFixed = (this.facFixed || 0) + 1; } }
        if (f.st === 2) {
            if (f.rt > 0) f.why = 'repair'; else if (f.cond <= 0) f.why = 'broken';
            else if (!f.run) f.why = 'stop'; else if (this.facOpN('planer') < 1) f.why = 'noop';
            else {
                var w = this.facWaste(), room2 = (this.facCap('planer') - d.planed) / (1 - w), tk = Math.min(d.dry, this.facThru('planer') * dt, Math.max(0, room2));
                if (tk > 0) { d.dry -= tk; out = tk * (1 - w); d.planed += out; d.shav = Math.min(SHAV_CAP, d.shav + tk * w); f.out += out; va = out * pr * (this.mulPlaned - this.mulDry); f.rev += va; f.act = 1; f.cond = Math.max(0, f.cond - FAC_WEAR * (this.facOpN('planer') ? 0.5 : 1) * dt); }
                else f.why = room2 <= 0.01 ? 'full' : 'raw';
            }
        }
        f.rate += (out / dt - f.rate) * k; f.vrate += (va / dt - f.vrate) * k;
        this.rr = ((this.rr | 0) + 1) % (NPROD - 2);
        for (var qi = 0; qi < NPROD - 2; qi++) {                         // ortak işlem modeli; hammadde için sıra her adımda döner (adil paylaşım)
            id = FAC_IDS[2 + (qi + this.rr) % (NPROD - 2)]; f = d.fac[id]; var F = FAC[id]; f.act = 0; f.why = ''; out = 0; va = 0;
            if (f.st === 2 && f.rt > 0) { f.rt -= dt; if (f.rt <= 0) { f.rt = 0; f.cond = 100; this.facFixed = (this.facFixed || 0) + 1; } }
            if (f.st === 2) {
                if (f.rt > 0) f.why = 'repair'; else if (f.cond <= 0) f.why = 'broken';
                else if (!f.run) f.why = 'stop'; else if (this.facOpN(id) < 1) f.why = 'noop';
                else {
                    var room3 = this.facCap(id) - d[F.ok], rt2 = this.fp(id).ratio, tk2 = Math.min(d[F.rk] / rt2, this.facThru(id) * dt, Math.max(0, room3));
                    if (tk2 > 1e-6) {
                        d[F.rk] -= tk2 * rt2; d[F.ok] += tk2; out = tk2; if (F.waste) d.shav = Math.min(SHAV_CAP, d.shav + tk2 * rt2 * F.waste);
                        va = out * pr * (this.facMulOf(id) - (F.rm ? rt2 * this[F.rm] : 0)); f.out += out; f.rev += va; f.act = 1;
                        f.cond = Math.max(0, f.cond - FAC_WEAR * (this.facOpN(id) ? 0.5 : 1) * dt);
                    } else f.why = room3 <= 0.01 ? 'full' : 'raw';
                }
            }
            f.rate += (out / dt - f.rate) * k; f.vrate += (va / dt - f.vrate) * k;
        }
    };
    P.techTick = function (dt) {                                                // bakım teknisyeni: arızalı tesisi kendisi onarır
        var n = this.D.roles.techop | 0, i, f; if (n < 1) return;
        for (i = 0; i < FAC_IDS.length; i++) { f = this.D.fac[FAC_IDS[i]]; if (f.st === 2 && f.rt <= 0 && f.cond < 30) f.rt = REPAIR_TIME / Math.min(2, n); }
    };
    P.svcTick = function (dt) {                                                // hizmet tesisleri: paketleme, lojistik, ihracat (satış döngüsünde çalışır)
        var d = this.D, k = Math.min(1, 0.2 * dt), i, id, f;
        for (i = NPROD; i < FAC_IDS.length; i++) {
            id = FAC_IDS[i]; f = d.fac[id]; f.why = ''; f.act = 0;
            if (f.st === 2 && f.rt > 0) { f.rt -= dt; if (f.rt <= 0) { f.rt = 0; f.cond = 100; this.facFixed = (this.facFixed || 0) + 1; } }
            if (f.st === 2) {
                if (f.rt > 0) f.why = 'repair'; else if (f.cond <= 0) f.why = 'broken'; else if (!f.run) f.why = 'stop';
                else if (f.u > 0) { f.act = 1; f.cond = Math.max(0, f.cond - FAC_WEAR * (this.facOpN(id) ? 0.5 : 1) * dt); }
            }
            f.out += f.u; f.rev += f.vacc; f.rate += (f.u / dt - f.rate) * k; f.vrate += (f.vacc / dt - f.vrate) * k; f.u = 0; f.vacc = 0;
        }
    };
    P.facMulOf = function (id) { return FAC[id].svc ? (this.facOn(id) ? FAC[id].mul : 1) : id === 'furn' ? this.mulFurn : id === 'door' ? this.mulDoor : id === 'ply' ? this.mulPly : id === 'mdf' ? this.mulMdf : id === 'kiln' ? this.mulDry : this.mulPlaned; };
    P.facRawCap = function (id) { var r = FAC[id].rk; return r === 'shav' ? SHAV_CAP : r === 'planks' ? this.storageCap : this.facCap({ dry: 'kiln', planed: 'planer', ply: 'ply', mdf: 'mdf' }[r]); };
    P.chain = function () {                                                          // aşama kapasiteleri (kütük/sn eşdeğeri)
        var c = { cut: this.cutRate, haul: this.haulRate, saw: this.effSawRate, sell: this.effSellRate / PLANKS_PER_LOG }, k, best = 'cut';
        for (k in c) if (c[k] < c[best]) best = k;
        c.flow = c[best]; c.limiting = best; return c;
    };
    P.market = function (t) { return 1 + ECON.marketAmp * Math.sin(t / ECON.marketPeriod); };
    P.price = function (t) { return ECON.basePrice * this.quality * this.market(t) * this.packMul * this.prestigeMul * this.incMul * this.D.wv; };
    P.newOrder = function () {
        var d = this.D;
var o = this.orderFor(d.ordersDone + d.readyQ.length); d.orderNeed = o.need; d.orderReward = o.reward; d.orderStartSold = d.totalPlanksSold;
    };
    P.orderFor = function (n) {                                                       // n. siparişin miktarı ve ödülü (büyük sipariş primi + ürün değeri + satış müdürü)
        var need = 20 + 10 * n, ob = 0; ECON.orderBig.forEach(function (q) { if (need >= q[0]) ob = q[1]; });
        return { need: need, reward: Math.round(need * Math.max(ECON.basePrice * this.quality * (ECON.orderK + ob), 0.2 * (this.D.avgP || 0)) * (1 + 0.12 * this.chief('sa'))) };
    };
    P.chop = function () {
        this.D.cnt.taps++;
        var add = Math.min(this.logsPerTap, this.yardCap - this.D.logs);
        if (add <= 0) return;
        this.D.logs += add; this.D.totalLogs += add; this.wvMix(add); if (this.D.sp !== 'cam') this.D.cnt.rare += add;
    };
    P.spend = function (c) { if (this.D.money < c) return false; this.D.money -= c; this.spent = (this.spent || 0) + c; this.D.cnt.sp++; return true; };
    P.buyWorker = function () { if (this.D.workers >= this.maxWorkers || !this.spend(this.workerCost)) return false; this.D.workers++; this.place(this.D.hireRole === 'auto' ? this.smartRole() || 'forester' : this.D.hireRole); return true; };
    P.buyAxe = function () { if (!this.spend(this.axeCost)) return false; this.D.axeLevel++; return true; };
    P.buySaw = function () { if (!this.spend(this.sawCost)) return false; this.D.sawLevel++; return true; };
    P.buyStorage = function () { if (!this.spend(this.storageCost)) return false; this.D.storageLevel++; return true; };
    P.toolState = function (t) { var d = this.D; if (d[t.id]) return 'owned'; if (d[t.req[0]] < t.req[1]) return 'lock:' + t.req[2] + ' gerekli'; if (t.pre && !d[t.pre]) return 'lock:Önce ' + (t.pre === 'toolSaw' ? 'Motorlu Testere' : 'Endüstriyel Kesici') + ' gerekli'; return ''; };
    P.resReq = function (r) { var d = this.D, n = r.need, ok = n[0].indexOf('fac_') === 0 ? this.facOn(n[0].slice(4)) : d[n[0]] >= n[1]; return ok ? '' : n[2] + ' gerekli'; };
    P.resState = function (r) { var d = this.D, l = d.res[r.id]; if (l >= RES_MAX) return 'max'; if (d.resQ.id === r.id) return 'busy'; if (d.resQ.id) return 'wait'; if (l >= 1 + Math.floor(this.facBuilt() / 2) + d.prestige * 2) return 'lock:Daha fazla tesis kurmalısın'; var q = this.resReq(r); return q ? 'lock:' + q : ''; };
    P.facBuilt = function () { var d = this.D, n = 0; FAC_IDS.forEach(function (id) { if (d.fac[id].st === 2) n++; }); return n; };
    P.resStart = function (id) { var r = RES.filter(function (q) { return q.id === id; })[0]; if (!r || this.resState(r) || !this.spend(resCost(this.D.res[id]))) return false; var t = resTime(this.D.res[id]); this.D.resQ = { id: id, t: t, tot: t }; this.D.cnt.res++; return true; };
    P.resTick = function (dt) { var q = this.D.resQ; if (!q.id) return; q.t -= dt; if (q.t <= 0) { this.D.res[q.id]++; this.resDone = q.id; this.D.resQ = { id: '', t: 0, tot: 0 }; } };
    // Ürün ekonomisi: üretim maliyeti, normal fiyat, kalite çarpanı, sipariş primi ve birim net kâr (tek merkezden: ECON + tesis tablosu)
    P.prodEcon = function (key) {
        var P0 = this.price(this.D.playTime), d = this.D, q = this.quality, ob = 0, self = this;
        ECON.orderBig.forEach(function (b) { if (d.orderNeed >= b[0]) ob = b[1]; });
        var order = ECON.basePrice * q * (ECON.orderK + ob), mul = { wet: this.sea('planks'), dry: this.mulDry, planed: this.mulPlaned, ply: this.mulPly, mdf: this.mulMdf, furn: this.mulFurn, door: this.mulDoor }[key];
        var rawM = { wet: 0, dry: 1, planed: this.mulDry, ply: this.mulPlaned, mdf: 0, furn: this.mulPly, door: this.mulPlaned }[key], fid = { dry: 'kiln', planed: 'planer', ply: 'ply', mdf: 'mdf', furn: 'furn', door: 'door' }[key], ratio = fid === 'ply' || fid === 'mdf' || fid === 'furn' || fid === 'door' ? this.fp(fid).ratio : 1, cost;
        if (key === 'wet') { var fw = 0; ROLES.forEach(function (r) { if (!roleFac(r.id) && r.id !== 'techop' && r.id !== 'qc' && r.id !== 'manager') fw += d.roles[r.id] * r.wage; }); cost = (fw + (this.sawActive ? this.power : 0) + this.toolUpkeep + this.storageCap * ECON.storageUpkeep) / Math.max(0.1, this.effSawRate * PLANKS_PER_LOG); }
        else { var th = Math.max(0.05, this.facThru(fid)); cost = P0 * rawM * ratio + (this.facOn(fid) ? (FAC[fid].energy * d.fac[fid].m * 0.7 + FAC[fid].maint * d.fac[fid].m + roleWage(FAC[fid].role) * Math.min(1, d.roles[FAC[fid].role])) / th : 0); }
        var price = P0 * mul; return { price: price, cost: cost, order: order, net: price - cost, q: q };
    };
    function roleWage(id) { for (var i = 0; i < ROLES.length; i++) if (ROLES[i].id === id) return ROLES[i].wage; return 0; }
    P.vehState = function (v) { var d = this.D; if (d.veh[v.id] >= v.max) return 'max'; var r = v.req, ok = r[0].indexOf('fac_') === 0 ? this.facOn(r[0].slice(4)) : d[r[0]] >= r[1]; return ok ? '' : 'lock:' + r[2] + ' gerekli'; };
    P.buyVeh = function (id) { var v = VEH.filter(function (q) { return q.id === id; })[0]; if (!v || this.vehState(v) || !this.spend(v.cost)) return false; this.D.veh[id]++; return true; };
    P.buyTool = function (id) { var t = TOOLS.filter(function (q) { return q.id === id; })[0]; if (!t || this.toolState(t) || !this.spend(t.cost)) return false; this.D[id] = 1; return true; };
    P.repairSaw = function () { var c = this.repairCost; if (this.D.repairT > 0 || this.D.sawCond >= 99.5 || !this.spend(c)) return false; this.D.repairT = REPAIR_TIME; return true; };   // ücret ödenir, tamir süresince üretim durur
    P.buyYard = function () { if (this.D.yardLevel >= YARD_MAX || !this.spend(this.yardCost)) return false; this.D.yardLevel++; return true; };
    P.buyVehicle = function () { if (this.D.fleet >= FLEET_MAX || !this.spend(this.fleetCost)) return false; this.D.fleet++; return true; };
    P.buySawMachine = function () { if (this.D.sawCount >= SAW_MAX || !this.spend(this.sawMachineCost)) return false; this.D.sawCount++; return true; };
    P.buyPack = function () { if (this.D.packStation || this.D.sawLevel < 2 || !this.spend(PACK_COST)) return false; this.D.packStation = 1; return true; };
    P.claimOrder = function () { var d = this.D; if (!d.readyQ.length) return false; var o = d.readyQ.shift(); this.earn(o.reward); d.ordersDone++; d.cnt.ord++; d.orderReady = d.readyQ.length > 0; this.lastClaim = o.reward; return true; };   // her sipariş yalnızca bir kez alınır
    P.earn = function (v) { if (!isFinite(v)) return; var d = this.D; d.money += v; d.totalEarned += v; d.life += v; };
    P.claimQuest = function (id) {                                                    // hedef ödülü; bölümdeki son hedefse bölüm tamamlanır
        var d = this.D, L = this.goals, q = null, i; for (i = 0; i < L.length; i++) if (!d.gd[L[i].id] && L[i].val(d) >= L[i].target && (!id || L[i].id === id)) { q = L[i]; break; }
        if (!q) return false; this.earn(q.reward); d.questIndex++; this.lastQ = { reward: q.reward, text: q.text }; d.gd[q.id] = 1;
        if (!this.chapter) { d.eg = null; d.gd = {}; d.egN++; if (d.egN % 3 === 0) d.badge++; }
        else if (L.every(function (g) { return d.gd[g.id]; })) { this.chDone = { n: this.chapter.n, i: d.ch + 1 }; d.ch++; d.gd = {}; d.badge += 2; d.let++; }
        d.questReady = false; return true;
    };
    P.endless = function () {                                                         // bölümler bitince sonsuz hedefler: kazanca göre ölçeklenir
        var d = this.D, e = d.eg, self = this, K = [['earn', gv('life')], ['ord', function (x) { return x.cnt.ord; }], ['br', nBr], ['mast', nMast], ['chief', function (x) { var n = 0; for (var k in x.chiefs) n += x.chiefs[k].l; return n; }]];
        if (!e || !K.some(function (k) { return k[0] === e.k; })) {
            var c = d.egN % K.length, lim = { br: BRANCHES.length * BR_MAX, chief: CHIEFS.length * CHIEF_MAX, mast: 210 }, add, v; for (var t = 0; t < K.length; t++, c = (c + 1) % K.length) { v = K[c][1](d); add = { earn: Math.max(1e6, self.incE * 5400), ord: 12, br: 4, mast: 3, chief: 2 }[K[c][0]]; if (!lim[K[c][0]] || v + add <= lim[K[c][0]]) break; }
            e = d.eg = { k: K[c][0], t: v + add, r: Math.round(Math.max(1e5, self.incE * 900)) };
        }
        var f = K.filter(function (k) { return k[0] === e.k; })[0][1], T = { earn: 'Toplam kazancı $' + fmt(e.t) + ' yap', ord: 'Toplam ' + e.t + ' sipariş teslim et', br: 'Şube seviyesi toplamını ' + e.t + ' yap', mast: 'Ürün ustalığı toplamını ' + e.t + ' yap', chief: 'Yönetici eğitimi toplamını ' + e.t + ' yap' };
        return { id: 'e' + d.egN, text: T[e.k], val: f, target: e.t, reward: e.r };
    };
    P.mile = function (l) { return Math.pow(1.2, Math.floor(l / 5)); };                // her 5 seviyede bir kademe atlaması: +%20
    P.chief = function (id) { var c = this.D.chiefs[id]; return c ? c.l : 0; };
    P.perk = function (id) { return this.D.perk[id] | 0; };
    Object.defineProperties(P, {
        seasonI: { get: function () { return Math.floor((this.D.clk || 0) / SEASON_T) % 4; } },
        season: { get: function () { return SEASONS[this.seasonI]; } },
        seasonLeft: { get: function () { return SEASON_T - (this.D.clk || 0) % SEASON_T; } },
        demLeft: { get: function () { return DEM_T - (this.D.clk || 0) % DEM_T; } },
        spec: { get: function () { return spDef(this.D.sp) || SPEC[0]; } }
    });
    // rakiplerden ve görevdeki ustalardan gelen toplam çarpan
    P.xm = function (k) {
        var d = this.D, a = 0, b = 0, i, q; for (i = 0; i < RIVALS.length; i++) { q = d.riv[RIVALS[i].id]; if (q) { if (q.own && RIVALS[i].k === k) a += RIVALS[i].v; if (k === 'price') a += (q.own ? 100 : q.s) * 0.0002; } }
        for (i = 0; i < d.mq.length; i++) { q = msDef(d.mq[i]); if (q.k === k) b += msVal(q, d.ms[q.id]) / 100; } return (1 + a) * (1 + b);
    };
    Object.defineProperty(P, 'msSlots', { get: function () { var l = this.D.lvSeen; return l >= 24 ? 5 : l >= 14 ? 4 : l >= 6 ? 3 : 2; } });
    P.rvState = function (r) { var q = this.D.riv[r.id]; return q && q.own ? 'own' : !q ? 'lock' : q.s >= RV_BUY ? 'buy' : ''; };
    P.rvTick = function (dt) {
        var d = this.D, l = this.companyLevel; RIVALS.forEach(function (r) { if (!d.riv[r.id] && l >= r.lv) d.riv[r.id] = { s: RV_START, own: 0 }; }); d.rvC = Math.max(0, (d.rvC || 0) - dt);
    };
    P.rvCost = function (i) { return Math.round(RV_ACT[i].c * this.minInc()); };
    P.rvAct = function (id, i) {
        var d = this.D, q = d.riv[id], r = RIVALS.filter(function (x) { return x.id === id; })[0], a = RV_ACT[i]; if (!r || !q || q.own || q.s >= RV_BUY || d.rvC > 0 || !a) return null; var c = this.rvCost(i); if (d.money < c) return { need: c - d.money };
        if (c) this.spend(c); d.rvC = RV_CD; var ok = !a.p || Math.random() < a.p, g = ok ? Math.round(a.g / r.pw * (0.85 + Math.random() * 0.3)) : -4; if (i === 1) this.addBuf('price', 0.85, 180); q.s = Math.max(0, Math.min(100, q.s + g)); d.cnt.riv = (d.cnt.riv || 0) + 1; return { ok: ok, g: g, s: q.s };
    };
    P.rvBuy = function (id) { var r = RIVALS.filter(function (x) { return x.id === id; })[0]; if (!r || this.rvState(r) !== 'buy' || !this.spend(r.cost)) return false; this.D.riv[id].own = 1; this.D.riv[id].s = 100; this.D.let += 3; return true; };
    // rakip saldırısı bir fırsat olayı gibi gelir; cevapsız kalırsa pazar payı kaybedilir
    P.rvEvent = function () {
        var d = this.D, L = RIVALS.filter(function (r) { var q = d.riv[r.id]; return q && !q.own && q.s > 15; }); if (!L.length || Math.random() > 0.3) return null; var r = L[Math.floor(Math.random() * L.length)];
        return { id: 'rival', rv: r.id, n: r.n + ' saldırıyor', d: ['Müşterilerine indirim teklif ediyor.', 'Bölgende dev reklam panoları açtı.', 'Ustalarına yüksek maaş öneriyor.'][Math.floor(Math.random() * 3)], o: [{ t: 'Karşılık ver', s: 'Pazar payı +3', c: 1.5, rs: 3 }, { t: 'Boş ver', s: 'Pazar payı −5', rs: -5, bad: 1 }] };
    };
    P.rvShare = function (id, n) { var q = this.D.riv[id]; if (q && !q.own) q.s = Math.max(0, Math.min(100, q.s + n)); };
    // --- özel ustalar: mektupla gelir, aynısı gelirse yıldızı artar
    P.msDraw = function () {
        var d = this.D; if (d.let < 1) return null; d.let--; d.mp++; var x = Math.random(), rr = d.mp >= MS_PITY ? 2 : x < MS_R[2][2] ? 2 : x < MS_R[2][2] + MS_R[1][2] ? 1 : 0; if (rr === 2) d.mp = 0;
        var L = MASTERS.filter(function (q) { return q.r === rr && (d.ms[q.id] | 0) < MS_STAR; }); if (!L.length) L = MASTERS.filter(function (q) { return (d.ms[q.id] | 0) < MS_STAR; }); if (!L.length) { d.badge += 2; return { full: 1 }; }
        var m = L[Math.floor(Math.random() * L.length)], nw = !d.ms[m.id]; d.ms[m.id] = (d.ms[m.id] | 0) + 1; if (nw && d.mq.length < this.msSlots) d.mq.push(m.id); return { m: m, nw: nw, st: d.ms[m.id] };
    };
    P.msSwap = function () { if (this.D.badge < 2) return false; this.D.badge -= 2; this.D.let++; return true; };
    P.msToggle = function (id) { var d = this.D, i = d.mq.indexOf(id); if (!d.ms[id]) return false; if (i >= 0) { d.mq.splice(i, 1); return true; } if (d.mq.length >= this.msSlots) return false; d.mq.push(id); return true; };
    P.sea = function (k) { return this.season.m[k] || 1; };
    P.demand = function (id, i) { return demAt(id, i, this.D.clk || 0); };
    P.demCur = function (id) { var F = FAC[id]; return this.demand(id, F.prods.indexOf(this.fp(id))); };
    P.spStock = function (id) { if (id === 'cam') return 1; var v = this.D.spS[id]; return v === undefined ? 1 : v; };
    P.spState = function (q) { return q.id === 'cam' || this.D.spO[q.id] ? 'own' : this.companyLevel < q.lv ? 'lock' : ''; };
    P.spBuy = function (id) { var q = spDef(id); if (!q || this.spState(q) || !this.spend(q.cost)) return false; this.D.spO[id] = 1; this.D.spS[id] = 1; return true; };
    P.spPick = function (id) { var q = spDef(id); if (!q || this.spState(q) !== 'own' || (id !== this.D.sp && this.spStock(id) < SP_MIN)) return false; this.D.sp = id; return true; };
    // stoktaki odunun ortalama değeri, yeni kesilen kütük karıştıkça değişir
    P.wvMix = function (n) { var d = this.D, S = d.forestLogs + d.logs + (d.planks + d.dry + d.planed) / PLANKS_PER_LOG + 5; d.wv += (this.spec.val - d.wv) * Math.min(1, n / S); };
    P.varTick = function (dt, cut) {
        var d = this.D, self = this, rg = this.season.rg * (d.toolPlant ? 1.3 : 1); d.clk = (d.clk || 0) + dt;
        SPEC.forEach(function (q) {
            if (!q.dr || !d.spO[q.id]) return; var v = self.spStock(q.id);
            if (q.id === d.sp && cut > 0) { v -= dt / q.dr; if (v <= 0) { v = 0; d.sp = 'cam'; self.spOut = q.n; } } else if (q.id !== d.sp) v += dt * rg / q.rg;
            d.spS[q.id] = Math.max(0, Math.min(1, v));
        });
        if (cut > 0) { this.wvMix(cut); if (d.sp !== 'cam') d.cnt.rare += cut; }
        this.auT = (this.auT || 0) - dt; if (this.auT <= 0) { this.auT = 5; if (d.auM && d.chiefs.gm && d.chiefs.gm.on) this.autoMarket(); }
    };
    // Genel Müdür: dolu olan en değerli ağacı keser, tesislerde en kârlı ürünü seçer
    P.autoMarket = function () {
        var d = this.D, self = this;
        if (d.sp === 'cam') { var b = null; SPEC.forEach(function (q) { if (q.val > 1 && self.spState(q) === 'own' && self.spStock(q.id) > 0.7 && (!b || q.val > b.val)) b = q; }); if (b) d.sp = b.id; }
        ['furn', 'door'].forEach(function (id) { if (self.facOn(id)) { var i = self.bestProd(id); if (i >= 0) d.fac[id].pi = i; } });
    };
    // hammadde birimi başına en değerli ürün
    P.bestProd = function (id) { var self = this, b = -1, v = 0; FAC[id].prods.forEach(function (p, i) { if (!self.prodOpen(id, i)) return; var x = p.mul * self.demand(id, i) / p.ratio; if (x > v) { v = x; b = i; } }); return b; };
    P.mast = function (k) { return 1 + 0.03 * mastLv(this.D.sold[k] || 0); };
    P.buf = function (k) { var B = this.D.buf, m = 1; for (var i = 0; i < B.length; i++) if (B[i].k === k) m *= B[i].m; return m; };
    P.addBuf = function (k, m, t) { this.D.buf = this.D.buf.filter(function (b) { return b.k !== k; }); this.D.buf.push({ k: k, m: m, t: t }); };
    P.chiefCost = function (id) { var c = chiefDef(id), l = this.chief(id); return Math.round(c.cost * (l ? 0.8 * Math.pow(2.6, l) : 1)); };
    P.chiefState = function (id) { var c = chiefDef(id), l = this.chief(id); return l >= CHIEF_MAX ? 'max' : !l && this.companyLevel < c.lv ? 'lock' : ''; };
    P.chiefBuy = function (id) { if (this.chiefState(id) || !this.spend(this.chiefCost(id))) return false; var c = this.D.chiefs[id]; if (c) c.l++; else this.D.chiefs[id] = { l: 1, on: 1 }; return true; };
    P.chiefOn = function (id) { var c = this.D.chiefs[id]; return !!(c && c.on); };
    P.chiefTick = function (dt) {                                                    // yetkisi açık müdürler işini kendisi yapar; harcama payı aşılmaz
        this.chT = (this.chT || 0) - dt; if (this.chT > 0) return; this.chT = 4; this.chN = (this.chN || 0) + 1;
        var d = this.D, self = this, lim = d.money * BUDGETS[d.bud], i, sp0 = d.cnt.sp;
        function cheap(L) { L = L.filter(function (x) { return x[0] <= lim; }).sort(function (a, b) { return a[0] - b[0]; }); if (L.length && L[0][1]()) { self.chLog = L[0][2]; lim = d.money * BUDGETS[d.bud]; } }
        if (this.chiefOn('us')) { if (d.sawCond < 45 && d.repairT <= 0) this.repairSaw(); for (i = 0; i < FAC_IDS.length; i++) if (d.fac[FAC_IDS[i]].st === 2 && d.fac[FAC_IDS[i]].cond < 35) this.facFix(FAC_IDS[i]); }
        if (this.chiefOn('ik')) { if (d.workers < this.maxWorkers && this.workerCost <= lim) this.buyWorker(); if (this.chN % 5 === 0 || this.idleWorkers > 0) this.autoStaff(); }
        if (this.chiefOn('sa')) { while (this.claimOrder()); this.claimQuest(); }
        if (this.chiefOn('ur')) { var L = [[this.sawCost, function () { return self.buySaw(); }, 'Testere']]; FAC_IDS.forEach(function (id) { if (d.fac[id].st === 2) ['lvl', 'm', 'cp'].forEach(function (w) { if (self.facCan(id, w)) L.push([self.facCost(id, w), function () { return self.facUp(id, w); }, FAC[id].n]); }); }); cheap(L); }
        if (this.chiefOn('lo')) { var K = [[this.axeCost, function () { return self.buyAxe(); }, 'Balta'], [this.storageCost, function () { return self.buyStorage(); }, 'Depo'], [this.truckCost, function () { return self.buyTruck(); }, 'Sevkiyat']]; if (d.yardLevel < YARD_MAX) K.push([this.yardCost, function () { return self.buyYard(); }, 'Kütük sahası']); cheap(K); }
        if (this.chiefOn('gm')) { var G = []; RES.forEach(function (r) { if (!self.resState(r)) G.push([resCost(d.res[r.id]), function () { return self.resStart(r.id); }, r.n]); }); VEH.forEach(function (v) { if (!self.vehState(v)) G.push([v.cost, function () { return self.buyVeh(v.id); }, v.n]); }); BRANCHES.forEach(function (b) { if (!self.brState(b)) G.push([self.brCost(b), function () { return self.brBuy(b.id); }, b.n + ' şubesi']); }); cheap(G); }
        d.cnt.sp = sp0;                                                             // müdür harcaması günlük "yatırım yap" görevine sayılmaz
    };
    P.brCost = function (b) { return Math.round(b.cost * Math.pow(1.55, this.D.br[b.id] | 0)); };
    P.brState = function (b) { return (this.D.br[b.id] | 0) >= BR_MAX ? 'max' : this.companyLevel < b.lv ? 'lock' : ''; };
    P.brBuy = function (id) { var b = BRANCHES.filter(function (q) { return q.id === id; })[0]; if (!b || this.brState(b) || !this.spend(this.brCost(b))) return false; this.D.br[id] = (this.D.br[id] | 0) + 1; return true; };
    P.perkCost = function (id) { return this.perk(id) + 1; };
    P.perkBuy = function (id) { var c = this.perkCost(id), d = this.D; if (this.perk(id) >= PERK_MAX || d.badge < c) return false; d.badge -= c; d.perk[id] = this.perk(id) + 1; return true; };
    // --- olaylar
    P.minInc = function () { return Math.max(40, this.incE * 60) * (1 + 0.15 * this.perk('luck')); };
    P.evInc = function () { return this.minInc() * this.xm('luck'); };
    P.evTick = function (dt) {
        var d = this.D, self = this, i; for (i = d.buf.length - 1; i >= 0; i--) { d.buf[i].t -= dt; if (d.buf[i].t <= 0) d.buf.splice(i, 1); }
        if (this.autoClaim) return;                                                   // çevrimdışıyken olay çıkmaz
        if (this.ev) { this.ev.t -= dt; if (this.ev.t <= 0) { if (this.ev.e.rv) { this.rvShare(this.ev.e.rv, -5); this.rvLost = this.ev.e.n; } this.ev = null; } return; }
        d.evT -= dt; if (d.evT > 0 || d.life < 1500) return; d.evT = 280 + Math.random() * 200;
        var L = EVENTS.filter(function (e) { return e.id !== d.evLast && (e.se === undefined || e.se === self.seasonI); }), e = this.rvEvent() || L[Math.floor(Math.random() * L.length)]; d.evLast = e.id; this.ev = { e: e, t: EV_LIFE, m: e.rv ? this.minInc() : this.evInc() }; this.evNew = (this.evNew || 0) + 1;
    };
    P.evCost = function (i) { var o = this.ev && this.ev.e.o[i]; return o && o.c ? Math.round(o.c * this.ev.m) : 0; };
    P.evPick = function (i) {
        var v = this.ev; if (!v) return null; var o = v.e.o[i], d = this.D, self = this, c = this.evCost(i), r = { ok: 1, t: o.s };
        if (c && d.money < c) return { ok: 0, need: c - d.money }; d.money -= c;
        if (o.r) { var g = Math.round(o.r * v.m); this.earn(g); r.t = '+$' + fmt(g); r.gain = g; }
        if (o.risk) { var w = Math.random() < o.risk[0], a = Math.round(o.risk[w ? 1 : 2] * v.m); if (a >= 0) this.earn(a); else { a = -Math.min(d.money, -a); d.money += a; } r.t = (w ? 'Başardın! ' : 'Olmadı. ') + (a >= 0 ? '+$' : '−$') + fmt(Math.abs(a)); r.gain = Math.max(0, a); r.bad = !w; }
        (o.b || []).forEach(function (b) { self.addBuf(b[0], b[1], b[2]); });
        if (o.badge) { d.badge += o.badge; r.t = '+' + o.badge + ' Usta Nişanı'; }
        if (o.f === 'fix') { d.sawCond = 100; FAC_IDS.forEach(function (id) { if (d.fac[id].st === 2) { d.fac[id].cond = 100; d.fac[id].rt = 0; } }); }
        if (o.rs) { this.rvShare(v.e.rv, o.rs); r.bad = o.rs < 0; }
        if (o.f === 'grow') for (var gk in d.spO) d.spS[gk] = 1;
        if (o.f === 'xp') ROLES.forEach(function (q) { if (d.roles[q.id] > 0) d.xp[q.id] += 400; });
        if (o.f === 'res') { if (d.resQ.id) d.resQ.t = Math.max(0.1, d.resQ.t - 300); else { var g2 = Math.round(0.8 * v.m); this.earn(g2); r.t = 'Süren araştırma yok, danışmanlık geliri +$' + fmt(g2); } }
        d.cnt.ev++; this.ev = null; return r;
    };
    // --- günlük ve haftalık
    P.dayTick = function () {
        var d = this.D, self = this, day = today(0), w = weekNo();
        if (!d.daily || d.daily.day !== day) {
            var h = 0, i, L = DAILY.filter(function (q) { return !q.ok || q.ok(self); }), pick = []; for (i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
            while (pick.length < 3 && L.length) { h = (h * 1103515245 + 12345) >>> 0; var q = L.splice((h >>> 8) % L.length, 1)[0]; pick.push({ id: q.id, b: q.v(d) || 0, n: Math.round(q.n(this)), ok: 0 }); }
            d.daily = { day: d.ch < 2 && !d.prestige ? '' : day, L: d.ch < 2 && !d.prestige ? [] : pick, r: Math.round(Math.max(150, this.incE * 480)), all: 0 };
        }
        if (!d.week || d.week.w !== w) d.week = { w: w, n: 0, ok: 0 };
    };
    P.dayDef = function (x) { return DAILY.filter(function (q) { return q.id === x.id; })[0]; };
    P.dayProg = function (x) { return Math.max(0, Math.min(x.n, (this.dayDef(x).v(this.D) || 0) - x.b)); };
    P.dayRew = function () { return Math.round(Math.max(this.D.daily.r, this.incE * 480) * (1 + 0.15 * this.perk('luck'))); };
    P.dayClaim = function (i) { var d = this.D, x = d.daily && d.daily.L[i]; if (!x || x.ok || this.dayProg(x) < x.n) return 0; var r = this.dayRew(); x.ok = 1; this.earn(r); d.week.n++; if (d.daily.L.length && d.daily.L.every(function (q) { return q.ok; })) { d.daily.all = 1; d.badge++; d.let++; } return r; };
    P.weekReady = function () { var w = this.D.week; return !!w && !w.ok && w.n >= WEEK_N; };
    P.weekClaim = function () { if (!this.weekReady()) return 0; var r = Math.round(Math.max(2000, this.incE * 3600)); this.D.week.ok = 1; this.D.badge += 3; this.D.let += 2; this.earn(r); return r; };
    P.taskReady = function () { var d = this.D, s = this; return this.goals.some(function (g) { return !d.gd[g.id] && g.val(d) >= g.target; }) || !!(d.daily && d.daily.L.some(function (x) { return !x.ok && s.dayProg(x) >= x.n; })) || this.weekReady(); };
    P.lvTick = function () {
        var d = this.D, l = this.companyLevel; if (l <= d.lvSeen) return; d.lvSeen++; var r = Math.round(Math.max(20 * d.lvSeen * d.lvSeen, this.incE * 90)); this.earn(r); if (d.lvSeen % 5 === 0) d.badge++;
        this.lvUp = { l: d.lvSeen, r: r, b: d.lvSeen % 5 === 0 ? 1 : 0, u: this.unlocksAt(d.lvSeen), t: titleOf(d.lvSeen) !== titleOf(d.lvSeen - 1) ? titleOf(d.lvSeen) : '' };
    };
    P.unlocksAt = function (l) { var L = []; CHIEFS.forEach(function (c) { if (c.lv === l) L.push(c.n); }); BRANCHES.forEach(function (b) { if (b.lv === l) L.push(b.n + ' şubesi'); }); RIVALS.forEach(function (r) { if (r.lv === l) L.push('Rakip: ' + r.n); }); if (l === 6 || l === 14 || l === 24) L.push('+1 özel usta yeri'); SPEC.forEach(function (q) { if (q.lv === l && q.cost) L.push(q.n + ' ağacı'); }); if (l % 6 === 0 && l <= 30) L.push('+2 işçi kadrosu'); return L; };
    P.nextUnlock = function () { for (var l = this.D.lvSeen + 1; l < 40; l++) { var u = this.unlocksAt(l); if (u.length) return { l: l, u: u }; } return null; };
    P.prestigeBadges = function () { return 5 + 2 * this.D.prestige + Math.floor(this.companyLevel / 3); };
    P.prestigeData = function () {                                                   // sıfırlanan: para, ekipman seviyeleri, işçiler. Kalan: tesis, arsa, araç, araştırma, ekip, şube, ustalık, bölüm
        var d = this.D, n = newData(), keep = ['ach', 'fac', 'parcels', 'veh', 'res', 'resQ', 'dailyDay', 'dailyStreak', 'life', 'lvSeen', 'chiefs', 'bud', 'ch', 'gd', 'eg', 'egN', 'daily', 'week', 'cnt', 'sold', 'soldAll', 'perk', 'br', 'px', 'avgP', 'xp', 'clk', 'spO', 'spS', 'auM', 'riv', 'rvC', 'let', 'ms', 'mq', 'mp', 'mv'];
        keep.forEach(function (k) { if (d[k] !== undefined) n[k] = d[k]; }); n.prestige = d.prestige + 1; n.badge = d.badge + this.prestigeBadges(); n.tut = 5; n.money = 2500 * n.prestige + 3000 * Math.pow(this.perk('start'), 3); return n;
    };
    P.achState = function (a) { var v = a.val(this.D); return this.D.ach[a.id] ? 'done' : v >= a.target ? 'ready' : ''; };
    P.claimAch = function (id) { var a = ACH.filter(function (q) { return q.id === id; })[0], d = this.D; if (!a || this.achState(a) !== 'ready') return false; d.ach[id] = 1; this.earn(a.reward); return true; };
    P.dailyReady = function () { return this.D.dailyDay !== today(0); };
    P.dailyStreakNext = function () { return this.D.dailyDay === today(1) ? Math.min(7, this.D.dailyStreak + 1) : 1; };
    P.dailyReward = function () { return Math.round(Math.max(150, this.incE * 300) * this.dailyStreakNext()); };
    P.claimDaily = function () { var d = this.D; if (!this.dailyReady()) return false; var r = this.dailyReward(); d.dailyStreak = this.dailyStreakNext(); d.dailyDay = today(0); this.earn(r); return r; };
    P.buyRegion = function () { var d = this.D; if (d.region2 || d.axeLevel < 2 || !this.spend(REGION_COST)) return false; d.region2 = 1; return true; };
    P.prestigeNeed = function () { return 3e8 * Math.pow(8, this.D.prestige); };
    P.prestigeReady = function () { return this.D.totalEarned >= this.prestigeNeed(); };
    P.buyTruck = function () { if (!this.spend(this.truckCost)) return false; this.D.truckLevel++; return true; };

    P.tick = function (dt) {
        if (!(dt > 0)) return;                                                       // ilk karede süre 0 olabilir
        var d = this.D; d.playTime += dt; this.evTick(dt);
        // zincir: orman işçisi → (kesim alanı yığını) → taşıyıcı → kütük yığını → testere → tahta deposu → sevkiyat
        var cut = Math.min(this.cutRate * dt, this.forestCap - d.forestLogs);
        if (cut > 0) d.forestLogs += cut;
        this.varTick(dt, Math.max(0, cut));
        var move = Math.min(d.forestLogs, this.haulRate * dt, this.yardCap - d.logs);
        if (move > 0) { d.forestLogs -= move; d.logs += move; d.totalLogs += move; }
        var room = (this.storageCap - d.planks) / PLANKS_PER_LOG;
        if (d.repairT > 0) { d.repairT -= dt; if (d.repairT <= 0) { d.repairT = 0; d.sawCond = 100; this.repaired = (this.repaired || 0) + 1; } }
        var sawn = d.repairT > 0 ? 0 : Math.max(0, Math.min(d.logs, this.effSawRate * dt, room));
        ROLES.forEach(function (r) { if (d.roles[r.id] > 0) d.xp[r.id] += dt; });                // deneyim kazanılır
        d.logs -= sawn; d.planks += sawn * PLANKS_PER_LOG; this.sawActive = sawn > 0; if (sawn > 0) d.shav = Math.min(SHAV_CAP, d.shav + sawn * 0.25);
        if (sawn > 0) d.sawCond = Math.max(d.roles.operator >= 1 ? Math.min(d.sawCond, SAW_FLOOR) : 0, d.sawCond - SAW_WEAR * dt);   // aşınma; operatör varsa arıza olmaz
        this.techTick(dt); this.facTick(dt); this.svcTick(dt); this.parcelTick(dt); this.resTick(dt);
        var left = this.effSellRate * dt, sold = 0, inc = 0, pr0 = this.price(d.playTime), t1;      // önce işlenmiş, sonra kurutulmuş, sonra yaş tahta satılır
        var pkL = this.svcOK('pack') ? this.facThru('pack') * dt : 0, exL = this.svcOK('exp') ? this.facThru('exp') * dt : 0, vaP = 0, vaE = 0, pkU = 0, exU = 0, self = this;
        function sell(key, mul, prem) {
            t1 = Math.min(d[key], left); if (!(t1 > 0)) return; d[key] -= t1; left -= t1; sold += t1; inc += t1 * pr0 * mul; d.sold[key] = (d.sold[key] || 0) + t1;
            if (prem) { var a = Math.min(t1, pkL), e; pkL -= a; pkU += a; e = Math.min(a, exL); exL -= e; exU += e; var g1 = a * pr0 * mul * (FAC.pack.mul - 1), g2 = e * pr0 * mul * (FAC.exp.mul - 1); inc += g1 + g2; vaP += g1; vaE += g2; }
        }
        sell('furn', this.mulFurn, 1); sell('door', this.mulDoor, 1); sell('ply', this.mulPly, 1); sell('mdf', this.mulMdf, 1); sell('planed', this.mulPlaned, 1); sell('dry', this.mulDry, 0); sell('planks', this.mast('planks') * this.sea('planks'), 0);
        d.fac.pack.u = pkU; d.fac.pack.vacc = vaP; d.fac.exp.u = exU; d.fac.exp.vacc = vaE; d.fac.logi.u = sold; d.fac.logi.vacc = this.logiMul > 1 ? inc * (1 - 1 / this.logiMul) : 0;
        this.earn(inc); d.totalPlanksSold += sold; d.soldAll = (d.soldAll || 0) + sold; var ek = Math.min(1, dt / 45); this.incE += (inc / dt - this.incE) * ek; if (sold > 0) d.avgP += (inc / sold - d.avgP) * Math.min(1, dt / 60); d.incE = this.incE;
        var gid = this.wage + (this.sawActive ? this.power : 0); if (d.money < gid * 120) gid = Math.min(gid, inc / dt * 0.5);      // kasa dipteyken ödemeler ertelenir: gelirin en az yarısı kasada kalır, oyun tıkanmaz
        d.money = Math.max(0, d.money - gid * dt);
        // siparişler ve görevler
        if (d.readyQ.length < ORDER_Q_MAX && d.totalPlanksSold - d.orderStartSold >= d.orderNeed) { d.readyQ.push({ reward: d.orderReward }); d.orderReady = true; this.newOrder(); }   // biten sipariş kuyruğa girer, yenisi hemen başlar
        this.slowT = (this.slowT || 0) - dt; if (this.slowT <= 0) { this.slowT = 1; this.dayTick(); this.lvTick(); this.rvTick(1); var q = this.quest; d.questReady = !!q && q.val(d) >= q.target; }
        this.chiefTick(dt);
        if (this.autoClaim) { while (this.claimOrder()); this.claimQuest(); }                        // çevrimdışıyken ödüller otomatik alınır
        if (d.sawCond <= 0) this.bottleneck = 'Testere arızalı: Testere ekranından bakım yap';
        else if (d.planks >= this.storageCap - 0.5) this.bottleneck = 'Depo dolu: sevkiyatı veya depoyu geliştir';
        else if (d.logs < 0.5 && !this.sawActive) this.bottleneck = d.workers > 0 && d.roles.forester < 1 ? 'Orman işçisi ata: Personel ekranı' : d.forestLogs >= 1 ? 'Kütükler ormanda bekliyor: kütük taşıyıcı ata' : 'Kütük yok: işçi al veya ağaca dokun';
        else if (d.logs >= this.yardCap - 0.5) this.bottleneck = 'Kütük yığını dolu: testereyi geliştir';
        else if (d.forestLogs >= this.forestCap - 0.5) this.bottleneck = 'Kesim alanı doldu: kütük taşıyıcı ata';
        else if (d.workers > 0 && d.roles.operator < 1) this.bottleneck = 'Testere yavaş: makine operatörü ata';
        else if (this.idleWorkers > 0) this.bottleneck = 'Görevsiz işçi var: Personel ekranından ata';
        else this.bottleneck = '';
    };
    P.catchUp = function (nowUnix) {
        var d = this.D, r = { seconds: 0, money: 0, planks: 0, logs: 0, capped: false };
        if (d.lastSaveUnix <= 0 || d.workers <= 0) return r;
        var away = nowUnix - d.lastSaveUnix;
        if (away < 30) return r;
        r.cap = this.offCap; r.capped = away > r.cap; r.seconds = Math.min(away, r.cap); r.eff = this.offEff; this.spent = 0; var sec = r.seconds * r.eff, rest = r.seconds - sec, wk0 = d.workers, id;
        var m0 = d.money, s0 = d.totalPlanksSold, l0 = d.totalLogs;
        this.autoClaim = true; var st = Math.max(1, sec / 9000); for (var t = 0; t < sec; t += st) this.tick(Math.min(st, sec - t));
        for (id in d.fac) if (d.fac[id].st === 1) d.fac[id].t = Math.max(0.1, d.fac[id].t - rest); for (id in d.parcels) if (d.parcels[id].s === 1 || d.parcels[id].s === 3) d.parcels[id].t = Math.max(0.1, d.parcels[id].t - rest); if (d.resQ.id) d.resQ.t = Math.max(0.1, d.resQ.t - rest); d.buf = [];      // inşaat ve araştırma tam sürede ilerler
        this.autoClaim = false; this.lvUp = null;
        r.money = d.money - m0 + this.spent; r.spent = this.spent; r.hired = d.workers - wk0; r.planks = d.totalPlanksSold - s0; r.logs = d.totalLogs - l0;
        return r;
    };

    function parseSave(t) { if (!t) return null; var o = JSON.parse(t); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; }
    var bakAt = 0;
    function reloadPage() { if (window.__weReload) window.__weReload(); else location.reload(); }      // Expo kabuğunda sayfayı uygulama yeniler
    function load() {
        var keys = [SAVE_KEY, SAVE_KEY + '_bak'], i;
        for (i = 0; i < keys.length; i++) {
            try { var o = parseSave(window.localStorage.getItem(keys[i])); if (o) return Object.assign(newData(), o); } catch (e) { /* bozuk kayıt: yedeğe düş */ }
        }
        return newData();
    }
    function save(d) {
        if (FROZEN) return;
        d.lastSaveUnix = Math.floor(Date.now() / 1000); d.ver = 2;
        try {
            var now = Date.now();
            if (now - bakAt > 120000) { var prev = window.localStorage.getItem(SAVE_KEY); if (prev && parseSave(prev)) { window.localStorage.setItem(SAVE_KEY + '_bak', prev); bakAt = now; } }
            window.localStorage.setItem(SAVE_KEY, JSON.stringify(d));
        } catch (e) { /* kayıt kapalı */ }
    }

    // ===================== Ses (WebAudio ile üretilir, dosya gerekmez) =====================
    var AUD = { ctx: null, set: { sfx: true, music: true, vib: true, gfx: 'auto', cam: 1, fxd: 1 }, sawG: null, windG: null, mG: null, step: 0 };
    try { var _s = JSON.parse(window.localStorage.getItem(SET_KEY) || 'null'); if (_s) AUD.set = Object.assign(AUD.set, _s); } catch (e) { /* ayar yok */ }
    AUD.save = function () { try { window.localStorage.setItem(SET_KEY, JSON.stringify(AUD.set)); } catch (e) { /* kayıt kapalı */ } };
    AUD.init = function () {
        if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
        try {
            var C = window.AudioContext || window.webkitAudioContext; if (!C) return; var x = this.ctx = new C(), self = this;
            var nb = x.createBuffer(1, x.sampleRate * 2, x.sampleRate), nd = nb.getChannelData(0); for (var i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.nbuf = nb;
            var src = x.createBufferSource(); src.buffer = nb; src.loop = true; var lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
            this.windG = x.createGain(); this.windG.gain.value = 0; src.connect(lp); lp.connect(this.windG); this.windG.connect(x.destination); src.start();
            var o = x.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 96; var f2 = x.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 520;
            this.sawG = x.createGain(); this.sawG.gain.value = 0; o.connect(f2); f2.connect(this.sawG); this.sawG.connect(x.destination); o.start();
            this.mG = x.createGain(); this.mG.gain.value = 0.05; this.mG.connect(x.destination);
            setInterval(function () { self.music(); }, 520);
        } catch (e) { this.ctx = null; }
    };
    AUD.tone = function (f, dur, type, vol, delay, to) {
        var x = this.ctx; if (!x || !this.set.sfx) return; var t = x.currentTime + (delay || 0), o = x.createOscillator(), g = x.createGain();
        o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(x.destination); o.start(t); o.stop(t + dur + 0.02);
    };
    AUD.thud = function (vol) {
        var x = this.ctx; if (!x || !this.set.sfx) return; var t = x.currentTime, s = x.createBufferSource(), g = x.createGain(), f = x.createBiquadFilter();
        s.buffer = this.nbuf; f.type = 'lowpass'; f.frequency.value = 700; g.gain.setValueAtTime(vol || 0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        s.connect(f); f.connect(g); g.connect(x.destination); s.start(t, Math.random()); s.stop(t + 0.14); this.tone(150, 0.1, 'triangle', 0.15, 0, 70);
    };
    AUD.play = function (n) {
        if (!this.ctx || !this.set.sfx) return;
        if (n === 'chop') this.thud(0.3);
        else if (n === 'buy') { this.tone(523, 0.12, 'triangle', 0.14); this.tone(784, 0.18, 'triangle', 0.14, 0.09); }
        else if (n === 'claim') { [523, 659, 784, 1047].forEach(function (f, i) { AUD.tone(f, 0.2, 'triangle', 0.13, i * 0.08); }); }
        else if (n === 'cash') { this.tone(1320, 0.12, 'square', 0.05); this.tone(1760, 0.22, 'square', 0.05, 0.08); }
        else if (n === 'fix') { [392, 587, 880].forEach(function (f, i) { AUD.tone(f, 0.16, 'triangle', 0.13, i * 0.09); }); }
        else if (n === 'neworder') { this.tone(880, 0.07, 'sine', 0.09); this.tone(1175, 0.12, 'sine', 0.09, 0.08); }
        else if (n === 'err') this.tone(160, 0.2, 'sawtooth', 0.08, 0, 100);
        else if (n === 'open') this.tone(660, 0.08, 'sine', 0.1, 0, 880);
        else if (n === 'close') this.tone(520, 0.08, 'sine', 0.08, 0, 380);
    };
    AUD.music = function () {
        var x = this.ctx; if (!x || !this.set.music || document.hidden || x.state !== 'running') return;
        var N = [0, 2, 4, 7, 9, 12], P = [0, 2, 1, 3, 4, 3, 2, 1, 0, 4, 3, 2], i = this.step++ % P.length, f = 261.63 * Math.pow(2, N[P[i]] / 12) / (i % 4 === 0 ? 2 : 1);
        var t = x.currentTime, o = x.createOscillator(), g = x.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        o.connect(g); g.connect(this.mG); o.start(t); o.stop(t + 1.2);
    };
    AUD.update = function (sawOn) {
        if (!this.ctx) return; var t = this.ctx.currentTime;
        this.sawG.gain.setTargetAtTime(this.set.sfx && sawOn ? 0.012 : 0, t, 0.2); this.windG.gain.setTargetAtTime(this.set.music ? 0.05 : 0, t, 0.4);
    };
    document.addEventListener('pointerdown', function () { AUD.init(); }, { passive: true });

    // ===================== Yardımcılar =====================
    function fmt(v) { return v >= 1e12 ? (v / 1e12).toFixed(2) + 'T' : v >= 1e9 ? (v / 1e9).toFixed(2) + 'Mr' : v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(2) + 'K' : v.toFixed(0); }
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
        foliage: function (x, w, h, r) {                                              // küçük yaprak dokunuşları: koyu alttan aydınlık üste katmanlı, dikişsiz
            x.fillStyle = '#4f8f3c'; x.fillRect(0, 0, w, h);
            var C = ['#448338', '#4b8b3a', '#559640', '#5fa046', '#6cac4f'];
            for (var i = 0; i < 620; i++) {
                var px = r() * w, py = r() * h, a = r() * 3.14, l = 2.6 + r() * 2.6, c = C[Math.min(4, Math.floor(i / 620 * 4 + r() * 1.4))];
                for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) { var qx = px + ox * w, qy = py + oy * h; if (qx < -8 || qx > w + 8 || qy < -8 || qy > h + 8) continue; x.fillStyle = c; x.beginPath(); x.ellipse(qx, qy, l, l * 0.52, a, 0, 6.3); x.fill(); }
            }
        },
        puff: function (x, w, h, r) {                                                 // yumuşak duman bulutu (alfa)
            for (var i = 0; i < 26; i++) { var a = r() * 6.28, d = Math.sqrt(r()) * w * 0.2, q = w * (0.12 + r() * 0.14), cx = w / 2 + Math.cos(a) * d, cy = h / 2 + Math.sin(a) * d, g = x.createRadialGradient(cx, cy, 0, cx, cy, q), t = Math.round(225 + 30 * (1 - cy / h)); g.addColorStop(0, 'rgba(' + t + ',' + t + ',' + t + ',0.30)'); g.addColorStop(1, 'rgba(' + t + ',' + t + ',' + t + ',0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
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
                var fs = 58; do { fs -= 2; x.font = '800 ' + fs + 'px system-ui, sans-serif'; } while (fs > 24 && x.measureText(text).width > w - 48); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 3);
            };
        },
        sign: function (x, w, h) {
            x.fillStyle = '#1f4d2b'; x.fillRect(0, 0, w, h);
            x.strokeStyle = '#e9b84a'; x.lineWidth = 6; x.strokeRect(6, 6, w - 12, h - 12);
            x.fillStyle = '#f4c84f'; x.font = '800 64px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
            x.fillText('WOOD EMPIRE', w / 2, h / 2 + 3);
        }
    };

    var CORN = [];                                                                   // pahlı kutu: köşe başına 3 nokta (yüz başına bir) + kenar/köşe üçgenleri
    var BOXI = (function () {
        var idx = [], uvf = [[2, 1], [0, 2], [0, 1]], i, a, b, c, V = [];
        for (i = 0; i < 8; i++) for (a = 0; a < 3; a++) { var q = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1], w = uvf[a]; V.push({ s: q, a: a, u: q[w[0]] / 2 + 0.5, v: q[w[1]] / 2 + 0.5 }); }
        function P(k) { var o = V[k]; return o.s.map(function (x, j) { return x * (j === o.a ? 0.5 : 0.4); }); }
        function tri(x, y, z) { var A = P(x), B = P(y), C = P(z), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]) < 0) idx.push(x, z, y); else idx.push(x, y, z); }
        function id(sg, ax) { return ((sg[0] > 0 ? 1 : 0) + (sg[1] > 0 ? 2 : 0) + (sg[2] > 0 ? 4 : 0)) * 3 + ax; }
        for (a = 0; a < 3; a++) { b = (a + 1) % 3; c = (a + 2) % 3; [-1, 1].forEach(function (s1) {
            var k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (z) { var g = []; g[a] = s1; g[b] = z[0]; g[c] = z[1]; return id(g, a); }); tri(k[0], k[1], k[2]); tri(k[0], k[2], k[3]); }); }
        var face = idx.length;
        for (a = 0; a < 3; a++) { b = (a + 1) % 3; c = (a + 2) % 3; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (z) {
            var g0 = [], g1 = []; g0[a] = -1; g1[a] = 1; g0[b] = g1[b] = z[0]; g0[c] = g1[c] = z[1]; var k = [id(g0, b), id(g1, b), id(g1, c), id(g0, c)]; tri(k[0], k[1], k[2]); tri(k[0], k[2], k[3]); }); }
        for (i = 0; i < 8; i++) tri(i * 3, i * 3 + 1, i * 3 + 2);
        CORN = V; return { all: idx, face: idx.slice(0, face) };
    })();
    var boxUV = false;
    function boxGeo(sx, sy, sz, c) {                                                  // c: dünya birimiyle pah; yüz normalleri korunur, kenarda yumuşak ışık geçişi oluşur
        if (!boxUV) {                                                                 // doku yönü motorun kendi kutusuyla birebir aynı olsun (tabelalar)
            boxUV = true; var B = new pc.BoxGeometry(), k, j2; for (k = 0; k < B.normals.length / 3; k++) CORN.forEach(function (o) { for (j2 = 0; j2 < 3; j2++) if (B.positions[k * 3 + j2] * o.s[j2] <= 0) return; if (Math.round(B.normals[k * 3 + o.a]) !== o.s[o.a]) return; o.u = B.uvs[k * 2]; o.v = B.uvs[k * 2 + 1]; });
        }
        var S = [Math.abs(sx) || 1, Math.abs(sy) || 1, Math.abs(sz) || 1], g = { positions: [], normals: [], uvs: [], indices: c ? BOXI.all : BOXI.face };
        CORN.forEach(function (o) { for (var j = 0; j < 3; j++) { g.positions.push(o.s[j] * (0.5 - (j === o.a ? 0 : c / S[j]))); g.normals.push(j === o.a ? o.s[j] : 0); } g.uvs.push(o.u, o.v); });
        return g;
    }
    function leafGeo() {                                                              // yaprak kümesi: hafif engebeli küre
        var g = new pc.SphereGeometry({ radius: 0.5, latitudeBands: 9, longitudeBands: 12 }), P = g.positions, i;
        for (i = 0; i < P.length; i += 3) { var x = P[i], y = P[i + 1], z = P[i + 2], k = 1 + 0.075 * Math.sin(x * 13 + 1) * Math.cos(z * 12) + 0.055 * Math.sin(y * 17 + z * 9); P[i] = x * k; P[i + 1] = y * k; P[i + 2] = z * k; }
        return g;
    }
    function smokeGeo() {                                                             // sabit izometrik kameraya dönük kart
        var q = new pc.Quat().setFromEulerAngles(-30, 45, 0), P = [], N = [], v = new pc.Vec3(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) { v.set(c[0], c[1], 0); q.transformVector(v, v); P.push(v.x, v.y, v.z); N.push(0, 1, 0); });
        return { positions: P, normals: N, uvs: [0, 0, 1, 0, 1, 1, 0, 1], indices: [0, 1, 2, 0, 2, 3] };
    }
    function makeGeo() {
        return {
            box: new pc.BoxGeometry(), leaf: leafGeo(), bb: smokeGeo(),
            cyl: new pc.CylinderGeometry({ radius: 0.5, height: 1, heightSegments: 1, capSegments: 12 }),
            cap: new pc.CapsuleGeometry({ radius: 0.5, height: 2, heightSegments: 1, sides: 10 }), ball: new pc.SphereGeometry({ radius: 0.5, latitudeBands: 10, longitudeBands: 14 }),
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
            brick: mkTex(dev, 64, 64, PAINT.brick, 20), foliage: mkTex(dev, 128, 128, PAINT.foliage, 21), belt: mkTex(dev, 128, 64, PAINT.belt, 22), puff: mkTex(dev, 64, 64, PAINT.puff, 33, true),
            sign: mkTex(dev, 512, 128, PAINT.sign, 23, true), birch: mkTex(dev, 64, 128, PAINT.birch, 24), hazard: mkTex(dev, 64, 64, PAINT.hazard, 25),
            signNew: mkTex(dev, 512, 128, PAINT.signMaker('GENİŞLEME SAHASI', '#5a3a12', '#ffd36b'), 26, true),
            signKiln: mkTex(dev, 512, 128, PAINT.signMaker('KURUTMA TESİSİ · ARSA', '#5a3a12', '#ffd36b'), 25, true),
            signPlaner: mkTex(dev, 512, 128, PAINT.signMaker('PLANYA TESİSİ · ARSA', '#5a3a12', '#ffd36b'), 25, true),
            signDoor: mkTex(dev, 512, 128, PAINT.signMaker('KAPI-PANEL FABRİKASI · ARSA', '#5a3a12', '#ffd36b'), 25, true),
            signFurn: mkTex(dev, 512, 128, PAINT.signMaker('MOBİLYA FABRİKASI · ARSA', '#5a3a12', '#ffd36b'), 25, true),
            signDoorB: mkTex(dev, 512, 128, PAINT.signMaker('KAPI VE PANEL FABRİKASI', '#1f3a2a', '#e3f3e6'), 27, true),
            signFurnB: mkTex(dev, 512, 128, PAINT.signMaker('MOBİLYA FABRİKASI', '#3a2050', '#efe3f8'), 27, true),
            signPack: mkTex(dev, 512, 128, PAINT.signMaker('PAKETLEME TESİSİ · ARSA', '#5a3a12', '#ffd36b'), 25, true),
            signLogi: mkTex(dev, 512, 128, PAINT.signMaker('LOJİSTİK MERKEZİ · ARSA', '#5a3a12', '#ffd36b'), 25, true),
            signExp: mkTex(dev, 512, 128, PAINT.signMaker('İHRACAT TERMİNALİ · ARSA', '#5a3a12', '#ffd36b'), 25, true),
            signPackB: mkTex(dev, 512, 128, PAINT.signMaker('PAKETLEME TESİSİ', '#16324a', '#e8f1f8'), 27, true),
            signLogiB: mkTex(dev, 512, 128, PAINT.signMaker('LOJİSTİK MERKEZİ', '#5a3a12', '#ffe9b8'), 27, true),
            signExpB: mkTex(dev, 512, 128, PAINT.signMaker('İHRACAT TERMİNALİ', '#0f3a52', '#dff3fb'), 27, true),
            signPly: mkTex(dev, 512, 128, PAINT.signMaker('KONTRPLAK TESİSİ · ARSA', '#5a3a12', '#ffd36b'), 25, true),
            signMdf: mkTex(dev, 512, 128, PAINT.signMaker('MDF TESİSİ · ARSA', '#5a3a12', '#ffd36b'), 25, true),
            signPlyB: mkTex(dev, 512, 128, PAINT.signMaker('KONTRPLAK TESİSİ', '#5a2416', '#f8e6dc'), 27, true),
            signMdfB: mkTex(dev, 512, 128, PAINT.signMaker('MDF VE YONGA TESİSİ', '#3c2a18', '#f3e3c8'), 27, true),
            signPlane: mkTex(dev, 512, 128, PAINT.signMaker('PLANYA TESİSİ', '#16324a', '#e8f1f8'), 27, true),
            signDepo: mkTex(dev, 512, 128, PAINT.signMaker('KERESTE DEPO', '#16324a', '#e8f1f8'), 27, true),
            signForest: mkTex(dev, 512, 128, PAINT.signMaker('YENİ ORMAN SAHASI', '#2d4a1c', '#d7f2b0'), 28, true),
            signCut: mkTex(dev, 512, 128, PAINT.signMaker('KESİM ALANI', '#6a2a14', '#ffe3b0'), 29, true),
            signSale: mkTex(dev, 512, 128, PAINT.signMaker('SATILIK ARSA', '#5a3a12', '#ffd36b'), 41, true)
        };
        function mat(tex, hex, o) {
            o = o || {};
            var m = new pc.StandardMaterial();
            m.diffuse = new pc.Color().fromString(hex || '#ffffff');
            if (o.k) m.diffuse = new pc.Color(o.k, o.k, o.k);
            if (tex) m.diffuseMap = tex;
            m.useMetalness = true; m.metalness = o.metal || 0; m.gloss = o.gloss === undefined ? 0.15 : o.gloss;
            if (o.emissive) { m.emissive = new pc.Color().fromString(o.emissive); m.emissiveIntensity = 0; }
            m.cull = pc.CULLFACE_BACK; m.diffuseVertexColor = true;
            m.update();
            return m;
        }
        var M = {
            grass: mat(T.grass, '#ffffff', { gloss: 0.02 }), dirt: mat(T.dirt, '#ffffff', { gloss: 0.03 }), concrete: mat(T.concrete, '#ffffff', { gloss: 0.08 }),
            asphalt: mat(T.asphalt, '#ffffff', { gloss: 0.12 }), bark: mat(T.bark, '#ffffff', { gloss: 0.06, k: 1.5 }), timber: mat(T.timber, '#ffffff', { gloss: 0.12 }),
            pallet: mat(T.timber, '#9c7a52', { gloss: 0.08 }), metal: mat(T.metal, '#ffffff', { metal: 0.55, gloss: 0.62 }),
            metalDark: mat(T.metal, '#98a1aa', { metal: 0.3, gloss: 0.5 }), blade: mat(T.metal, '#f2f6fa', { metal: 0.8, gloss: 0.82 }),
            wall: mat(T.corr, '#b0603f', { metal: 0.05, gloss: 0.3 }), wallGrey: mat(T.corr, '#8d9aa3', { metal: 0.05, gloss: 0.3 }),
            roof: mat(T.shingle, '#ffffff', { gloss: 0.1 }), roofMetal: mat(T.corr, '#7f8c98', { metal: 0.35, gloss: 0.55 }), roofBlue: mat(T.corr, '#3f7fc4', { metal: 0.2, gloss: 0.55 }), brick: mat(T.brick, '#ffffff', { gloss: 0.05 }),
            leafA: mat(T.foliage, '#ffffff', { gloss: 0.04 }), leafB: mat(T.foliage, '#c9e8a8', { gloss: 0.04 }), leafC: mat(T.foliage, '#a9d082', { gloss: 0.04 }),
            leafD: mat(T.foliage, '#7fae6b', { gloss: 0.04 }),
            beltA: mat(T.belt, '#ffffff', { gloss: 0.1 }), beltB: mat(T.belt, '#ffffff', { gloss: 0.1 }),
            win: mat(null, '#2c3e4a', { gloss: 0.7, emissive: '#ffc766' }), lamp: mat(null, '#fff4c4', { emissive: '#ffd37a' }),
            sign: mat(T.sign, '#ffffff', { gloss: 0.3 }),
            yellow: mat(null, '#f5b80a', { gloss: 0.72 }), red: mat(null, '#cf3626', { gloss: 0.72 }), white: mat(null, '#eeeef0', { gloss: 0.72 }),
            tire: mat(null, '#2a2a2e', { gloss: 0.25 }), glass: mat(null, '#7fa6bd', { gloss: 0.95, metal: 0.55 }), skin: mat(null, '#e0b08a'),
            hat: mat(null, '#f6d02a', { gloss: 0.4 }), vestA: mat(null, '#f28c1c'), vestB: mat(null, '#2f7fd0'), vestC: mat(null, '#3aa655'),
            pants: mat(null, '#2d3a55'), rock: mat(T.concrete, '#8b8b86', { gloss: 0.05 }), sawdust: mat(null, '#e2c48a'), smoke: mat(null, '#f4f4f2', { gloss: 0 }),
            lane: mat(null, '#e9c64a', { gloss: 0.1 }), birch: mat(T.birch, '#ffffff', { gloss: 0.08 }),
            leafE: mat(T.foliage, '#6a9a68', { gloss: 0.04 }), leafF: mat(T.foliage, '#c9de8a', { gloss: 0.04 }), leafG: mat(null, '#e0832a', { gloss: 0.04 }), leafH: mat(null, '#b8432a', { gloss: 0.04 }), leafI: mat(null, '#e6b93a', { gloss: 0.04 }), leafJ: mat(T.foliage, '#3f6e4e', { gloss: 0.04 }),
            grassDark: mat(T.grass, '#b9d3a8', { gloss: 0.02 }), grassLight: mat(T.grass, '#ecffd8', { gloss: 0.02 }), gravel: mat(T.dirt, '#cfc8b8', { gloss: 0.04 }),
            water: mat(null, '#3f86ad', { gloss: 0.9, metal: 0.1 }), hazard: mat(T.hazard, '#ffffff', { gloss: 0.3 }), cone: mat(null, '#ff6a1a', { gloss: 0.3 }),
            steel: mat(T.metal, '#c3ccd4', { metal: 0.35, gloss: 0.6 }), signNew: mat(T.signNew, '#ffffff', { gloss: 0.3 }), signKiln: mat(T.signKiln, '#ffffff', { gloss: 0.3 }), signPlaner: mat(T.signPlaner, '#ffffff', { gloss: 0.3 }), signPlane: mat(T.signPlane, '#ffffff', { gloss: 0.3 }), signDoor: mat(T.signDoor, '#ffffff', { gloss: 0.3 }), signFurn: mat(T.signFurn, '#ffffff', { gloss: 0.3 }), signDoorB: mat(T.signDoorB, '#ffffff', { gloss: 0.3 }), signFurnB: mat(T.signFurnB, '#ffffff', { gloss: 0.3 }), signPack: mat(T.signPack, '#ffffff', { gloss: 0.3 }), signLogi: mat(T.signLogi, '#ffffff', { gloss: 0.3 }), signExp: mat(T.signExp, '#ffffff', { gloss: 0.3 }), signPackB: mat(T.signPackB, '#ffffff', { gloss: 0.3 }), signLogiB: mat(T.signLogiB, '#ffffff', { gloss: 0.3 }), signExpB: mat(T.signExpB, '#ffffff', { gloss: 0.3 }), signPly: mat(T.signPly, '#ffffff', { gloss: 0.3 }), signMdf: mat(T.signMdf, '#ffffff', { gloss: 0.3 }), signPlyB: mat(T.signPlyB, '#ffffff', { gloss: 0.3 }), signMdfB: mat(T.signMdfB, '#ffffff', { gloss: 0.3 }), signDepo: mat(T.signDepo, '#ffffff', { gloss: 0.3 }), signForest: mat(T.signForest, '#ffffff', { gloss: 0.3 }), signCut: mat(T.signCut, '#ffffff', { gloss: 0.3 }), signSale: mat(T.signSale, '#ffffff', { gloss: 0.3 }),
            beacon: mat(null, '#ffb000', { emissive: '#ff9a00' }), spark: mat(null, '#ffd27a', { emissive: '#ffb347' }), screen: mat(null, '#12303a', { emissive: '#38e8c0' }),
            redLamp: mat(null, '#ff3b30', { emissive: '#ff2a20' }), flowerP: mat(null, '#e86aa8'), tape: mat(null, '#e8412c', { gloss: 0.2 }), barrel: mat(null, '#2b6aa8', { gloss: 0.4 }), post: mat(T.timber, '#9a7448', { gloss: 0.06 })
        };
        [['leafJ', 0.8, 1.2, 0.95]].forEach(function (c) { M[c[0]].diffuse = new pc.Color(c[1], c[2], c[3]); M[c[0]].update(); });
        ['grass', 'dirt', 'concrete', 'asphalt', 'grassDark', 'grassLight', 'gravel', 'lane', 'water', 'tape', 'smoke', 'spark', 'lamp', 'screen'].forEach(function (k) { M[k].noBevel = true; });
        ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].forEach(function (k) { M['leaf' + k].isLeaf = true; });
        M.smoke.isSmoke = true; M.smoke.opacityMap = M.smoke.diffuseMap = T.puff; M.smoke.opacityMapChannel = 'a'; M.smoke.blendType = pc.BLEND_NORMAL; M.smoke.depthWrite = false; M.smoke.useMetalness = true; M.smoke.update();
        M.spark.emissiveIntensity = 2.2; M.screen.emissiveIntensity = 1.2; M.redLamp.emissiveIntensity = 1.5; M.beacon.emissiveIntensity = 0; M.spark.update(); M.screen.update(); M.redLamp.update(); M.beacon.update();
        return { T: T, M: M };
    }

    // Parçaları malzeme başına tek mesh'e birleştirir (draw call azaltma)
    var BID = 0;
    function Builder(dev, GEO) { this.dev = dev; this.GEO = GEO; this.buckets = []; this.cur = {}; }
    Builder.prototype.add = function (kind, mat, p, s, rot, uv) {
        var mn = Math.min(Math.abs(s[0]), Math.abs(s[1]), Math.abs(s[2]));
        if (mat.isSmoke) kind = 'bb'; else if (mat.isLeaf && kind === 'sph') kind = 'leaf';
        var g = kind.positions ? kind : kind === 'box' ? boxGeo(s[0], s[1], s[2], mat.noBevel || mn < 0.07 ? 0 : Math.min(0.055, mn * 0.16)) : this.GEO[kind], key = mat._bid || (mat._bid = ++BID), bk = this.cur[key];
        if (!bk || bk.pos.length / 3 > 60000) { bk = { mat: mat, pos: [], nor: [], uv: [], idx: [], col: [] }; this.cur[key] = bk; this.buckets.push(bk); }
        rot = rot || [0, 0, 0]; uv = uv || [1, 1];
        var m = new pc.Mat4().setTRS(new pc.Vec3(p[0], p[1], p[2]), new pc.Quat().setFromEulerAngles(rot[0], rot[1], rot[2]), new pc.Vec3(s[0], s[1], s[2]));
        if (this.xf) m = new pc.Mat4().mul2(this.xf, m);
        var nm = new pc.Mat4().copy(m).invert().transpose(), v = new pc.Vec3(), base = bk.pos.length / 3, i;
        for (i = 0; i < g.positions.length; i += 3) { v.set(g.positions[i], g.positions[i + 1], g.positions[i + 2]); m.transformPoint(v, v); bk.pos.push(v.x, v.y, v.z); }
        for (i = 0; i < g.normals.length; i += 3) { v.set(g.normals[i], g.normals[i + 1], g.normals[i + 2]); nm.transformVector(v, v).normalize(); bk.nor.push(v.x, v.y, v.z); }
        // köşe rengi: zemine oturan parçaların dibi koyulaşır (ucuz ortam gölgesi), yaprakların altı koyu üstü aydınlık olur
        var foot = p[1] - Math.abs(s[1]) / 2, ao = !mat.noBevel && kind !== 'bb' && foot > -0.06 && foot < 0.35 && s[1] > 0.45 && !rot[0] && !rot[2];
        for (i = 0; i < g.positions.length; i += 3) {
            var cv = 255, gy = g.positions[i + 1] + 0.5, ny = g.normals[i + 1];
            if (mat.isLeaf) cv = Math.round(255 * clamp(kind === 'cone' ? 1.0 - 0.42 * clamp(gy * 1.25, 0, 1) * 0 - 0.36 * (1 - clamp(gy * 1.6, 0, 1)) * (ny < -0.5 ? 1.4 : 0.55) : 0.5 + 0.3 * gy + 0.22 * ny, 0.3, 1));
            else if (ao && ny < 0.5) cv = Math.round(255 * (0.62 + 0.38 * clamp(gy * Math.abs(s[1]) / 0.9, 0, 1)));
            if (this.tint) bk.col.push(cv * this.tint[0], cv * this.tint[1], cv * this.tint[2], 255); else bk.col.push(cv, cv, cv, 255);
        }
        for (i = 0; i < g.uvs.length; i += 2) bk.uv.push(g.uvs[i] * uv[0], g.uvs[i + 1] * uv[1]);
        for (i = 0; i < g.indices.length; i++) bk.idx.push(base + g.indices[i]);
        return this;
    };
    Builder.prototype.build = function (name, shadows) {
        var mis = [];
        this.buckets.forEach(function (bk) {
            var mesh = new pc.Mesh(this.dev);
            mesh.setPositions(bk.pos); mesh.setNormals(bk.nor); mesh.setColors32(bk.col); mesh.setUvs(0, bk.uv); mesh.setIndices(bk.idx); mesh.update();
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
        this.truck = { state: 'idle', t: 0, x: -62, load: 0, s: 0, v: 0 };
        this.pops = []; this.puffs = []; this.motes = []; this.pop = 0; this.fpsAcc = 0; this.fpsN = 0; this.qLevel = 0; this.orderTruck = false;
        this.lastOrders = d.ordersDone; this.lastReward = d.orderReward; this.lastQuest = d.questIndex; this.lastEarned = d.totalEarned; this.puffT = 0; this.fpuffT = 0; this.sparkT2 = 0; this.fprev = [15.6, 2.4, 0];
        this.buildScene(); this.buildWorld(); this.buildDetails(); this.buildActors(); this.initCamera(); this.bindInput(); this.buildHud(); this.trimShadows(); this.buildFarForest();
        if (this.sim.D.region2) this.unlockRegion('forest2');
        var self = this;
        app.on('update', function (dt) { self.update(Math.min(dt, 0.1), dt); });
        window.addEventListener('beforeunload', function () { save(self.sim.D); });
        document.addEventListener('visibilitychange', function () { if (document.hidden) { save(self.sim.D); return; } var r = self.sim.catchUp(Math.floor(Date.now() / 1000)); save(self.sim.D); if (r.seconds >= 30 && self.toast) { self.toast('Uzaktayken +$' + fmt(r.money) + ' kazandın (' + Math.round(r.seconds / 60) + ' dk)', true); self.refreshHud(); } });
    }
    var G = Game.prototype;

    G.B = function () { return new Builder(this.dev, this.GEO); };
    G.put = function (e, x, y, z, parent) { e.setLocalPosition(x, y, z); (parent || this.app.root).addChild(e); return e; };

    // ---- Sahne, kamera, ışıklar ----
    // Performans: küçük, hareketsiz parçaların gölge çizimi atlanır (gölge geçişi ~%25 azalır); işçiler ve araçlar korunur
    G.trimShadows = function () {
        var keep = []; (this.workers || []).forEach(function (w) { keep.push(w.root || w); }); (this.veh || []).forEach(function (v) { keep.push(v); });
        function kept(e) { while (e) { if (keep.indexOf(e) >= 0) return true; e = e.parent; } return false; }
        var n = 0;
        this.app.root.find(function (e) {
            if (!e.render || !e.render.castShadows || kept(e)) return false;
            e.render.meshInstances.forEach(function (m) { var h = m.aabb.halfExtents; if (Math.max(h.x, h.y, h.z) < 0.7) { m.castShadow = false; n++; } });
            return false;
        });
        this.shadowTrim = n;
    };
    // Uzak orman: Higgsfield ile üretilmiş çam resmi; tek draw call'da birleştirilmiş kameraya dönük kartlar (oyun alanının dışındaki ağaçlar)
    G.buildFarForest = function () {
        var self = this, list = this.bbList; if (!list || !list.length) return;
        var img = new Image(), dev = this.dev;
        img.onload = function () {
            try {
                var tx = mkTex(dev, img.width, img.height, function (cx) { cx.drawImage(img, 0, 0); }, 5, true);   // WebGPU: doğrudan <img> kaynağı desteklenmez, tuvalden yüklenir
                var m = new pc.StandardMaterial(); m.diffuse = new pc.Color(1.1, 1.2, 1.0); m.diffuseMap = tx; m.opacityMap = tx; m.opacityMapChannel = 'a'; m.alphaTest = 0.5; m.cull = pc.CULLFACE_NONE; m.gloss = 0.0; m.metalness = 0; m.useMetalness = true; m.update();
                var pos = [], nor = [], uv = [], idx = [], n = 0, rx = Math.SQRT1_2, ar = img.width / img.height;
                list.forEach(function (t) {
                    var h = 7.2 * t[2], w2 = h * ar * 0.5 * 1.15, fl = t[3] ? 1 : 0, x = t[0], z = t[1];
                    pos.push(x - rx * w2, 0, z + rx * w2, x + rx * w2, 0, z - rx * w2, x + rx * w2, h, z - rx * w2, x - rx * w2, h, z + rx * w2);
                    uv.push(fl, 1, 1 - fl, 1, 1 - fl, 0, fl, 0); for (var q = 0; q < 4; q++) nor.push(0.6, 0.5, 0.6); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
                });
                var mesh = new pc.Mesh(dev); mesh.setPositions(pos); mesh.setNormals(nor); mesh.setUvs(0, uv); mesh.setIndices(idx); mesh.update();
                var mi = new pc.MeshInstance(mesh, m, new pc.GraphNode()); mi.castShadow = false; mi.receiveShadow = false;
                var e = new pc.Entity('farForest'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); self.app.root.addChild(e); self.bbMat = m;
            } catch (er) { }
        };
        img.src = 'data:image/png;base64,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';
    };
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
        if (this.dev.deviceType !== 'webgpu') this.buildSky();
        this.lamps = [[0.2, 3.3, 2.8], [8.7, 3.4, 3.1]].map(function (p) {
            var l = new pc.Entity('lamp'); l.addComponent('light', { type: 'omni', range: 14, intensity: 0, castShadows: false, color: new pc.Color(1, 0.82, 0.5) });
            l.setPosition(p[0], p[1], p[2]); app.root.addChild(l); return l;
        });
    };

    // Gökyüzü ortam ışığı: tek seferlik üretilen küçük atlas; metal, cam ve boyada yansıma, gölgede doğal dolgu verir. Olmazsa düz ortam ışığı kalır.
    G.buildSky = function () {
        try {
            var dev = this.dev, N = 32, F = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]];
            var src = F.map(function (f) {
                var c = document.createElement('canvas'); c.width = c.height = N; var x = c.getContext('2d'), im = x.createImageData(N, N), i, j, k;
                for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
                    var a = (i + 0.5) / N * 2 - 1, b = (j + 0.5) / N * 2 - 1, d = [0, 1, 2].map(function (q) { return f[2][q] + a * f[0][q] + b * f[1][q]; }), y = d[1] / Math.hypot(d[0], d[1], d[2]), A, B, t;
                    if (y > 0) { A = [250, 246, 232]; B = [120, 172, 232]; t = Math.pow(y, 0.55); } else { A = [178, 172, 140]; B = [104, 112, 78]; t = Math.pow(-y, 0.4); }
                    k = (j * N + i) * 4; for (var q = 0; q < 3; q++) im.data[k + q] = A[q] + (B[q] - A[q]) * t; im.data[k + 3] = 255;
                }
                x.putImageData(im, 0, 0); return c;
            });
            var cube = new pc.Texture(dev, { name: 'sky', cubemap: true, width: N, height: N, format: pc.PIXELFORMAT_RGBA8, mipmaps: false, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR });
            cube.setSource(src);
            var lit = pc.EnvLighting.generateLightingSource(cube, { size: 64 }), atlas = pc.EnvLighting.generateAtlas(lit, { size: 256, numReflectionSamples: 256, numAmbientSamples: 512 });
            lit.destroy(); cube.destroy();
            this.cam.camera.layers = this.cam.camera.layers.filter(function (l) { return l !== pc.LAYERID_SKYBOX; });
            this.app.scene.envAtlas = atlas; this.sky = atlas;
        } catch (e) { this.sky = null; try { this.app.scene.envAtlas = null; } catch (e2) { /* yok */ } }
    };

    // ---- Ağaç modelleri ----
    // 0: çam (dallı, katmanlı) 1: meşe 2: huş 3: ladin 4: fidan
    G.addTree = function (b, x, z, s, kind, ry) {
        if (x > 9 && x < 25 && z < -4.5 && z > -17) return;                                   // forklift park alanı ve önü açık kalır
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
        } else if (kind === 5) {                                                      // sonbahar akçaağaç: turuncu-kırmızı-sarı yuvarlak taç
            b.add('tcone', M.bark, [x, 1.2 * s, z], [0.5 * s, 2.4 * s, 0.5 * s], [0, h, 0], [1, 2]);
            for (a = 0; a < 3; a++) { var an2 = h * 0.017 + a * 2.1; b.add('box', M.bark, [x + Math.cos(an2) * 0.5 * s, 2.2 * s, z + Math.sin(an2) * 0.5 * s], [1.1 * s, 0.12 * s, 0.12 * s], [0, -an2 * 57.3, 40]); }
            b.add('sph', M.leafG, [x, 3.3 * s, z], [2.6 * s, 2.1 * s, 2.6 * s], [0, h, 0], [3, 2]);
            b.add('sph', M.leafH, [x - 0.9 * s, 2.7 * s, z + 0.4 * s], [1.7 * s, 1.5 * s, 1.7 * s], [0, h, 0], [2, 2]);
            b.add('sph', M.leafI, [x + 0.8 * s, 3.7 * s, z - 0.3 * s], [1.7 * s, 1.4 * s, 1.7 * s], [0, h, 0], [2, 2]);
        } else if (kind === 6) {                                                      // ince uzun servi/kavak: dar koyu taç
            b.add('tcone', M.bark, [x, 0.6 * s, z], [0.3 * s, 1.2 * s, 0.3 * s], [0, h, 0], [1, 1]);
            for (k = 0; k < 6; k++) b.add('cone', M.leafJ, [x, (1.2 + k * 0.85) * s, z], [(1.25 - k * 0.12) * s, 1.4 * s, (1.25 - k * 0.12) * s], [0, h + k * 43, 0], [3, 2]);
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
        // Higgsfield ile üretilen, dikişsiz boyalı orman zemini dokusu (512px JPEG, gömülü); yüklenene kadar eski çim görünür
        // Higgsfield dokuları (256px, gömülü): toprak, asfalt, beton, duvar sacı, çatı; yüklenince ilgili malzemelerin dokusu değişir
        if (!this.hfDone) {
            this.hfDone = true;
            var hdev = this.dev, HF = { dirt: ['/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAEAAQADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDJW2dumQfUVII7q3O+Fo2yOjCplnA4Pyn9KQ3AYqOoryrnqWI1SWUtLK25sdhgAegoU7j0xVuPoR/nmqtyCmSuPwpDFZgU+UnOcECpoWGWJrNVyDwMVZQ+YDzyPQ0WGWZPm3YOfQVHJDkZPWnxER/fwM9CTT5GyDtw2O2etIRWAxxSwsVlKnow/Wn4LFmKBQSSFznA+tVZny+3lSOhHrVCLLy4yO/rUMbYLZPyg1DEJJkLOACCRkHg+4pwgLqRISo/2f60WAsKwdckEjqBVWYbGJxxVyMMgJLbgByMYNRXIWQ4UigCqrAjBAPfPf6U9huPHWhbdhKUbjHUg5qyuFIAFAEKW7v0yD6ipfLurdi8LxtnswqUTgcH5T+lH2gEqOtFwsQiOWQtLK+58dhgAegoU7iT0FXIx8vNVboFMlMY9jSGBkyuFPOcHFTxMAWJrMVyrcdKsod6nnp6GiwFmTksQxJPamSQ/Lk9afCyxjL4XPQk0+ViQduGx2zjNICqBxgdaWFmWQqehGfxqTBbcxQKCSQoOcD61Umc+ZjlSOhHrVCLDTYyOh9aiibaz5bKg1BH5kyF2Azkjg9fcVIkJkUiUlB0GO9AFgEOMnJHUVUlGxs44q4itGCSwZQOeMGorgBzhSKAKwYEYIHHOe59qcwLfdoWBllKNxjrjmrCgKcAUAQStlsg1LbxFuc9PWnQQl42k4IXtnmnqSOnSiwXJ8fOrZ5WoLoYOTkgnnNOeQquV5NVHZ3ADnnmkkMSXG0EYHIGKlix5bOrKMEL171FGuxi3JbGNx602UKW37Rv9cVVibl2J8qdx+XpzSOqqMxZBHYVQV+RnirTSYQYH40rDuTiZcY79waglkikmCDr/ER2FLGRNOsQIIxubHYDt+ZFWxGI1IVQFPJA6UhkSgIAqgBQMAVKuGHPWiOIs2Iwcnt6UxphG7IR8ynDD0pkjmjIzjpVebLMR2qxLcBOY2HrjqKprIcZc5x3xihASqNi8YFMRyB8+CRSeagwZCQncqM1CjeY7N8wXJxn07UDHysCwIOD2qS3jL8nP40sULMjSDBC+/NPU46HiiwXJWHzqw6rUNyD74z3pzyFVJHPuKrSF3A3HmkkMbIBtB4HOMU+E/u2dWUAEL171GnyuWyS3TJom2k7to3+uKqxNy5Gw2kMflHHNIyqozGSD1wDVBGOeTirLSYQbRSsMs+ap4B/A1XlkieUR9/4iOwpUYTTpEDnILNjsB/9cirYjESkKAFPJwOKQ7ESKI1CrgKBgCpUAYZNJHFuYBAcnt6UwzBHaM9VOCPSmSPeM8hehqtMSxx2qaWfYQY2H0xkGqokO3LHOOpxQgJQNq/LxTI3IHz4LD0pBKgIMhKp3KjNRKd7uw3bSTjPXHagaJhbscEHBqxHEdpV+uOvrUqbumBim7283aAcDvUjIkhn3qHZXVVwAF+bHvSPGpywxk9TVtphGpwTluPrVWRhISQBt7mmgIGGAc/ePHtUTqRxV4R7ELBXZepHcUoiV+4A6jFVckzQnPzdO1TAqBufA9zSzgByB0zSKqnnkn3oAu2sTCPzwoVZAB74zwfoc1cWEsD6iqMchxtOMYx07VKr7RjcfYZqWUhl0owRk8ehwfzqgkipkCMY68k5z9avshJOSMVRmj2scc8Z4poVhQC7/KOT2qNXGDigDKkkGlRRgZ2gD+6P50AOABHtTgmBU0QUKMjj2qfyxtyh5ouBVWBsg96njiO0qxycdakTcewxTS7ebtA49aQxscc5IVyrqq4G1fmx70x41BLAAZ4Jq00ojUkZ3HjjvVaRw+SR8vc0ICuw4Oep49qYy44FXREFQkKzL1I7ijylcfeAHbFUSZwT+9UylV+Z8Y9TSzKA5AFIFUnjr70DLlrGdvn7VCSKAPXGev0OauLCXBJIyKpRytjaQMYx07VKkm0Y3H6ZqWhoiuwCCOePQ4P51SSQKMBAR+Ofzq86sWOSMVSlTaxxzx2poVhQu9vlHJ7VGrjB5oAyppygMoyFGBj5R19zQMXYCvHSnKmFqaIKFwRke1TeWCMr1pXEUiZVfk8fWrsB3ABj2qmrIcjDH2Y5Ap4tYX5AZT6qxFDGSJbu8vmxyOm04DKfzq0qqgVV6KMc1VjnNunlnmMdMdqkF5CoLbwcdh1o1ETE/Nz61VvCIfmQkDI3DtzTJb5S25FyfQ1VaV5Nxc9eaaBkrsD+NEf86gkVwNyDj0xU6cIO/HX1pgiwBkdSPx61KUPUMTUKEFSGHFTiQtgfw1IxkhYKBnk96jEeM8kk8k1aK5FAXg8UAQ4yOajkCKV4Gcc06QSFlUooCnJfPLe1NcgnnrQIesW7hOARx7VOsJji3E4A/WoY5DGcqfanyygoQ2GB7GgCm3mq+c8Vcg+Yc8nFVlZORhif9o5ApUtIXOcMp9VYihjuOSB2m8yKR1CnAZT371bCqoCjoOKqpP8AZUMZGYx0x2FSfa4ApYSA+w60aiJj1xVO9xCSyEgZG4due9Ne+BO5FyfQ1VklaQsXPXmmgY9mz3pUwahKOBuQHHpipl4Ud/emBYXkDkj8alCHO4NmokwVIYcVMJCeh49KkYkpYIFBGSetRCPGTkkk5J9askcZNLt4OKAIAODmo5AoK8DPc09xJwrIoCnJfPLewphwSOOaBEiR7vlj4yOKn8lo4txbGPWoUYo2VPHrT5pVKEEBgeoNAGQpYHip0lcjGcCnSR7ehG4HB96iOeCOxpgSdevNDJuPQUodWAxkH3p8kbKgZwQp6MKAKxGG2hSTjOMVMkWRyKfEkYPTBPUg9asqVC89KBEOSvKgA+tV1GGx75zn+lXJXQKSSAaou+XOOlAy2rs8mfLjRMY+U5zUoIWoICDVhRzSGSKe9ODEVAWbzwkSbyBubnAXPT+tWQoVfnIJPWiwXK08mTjr9KhGAQWqxcBUTKcAdqqNKJANvSmIsKAwyPyqCQgHjmjDBCc8YpIEaTOW3Ed6QEIJBOKck8mdqnAp8iheF+8OD71XKndkduaYE5yeTzTXTPSnbww4yD70+WFkUGQEKehBpgViPm2hSWxnGKljiyORT440DZxj1IPWrKsMfNSERjKnKjB7GoNu3qO+c5/pVqWRVXkjNUnfcxoKLKszyHMcaIBgbSTmpDhTTIWx0qZFBOT1pACZNSqxFV3dxOEhj3kDcxzgLnpn9asgKFw5BYjmiwXK87gnHJxUXTk1Pc7UQbOAO1U2mDAAdKLCuTggg54qvOwPTmlJO0+1JBG0pOW3H1oASRCCH29Dk49KaSD6A1MZVCufkIBCjLcsfYVJ5KxjAHHtTAqGPYRk8mp0lJhMbMSvsOtN3TrG8O2KSFiSN3DAn3HWkjTAxnJHBNAMcUBI2/KPapDy20HnbnGe1MHWldQ33gDj2oYIhlXKZBJz2qDafQ1cYCk+VR8woGR27YP+NX4yD1BBqigTJzIoPbnFXYgQOTmkBJtUYIG05+8Kjd9wLMehwR709g5PCbh7HmssyB3L4AZu39KaESSu0rYGdg4zSxW7O5Cgj3qxDGn2beWG70B6fhVmGbEWAPxobAjt7fcCrjP1pzbY2O0BRjt60xZWVjg9e1OznJNIZTnjO4PjkHJx6VGSuccA1aeZQH4Q4IUbm5J9AKBCqDgAfSgCoybDyeasecXh8tjle+O9RZuArw7YpIGORuGGBPuOtPUALtzkjg0xNgVUkYGF9qeRlio64zjPYUxRTmAbGQCaGJEUoyvBJ+tV9rDr1FXSBTDhQdwpFDLdyCf61dXn2qlGFz/rFB9c4q5ECB8xzQBMVX6H+8KgkfOST0OD7VMQ5ztXcPTPNZRl8xizABm5x6U0SOkdpXwM7c9adDbtI5ABHqTViGFDbeYWBPoD0qzFJtiA/WhsdiOC24w4B4709gsbHYAvHQcUwStzz1pCc9aQxiJEjbti7z1YDmiWUbSMiqjS4zzmoGYuTjiiwFjzisgBBIyOR+tPLEnI5FVVbHerMLnBwPlqkSxxcBSTx25GKiaRjhVPAOWb+gq0U3L97Ge9RSw4QhOvJyaGCGbiTnvS7DJwcmnYMjL+7WJFGPlOS31q0yLBFncu786kogCupCouAKlaNz8yMN44w4yp/wAKn3fKCAMEdTTwo2YJBPqKQFSVpBFgP8xGCRVUKWUqfwFXXC5IJGahdkUE5/KqQiCMFG5Yhe9XMgDiqbfOQT07CnxsVU9do7nsKGgRM29x5awqpJBaYtk49AO1OkyvA5pHlCrwc5qBpC1IZZjjiRtwRdx6t3onlG04IFU2lxnnNV2JY9aLAWDOVfBBPI5FO3Hr1FV1ODU0bMScfdpoTHGTjPI7cjFRs7EhVPAILN/QVb2ZTg4PrULwlEO3J68mmxIaWJ570Khcckmn4LlMRrEqjsclvrVl40hj3Fxu/OpKIFWQEBFwoqZ4mK5RxvxjDjKn/Cp942AgDkcGlRcp8xBPqBikBUkaQR4DfMRgkVWK5XafwFXpAgYruGe9QOUUEk4qkIhjyh6lR/FzxV3IxgdKoP8AOc/w9hUiMyp3Cj+VDQImfzHHlpCiknJmLZP4Clfjgc0jzBR1BqB5C1IZCwUr8vHtTIoWfOKfGoJwSRU8ZLNtiBY+gFNiGC2wvJGab9zip3Z0OxlKv6NxUUgLH19aQxscuSAx4B61cRwwGetUhCQCSrk9gB1PvV6GIKMnNDYkhWUAcU3JyADlelPcce1Qs+DikMl471JG5yPQVV3EkknNSKflzTAnlkwp9D1rJlVxIzHGwnI9q0AM/fOT/KmsUdWGKa0EymWJqWN9sZDY3etI0LRjP3h+oqPORlTz2NMQhfMzIOo6n0qQAcgkke3FRABVA6t1J9TS87RSGK+NuFGFpkUTSfd6U+MZOCcCpk3M22FS3sKAG/Zfl68037gx3qZ2dPlIKv6NxUTqWOeppDEimwcHpn8qtpIHAzVPyjzlXz2AHf3q5FEqgkkmhsFEcVwKaC24DjbinPwvtULSYNICXjvx7VLGx4APA5PvVTeWJJ6fSpYzwTTAklm2Ag9D1rNlD+aXJHlk5A9Kusu85Jzj9KYSpBGKaEyuWJqVHIXBxmhojGMjLDr7iosnG5Dg9uKdxIY0mbhkHbGT6VIcDgkkVEuFGDyepPrSk8CkMcIHk+7kY71MI7u2Je3kRieoZetPiuBja3yn9KeZwWUYzSuFiACabMszb5MckDAA9BSodx9KuRrkHIxmqlypjyUxj60DJN/GFOecGpkYEtz/APWrLWTB44FWYvmBOeR6GlYZbk5Dc59BUMsLFM96liIT/WbVz0JPWnTMdp24JHbPWgRUXd0p0OVlKHo3P41KgYli6gZJwoOcDPrVS5yGxypHRh2piLEkuMgcGokbBJJ4qKBZJod7AZyR16+4p4g8xSshZB0GKAJc+YucE9xVaTKN0q2iNACS29QOeMGmXG2Q/Ljn3xTAqhwRjAPfPc+1OJ39uaEgYTFDxjqQc1YKhOFHNAEIheQYXIx3qRY7u1O63kjZj1DKalScABW+VqcZxlQOfelcLEG2aYmWZt8mOSBgD2FLF8x5OKtxr8p+tVbpTHkpjHtQMezAL8pyehqWNgd3P/1qzEkYEdhVuL5gTnkehpWGTyAEE5z6CoZYGK5xzU8RC8ybVz0JNLM7YOwAsOgz1oEVEBFPhO2UoTw3P41Igc5LqBuJIUHOB2Gaq3O4N3THRhTAsSSlcgdfWo1bGSTxUFv5k0Jd1wckdev0qRYPMVllLIDwMUCJR867sHnkVVlJVjxVtEeEElt6jqMYNR3BVvu45/CmBVVwRggEdc9z7VIx3DpSJAwlKsMY64Oas7QvyqKAK0jZPynmrNpEzqSc4pIIsxtIMYXrzzUyMQODgUASH5SD3FV7nB6gnnvT3kwD/MVUcsxw2c9qSGxj7TgnA7VJE67GKsvB29e9MVNrk8lv7x/lSOiA79o3+uKdhXL0TgKd5G3pUbY6x5X2zVMOScZxVgy7U4/OlYCwJl7nn0qGd45JBHzyeT6CkXE8yRIQQVLMV5wB/wDXIq6ECIQowvXHagZCmI0CjhQMAVMuGGSOaZFGWbbGuSf4fSkEoEjxngodpHvQIfLGSjYziqsnzHFTzStFyj8f3SMg1XViV3HnHU4oQiRVCRkLwfpTY3bZ+8wSO9IJUBBkLBO5UZNRZErM3zYz8oPXHagY2Vvm+U81ZtYjIMnNJBFlGcYIXtnmpkbb908UwJPukHuKrXAGeckZ71K8nBqo5ZzhutJIZHJtxzgdvrT4W+RmVlwDt696aqbHJ5LdMmklRd2/aN/riqsK5cRgEO8/L0xUZAAzFke2aphjuwTirHm/KB096VguWVmVvr6VXnlVpVjwcE/MfQUFfOnSKNgQQWcrzgD/AOuRV4KqIQBhe4HSkMhXaiBV4UDAFSrhhkimRRktiNSSei+lNEgV3jPDIdpHvQIkljIRivIqtIN5wRxUssxj5V8D+6RkGoVc7SSc46nFAiRVEcZC8GmxO2394QSO9N81BhpCwTuVXJ/KoQfNZn+YLngHrjtTGTCAsQRU8cI2bXPOOo71IuSeBxTC5Eu1VOPWkMQJPvUSMrqi7QAvzEe5pjqOW4B6Zqw0wjUnnJ4+tVZQJQT/AA0ARt0Pr2qNl7c1ZRPLT7rMvUg9RSqiuMg8dsUxFLYB1HFS7kQbpNoA7mnSLhsClCIzZ5JA4z2oAlskZd0+AIpQoHrjJwcehzV8QAoST06VWV8jawG3GOlPjbAwzHjoCaljK12gIIOePQ4P51VWRY12iNcde+a0JATkkiqEsZVjgZ4zxTQrD0BlPTk9Bmmq4AYA0wD5e9OUDHQUxj1AYYFPEWxadBgDpVgqGGQeRSuBU8gkgjrVmKLKbXPOOo709ck4xxUZciTaqnFAAsc4dRI6uirtAC/Nj3NMlVcFhgepqw0oRScHJ4+tVJf3mWI+WgCNjwfXpTCvbrU6RhFJCsy9TnrTggYZzwemKYikUAPI4qQFFG6TaB6mnyL83HagIhbPJIHGe1AE9ijpumKgRSgAeoGTg/Q5q75G5WOelVg+4bCBjGOlSRNtG0seOgJpDK10gKkHPHocH86qRSLENqxqBnPfP51oOCSSSMVQljIc7RnjPFNCsPAMrcDk9BSI4EbgGmJyvenBQeRj8KAHIoYYHSnGLatOhIXAAq1tDKSCNw7UrjKBWVW65A71dgO7OT2qmkqYYMGPsTkU6OCJzkAg+oJFDC5MluZJN8bupU8Op/yKtKoRQo7cVWilNtHsPMY6e1L9tgAJEgPsOtFhXJiQDiql7iEl0yBkbh2570yS9BIZFyfQ1A0jy5LnrTsBKzAgHPWkRuagaN15QHHpipUIA9fegC0vI59akwck5JqKIgrgiplLHoePSkMawIABOMng00xYJweT3qyqbgaGjKqaQyvtwPeopNoKjHOOTUjeYcKUQKpyXzy3t9KaeWHGaZI9Y93C5AIqbyykfJwKiQlDlWwKWWUBCMBgeuaBlUrKr5zxVuH5uWPaqyTJhgyk+gY5AoSGKTkKQT3BIoAlS3Z5fMjkdCp4dT19farW0KoUduKqpKbaPYcmNensKd9tgClhID7d6dmIlyA2KqXQWEl0OBn5l7c96Y98Cdyrk+hqBpHkJZj17UJATOwxwc5pqtg1A0cijcgyPTFSocL/AFoAsrkgHkfjUgVgSQSaZEQUwamBZiMdKQxr5xjpzwaaIsE4Jz6+tWVQsDnrQ6FVOKQyvt4561FJjIGBnHJqQ78BWRAFOS+eT7D2pucvwAaZI5Y9xwuRkVN5RWI5OOKjUlTlWx+FLLMoQqVDA+tAzNwRnvU1uzbtoPyipGTCjGPQ1E4II29uaLhYsEZ4qCWAE8Dn6VJ5o9CPrT3jbaC6ttJ4IpklMK3mbAh6ZqdY9vUdf0qRI0VgwGPXB61ICMYNFxjASCNvDdjjpUaxhT0zznJP6YqWRlUcnmoGkyaQy0hdpeY4kjxgbSSSanXbGMt0qrGxBBU/galxlge9AFosnamhjVVmk88JDHvIXLEtgL6f1qwu0KBIQWPUUrBchkkQ8DJ+lRdOaddBUQGPjH8PbFQG4DAAdKdguTGoJmHQU4k4pY4i2STu96AKhBXPpU1uz7gucKKkdMAYx6HmopMqRt6ii4iwRu61BLBlsgDP0qXzRgdj709422AuCFJ4IpiKWwh9gU5xmpkjKjkVMsaAhgMeuDjNPBGMGi4Eakryvyn1x0pioAeQDznOf6VLI6gc9agaTJNBRZQyPJgxxJHjA2k5JqdSsfL1WibkFSfoakxlgaQFosp+6R+FJuI61Td5FnVIY95AyxzgL6Z/WrQC7QJSCx6j+lKwXIJpEPAyfpUY4GTTrraigx8Afw9qgFwrED+E07BcnPc9qgmYdutPYnHHSmxxls5O6gBsy7ZBIE5HUj0pC2W7AmpTIoR2Gw87QC3LHvgU8QqoPAGfSgCoR6tVnzm8nyy2F9h1quz3EaNAvlSQMSRuGGGfcdaeq/KAeSOM0CbJRg4x0pWIL7R94jOMgcCmIO3ensA2MgEj1oYEEqDAIYnPaq/zYPHSrzAH61E2FBJFAxIGIOTV2P5vvHBqhHsJ2+aqt2ycVcjBTqc0ATFVHTg9ciqsrlmLE9Dj6VZ2sw+Vd341krIGJY43t1z1+lNCZJI7SHHUUJbsx+UYq3bxI1vv3At6A9KmjkwgGKLgMghG35uoqRsKTgADHQU1WKkgGnE+tSMp3C7JBIF5HUj0pm7Lc4GamdgFaT5CudoBbkn2FP8AKUJgADPpTAqEc4zmrPnsYfLLYX2HWoA08KPCvlSQsTjcMMCfcdaci5AzyRwTQJskGOPSlJG/b3Iz1xwOtNXg4pXAbG4AkeopgQyoCuVJOe1V/mx06VdcDB9ajJCg5FIY23Y5NXk+YfMcHtis+PZnHmqp7ZOKuR5Tqc0ATlVHTg+veqkjlmYsfunB9qsEOwwi7vxrKEgYliAHbrnqPamhMklkaQ45NNW3ZzwDj3q5BCrW5ckbvQHpU0TgIFI+pouKw2CEbcN1qRsKTtGOO1NDFSQD1px6HNIoijSKNyyIoZupxyabcTYBAwKrNISpANV2OWwrbuOT70WAlWXDDdkjPUdqnUseRytVEPJGatRSOqngbaYmOMoAJz07kYqMymTATgAgs39B/WrIXcPvbcnqKjmhKqRGfU5NMSGMc896aFLHByakK7mTbGsaqMYBJLH3NWPLEcZJIJ9hUlEaRtwEXA6VJJA5GY2XcBja4yD/AIVMGG3jHIxmpUT5AGYE+oGKQyi5kSLG75sYbHeoGXzAQ/5elXZQm4jIB71WdlUkk00IhT92/JIXvzVvPGAKpv8AOckYHYU8O23POKYiZzKVEaQopJyZi2T9AKc7ZOD0pryqq8nNV2fJ9qQy5GsaMWVFDHqR3ptxIFz05qq0pK/KeR1quTliA2eOvvRYCXzTvUMCee3apwzHOOR61TQnJGatQu4U8DFMTFMqqCSenGSCKYZi52pwAcsw/kP61Y271+9tyeoqOWDah2cnk80xIaxzz3pqjdwcmntlyuIljVRjAJJb6mrHliJMkjPpUlEaxtwEXAp8kUn3oym4DBVxkH+oqcMAvGOalSPMeGbc3qBikBQfzFhHzfPjBx3qvjeCG9OPar0wQMRkA96ryMi85qkBAMxyDJIXvzVtSCOKpP8AO2WGB2Bp4dscA49abEWJDKUEccKLk5aYtk/QDtTnfsaY0wC8mq7Pk57VIxGwF+UYFRRxs7Gnx/McE4qRA5bZEpdvQVQkAt9vQ5obKge1SgSElDlHHUHtRIpz60hkSykHDdBVqGQMvPWqxTCtuDbv4QB1PvVmCMAZbmhsVhzjvSFmDAD7uMGnuOKhJ9KlDFDEt179KtJIcgHoOapg8k5p6se59qdhXLM0oUEnBHesibesrPx5ZOR/s1oKuT+8O709qHVHBGMimtAZSLl+WxmlhcorZPJpJbdojlMuvXHcCo87lyhwfpTEBbdMyjPHUntUoQYwxJHtUKkIoAHPfNOLHAxRYY4kKMKMCo44mdiacgzwTUqby2yJSzegpAhPs5HQ0ElABUuJOUOUk7gjpQ6H6mgZGspBwelWIpQwG7rVcp8p3Bs/wgDqferMEahctzQ2Kwrim7mDDH3e9PccVETzxSGOD5bqetWElwwHYc1UHUnvTlbIznviiwi1PKACTgg9ax5VdZWfjYTke1aCruI3ncR09qcyo6kYyKaBlBnMnLYzToW8tTkjJpJbdoTlNzr6dwKj3blyhwfp0piAtumYDt1PpUoXjkkioVIjUKOvv3pzMdo9KB3P/9k=', ['dirt', 'gravel']], asphalt: ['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', ['asphalt']], concrete: ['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', ['concrete']] };
            Object.keys(HF).forEach(function (k) {
                var im = new Image(); im.onload = function () { try { var tx = mkTex(hdev, 256, 256, function (cx) { cx.drawImage(im, 0, 0, 256, 256); }, 31); HF[k][1].forEach(function (mk) { var m = M[mk]; if (m) { m.diffuseMap = tx; if (mk === 'roofMetal' && M.roofBlue) { M.roofBlue.diffuseMap = tx; (M.roofBlue.kids || []).forEach(function (q) { q.diffuseMap = tx; q.update(); }); M.roofBlue.diffuse = new pc.Color().fromString('#4f97e0'); M.roofBlue.update(); } var tc = { wall: '#ff9a70', wallGrey: '#eef4f8', roofMetal: '#d2dce6' }[mk]; if (tc) m.diffuse = new pc.Color().fromString(tc); m.update(); } }); } catch (er) { } };
                im.src = 'data:image/jpeg;base64,' + HF[k][0];
            });
        }
        if (!M.ground) {
            M.ground = M.grass.clone(); M.ground.diffuse = new pc.Color(1.12, 1.4, 0.95); M.ground.update();
            var gdev = this.dev, gm = M.ground, gimg = new Image();
            gimg.onload = function () { try { var gt = mkTex(gdev, 512, 512, function (cx) { cx.drawImage(gimg, 0, 0, 512, 512); }, 7); gm.diffuseMap = gt; gm.update(); } catch (er) { } };
            gimg.src = 'data:image/jpeg;base64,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';
        }
        // rüzgâr: yaprak malzemelerinde köşe gölgelendiricisi ile yüksekliğe bağlı hafif sallanma (ağaç tepeleri oynar, gövde sabit)
        if (!this.windMats) {
            this.windMats = [];
            try {
                var tvs = pc.ShaderChunks.get(this.dev, 'glsl').get('transformVS');
                var key = 'vec4 posW = modelMatrix * vec4(localPos, 1.0);';
                if (tvs && tvs.indexOf(key) > 0) {
                    var wcode = 'uniform float uWind;\n' + tvs.replace(key, key + '\n\tfloat wh = max(posW.y - 1.0, 0.0); float wph = posW.x * 0.31 + posW.z * 0.23; posW.x += (sin(uWind * 1.6 + wph) + 0.5 * sin(uWind * 3.1 + wph * 1.7)) * 0.022 * wh; posW.z += cos(uWind * 1.3 + wph * 1.2) * 0.016 * wh;');
                    var wm = this.windMats;
                    ['leafA', 'leafB', 'leafC', 'leafD', 'leafE', 'leafF', 'leafG', 'leafH', 'leafI', 'leafJ'].forEach(function (k) { var m = M[k]; if (!m || !m.getShaderChunks) return; m.getShaderChunks('glsl').set('transformVS', wcode); m.setParameter('uWind', 0); m.update(); wm.push(m); });
                }
            } catch (er) { this.windMats = []; }
        }
        b.add('box', M.ground, [0, -0.5, 0], [220, 1, 150], [0, 0, 0], [15, 10]);
        b.add('box', M.concrete, [5, 0.04, 0], [24, 0.08, 8.4], [0, 0, 0], [6, 2]);
        b.add('box', M.dirt, [-11, 0.03, 0], [10, 0.06, 13], [0, 0, 0], [3, 3.5]);
        b.add('box', M.asphalt, [14, 0.05, 5.6], [36, 0.1, 3.4], [0, 0, 0], [9, 1]);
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
            b.add('box', M.wall, [px, 3.13, 0], [0.12, 0.28, 3.2], [0, 0, 0], [1, 0.2]);
            b.add('box', M.wall, [px, 3.42, 0], [0.12, 0.32, 1.7], [0, 0, 0], [0.6, 0.2]); b.add('box', M.wall, [px, 3.68, 0], [0.12, 0.24, 0.8], [0, 0, 0], [0.3, 0.2]);
        });
        b.add('box', M.post, [cx, 3.05, 1.9], [5.2, 0.22, 0.22], [0, 0, 0], [4, 0.5]);
        b.add('box', M.roof, [cx, 3.55, -1.12], [5.8, 0.14, 2.45], [-22, 0, 0], [3, 1.4]);
        b.add('box', M.roof, [cx, 3.55, 1.12], [5.8, 0.14, 2.45], [22, 0, 0], [3, 1.4]);
        b.add('box', M.roofMetal, [cx, 4.07, 0], [5.8, 0.12, 0.35], [0, 0, 0], [3, 0.3]);
        b.add('box', M.brick, [5.2, 4.1, -1.3], [0.7, 2.4, 0.7], [0, 0, 0], [1, 2]);
        b.add('box', M.concrete, [5.2, 5.35, -1.3], [0.9, 0.15, 0.9]);
        b.add('box', M.sign, [cx, 3.62, 2.24], [3.6, 0.9, 0.08], [0, 0, 0], [1, 1]);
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
            b.add('box', M.wall, [px, 3.74, 0], [0.12, 0.34, 3.8], [0, 0, 0], [2, 0.2]);
            b.add('box', M.wall, [px, 4.05, 0], [0.12, 0.34, 1.9], [0, 0, 0], [1, 0.2]); b.add('box', M.wall, [px, 4.3, 0], [0.12, 0.22, 0.9], [0, 0, 0], [0.5, 0.15]);
        });
        b.add('box', M.post, [wx, 3.65, 2.4], [6.2, 0.4, 0.22], [0, 0, 0], [4, 0.6]);
        b.add('box', M.roofMetal, [wx, 4.2, -1.4], [6.8, 0.14, 3.15], [-18, 0, 0], [4, 2]);
        b.add('box', M.roofMetal, [wx, 4.2, 1.4], [6.8, 0.14, 3.15], [18, 0, 0], [4, 2]);
        b.add('box', M.metalDark, [wx, 4.72, 0], [6.8, 0.14, 0.4]);
        [0.6].forEach(function (zz) { [10.7, 12.4, 14.1].forEach(function (xx) { b.add('box', M.pallet, [xx, 0.34, zz], [1.4, 0.18, 1.0], [0, 0, 0], [1, 1]); }); });
        b.add('box', M.win, [15.47, 2.3, 0.0], [0.04, 0.8, 1.6]);
        // yardımcı nesneler
        [[-0.2, 2.8], [8.7, 3.1], [16.4, 3.1]].forEach(function (p) {
            b.add('cyl', M.metalDark, [p[0], 1.7, p[1]], [0.12, 3.4, 0.12]);
            b.add('box', M.metalDark, [p[0] + 0.25, 3.35, p[1]], [0.6, 0.07, 0.07]);
            b.add('sph', M.lamp, [p[0] + 0.5, 3.28, p[1]], [0.28, 0.2, 0.28]);
        });
        [[-1.7, 3.1], [-2.3, 3.2], [-2.9, 3.05]].forEach(function (p, k) { b.add('cyl', M.barrel, [p[0], 0.45, p[1]], [0.55, 0.9, 0.55]); });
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
        [[-5.2, -5.2, 0.6], [-4.1, -5.6, 0.4], [10, -5.6, 0.5], [18.5, -5.6, 0.8]].forEach(function (p) {
            b.add('sph', M.rock, [p[0], p[2] * 0.3, p[1]], [p[2] * 1.4, p[2] * 0.9, p[2] * 1.1], [0, p[0] * 7, 0]);
        });
        [[16.8, -2.7]].forEach(function (p) {
            b.add('sph', M.leafD, [p[0], 0.35, p[1]], [1.1, 0.75, 1.0], [0, 20, 0], [2, 1]);
            b.add('sph', M.leafC, [p[0] + 0.5, 0.3, p[1] + 0.3], [0.8, 0.6, 0.8], [0, 0, 0], [2, 1]);
        });
        // dekoratif orman çevresi
        var tries = 0, placed = 0;
        while (placed < 95 && tries++ < 1500) {
            x = -34 + rnd() * 62; z = -22 + rnd() * 44;
            if (x > -9 && x < 27 && z > -10 && z < 15) continue;
            if (x > 17 && x < 80 && z > -19 && z < 5) continue;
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
            x = -17 + old() * 11; z = -6.5 + old() * 13; var big = 0.5 + old() * 0.4; if (z > 3.3) continue;
            b.add('cyl', M.bark, [x, 0.14, z], [big, 0.28, big], [0, 0, 0], [2, 0.3]); b.add('cyl', M.timber, [x, 0.285, z], [big * 0.9, 0.02, big * 0.9]);
        }
        for (q = 0; q < 6; q++) {
            x = -16 + old() * 10; z = -6 + old() * 12; var ry = old() * 180, ol = 1.6 + old(); if (z > 2.6) continue;
            b.add('cyl', M.bark, [x, 0.22, z], [0.42, ol, 0.42], [90, ry, 0], [2, 1]);
        }
        this.world = b.build('world', true);
        this.app.root.addChild(this.world);
        this.world.render.castShadows = true;
        this.world.render.receiveShadows = true;
    };


    // ===================== Ayrıntılar: endüstriyel donanım ve çevre =====================
    // ---- Çevre: yoğun orman, arazi tonları, yol bağlantıları, fener/çit/odun yığını gibi ölçülü ayrıntılar ----
    G.buildEnv = function () {
        var M = this.M, self = this, rnd = RNG(20241), i, k, x, z, chunks = {};
        // yerleşke alanları [x0, x1, z0, z1]: ağaç/yama bu alanlara girmez; kameraya doğru (+x,+z) gölgeleyen ağaçlar da yasak
        var OCC = [[-22, 34, -21, 9.5], [19, 76, -15, 9.5], [22.5, 75, 8, 30], [-1, 17, 15, 28], [75.2, 80, -8, 21], [-74, -17, 3.2, 8], [-3, 20, 8, 15]];
        function inR(r, px, pz, m) { return px > r[0] - m && px < r[1] + m && pz > r[2] - m && pz < r[3] + m; }
        function blocked(px, pz, m) { for (var q = 0; q < OCC.length; q++) if (inR(OCC[q], px, pz, m)) return true; return false; }
        function occl(px, pz, h) { for (var t = 1.5; t <= h; t += 1.5) if (blocked(px - t, pz - t, 0.5)) return true; return false; }
        function dist2occ(px, pz) { var dmin = 99; OCC.forEach(function (r) { var dx = Math.max(r[0] - px, 0, px - r[1]), dz = Math.max(r[2] - pz, 0, pz - r[3]); dmin = Math.min(dmin, Math.hypot(dx, dz)); }); return dmin; }
        function chunk(px, pz) {
            var key = Math.floor((px + 80) / 50) + '_' + Math.floor((pz + 60) / 50), c = chunks[key];
            if (!c) c = chunks[key] = { b: self.B(), cx: Math.floor((px + 80) / 50) * 50 - 55, cz: Math.floor((pz + 60) / 50) * 50 - 35 };
            return c.b;
        }
        // --- arazi tonları (aynı tonlar birbirine değmez, böylece z-çakışması olmaz)
        var tints = [['#f4fbe6', 0.012, '#10200a'], ['#d3e8c0', 0.016, '#000000'], ['#fbf5d4', 0.02, '#1c1804'], ['#c2dcae', 0.024, '#000000'], ['#f6ebc0', 0.028, '#241c04']], tm = tints.map(function (t) { var m = M.grass.clone(); m.diffuse = new pc.Color().fromString(t[0]); m.emissive = new pc.Color().fromString(t[2]); m.update(); return m; });
        var gb = this.B(), placedP = tints.map(function () { return []; }), np = 0, tries = 0;
        while (np < 0 && tries++ < 2000) {
            x = -70 + rnd() * 185; z = -52 + rnd() * 115; var ti = (rnd() * tints.length) | 0, w = 4 + rnd() * 11, dd = 3.5 + rnd() * 8, ok = true;
            if (blocked(x, z, Math.max(w, dd) * 0.6 + 1.5)) continue;
            for (k = 0; k < placedP[ti].length && ok; k++) if (Math.hypot(placedP[ti][k][0] - x, placedP[ti][k][1] - z) < (w + placedP[ti][k][2]) * 0.75) ok = false;
            if (!ok) continue;
            placedP[ti].push([x, z, w]); gb.add('cyl', tm[ti], [x, tints[ti][1], z], [w, 0.012, dd], [0, rnd() * 180, 0], [w / 4, dd / 4]); np++;
        }
        // --- orman (kümeler, karışık tür; yerleşkeye yakın bantlar seyrek)
        var centers = []; for (i = 0; i < 20; i++) { var cx2 = -70 + rnd() * 178, cz2 = -52 + rnd() * 118; if (!blocked(cx2, cz2, 6)) centers.push([cx2, cz2, 9 + rnd() * 10, [0, 3, 1, 2][(rnd() * 4) | 0], rnd()]); }
        var grid = {}, placed = 0, tt = 0, shade = this.B();
        function near(px, pz) { var gx = Math.floor(px / 2.4), gz = Math.floor(pz / 2.4); for (var a = -1; a <= 1; a++) for (var c = -1; c <= 1; c++) { var l = grid[(gx + a) + '_' + (gz + c)]; if (l) for (var j = 0; j < l.length; j++) if (Math.hypot(l[j][0] - px, l[j][1] - pz) < 2.3) return true; } return false; }
        while (placed < 520 && tt++ < 9000) {
            x = -74 + rnd() * 186; z = -56 + rnd() * 126;
            var d0 = dist2occ(x, z); if (d0 < 3.2) continue;
            var v = 0, cl = null, bd = 1e9; centers.forEach(function (c) { var dd2 = Math.hypot(c[0] - x, c[1] - z); v += Math.exp(-dd2 * dd2 / (2 * c[2] * c[2])); if (dd2 < bd) { bd = dd2; cl = c; } });
            var pr = 0.12 + 0.88 * Math.min(1, v); if (d0 < 9) pr *= 0.35; if (rnd() > pr) continue;
            if (near(x, z)) continue; var sc = (0.75 + rnd() * 0.95) * (d0 < 9 ? 0.7 : 1); if (occl(x, z, 5 + 5 * sc)) continue;
            var r2 = rnd(), main = cl ? cl[3] : 0, kind = r2 < 0.5 ? main : [0, 3, 1, 2, 4, 5, 6, 6][(rnd() * 8) | 0];
            if (this.dev.deviceType !== 'webgpu' && (x < -42 || z < -24 || z > 40) && kind !== 2 && rnd() < 0.75) { (this.bbList = this.bbList || []).push([x, z, sc * (0.9 + rnd() * 0.4), rnd() < 0.5]); placed++; (grid[Math.floor(x / 2.4) + '_' + Math.floor(z / 2.4)] = grid[Math.floor(x / 2.4) + '_' + Math.floor(z / 2.4)] || []).push([x, z]); continue; }
            var cb = chunk(x, z); this.addTree(cb, x, z, sc, kind, rnd() * 360); placed++;
            (grid[Math.floor(x / 2.4) + '_' + Math.floor(z / 2.4)] = grid[Math.floor(x / 2.4) + '_' + Math.floor(z / 2.4)] || []).push([x, z]);
            if (rnd() < 0.18) { var bx = x + (rnd() - 0.5) * 3, bz = z + (rnd() - 0.5) * 3; if (!blocked(bx, bz, 2)) { cb.add('sph', rnd() < 0.5 ? M.leafD : M.leafE, [bx, 0.35, bz], [1.2 + rnd() * 0.6, 0.8, 1.1], [0, rnd() * 180, 0], [2, 1]); } }
            if (rnd() < 0.12) cb.add('sph', M.rock, [x + (rnd() - 0.5) * 3, 0.2, z + (rnd() - 0.5) * 3], [0.8, 0.55, 0.7], [0, rnd() * 180, 0]);
        }
        // --- yollar: batı çıkış yolu, doğu çevre yolu, bağlantılar, kenar şeritleri
        var rb = this.B();
        rb.add('box', M.asphalt, [-40.5, 0.05, 5.6], [43, 0.1, 3.4], [0, 0, 0], [11, 1]); for (x = -61; x < -18; x += 3) rb.add('box', M.lane, [x, 0.11, 5.6], [1.4, 0.01, 0.12]);
        rb.add('box', M.asphalt, [77.4, 0.05, 7.2], [3.4, 0.08, 27.6], [0, 0, 0], [1, 8]); for (z = -5.5; z < 20; z += 2.6) rb.add('box', M.lane, [77.4, 0.1, z], [0.1, 0.02, 1.2]);
        [[-5.15, 72.4, 76.2, 1.8], [19.1, 74.1, 76.2, 3.4]].forEach(function (r) { rb.add('box', M.asphalt, [(r[1] + r[2]) / 2, 0.055, r[0]], [r[2] - r[1], 0.08, r[3]], [0, 0, 0], [1, 1]); });
        rb.add('box', M.asphalt, [54, 0.045, 5.6], [44, 0.08, 3.4], [0, 0, 0], [22, 1]); for (x = 32.5; x < 75.5; x += 2.2) rb.add('box', M.lane, [x, 0.1, 5.6], [1.0, 0.02, 0.1]);
        function edge(xa, xb, zz) { rb.add('box', M.concrete, [(xa + xb) / 2, 0.09, zz], [xb - xa, 0.05, 0.14], [0, 0, 0], [(xb - xa) / 2, 0.1]); }
        [[-60, -7.9], [-5.1, 10.1], [14.7, 22.7], [26.3, 29.4], [31, 32]].forEach(function (g) { edge(g[0], g[1], 3.95); });
        [[-60, 22.6], [-19, -18]].forEach(function (g) { if (g[1] > g[0]) edge(g[0], Math.min(g[1], 22.6), 7.25); });
        edge(23.75, 74.25, 3.95); edge(23.75, 74.25, 7.25);
        // yol kenarı lambaları
        function lamp(lx, lz) { rb.add('cyl', M.metalDark, [lx, 1.4, lz], [0.12, 2.8, 0.12]); rb.add('box', M.metalDark, [lx + 0.3, 2.8, lz], [0.7, 0.08, 0.1]); rb.add('sph', M.beacon, [lx + 0.6, 2.72, lz], [0.22, 0.14, 0.22]); }
        for (x = -58; x <= 28; x += 10) if (!(x > 8 && x < 16)) lamp(x, 3.5); for (z = -4; z <= 19; z += 8) lamp(75.3, z); for (x = 28; x <= 70; x += 14) lamp(x, -6.4);
        // --- ölçülü çevre ayrıntıları
        var pb = this.B();
        // batı yolu boyunca çit parçaları ve dış depolama sahası
        this.fenceLine(pb, -58, 8.4, -40, 8.4); this.fenceLine(pb, -34, 8.4, -22, 8.4); this.fenceLine(pb, -56, 2.8, -44, 2.8);
        pb.add('box', M.gravel, [-31, 0.04, 14], [12, 0.06, 8], [0, 0, 0], [4, 2.5]); this.woodPile(pb, -34, 15, 0, 5, 3, 2.2); this.woodPile(pb, -30, 15.5, 90, 4, 3, 2.0); this.woodPile(pb, -27, 12.5, 0, 4, 2, 2.2);
        [[-33, 11.5], [-32.2, 11.9]].forEach(function (p) { pb.add('cyl', M.barrel, [p[0], 0.45, p[1]], [0.55, 0.9, 0.55]); });
        pb.add('box', M.gravel, [88, 0.04, 6], [10, 0.06, 7], [0, 0, 0], [3, 2]); this.woodPile(pb, 86, 6.5, 90, 5, 3, 2.2); this.woodPile(pb, 90, 5, 0, 4, 3, 2.2);
        [[83.2, 6.2], [83.8, 6.7], [84.4, 6.1]].forEach(function (p) { pb.add('box', M.timber, [p[0], 0.5, p[1]], [0.9, 0.9, 0.9], [0, 12, 0], [1, 1]); });
        pb.add('box', M.asphalt, [81.5, 0.055, 6], [8, 0.08, 1.6], [0, 0, 0], [3, 1]);
        // --- kaldırım, yaya geçidi, dur çizgisi, çevre yolu kenar çizgileri, tabelalar
        [[-60, -7.9], [-5.1, 10.1], [14.7, 22.7], [26.3, 29.4]].forEach(function (g) { rb.add('box', M.concrete, [(g[0] + g[1]) / 2, 0.075, 3.45], [g[1] - g[0], 0.05, 0.9], [0, 0, 0], [(g[1] - g[0]) / 2, 0.4]); });
        rb.add('box', M.concrete, [-19, 0.075, 7.8], [82, 0.05, 0.9], [0, 0, 0], [40, 0.4]);
        [-26, 18].forEach(function (cxw) {
            for (var zi = 0; zi < 7; zi++) rb.add('box', M.white, [cxw, 0.115, 4.0 + zi * 0.5], [1.5, 0.01, 0.3]);
            rb.add('box', M.white, [cxw - 1.4, 0.115, 6.4], [0.12, 0.01, 1.4]);
            rb.add('cyl', M.metalDark, [cxw + 1.5, 0.9, 3.4], [0.08, 1.8, 0.08]); rb.add('box', M.blueSign || M.steel, [cxw + 1.5, 1.85, 3.4], [0.5, 0.5, 0.05], [0, 45, 0]);
        });
        [[75.1, -5.15, 0.14, 1.6], [75.1, 19.1, 0.14, 3.2], [30.2, 3.6, 1.5, 0.14]].forEach(function (j) { rb.add('box', M.white, [j[0], 0.115, j[1]], [j[2], 0.01, j[3]]); });
        rb.add('box', M.white, [75.95, 0.115, 7.2], [0.1, 0.01, 27], [0, 0, 0]); rb.add('box', M.white, [78.85, 0.115, 7.2], [0.1, 0.01, 27], [0, 0, 0]);
        rb.add('box', M.concrete, [79.9, 0.075, 7.2], [0.9, 0.05, 27.4], [0, 0, 0], [0.4, 12]);
        // parsel sıralarının güneyi: çalı çiti ve depolama sahası (kameraya yakın taraf alçak tutulur)
        pb.add('box', M.gravel, [48, 0.04, 36], [26, 0.06, 7], [0, 0, 0], [8, 2]);
        M.cs_ = {}; [['cRed','#b8382a'],['cBlue','#2f5f9e'],['cGreen','#2f7a4a']].forEach(function (c) { var m = M.steel.clone(); m.diffuse = new pc.Color().fromString(c[1]); m.update(); M.cs_[c[0]] = m; });
        [[40, 35.5, 'cRed'], [43, 35.5, 'cBlue'], [43, 37.4, 'cGreen'], [52, 36, 'cBlue'], [55.2, 36, 'cRed']].forEach(function (cc) { var cm = M.cs_[cc[2]]; pb.add('box', cm, [cc[0], 1.3, cc[1]], [2.9, 2.5, 1.2], [0, 0, 0], [1, 1]); pb.add('box', M.metalDark, [cc[0], 2.58, cc[1]], [3.0, 0.08, 1.3]); });
        for (i = 0; i < 6; i++) pb.add('cyl', M.barrel, [58.8 + (i % 3) * 0.7, 0.45, 35 + Math.floor(i / 3) * 0.7], [0.55, 0.9, 0.55]);
        this.fenceLine(pb, 33, 39.6, 63, 39.6);
        // fabrika çevresi: çit boyunca çalı hattı, kaya grupları, küçük odun ve palet yığınları
        [[-12, 12.5], [4, 11.8], [18, 12.2], [-20, 18], [12, 33], [28, 36], [70, 34]].forEach(function (r) { for (k = 0; k < 4; k++) pb.add('sph', M.rock, [r[0] + (rnd() - 0.5) * 2.2, 0.2 + rnd() * 0.15, r[1] + (rnd() - 0.5) * 1.6], [0.6 + rnd() * 0.7, 0.45, 0.55 + rnd() * 0.4], [0, rnd() * 180, 0]); });
        this.woodPile(pb, -16, 13.4, 0, 4, 3, 2.0); this.woodPile(pb, 2, 12.8, 90, 3, 2, 1.8);
        for (i = 0; i < 4; i++) pb.add('box', M.timber, [8.5 + i * 1.1, 0.12 + (i % 2) * 0.24, 12.5], [1.0, 0.1, 1.0], [0, i * 7, 0], [1, 1]);
        [gb, rb, pb].forEach(function (bd, ix) { var e = bd.build('envA' + ix, ix !== 0); self.app.root.addChild(e); });
        for (var key in chunks) { var c = chunks[key], e2 = chunks[key].b.build('forest_' + key, Math.hypot(c.cx + 25 - 30, c.cz + 25) < 75); self.app.root.addChild(e2); }
        this.envTrees = placed;
    };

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
        for (i = 0; i < 0; i++) {
            x = -30 + rnd() * 66; z = -20 + rnd() * 40;
            if (x > -9 && x < 27 && z > -9 && z < 8) continue;
            b.add('box', rnd() < 0.5 ? M.grassDark : M.grassLight, [x, 0.012 + rnd() * 0.004, z], [4 + rnd() * 9, 0.01, 3 + rnd() * 7], [0, rnd() * 90, 0], [2, 2]);
        }
        b.add('box', M.asphalt, [-11.5, 0.05, 5.6], [15, 0.1, 3.4], [0, 0, 0], [4, 1]);
        for (x = -18; x < -2; x += 3) b.add('box', M.lane, [x, 0.11, 5.6], [1.4, 0.01, 0.12]);
        for (x = -19; x < 33; x += 4) { b.add('box', M.white, [x + 2, 0.115, 4.0], [4, 0.01, 0.1]); b.add('box', M.white, [x + 2, 0.115, 7.2], [4, 0.01, 0.1]); }
        for (i = 0; i < 7; i++) b.add('box', M.white, [-2.4, 0.115, 4.0 + i * 0.5], [1.6, 0.01, 0.28]);          // yaya geçidi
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
            b.add('box', M.steel, [tx, 3.42, -1.1], [0.14, 0.16, 2.4], [-22, 0, 0]); b.add('box', M.steel, [tx, 3.42, 1.1], [0.14, 0.16, 2.4], [22, 0, 0]);
            b.add('box', M.steel, [tx, 3.5, 0], [0.12, 0.9, 0.12]);
            b.add('box', M.steel, [tx, 3.3, -0.6], [0.09, 0.09, 1.3], [-30, 0, 0]); b.add('box', M.steel, [tx, 3.3, 0.6], [0.09, 0.09, 1.3], [30, 0, 0]);
        });
        [1.1, 6.1].forEach(function (px) {
            b.add('box', M.steel, [px, 1.5, 1.9], [0.27, 3, 0.27]); b.add('box', M.steel, [px, 0.06, 1.9], [0.5, 0.12, 0.5]);
            b.add('box', M.steel, [px + (px < 3 ? 0.5 : -0.5), 2.5, 1.9], [0.08, 1.4, 0.08], [0, 0, px < 3 ? -35 : 35]);
        });
        b.add('box', M.glass, [cx - 1.1, 3.65, -1.12], [1.3, 0.05, 0.8], [-22, 0, 0]); b.add('box', M.glass, [cx + 1.1, 3.65, 1.12], [1.3, 0.05, 0.8], [22, 0, 0]);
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
        b.add('box', M.signDepo, [wx, 3.98, 2.96], [3.2, 0.75, 0.07], [0, 0, 0], [1, 1]);
        // açık kereste sundurması
        [[16.4, -3.2], [19.2, -3.2], [16.4, 0.9], [19.2, 0.9]].forEach(function (p) { b.add('box', M.post, [p[0], 1.1, p[1]], [0.2, 2.2, 0.2], [0, 0, 0], [1, 2]); });
        b.add('box', M.roofMetal, [17.8, 2.35, -1.1], [3.8, 0.12, 4.9], [0, 0, 6], [3, 3]);
        [[17.0, -2.3], [17.0, -0.2], [18.7, -2.3], [18.7, -0.2]].forEach(function (p, k) {
            b.add('box', M.pallet, [p[0], 0.2, p[1]], [1.4, 0.16, 1.1], [0, 0, 0], [1, 1]); b.add('box', M.timber, [p[0], 0.2 + 0.55 + (k % 2) * 0.25, p[1]], [1.25, 1.1 + (k % 2) * 0.5, 0.95], [0, 0, 0], [1.2, 1]);
        });

        // ---- Odun depolama
        this.woodPile(b, -7.4, 2.75, 0, 5, 3, 1.5); this.woodPile(b, -8.0, 9.6, 20, 4, 3, 1.8); this.woodPile(b, -3.4, -6.1, 90, 5, 3, 1.8);
        b.add('box', M.timber, [-6.4, 0.07, 0], [2.6, 0.14, 2.7], [0, 0, 0], [2, 2]);                          // kütük platformu
        [-1.35, 1.35].forEach(function (zz) { b.add('box', M.post, [-6.4, 0.3, zz], [2.6, 0.32, 0.12]); });
        for (i = 0; i < 6; i++) b.add('cyl', M.bark, [-9.2 + (i % 3) * 0.32, 0.9 + Math.floor(i / 3) * 0.3, -4.2], [0.26, 0.5, 0.26], [0, 0, 0], [1, 1]);
        [-9.5, -9.0].forEach(function (rx) { b.add('box', M.post, [rx, 0.6, -4.2], [0.1, 1.2, 0.1]); });
        for (var fr = 0; fr < 3; fr++) for (var fc = 0; fc < 6; fc++) b.add('cyl', M.timber, [-9.45 + (fc % 2) * 0.35, 0.18 + fr * 0.3, -4.5 + fc * 0.18], [0.26, 0.5, 0.26], [0, 0, 90]);

        // ---- Genişleme alanları (ileride yeni fabrikalar)
        self.padE = {};
        function pad(px, pz, w, d, signZ, sm, pid) {
            b.add('box', M.gravel, [px, 0.04, pz], [w, 0.08, d], [0, 0, 0], [w / 3, d / 3]);
            var b0 = b; if (pid) b = self.B();
            [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { self.cone(b, px + c[0] * (w / 2 - 0.5), pz + c[1] * (d / 2 - 0.5)); b.add('box', M.post, [px + c[0] * (w / 2 - 0.3), 0.5, pz + c[1] * (d / 2 - 0.3)], [0.08, 1.0, 0.08]); });
            [[0, -1, w - 0.6, 0], [0, 1, w - 0.6, 0]].forEach(function (e) { b.add('box', M.tape, [px, 0.85, pz + e[1] * (d / 2 - 0.3)], [e[2], 0.05, 0.02]); });
            [[-1, 0], [1, 0]].forEach(function (e) { b.add('box', M.tape, [px + e[0] * (w / 2 - 0.3), 0.85, pz], [0.02, 0.05, d - 0.6]); });
            b.add('box', M.post, [px - 1.2, 0.8, signZ], [0.12, 1.6, 0.12]); b.add('box', M.post, [px + 1.2, 0.8, signZ], [0.12, 1.6, 0.12]);
            b.add('box', sm || M.signNew, [px, 1.45, signZ + 0.08], [2.9, 0.72, 0.07], [0, 0, 0], [1, 1]);
            if (pid) { var pe = b.build('padMark' + pid, true); self.app.root.addChild(pe); self.padE[pid] = pe; b = b0; }
        }
        b.add('box', M.asphalt, [46.5, 0.05, -5.2], [52, 0.06, 2.06], [0, 0, 0], [26, 1]); for (x = 21.5; x < 71.5; x += 2.4) b.add('box', M.lane, [x, 0.09, -5.2], [1.0, 0.01, 0.1]); b.add('box', M.concrete, [46.5, 0.07, -6.27], [52, 0.05, 0.1], [0, 0, 0], [26, 0.1]); b.add('box', M.concrete, [46.5, 0.07, -4.13], [52, 0.05, 0.1], [0, 0, 0], [26, 0.1]); b.add('box', M.asphalt, [30.2, 0.05, -0.5], [1.6, 0.06, 9.6], [0, 0, 0], [1, 5]);
        pad(24.5, -0.7, 8, 7.4, 3.0, M.signKiln, 'kiln'); pad(24.5, -9.6, 8, 7.4, -6.42, M.signPlaner, 'planer'); pad(35.5, -0.7, 8, 7.4, 3.0, M.signPly, 'ply'); pad(35.5, -9.6, 8, 7.4, -6.42, M.signMdf, 'mdf'); pad(46.5, -0.7, 8, 7.4, 3.0, M.signDoor, 'door'); pad(46.5, -9.6, 8, 7.4, -6.42, M.signFurn, 'furn'); pad(57.5, -0.7, 8, 7.4, 3.0, M.signPack, 'pack'); pad(57.5, -9.6, 8, 7.4, -6.42, M.signLogi, 'logi'); pad(68.5, -5.2, 8, 7.4, -1.5, M.signExp, 'exp'); pad(2.5, -11, 11, 6, -8.0);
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
        this.buildParcels(); this.buildVeh(); this.buildCons(); this.buildEnv();
        b.add('box', M.asphalt, [24.5, 0.06, 4.0], [3.6, 0.1, 1.8], [0, 0, 0], [1, 1]);
        b.add('box', M.gravel, [8, 0.03, -8.1], [3, 0.06, 1.2]);
        // ---- Dekoratif taş, çalı, çiçek, çimen
        for (i = 0; i < 26; i++) {
            x = -28 + rnd() * 62; z = -16 + rnd() * 34;
            if ((x > -9 && x < 22 && z > -6 && z < 8.5) || (z > 2.2 && z < 9.2) || (x > 15 && z > -17 && z < 32)) continue;      // yol, tesisler ve parseller boş kalır
            var k2 = rnd();
            if (k2 < 0.3) { var rs = 0.3 + rnd() * 0.7; b.add('sph', M.rock, [x, rs * 0.25, z], [rs * 1.5, rs * 0.9, rs * 1.1], [0, rnd() * 180, 0]); if (rnd() < 0.6) b.add('sph', M.rock, [x + rs, rs * 0.15, z + 0.3], [rs * 0.8, rs * 0.5, rs * 0.7]); }
            else if (k2 < 0.65) { var bs = 0.7 + rnd() * 0.7; b.add('sph', rnd() < 0.5 ? M.leafD : M.leafC, [x, bs * 0.3, z], [bs * 1.3, bs * 0.8, bs], [0, rnd() * 90, 0], [2, 1]); b.add('sph', M.leafB, [x + bs * 0.6, bs * 0.25, z + 0.2], [bs * 0.8, bs * 0.6, bs * 0.8], [0, 0, 0], [2, 1]); }
            else { for (var f = 0; f < 0; f++) b.add('box', f % 3 === 0 ? M.lane : f % 3 === 1 ? M.white : M.flowerP, [x + rnd() * 1.6, 0.14, z + rnd() * 1.6], [0.07, 0.07, 0.07]); }
        }
        [].forEach(function (p) { for (var t = 0; t < 5; t++) b.add('cone', M.leafC, [p[0] + (t - 2) * 0.12, 0.28, p[1] + Math.sin(t * 3) * 0.15], [0.12, 0.56, 0.12], [0, 0, (t - 2) * 6]); });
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
        this.treeProtos = [0, 3, 1, 2, 0, 2, 3, 5, 6, 5, 6].map(function (kind, k) {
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
        M.timberP = M.timber.clone(); M.timberP.diffuse = new pc.Color(1.25, 1.18, 1.0); M.timberP.update();
        b = this.B(); b.add('box', M.timberP, [0, 0, 0], [0.95, 0.09, 0.28], [0, 0, 0], [1, 0.4]); b.add('box', M.timberP, [0, 0.09, 0], [0.95, 0.09, 0.28], [0, 0, 0], [1, 0.4]);
        this.plankPT = b.build('plankPT', true);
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
        this.blade = b.build('blade', true); this.put(this.blade, this.SAWX, 1.3, 0); this.buildExtraSaws(); this.buildMachines(); this.buildFacilities();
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
        this.kLift(f.root, '#f5b80a', 0); f.drv = f.root.drv;
        b = this.B(); this.kForks(this.kit(b));
        f.car.addChild(b.build('carriage', true)); f.root.addChild(f.car); f.car.setLocalPosition(0, 0.35, 1.1);
        b = this.B(); b.add('box', M.pallet, [0, 0, 0], [0.95, 0.12, 1.0]); b.add('box', M.timber, [0, 0.3, 0], [0.85, 0.5, 0.9], [0, 0, 0], [1, 1]);
        f.pallet = b.build('palletLoad', true); f.pallet.enabled = false; f.pallet.setLocalPosition(0, -0.1, 0.6); f.car.addChild(f.pallet);
        this.put(f.root, f.x, 0.08, f.z); f.root.setLocalEulerAngles(0, 0, 0);

        // kamyon
        var T = this.truckE = new pc.Entity('truck');
        this.kMainTruck(T);
        T.cargo = [-0.4, 0.95, 2.3].map(function (cx) {
            var cb = self.B(); cb.add('box', M.timber, [0, 0, 0], [1.2, 0.65, 1.5], [0, 0, 0], [1.2, 1]);
            var e = cb.build('cargo', true); e.setLocalPosition(cx, 1.4, 0); e.enabled = false; T.addChild(e); return e;
        });
        b = this.B(); b.add('box', M.metalDark, [-1.6, 2.17, 0], [0.24, 0.07, 1.3]); b.add('box', M.lampG, [-1.6, 2.25, -0.4], [0.2, 0.1, 0.36]); b.add('box', M.lampG, [-1.6, 2.25, 0.4], [0.2, 0.1, 0.36]);
        T.bar = b.build('lightbar', false); T.bar.enabled = false; T.addChild(T.bar);
        this.put(T, 74, 0, 4.75);
    };

    G.makeTree = function (x, z, k) {
        var M = this.M, proto = this.treeProtos[k % this.treeProtos.length], t = proto.clone(); t.enabled = true;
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

    // ---- Arazi parselleri: satılık hâl -> temizleme -> boş inşaat alanı -> inşaat -> tamam
    G.buildParcels = function () {
        var self = this, M = this.M, rn = RNG(913); this.parcels = []; this.parAcc = 0;
        PARCELS.forEach(function (p) {
            var o = { p: p, st: -1, lock: null, slab: null, built: null, road: null }, x0 = p.x - p.w / 2, x1 = p.x + p.w / 2, z0 = p.z - p.d / 2, z1 = p.z + p.d / 2, k, lb = self.B(), sb = self.B(), bb = self.B(), rb = self.B(), i, zr = p.z > 20 ? 19.1 : 5.6;
            lb.add('box', M.dirt, [p.x, 0.03, p.z], [p.w, 0.06, p.d], [0, 0, 0], [p.w / 3, p.d / 3]);
            for (k = x0; k <= x1 + 0.1; k += 2.5) [z0, z1].forEach(function (zz) { lb.add('box', M.post, [k, 0.5, zz], [0.08, 1.0, 0.08]); });
            for (k = z0; k <= z1 + 0.1; k += 2.5) [x0, x1].forEach(function (xx) { lb.add('box', M.post, [xx, 0.5, k], [0.08, 1.0, 0.08]); });
            [z0, z1].forEach(function (zz) { lb.add('box', M.tape, [p.x, 0.85, zz], [p.w, 0.05, 0.02]); }); [x0, x1].forEach(function (xx) { lb.add('box', M.tape, [xx, 0.85, p.z], [0.02, 0.05, p.d]); });
            lb.add('box', M.post, [p.x - 1.6, 0.8, z1 + 0.1], [0.12, 1.6, 0.12]); lb.add('box', M.post, [p.x + 1.6, 0.8, z1 + 0.1], [0.12, 1.6, 0.12]); lb.add('box', M.signSale, [p.x, 1.45, z1 + 0.18], [3.3, 0.82, 0.07], [0, 0, 0], [1, 1]);
            self.cone(lb, x0 + 0.6, z1 - 0.4); self.cone(lb, x1 - 0.6, z1 - 0.4);
            for (i = 0; i < 9; i++) { var bx = x0 + 1 + rn() * (p.w - 2), bz = z0 + 1 + rn() * (p.d - 2), rs = 0.35 + rn() * 0.5; if (rn() < 0.5) lb.add('sph', M.leafD, [bx, rs * 0.5, bz], [rs * 1.6, rs, rs * 1.4]); else lb.add('sph', M.rock, [bx, rs * 0.3, bz], [rs * 1.4, rs * 0.8, rs]); }
            o.lock = lb.build('parcelLock_' + p.id, false); self.app.root.addChild(o.lock);
            // servis yolu: parselin önünden geçer, ikinci sıra için yan bağlantı yolu da var
            rb.add('box', M.asphalt, [p.x, 0.05, zr], [p.w + 2.5, 0.08, 3.4], [0, 0, 0], [(p.w + 2.5) / 2.5, 1]); if (p.z > 20) for (k = x0; k < x1; k += 2.2) rb.add('box', M.lane, [k + 0.7, 0.1, zr], [1.0, 0.02, 0.1]);
            if (p.z > 20) { rb.add('box', M.asphalt, [23.6, 0.05, (zr + 5.6) / 2], [2.6, 0.08, zr - 5.6], [0, 0, 0], [1, 4]); for (k = 7.6; k < zr - 1.7; k += 2.2) rb.add('box', M.lane, [23.6, 0.1, k], [0.1, 0.02, 1.0]); }
            o.road = rb.build('parcelRoad_' + p.id, false); self.app.root.addChild(o.road);
            // boş inşaat alanı: beton zemin + koniler + tehlike şeridi
            sb.add('box', M.concrete, [p.x, 0.04, p.z], [p.w - 0.6, 0.08, p.d - 0.6], [0, 0, 0], [p.w / 3, p.d / 3]);
            sb.add('box', M.hazard, [p.x, 0.1, z1 - 0.5], [p.w - 1.2, 0.02, 0.3], [0, 0, 0], [8, 1]); self.cone(sb, x0 + 0.7, z1 - 0.5); self.cone(sb, x1 - 0.7, z1 - 0.5); self.cone(sb, x0 + 0.7, z0 + 0.5); self.cone(sb, x1 - 0.7, z0 + 0.5);
            o.slab = sb.build('parcelSlab_' + p.id, false); self.app.root.addChild(o.slab);
            if (self.parcelBuilding(bb, p)) { }
            else if (p.use === 'dep' || p.use === 'pro') {
                var bw = p.big ? 8 : 6, bays = p.big ? 3 : 2; bb.add('box', p.use === 'pro' ? M.wall : M.wallGrey, [p.x, 1.7, p.z - 1.2], [bw, 3.4, 4.2]); bb.add('box', M.roofMetal, [p.x, 3.55, p.z - 1.2], [bw + 0.5, 0.3, 4.7]);
                for (i = 0; i < bays; i++) { var dx = p.x - bw / 2 + (i + 0.5) * bw / bays; bb.add('box', M.metalDark, [dx, 1.1, p.z + 0.92], [1.6, 2.2, 0.1]); bb.add('box', M.win, [dx, 2.8, p.z + 0.93], [1.0, 0.4, 0.05]); }
                if (p.use === 'pro') { bb.add('cyl', M.brick, [x1 - 1.0, 3.0, p.z - 2.6], [0.8, 6, 0.8]); for (i = 0; i < 3; i++) bb.add('box', M.timber, [x0 + 1.2 + i * 1.4, 0.35, z1 - 0.9], [1.2, 0.6, 0.9]); }
                else for (i = 0; i < (p.big ? 4 : 3); i++) { bb.add('box', M.pallet, [x0 + 1.2 + i * 1.5, 0.2, z1 - 0.9], [1.2, 0.3, 1.0]); for (var j = 0; j < 3; j++) bb.add('box', M.timber, [x0 + 1.2 + i * 1.5, 0.5 + j * 0.28, z1 - 0.9], [1.1, 0.24, 0.9]); }
            } else if (p.use === 'log') {
                bb.add('box', M.asphalt, [p.x, 0.1, p.z], [p.w - 0.8, 0.04, p.d - 0.8], [0, 0, 0], [3, 2]);
                for (i = 0; i < 4; i++) bb.add('box', M.lane, [x0 + 1.6 + i * 2.4, 0.13, p.z + 0.6], [0.12, 0.02, 4.6]);
                bb.add('box', M.concrete, [p.x, 0.5, z0 + 0.9], [p.w - 1.2, 1.0, 1.6]); bb.add('box', M.hazard, [p.x, 1.03, z0 + 1.7], [p.w - 1.2, 0.06, 0.2], [0, 0, 0], [8, 1]);
                [['#c4352b', { box: 1 }], ['#e08a1e', { cont: 1 }]].forEach(function (tr, q) { tr[1].pc = tr[0]; self.kParked(bb, p.x - 2.0 + q * 4.0, 0.12, p.z + 0.9, 0, tr[1], 1.5, 4.0); });
            } else if (p.use === 'for') {
                bb.add('box', M.gravel, [p.x, 0.09, p.z], [p.w - 1, 0.04, p.d - 1], [0, 0, 0], [4, 3]);
                [-1.8, 1.8].forEach(function (dx) { bb.add('box', M.steel, [p.x + dx, 1.35, z1 - 0.6], [0.2, 2.7, 0.2]); bb.add('box', M.hazard, [p.x + dx, 0.5, z1 - 0.6], [0.22, 0.9, 0.22], [0, 0, 0], [1, 1]); });
                bb.add('box', M.steel, [p.x, 2.75, z1 - 0.6], [3.8, 0.18, 0.2]); bb.add('box', M.signCut, [p.x, 2.2, z1 - 0.5], [2.9, 0.72, 0.07], [0, 0, 0], [1, 1]);
                for (i = 0; i < 3; i++) for (var lg = 0; lg < 3 - i; lg++) bb.add('cyl', M.bark, [x0 + 1.4 + lg * 0.55 + i * 0.27, 0.3 + i * 0.5, z0 + 1.0], [0.5, 2.2, 0.5], [0, 0, 90]);
                self.fenceLine(bb, x0, z0, x1, z0);
            } else if (p.use === 'con') {
                var cc = [M.red, M.signPackB ? M.wallGrey : M.wallGrey, M.yellow, M.wall];
                for (i = 0; i < 4; i++) for (var r2 = 0; r2 < 2; r2++) bb.add('box', i % 2 ? M.wallGrey : M.wall, [x0 + 1.6 + i * 2.3, 0.6 + r2 * 1.2, p.z - 1.4], [2.1, 1.15, 2.4]);
                bb.add('box', M.steel, [x0 + 1.0, 3.3, p.z + 1.6], [0.25, 6.6, 0.25]); bb.add('box', M.steel, [x1 - 1.0, 3.3, p.z + 1.6], [0.25, 6.6, 0.25]); bb.add('box', M.yellow, [p.x, 6.5, p.z + 1.6], [p.w - 1.4, 0.4, 0.5]);
                bb.add('box', M.hazard, [p.x, 0.1, p.z + 2.9], [p.w - 1.4, 0.02, 0.5], [0, 0, 0], [8, 1]);
            } else {
                bb.add('box', M.wallGrey, [p.x - 1.5, 2.4, p.z - 1.0], [8, 4.8, 5]); for (i = 0; i < 3; i++) bb.add('box', M.roofMetal, [p.x - 3.6 + i * 2.7, 5.2, p.z - 1.0], [2.5, 0.8, 5.2], [0, 0, 8]);
                bb.add('box', M.metalDark, [p.x - 1.5, 1.4, p.z + 1.55], [3.2, 2.8, 0.1]); bb.add('cyl', M.brick, [p.x + 4, 3.5, p.z - 2.5], [1.1, 7, 1.1]); bb.add('cyl', M.metal, [p.x + 3.6, 1.6, p.z + 1.6], [2.0, 3.2, 2.0]); bb.add('cyl', M.metal, [p.x + 5.2, 1.6, p.z + 1.6], [2.0, 3.2, 2.0]);
                bb.add('box', M.hazard, [p.x - 1.5, 0.1, p.z + 3.4], [8, 0.02, 0.4], [0, 0, 0], [8, 1]);
            }
            o.built = bb.build('parcelBuilt_' + p.id, true); self.app.root.addChild(o.built); self.parcels.push(o);
        });
        this.crew = []; var vs = [M.vestA, M.vestB, M.vestC];
        for (var ci = 0; ci < 8; ci++) { var f = this.mkFigure(vs[ci % 3], 0, 0); f.enabled = false; this.app.root.addChild(f); this.crew.push(f); }
        this.syncParcels(true);
    };
    // ---- Parsel binaları: her parsel kendi mimarisine sahip (bakım atölyesi, talaş tesisi, enerji merkezi, yönetim kampüsü, depolar)
    G.signMat = function (text, bg, fg) {
        this.sgCache = this.sgCache || {}; var k = text + bg; if (this.sgCache[k]) return this.sgCache[k];
        var m = this.M.signDepo.clone(); m.diffuseMap = mkTex(this.dev, 512, 128, PAINT.signMaker(text, bg, fg), 70 + Object.keys(this.sgCache).length, true); m.update(); return (this.sgCache[k] = m);
    };
    G.parcelBuilding = function (bb, p) {
        var M = this.M, self = this, X = p.x, Z = p.z, i, j;
        if (!M.pbMat) {
            var cl = function (src, hex, o) { var m = src.clone(); m.diffuse = new pc.Color().fromString(hex); if (o && o.metal !== undefined) m.metalness = o.metal; m.update(); return m; };
            M.pbMat = { offW: cl(M.concrete, '#e4dfd2'), offD: cl(M.concrete, '#6b7073'), copper: cl(M.steel, '#b9743a', { metal: 0.5 }), tankG: cl(M.steel, '#8fa5ad'), boil: cl(M.steel, '#9a3c2c'), silo: cl(M.steel, '#c9d2d6'), blue: cl(M.white, '#2f5f9e'), green: cl(M.white, '#2f7a4a'), orange: cl(M.white, '#d9792b'), carR: cl(M.white, '#b8382a'), carW: cl(M.white, '#ecece6'), carB: cl(M.white, '#35557f'), glassB: cl(M.glass, '#7fb7d4'), grassM: cl(M.grass, '#6f9f4a') };
        }
        var Q = M.pbMat;
        function A(kind, m, dx, y, dz, sx, sy, sz, rot, uv) { bb.add(kind, m, [X + dx, y, Z + dz], [sx, sy, sz], rot || [0, 0, 0], uv || [1, 1]); }
        function sign(txt, bg, fg, dx, y, dz, w, ry) { bb.add('box', self.signMat(txt, bg, fg), [X + dx, y, Z + dz], [w, w * 0.25, 0.08], [0, ry || 0, 0], [1, 1]); }
        function car(dx, dz, body, yaw) {
            self.kCar(bb, X + dx, 0.06, Z + dz, yaw, body);
        }
        if (p.id === 'prod1') {                                                      // BAKIM VE ONARIM ATÖLYESİ
            A('box', M.brick, -1.4, 0.35, -1.3, 7.1, 0.5, 4.7); A('box', M.wallGrey, -1.4, 2.5, -1.3, 7.0, 4.6, 4.6, 0, [3, 2]);
            A('box', M.roofMetal, -1.4, 5.3, -2.3, 7.6, 0.25, 2.6, [-12, 0, 0], [4, 1]); A('box', M.roofMetal, -1.4, 5.3, -0.3, 7.6, 0.25, 2.6, [12, 0, 0], [4, 1]); A('box', M.metalDark, -1.4, 5.55, -1.3, 7.7, 0.18, 0.3);
            for (i = 0; i < 2; i++) { var dx = -3.2 + i * 2.7; A('box', M.hazard, dx, 3.5, 1.04, 2.5, 0.25, 0.12, 0, [4, 1]); A('box', M.metalDark, dx, 1.65, 1.04, 2.4, 3.1, 0.1); for (j = 0; j < 5; j++) A('box', M.steel, dx, 0.55 + j * 0.62, 1.1, 2.3, 0.05, 0.04); A('box', M.yellow, dx - 1.35, 1.7, 1.08, 0.12, 3.2, 0.12); A('box', M.yellow, dx + 1.35, 1.7, 1.08, 0.12, 3.2, 0.12); }
            for (i = 0; i < 4; i++) A('box', M.glass, -4.1 + i * 1.7, 4.15, 1.03, 1.2, 0.55, 0.05);
            A('cyl', M.metalDark, -3.0, 5.7, -1.3, 0.9, 0.3, 0.9); A('cyl', M.metalDark, 0.2, 5.7, -1.3, 0.9, 0.3, 0.9); A('box', M.steel, -3.0, 5.9, -1.3, 0.8, 0.05, 0.1); A('box', M.steel, 0.2, 5.9, -1.3, 0.8, 0.05, 0.1);
            A('box', Q.offW, 3.5, 1.4, -1.3, 2.9, 2.8, 4.6); A('box', M.roofMetal, 3.5, 2.95, -1.3, 3.3, 0.2, 5.0); A('box', M.glass, 3.5, 1.7, 1.02, 1.6, 1.1, 0.05); A('box', M.metalDark, 4.55, 1.1, 1.03, 0.7, 2.1, 0.06);
            sign('BAKIM VE ONARIM', '#1f3b2a', '#f1e6b8', -1.95, 4.95, 1.12, 4.6);
            A('box', M.metalDark, -4.95, 1.6, 0.4, 0.1, 3.2, 3.2); for (i = 0; i < 4; i++) { A('box', M.steel, -4.7, 0.5 + i * 0.75, 0.4, 0.5, 0.05, 3.0); for (j = 0; j < 3; j++) A('box', j % 2 ? Q.carR : M.timber, -4.7, 0.68 + i * 0.75, -0.6 + j * 1.0, 0.4, 0.3, 0.5); }
            A('box', M.yellow, 0.6, 1.1, 2.7, 0.14, 2.2, 0.14); A('box', M.yellow, 2.1, 1.1, 2.7, 0.14, 2.2, 0.14); A('box', M.steel, 1.35, 1.55, 2.7, 1.7, 0.12, 0.3);
            car(-2.6, 3.1, Q.carW, 90); A('box', M.beacon, -2.8, 1.25, 3.1, 0.2, 0.12, 0.2); 
            A('box', Q.carR, 3.8, 0.45, 3.0, 1.1, 0.9, 0.6); A('box', M.steel, 3.8, 0.95, 3.0, 1.15, 0.06, 0.65);
            for (i = 0; i < 3; i++) A('cyl', M.tire, 4.7, 0.18 + i * 0.3, 2.0, 0.9, 0.28, 0.9); A('cyl', M.barrel, 4.4, 0.5, 3.6, 0.6, 1.0, 0.6); A('cyl', M.barrel, 4.95, 0.5, 3.4, 0.6, 1.0, 0.6);
            A('cyl', Q.tankG, 4.9, 0.55, 0.9, 0.7, 1.4, 0.7, [0, 0, 90]);
            return true;
        }
        if (p.id === 'prod2') {                                                      // TALAŞ VE AHŞAP ATIK TESİSİ
            A('cyl', Q.silo, -3.2, 3.6, -1.8, 2.3, 7.2, 2.3); A('cone', Q.silo, -3.2, 7.5, -1.8, 2.4, 1.0, 2.4); A('cyl', Q.silo, -0.4, 3.6, -1.8, 2.3, 7.2, 2.3); A('cone', Q.silo, -0.4, 7.5, -1.8, 2.4, 1.0, 2.4);
            for (i = 0; i < 4; i++) { A('cyl', M.hazard, -3.2, 1.2 + i * 1.7, -1.8, 2.36, 0.25, 2.36, 0, [4, 1]); A('cyl', M.hazard, -0.4, 1.2 + i * 1.7, -1.8, 2.36, 0.25, 2.36, 0, [4, 1]); }
            A('cyl', M.metalDark, -3.2, 3.2, -0.6, 0.1, 6.4, 0.1); A('cyl', M.metalDark, -0.4, 3.2, -0.6, 0.1, 6.4, 0.1); A('cyl', M.steel, -1.8, 4.4, -1.8, 0.28, 2.4, 0.28, [0, 0, 90]);
            A('cyl', Q.silo, 2.6, 2.6, -2.2, 1.7, 5.2, 1.7); A('cone', Q.silo, 2.6, 5.5, -2.2, 1.8, 0.8, 1.8);
            A('box', M.wallGrey, -1.8, 0.9, 1.3, 3.6, 1.8, 2.0); A('box', M.roofMetal, -1.8, 1.95, 1.3, 3.8, 0.15, 2.2); A('box', M.metalDark, -1.8, 1.0, 2.33, 2.4, 1.4, 0.06); A('box', M.hazard, -1.8, 0.1, 2.5, 3.4, 0.02, 0.3, 0, [6, 1]);
            A('box', M.steel, 2.9, 2.9, 1.6, 0.3, 0.3, 6.0, [0, 0, 0]); A('box', M.beltA || M.steel, 2.5, 2.35, 0.2, 0.9, 0.12, 6.4, [38, 0, 0]); [-1.6, 0.4, 2.3].forEach(function (zz, k) { A('box', M.metalDark, 2.5, 0.8 + k * 0.5, zz + 0.4, 0.12, 1.6 + k * 1.0, 0.12); });
            A('box', M.steel, 2.6, 0.45, 3.2, 1.6, 0.9, 1.4); A('cone', M.sawdust, 2.6, 1.3, 3.2, 1.7, 0.9, 1.5);
            A('cyl', Q.silo, 4.6, 1.6, 2.2, 1.2, 3.2, 1.2); A('tcone', Q.silo, 4.6, 3.8, 2.2, 1.2, 1.3, 1.2); A('cyl', M.steel, 4.6, 5.0, 2.2, 0.25, 1.2, 0.25);
            A('box', Q.offW, -4.0, 1.2, 2.6, 1.8, 2.4, 1.6); A('box', M.glass, -4.0, 1.5, 3.42, 1.1, 0.8, 0.05); A('box', M.roofMetal, -4.0, 2.5, 2.6, 2.0, 0.15, 1.8);
            for (i = 0; i < 3; i++) A('sph', M.sawdust, -4.2 + i * 0.7, 0.2, -3.6 + (i % 2) * 0.5, 1.3, 0.7, 1.0);
            sign('TALAŞ VE ATIK TESİSİ', '#5a3a12', '#ffd36b', -1.8, 2.6, 2.42, 3.2);
            return true;
        }
        if (p.id === 'ind1') {                                                       // ENERJİ MERKEZİ
            A('box', M.brick, -1.8, 0.35, -1.6, 7.1, 0.5, 5.1); A('box', Q.offD, -1.8, 3.0, -1.6, 7.0, 5.0, 5.0, 0, [3, 2]); A('box', M.roofMetal, -1.8, 5.65, -1.6, 7.4, 0.3, 5.4); A('box', M.metalDark, -1.8, 5.9, -1.6, 7.4, 0.25, 0.3);
            for (i = 0; i < 3; i++) { A('cyl', M.metalDark, -4.0 + i * 2.2, 6.0, -1.6, 1.1, 0.35, 1.1); A('box', M.steel, -4.0 + i * 2.2, 6.2, -1.6, 0.95, 0.05, 0.1); }
            for (i = 0; i < 3; i++) A('box', M.glass, -4.3 + i * 2.5, 3.9, 0.92, 1.6, 0.9, 0.05);
            A('box', M.metalDark, -3.0, 1.4, 0.93, 2.2, 2.6, 0.08); A('box', M.hazard, -3.0, 2.85, 0.96, 2.3, 0.2, 0.06, 0, [4, 1]);
            for (i = 0; i < 2; i++) { var bx = -4.2 + i * 3.2; A('cyl', Q.boil, bx, 1.35, 3.1, 1.9, 4.2, 1.9, [0, 0, 90]); for (j = 0; j < 3; j++) A('cyl', M.hazard, bx - 1.2 + j * 1.2, 1.35, 3.1, 1.94, 0.22, 1.94, [0, 0, 90], [3, 1]); A('cyl', M.metalDark, bx + 2.2, 1.35, 3.1, 1.4, 0.3, 1.4, [0, 0, 90]); A('cyl', M.steel, bx - 0.8, 2.5, 3.1, 0.45, 0.5, 0.45); A('box', M.metalDark, bx, 0.28, 3.1, 3.6, 0.2, 0.6); }
            for (i = 0; i < 2; i++) { var tx = 4.3; A('cyl', Q.tankG, tx, 2.5, -3.1 + i * 3.1, 2.8, 4.6, 2.8); A('cone', Q.tankG, tx, 5.0, -3.1 + i * 3.1, 2.9, 0.7, 2.9); for (j = 0; j < 2; j++) A('cyl', M.metalDark, tx - 1.2 + j * 2.4, 0.15, -3.1 + i * 3.1 + 1.2, 0.2, 0.3, 0.2); A('cyl', M.hazard, tx, 0.9, -3.1 + i * 3.1, 2.84, 0.22, 2.84, 0, [4, 1]); }
            A('cyl', M.brick, -5.2, 5.0, -3.0, 1.3, 10.0, 1.3); for (i = 0; i < 3; i++) A('cyl', i % 2 ? M.white : M.red, -5.2, 8.4 + i * 0.5, -3.0, 1.24 - i * 0.04, 0.5, 1.24 - i * 0.04); A('cyl', M.metalDark, -5.2, 10.1, -3.0, 1.5, 0.2, 1.5);
            A('cyl', Q.copper, 1.9, 4.6, 0.9, 0.3, 0.3, 4.8, [90, 0, 0]); A('cyl', Q.copper, 1.9, 3.4, 0.9, 0.3, 0.3, 4.8, [90, 0, 0]); A('cyl', Q.copper, 1.6, 2.4, 2.4, 0.3, 4.6, 0.3); A('cyl', Q.copper, 3.0, 2.4, 2.2, 0.3, 4.6, 0.3); A('cyl', Q.copper, 2.3, 4.5, 2.3, 1.5, 0.3, 0.3, [0, 0, 90]);
            A('box', M.yellow, 1.0, 0.9, 3.4, 1.9, 1.8, 1.2); A('box', M.metalDark, 1.0, 1.9, 3.4, 2.0, 0.12, 1.3); for (i = 0; i < 4; i++) A('cyl', M.white, 0.35 + i * 0.43, 2.15, 3.4, 0.2, 0.4, 0.2);
            A('box', M.steel, 5.2, 0.7, 3.2, 0.9, 1.4, 0.6); A('box', M.hazard, 5.2, 1.45, 3.2, 0.9, 0.08, 0.62, 0, [3, 1]);
            sign('ENERJİ MERKEZİ', '#7a1f12', '#ffe9b0', -1.8, 4.7, 1.0, 3.6);
            return true;
        }
        if (p.id === 'ind2') {                                                       // ŞİRKET YÖNETİM KAMPÜSÜ
            A('box', Q.offW, -1.0, 3.3, -1.8, 8.8, 6.6, 5.0, 0, [4, 3]); A('box', Q.offD, -1.0, 6.75, -1.8, 9.4, 0.3, 5.6); A('box', M.metalDark, -1.0, 0.25, -1.8, 9.0, 0.5, 5.2);
            for (j = 0; j < 2; j++) for (i = 0; i < 4; i++) { A('box', Q.glassB, -4.1 + i * 2.2, 1.9 + j * 2.5, 0.72, 1.9, 2.0, 0.08); A('box', M.white, -4.1 + i * 2.2, 1.9 + j * 2.5, 0.78, 0.07, 2.0, 0.06); }
            for (i = 0; i < 3; i++) A('box', M.white, -3.0 + i * 2.2, 3.15, 0.8, 0.06, 4.7, 0.06); A('box', M.white, -1.0, 3.15, 0.78, 8.6, 0.09, 0.06); A('box', M.white, -1.0, 4.4, 0.78, 8.6, 0.09, 0.06);
            A('box', Q.offD, -1.0, 2.85, 1.8, 3.6, 0.2, 2.2); [-2.5, 0.5].forEach(function (cx) { A('box', M.steel, cx, 1.4, 2.75, 0.2, 2.8, 0.2); }); A('box', M.glass, -1.0, 1.15, 0.75, 1.8, 2.1, 0.06); A('box', M.metalDark, -1.0, 1.15, 0.8, 0.07, 2.1, 0.06);
            A('box', Q.offW, 4.4, 1.4, -3.2, 2.4, 2.8, 1.5); A('cyl', M.metalDark, -3.6, 7.1, -1.8, 0.9, 0.5, 0.9); A('box', M.steel, -5.4, 7.0, -1.8, 0.4, 0.5, 2.4);
            sign('WOOD EMPIRE', '#1f3b2a', '#e8c36a', -1.0, 5.45, 0.78, 4.4);
            A('cyl', M.steel, 5.5, 3.5, 0.6, 0.12, 7.0, 0.12); A('box', M.red, 5.95, 6.7, 0.6, 0.9, 0.55, 0.04);
            A('box', M.asphalt, 2.4, 0.06, 3.2, 6.8, 0.05, 2.4); for (i = 0; i < 5; i++) A('box', M.white, -0.5 + i * 1.35, 0.1, 3.2, 0.07, 0.01, 2.0); car(-0.2, 3.2, Q.carR, 0); car(1.9, 3.2, Q.carB, 0); car(4.3, 3.2, Q.carW, 0);
            for (i = 0; i < 4; i++) { A('box', M.concrete, -4.4 + i * 2.2, 0.2, 2.6, 1.4, 0.4, 0.6); A('sph', Q.grassM, -4.4 + i * 2.2, 0.55, 2.6, 1.2, 0.6, 0.5); }
            [[-5.3, 3.4], [5.8, -1.0], [5.8, 2.6]].forEach(function (l) { A('cyl', M.metalDark, l[0], 1.5, l[1], 0.1, 3.0, 0.1); A('sph', M.lamp, l[0], 3.05, l[1], 0.28, 0.2, 0.28); });
            self.addTree(bb, X - 5.4, Z - 3.0, 0.75, 1, 0.4); self.addTree(bb, X + 5.4, Z - 2.4, 0.7, 0, 1.1);
            return true;
        }
        if (p.id === 'dep1') {                                                       // KERESTE DEPOLAMA SAHASI (açık istifler + raf + sundurma)
            A('box', M.gravel, 0, 0.09, 0, 9.0, 0.04, 7.0, 0, [4, 3]); A('box', M.lane, 0, 0.12, 0.8, 8.4, 0.01, 0.1); A('box', M.hazard, 0, 0.12, 3.4, 8.4, 0.02, 0.3, 0, [8, 1]);
            [-3.6, 3.6].forEach(function (rx) { A('box', M.steel, rx, 2.2, -3.2, 0.16, 4.4, 0.16); A('box', M.steel, rx, 2.2, -0.6, 0.16, 4.4, 0.16); });
            A('box', M.roofMetal, 0, 4.5, -1.9, 8.4, 0.2, 3.4, [6, 0, 0], [4, 1]); A('box', M.steel, 0, 3.0, -3.2, 7.2, 0.1, 0.1); A('box', M.steel, 0, 1.6, -3.2, 7.2, 0.1, 0.1);
            for (j = 0; j < 2; j++) for (i = 0; i < 6; i++) { var h2 = 0.5 + ((i * 7 + j * 3) % 3) * 0.12; A('box', M.timber, -3.3 + i * 1.3, 1.9 + j * 1.35 + h2 / 2 - 0.3, -3.2 + 0.4, 1.1, h2, 0.9, 0, [1.2, 1]); }
            for (i = 0; i < 3; i++) { var sx = -3.4 + i * 3.4, sh = 1.3 + (i % 2) * 0.6; A('box', M.pallet, sx, 0.2, 1.8, 2.6, 0.18, 1.4); A('box', M.timber, sx, 0.3 + sh / 2, 1.8, 2.5, sh, 1.3, 0, [2, 1]); A('box', M.steel, sx - 0.6, 0.3 + sh / 2, 1.8, 0.04, sh + 0.02, 1.34); A('box', M.steel, sx + 0.6, 0.3 + sh / 2, 1.8, 0.04, sh + 0.02, 1.34); }
            for (i = 0; i < 3; i++) { A('box', M.pallet, 4.2, 0.18 + i * 0.2, 0.3 + i * 0.0, 1.1, 0.14, 1.1); } A('box', M.timber, 4.2, 0.55, 0.3, 1.0, 0.45, 1.0);
            self.woodPile(bb, X - 3.4, Z - 0.3, 0, 4, 3, 2.0);
            sign('KERESTE DEPOLAMA', '#4a3a1c', '#f1e0a8', 0, 3.55, 0.95 - 4.0 + 0.9, 3.6);
            return true;
        }
        if (p.id === 'dep2') {                                                       // KAPALI DEPO KOMPLEKSİ (yükleme rampalı)
            A('box', Q.offD, 0, 0.3, -1.4, 9.4, 0.6, 5.6); A('box', M.wallGrey, 0, 3.2, -1.4, 9.0, 5.2, 5.2, 0, [4, 2]); A('box', M.roofMetal, 0, 6.0, -2.6, 9.6, 0.25, 3.0, [10, 0, 0], [5, 1]); A('box', M.roofMetal, 0, 6.0, -0.2, 9.6, 0.25, 3.0, [-10, 0, 0], [5, 1]);
            for (i = 0; i < 4; i++) A('box', M.glass, -3.3 + i * 2.2, 5.9, -2.9, 1.2, 0.05, 1.0, [10, 0, 0]);
            for (i = 0; i < 3; i++) { var dx2 = -2.9 + i * 2.9; A('box', M.concrete, dx2, 0.65, 2.0, 2.6, 1.1, 1.5); A('box', M.metalDark, dx2, 2.1, 1.22, 2.2, 2.7, 0.1); for (j = 0; j < 4; j++) A('box', M.steel, dx2, 0.9 + j * 0.65, 1.28, 2.1, 0.05, 0.04); A('box', M.yellow, dx2 - 1.0, 0.6, 2.8, 0.2, 0.8, 0.3); A('box', M.yellow, dx2 + 1.0, 0.6, 2.8, 0.2, 0.8, 0.3); A('box', M.hazard, dx2, 1.24, 2.7, 2.2, 0.06, 0.3, 0, [4, 1]); A('sph', M.beacon, dx2, 3.7, 1.22, 0.2, 0.2, 0.2); }
            A('box', Q.offW, -4.9, 1.6, -1.4, 0.6, 3.0, 4.6); A('box', Q.blue, 4.6, 1.5, 3.2, 1.0, 1.4, 1.6); for (i = 0; i < 3; i++) A('box', M.pallet, 4.6, 0.2 + i * 0.2, -3.6 + 0, 1.1, 0.15, 1.1);
            for (i = 0; i < 2; i++) A('box', M.timber, -4.4 + i * 1.1, 0.55, 3.4, 1.0, 0.8, 1.0);
            sign('KAPALI DEPO', '#233c52', '#dbe9f2', 0, 4.8, 1.25, 3.4);
            return true;
        }
        return false;
    };
    // ---- İnşaat makineleri: kazı yapan ekskavatör (arazi temizleme) ve kule vinç (bina inşası); aktif parsellere atanır
    G.buildCons = function () {
        var M = this.M, self = this; this.cons = { ex: [], crane: [] };
        function mk(name, fn) { var b = self.B(); fn(b); return b.build(name, true); }
        for (var k = 0; k < 2; k++) {
            var ex = new pc.Entity('excavator'); ex.enabled = false;
            ex.addChild(mk('exTr', function (b) { [-0.75, 0.75].forEach(function (x) { b.add('box', M.metalDark, [x, 0.25, 0], [0.5, 0.5, 2.6]); [-0.9, 0, 0.9].forEach(function (z) { b.add('cyl', M.steel, [x, 0.25, z], [0.42, 0.52, 0.42], [0, 0, 90]); }); }); b.add('box', M.yellow, [0, 0.55, 0], [1.6, 0.25, 1.8]); }));
            var tu = new pc.Entity('exTurret'); tu.setLocalPosition(0, 0.7, 0); ex.addChild(tu);
            tu.addChild(mk('exBody', function (b) { b.add('box', M.yellow, [0, 0.3, -0.1], [1.5, 0.6, 1.9]); b.add('box', M.metalDark, [0, 0.5, -1.05], [1.4, 0.7, 0.4]); b.add('box', M.yellow, [-0.45, 0.95, 0.35], [0.7, 0.8, 0.8]); b.add('box', M.glass, [-0.45, 1.0, 0.76], [0.6, 0.55, 0.05]); b.add('box', M.beacon, [-0.45, 1.42, 0.35], [0.14, 0.1, 0.14]); }));
            var bo = new pc.Entity('exBoom'); bo.setLocalPosition(0.4, 0.6, 0.8); tu.addChild(bo);
            bo.addChild(mk('exBoomM', function (b) { b.add('box', M.yellow, [0, 0.9, 0.35], [0.28, 0.28, 2.2], [-22, 0, 0]); b.add('box', M.steel, [0.2, 0.3, 0.1], [0.08, 0.5, 0.08], [-20, 0, 0]); }));
            var st = new pc.Entity('exStick'); st.setLocalPosition(0, 1.35, 1.4); bo.addChild(st);
            st.addChild(mk('exStickM', function (b) { b.add('box', M.yellow, [0, -0.45, 0.2], [0.22, 1.3, 0.22], [18, 0, 0]); }));
            var bk = new pc.Entity('exBucket'); bk.setLocalPosition(0, -1.05, 0.45); st.addChild(bk);
            bk.addChild(mk('exBucketM', function (b) { b.add('box', M.steel, [0, -0.15, 0.2], [0.7, 0.35, 0.55]); b.add('box', M.metalDark, [0, -0.3, 0.46], [0.72, 0.06, 0.08]); }));
            ex.tu = tu; ex.bo = bo; ex.st = st; ex.bk = bk; this.app.root.addChild(ex); this.cons.ex.push(ex);
        }
        var cr = new pc.Entity('crane'); cr.enabled = false;
        cr.addChild(mk('crBase', function (b) { b.add('box', M.concrete, [0, 0.2, 0], [2.2, 0.4, 2.2]); [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].forEach(function (q) { b.add('box', M.yellow, [q[0], 4.4, q[1]], [0.1, 8.0, 0.1]); }); for (var i = 0; i < 7; i++) { b.add('box', M.yellow, [0, 0.9 + i * 1.1, 0.4], [0.9, 0.06, 0.06], [0, 0, i % 2 ? 22 : -22]); b.add('box', M.yellow, [0, 0.9 + i * 1.1, -0.4], [0.9, 0.06, 0.06], [0, 0, i % 2 ? -22 : 22]); } b.add('box', M.metalDark, [0, 8.5, 0], [1.1, 0.5, 1.1]); }));
        var jib = new pc.Entity('crJib'); jib.setLocalPosition(0, 8.9, 0); cr.addChild(jib);
        jib.addChild(mk('crJibM', function (b) { b.add('box', M.yellow, [3.2, 0.3, 0], [8.0, 0.22, 0.4]); b.add('box', M.yellow, [3.2, 0.62, 0], [8.0, 0.08, 0.1]); b.add('box', M.steel, [-2.0, 0.3, 0], [0.6, 0.5, 0.6]); b.add('box', M.concrete, [-2.1, 0.25, 0], [1.3, 0.7, 0.9]); b.add('box', M.metalDark, [0, 1.1, 0], [0.18, 1.3, 0.18]); b.add('box', M.cab || M.steel, [0.7, -0.15, 0.5], [0.6, 0.6, 0.55]); }));
        var tr = new pc.Entity('crTrolley'); jib.addChild(tr); tr.addChild(mk('crRope', function (b) { b.add('box', M.metalDark, [0, -1.4, 0], [0.04, 3.0, 0.04]); b.add('box', M.yellow, [0, -3.0, 0], [0.32, 0.22, 0.32]); b.add('box', M.timber, [0, -3.5, 0], [1.4, 0.4, 0.9], [0, 0, 0], [2, 1]); b.add('box', M.steel, [0, -3.28, 0], [1.3, 0.04, 0.06]); }));
        cr.jib = jib; cr.tr = tr; this.app.root.addChild(cr); this.cons.crane.push(cr);
    };
    G.animCons = function (dt) {
        if (!this.cons || !this.parcels) return; var d = this.sim.D, tm = this.time || 0, exI = 0, crI = 0, self = this;
        this.parcels.forEach(function (o) {
            var v = d.parcels[o.p.id]; if (!v || o.vis === false) return; var p = o.p;
            if (v.s === 1 && exI < 2) {                                                  // arazi temizleme: ekskavatör kazar, yük kamyonu yok ama toprak savrulur
                var ex = self.cons.ex[exI++]; if (!ex.enabled) ex.enabled = true;
                var a = tm * 0.5 + exI; ex.setLocalPosition(p.x + Math.sin(a) * (p.w / 2 - 2.6), 0, p.z + Math.cos(a * 0.8) * (p.d / 2 - 2.4)); ex.setLocalEulerAngles(0, a * 40, 0);
                var c = Math.sin(tm * 1.5 + exI * 2); ex.tu.setLocalEulerAngles(0, Math.sin(tm * 0.8) * 50, 0); ex.bo.setLocalEulerAngles(-20 + c * 14, 0, 0); ex.st.setLocalEulerAngles(35 + Math.sin(tm * 1.5 + 1 + exI) * 30, 0, 0); ex.bk.setLocalEulerAngles(-30 + Math.sin(tm * 3) * 20, 0, 0);
                if (!self.far && Math.random() < dt * 3) self.burst(ex.getPosition().x + Math.sin(a) * 1.6, 0.4, ex.getPosition().z + Math.cos(a) * 1.6, 1, 'dust');
            } else if (v.s === 3 && crI < 1) {                                          // bina inşası: kule vinç yük taşır
                var cr = self.cons.crane[crI++]; if (!cr.enabled) cr.enabled = true; cr.setLocalPosition(p.x - p.w / 2 + 1.6, 0, p.z - p.d / 2 + 1.6);
                cr.jib.setLocalEulerAngles(0, 20 + Math.sin(tm * 0.35) * 55, 0); cr.tr.setLocalPosition(2.5 + (Math.sin(tm * 0.6) * 0.5 + 0.5) * 4.5, 0, 0);
            }
        });
        for (; exI < 2; exI++) if (this.cons.ex[exI].enabled) this.cons.ex[exI].enabled = false; if (crI < 1 && this.cons.crane[0].enabled) this.cons.crane[0].enabled = false;
    };
    G.syncParcels = function (init) {
        var d = this.sim.D, self = this; if (!this.parcels) return;
        this.parcels.forEach(function (o) {
            var st = pst(d, o.p.id), prev = o.st, pn = self.pan || { x: 0, z: 0 }, rx = Math.abs(pn.x - o.p.x), rz = Math.abs(pn.z - o.p.z), lim = (self.zoom || 20) * 1.05 + o.p.w / 2 + 4, vis = init || !self.pan || (rx < lim && rz < lim);
            if (st === prev && vis === o.vis) return; o.vis = vis; o.st = st;
            o.lock.enabled = vis && st < 2; o.road.enabled = vis && st >= 1; o.slab.enabled = vis && st >= 2; o.built.enabled = vis && st >= 3;
            if (st === prev) return;
            if (st === 4 && o.p.use === 'for' && !o.trees) o.wantTrees = 1;
            if (st !== 1) o.lock.setLocalScale(1, 1, 1); if (st !== 3) o.built.setLocalScale(1, 1, 1);
            if (!init && prev >= 0) {
                AUD.play(st === 4 ? 'claim' : 'buy'); self.burst(o.p.x, 0.5, o.p.z, st === 4 ? 22 : 14, 'dust');
                if (self.toast) self.toast(st === 1 ? o.p.n + ': arazi temizleniyor' : st === 2 ? o.p.n + ' temizlendi · inşaata hazır' : st === 4 ? o.p.n + ' tamamlandı: ' + o.p.fxT : '', st >= 2);
            }
        });
    };
    G.parcelTrees = function (o) {
        o.trees = 1; o.wantTrees = 0; var rn2 = RNG(551), nn = 0, gg = 0, pts = [], self = this;
        while (nn < 12 && gg++ < 600) { var tx = o.p.x - o.p.w / 2 + 1.5 + rn2() * (o.p.w - 3), tz = o.p.z - o.p.d / 2 + 2.2 + rn2() * (o.p.d - 3.6), ok = true; for (var ti = 0; ti < pts.length && ok; ti++) if (Math.hypot(pts[ti][0] - tx, pts[ti][1] - tz) < 2.2) ok = false; if (ok) { pts.push([tx, tz]); self.makeTree(tx, tz, self.trees.length); nn++; } }
    };
    G.stepParcels = function (dt) {
        var d = this.sim.D, self = this, ci = 0, tt = (this.time || 0); this.parcels.forEach(function (o) {
            if (o.wantTrees && self.trees.length) self.parcelTrees(o);
            var v = d.parcels[o.p.id]; if (!v || (v.s !== 1 && v.s !== 3) || o.vis === false) return;
            for (var k = 0; k < 3 && ci < self.crew.length; k++, ci++) {
                var f = self.crew[ci], p = o.p, a = tt * 0.45 + k * 2.1; f.enabled = true;
                if (v.s === 1) { f.setLocalPosition(p.x + Math.cos(a) * (p.w / 2 - 1.8), 0, p.z + Math.sin(a) * (p.d / 2 - 1.5)); f.setLocalEulerAngles(0, -a * 57.3 + 180, 0); }
                else { f.setLocalPosition(p.x - 2.4 + k * 2.4, 0, p.z + p.d / 2 - 1.1); f.setLocalEulerAngles(0, 0, 0); }
                f.arm.setLocalEulerAngles(Math.sin(tt * 7 + k * 1.7) * 55 + 20, 0, 0);
            }
        }); for (; ci < this.crew.length; ci++) this.crew[ci].enabled = false;
        this.parAcc += dt; var puff = this.parAcc > 0.9; if (puff) this.parAcc = 0;
        this.parcels.forEach(function (o) {
            var v = d.parcels[o.p.id]; if (!v || (v.s !== 1 && v.s !== 3)) return; var pr = 1 - v.t / Math.max(1, v.tot);
            if (v.s === 1) o.lock.setLocalScale(1, Math.max(0.15, 1 - 0.85 * pr), 1); else o.built.setLocalScale(1, Math.max(0.03, pr), 1);
            if (puff) self.puff(o.p.x + (Math.random() - 0.5) * o.p.w * 0.8, 0.3, o.p.z + (Math.random() - 0.5) * o.p.d * 0.8);
        });
    };
    // Tek malzemeli figür parçası: renkler köşe rengiyle verilir, böylece her parça tek çizim çağrısıdır
    G.figPart = function () {
        var M = this.M, b = this.B();
        if (!M.fig) { M.fig = M.white.clone(); M.fig.diffuse = new pc.Color(1, 1, 1); M.fig.diffuseMap = null; M.fig.vertexColorGamma = true; M.fig.gloss = 0.22; M.fig.update(); }
        return { b: b, a: function (kind, hex, p, s, rot) { var c = new pc.Color().fromString(hex); b.tint = [c.r, c.g, c.b]; b.add(kind, M.fig, p, s, rot); return this; }, build: function (n, sh) { b.tint = null; return b.build(n, sh); } };
    };
    // Baret: kubbe, sırt çizgisi, önde siperlik
    G.figHat = function (f, hex, k) {
        k = k || 1; f.a('ball', hex, [0, 1.62, -0.01], [0.39 * k, 0.32 * k, 0.42 * k]); f.a('box', hex, [0, 1.735, -0.01], [0.07, 0.11 * k, 0.32 * k]); f.a('cyl', hex, [0, 1.605, 0.05], [0.42 * k, 0.035, 0.5 * k]); return f;
    };
    G.figBody = function (o) {
        var f = this.figPart(), w = o.bw, dp = o.stout ? 0.34 : 0.27, i;
        f.a('cyl', o.pants, [0, 0.8, 0], [w * 0.92, 0.2, dp * 0.98]); f.a('cyl', '#3b2a1c', [0, 0.87, 0], [w * 0.97, 0.06, dp * 1.06]); f.a('box', '#c9b26a', [0, 0.87, dp * 0.52], [0.07, 0.055, 0.03]);
        f.a('cyl', o.vest, [0, 1.07, 0], [w, 0.38, dp * 1.08]); f.a('ball', o.vest, [0, 1.25, 0], [w * 1.06, 0.26, dp * 1.12]);                    // yelek gövdesi, omuzlar
        f.a('cyl', '#f1efda', [0, 1.0, 0], [w * 1.03, 0.045, dp * 1.12]); f.a('cyl', '#f1efda', [0, 1.13, 0], [w * 1.03, 0.045, dp * 1.12]);        // reflektör şeritler
        [-1, 1].forEach(function (q) { f.a('box', '#f1efda', [q * w * 0.27, 1.23, dp * 0.47], [0.045, 0.2, 0.05], [-14, 0, 0]); f.a('box', '#f1efda', [q * w * 0.27, 1.23, -dp * 0.47], [0.045, 0.2, 0.05], [14, 0, 0]); });
        f.a('box', o.shirt, [0, 1.28, dp * 0.42], [0.1, 0.16, 0.07], [-14, 0, 0]); f.a('cyl', o.skin, [0, 1.36, 0], [0.13, 0.12, 0.13]);
        f.a('ball', o.skin, [0, 1.52, 0.01], [0.33, 0.35, 0.33]); f.a('ball', o.skin, [0, 1.5, 0.18], [0.055, 0.06, 0.06]);                         // baş, burun
        [-1, 1].forEach(function (q) { f.a('ball', o.skin, [q * 0.165, 1.51, 0], [0.05, 0.08, 0.06]); f.a('ball', '#1c1a1a', [q * 0.065, 1.54, 0.158], [0.042, 0.055, 0.03]); });
        f.a('ball', o.hair, [0, 1.5, -0.055], [0.345, 0.28, 0.27]); if (o.fem) { f.a('ball', o.hair, [0, 1.43, -0.19], [0.15, 0.17, 0.14]); f.a('cap', o.hair, [0, 1.3, -0.215], [0.1, 0.13, 0.09]); }
        if (o.beard) { f.a('ball', o.hair, [0, 1.42, 0.075], [0.27, 0.17, 0.2]); f.a('box', o.hair, [0, 1.465, 0.165], [0.13, 0.025, 0.03]); }
        if (!o.noHat) this.figHat(f, o.hat || '#f2c62b'); if (o.more) o.more(f); return f.build('wBody', true);
    };
    G.figLeg = function (o) { var f = this.figPart(); f.a('cap', o.pants, [0, -0.27, 0], [0.165, 0.32, 0.18]); f.a('cyl', '#4a3322', [0, -0.52, 0], [0.165, 0.16, 0.175]); f.a('ball', '#4a3322', [0, -0.625, 0.055], [0.17, 0.15, 0.3]); f.a('box', '#1d1a18', [0, -0.685, 0.045], [0.155, 0.04, 0.27]); return f.build('leg', true); };
    G.figArm = function (o) { var f = this.figPart(); f.a('cap', o.shirt, [0, -0.16, 0], [0.135, 0.21, 0.14]); f.a('cap', o.shirt, [0, -0.29, 0.01], [0.115, 0.13, 0.12]); f.a('ball', '#d9b56a', [0, -0.44, 0.015], [0.125, 0.14, 0.13]); return f; };
    G.makeWorker = function (i) {
        var M = this.M, self = this;
        // karakter çeşitliliği: ten, yelek, pantolon, saç/sakal, boy ve yapı kişiye göre değişir
        var V = { skin: ['#e8b78e', '#c98f66', '#8d5a3a', '#f0cba8', '#6b4128'], vest: ['#f07f16', '#2f74c4', '#36984d', '#f0a51c', '#d8472c', '#e9d22c'],
            pants: ['#33425c', '#3f5068', '#5a4a3a', '#34393f'], hair: ['#2b1d14', '#5a3a22', '#c9a45a', '#8a8a8a', '#a8431f'], shirt: ['#3c5a86', '#7a3b2c', '#5f6b52', '#c9c2ae', '#454c55'] };
        var hs = function (n) { return Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1; };
        var vest = V.vest[Math.floor(hs(1) * V.vest.length)], skin = V.skin[Math.floor(hs(2) * V.skin.length)], pants = V.pants[Math.floor(hs(3) * V.pants.length)], hair = V.hair[Math.floor(hs(4) * V.hair.length)];
        var fem = hs(5) < 0.3, beard = !fem && hs(6) < 0.4, stout = !fem && hs(7) < 0.3, hgt = 0.93 + hs(8) * 0.15;
        var w = { root: new pc.Entity('worker'), state: 'seek', t: 0, tree: null, mode: 0, hits: 0, strike: 0, x: -9 + (i % 3) * 0.7, z: -1.6 + (i % 4) * 0.5, yaw: 0, phase: i * 0.7, carry: null };
        var o = { noHat: true, bw: fem ? 0.38 : stout ? 0.5 : 0.43, stout: stout, fem: fem, beard: beard, vest: vest, pants: pants, skin: skin, hair: hair, shirt: V.shirt[Math.floor(hs(9) * V.shirt.length)] };
        w.root.addChild(this.figBody(o)); w.hgt = hgt; w.root.setLocalScale(hgt, hgt, hgt);
        w.legs = [-0.1, 0.1].map(function (lx) { var e = self.figLeg(o); e.setLocalPosition(lx, 0.72, 0); w.root.addChild(e); return e; });
        w.arms = [-1, 1].map(function (q) { var e = self.figArm(o).build('arm', true); e.setLocalPosition(q * (o.bw / 2 + 0.055), 1.27, 0); w.root.addChild(e); return e; });   // omuzdan eklemli kollar
        var ab = this.B(); ab.add('box', M.post, [0, 0, 0.32], [0.05, 0.05, 0.7]); ab.add('box', M.axeHead, [0, 0, 0.68], [0.04, 0.22, 0.18]);
        w.axe = ab.build('axe', true); w.axe.setLocalPosition(0.3, 1.1, 0.05); w.root.addChild(w.axe);
        // motorlu araçlar: tier 1 motorlu testere, 2 endüstriyel kesici, 3 otomatik hasat kolu (aynı elde, aynı eksende döner)
        var tb1 = this.B(); tb1.add('box', M.cone, [0, 0, 0.26], [0.13, 0.15, 0.3]); tb1.add('box', M.metalDark, [0, 0, 0.58], [0.04, 0.07, 0.42]); tb1.add('box', M.steel, [0, 0.045, 0.58], [0.015, 0.02, 0.4]); tb1.add('box', M.post, [0, 0.12, 0.2], [0.05, 0.1, 0.05]);
        var tb2 = this.B(); tb2.add('box', M.yellow, [0, 0, 0.3], [0.18, 0.2, 0.4]); tb2.add('box', M.metalDark, [0, 0, 0.78], [0.05, 0.1, 0.62]); tb2.add('box', M.steel, [0, 0.06, 0.78], [0.02, 0.03, 0.6]); tb2.add('box', M.hazard, [0, 0.11, 0.3], [0.19, 0.03, 0.4], [0, 0, 0], [3, 1]); tb2.add('box', M.post, [0, 0.17, 0.22], [0.06, 0.14, 0.06]);
        var tb3 = this.B(); tb3.add('box', M.yellow, [0, 0, 0.35], [0.2, 0.18, 0.55]); tb3.add('box', M.steel, [0, 0.12, 0.7], [0.08, 0.08, 0.5], [-18, 0, 0]); tb3.add('box', M.cone, [0, 0, 0.98], [0.34, 0.2, 0.26]); tb3.add('cyl', M.metalDark, [0, 0, 1.12], [0.55, 0.05, 0.55], [0, 0, 90]); tb3.add('box', M.hazard, [0, -0.1, 0.35], [0.21, 0.04, 0.55], [0, 0, 0], [4, 1]);
        // göreve göre kıyafet/ekipman: baret rengi, kulaklık, gözlük, kep, kayıt tahtası, alet kemeri
        if (!M.capB) { M.capB = M.white.clone(); M.capB.diffuse = new pc.Color().fromString('#2f5f9e'); M.capB.update(); }
        var ac = w.acc = {}, ab3;
        ac.hatY = this.figHat(this.figPart(), '#f2c62b', 1.05).build('aHatY', true); ac.hatW = this.figHat(this.figPart(), '#f4f2ea', 1.05).build('aHatW', false); ac.hatO = this.figHat(this.figPart(), '#ee6a1f', 1.05).build('aHatO', false);
        ac.cap = this.figHat(this.figPart(), '#2f5f9e', 1.06).build('aCap', false);
        ab3 = this.B(); ab3.add('cyl', M.metalDark, [-0.19, 1.51, 0], [0.13, 0.08, 0.13], [0, 0, 90]); ab3.add('cyl', M.metalDark, [0.19, 1.51, 0], [0.13, 0.08, 0.13], [0, 0, 90]); ab3.add('box', M.metalDark, [0, 1.66, 0], [0.34, 0.03, 0.03]); ac.ear = ab3.build('aEar', false);
        ab3 = this.B(); ab3.add('box', M.glass, [0, 1.54, 0.165], [0.24, 0.08, 0.04]); ab3.add('box', M.metalDark, [0, 1.52, 0.0], [0.31, 0.02, 0.02]); ac.gog = ab3.build('aGog', false);
        ab3 = this.B(); ab3.add('box', M.metalDark, [0, 0.84, 0], [0.45, 0.07, 0.29]); ab3.add('box', M.steel, [0.24, 0.72, 0.02], [0.06, 0.22, 0.1]); ab3.add('box', M.post, [-0.22, 0.74, 0.02], [0.08, 0.2, 0.08]); ac.belt = ab3.build('aBelt', false);
        ab3 = this.B(); ab3.add('box', M.white, [0, -0.38, 0.17], [0.22, 0.02, 0.3]); ab3.add('box', M.post, [0, -0.39, 0.17], [0.2, 0.01, 0.28]); ac.clip = ab3.build('aClip', false);
        Object.keys(ac).forEach(function (k) { ac[k].enabled = false; if (k === 'clip') w.arms[0].addChild(ac[k]); else w.root.addChild(ac[k]); });
        w.tools = [w.axe]; [tb1, tb2, tb3].forEach(function (tb, ti) { var te2 = tb.build('tool' + (ti + 1), true); te2.setLocalPosition(0.3, 1.1, 0.05); te2.enabled = false; w.root.addChild(te2); w.tools.push(te2); });
        w.carry = new pc.Entity('bundle');                                        // 3 kütüklük demet
        [[0, 0, 0], [0, 0.2, 0.17], [0, 0.2, -0.17]].forEach(function (o) { var l = self.logT.clone(); l.enabled = true; l.setLocalScale(0.5, 0.5, 0.5); l.setLocalPosition(o[0], o[1], o[2]); w.carry.addChild(l); });
        w.carry.enabled = false; w.carry.setLocalPosition(0, 0.95, 0.42); w.root.addChild(w.carry);
        w.pcarry = new pc.Entity('pbundle'); [0, 0.1, 0.2].forEach(function (y) { var pl = self.plankT.clone(); pl.enabled = true; pl.setLocalPosition(0, y, 0); pl.setLocalEulerAngles(0, 90, 0); pl.setLocalScale(0.8, 1, 0.8); w.pcarry.addChild(pl); });
        w.pcarry.enabled = false; w.pcarry.setLocalPosition(0, 0.95, 0.42); w.root.addChild(w.pcarry);
        w.fresh = (this.time || 0) < 2; this.put(w.root, w.x, 0, w.z); this.workers.push(w);
        return w;
    };

    // ---- Kamera ----
    G.initCamera = function () {
        var a = Math.max(0.3, window.innerWidth / Math.max(1, window.innerHeight));
        this.zMin = 5.5; this.zMax = Math.max(16, 21 / a); this.zoom = this.zoomT = clamp(Math.max(10, 14.5 / a), this.zMin, this.zMax);
        this.pan = new pc.Vec3(0, 0, 0); this.home = a > 1 ? new pc.Vec3(-5, 0, -5.5) : new pc.Vec3(-3, 0, -2.2);
        this.back = this.cam.forward.clone().mulScalar(-80);
        this.applyCamera();
    };
    G.applyCamera = function () {
        var a = Math.max(0.3, window.innerWidth / Math.max(1, window.innerHeight));
        this.zMax = Math.max(16, 21 / a);
        this.zoomT = clamp(this.zoomT, this.zMin, this.zMax);
        var f = clamp((this.zMax - Math.min(this.zoom, this.zoomT)) / (this.zMax - this.zMin), 0, 1);
        var hx = 69 * Math.min(1, f * 2.2) + 2, hz = 28 * f + 1;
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
                    var upp = 2 * self.zoom / canvas.clientHeight * (AUD.set.cam || 1), c = self.cam;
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
        var zone = this.pickZone(a, dir); if (zone) { this.selectZone(zone); return; }          // önce yönetim nesneleri
        this.trees.forEach(function (t) {
            if (t.regrow > 0) return;
            var p = new pc.Vec3(t.x, 2.2 * t.sc, t.z), v = p.clone().sub(a), k = v.dot(dir), dist = v.sub(dir.clone().mulScalar(k)).length();
            if (dist < 1.7 && dist < bd) { bd = dist; best = t; }
        });
        if (best) { this.felled(best); this.sim.chop(); AUD.play('chop'); this.refreshHud(); }
    };
    // ---- Etkileşimli nesneler: her birinin benzersiz kimliği (id) ve dokunma alanı (küre) var ----
    G.zoneList = function () {
        var L = [{ id: 'obj-storage', k: 'storage', c: [12.4, 1.6, 0.6], r: 2.8 }, { id: 'obj-saw', k: 'saw', c: [3.5, 1.8, 0], r: 2.6 },
            { id: 'obj-axe', k: 'axe', c: [-9.8, 1.6, -0.6], r: 1.5 }, { id: 'obj-staff', k: 'workers', c: [-11.0, 0.6, -2.4], r: 1.5 }, { id: 'obj-dock', k: 'truck', c: [12.4, 0.9, 5.6], r: 2.0 }], T = this.truck;
        L.push({ id: 'obj-planer', k: 'saw', c: [7.0, 1.2, 0], r: 1.3 }, { id: 'obj-kiln', k: 'saw', c: [7.6, 1.2, -3.2], r: 1.7 });
        if (this.sim.D.packStation) L.push({ id: 'obj-pack', k: 'storage', c: [8.0, 1.0, 2.6], r: 1.4 });
        for (var fz in this.fac) if (!(this.sim.D.fac[fz].st === 0 && this.sim.facReq(fz))) L.push({ id: 'obj-fac-' + fz, k: 'fac:' + fz, c: [this.fac[fz].px, 1.6, this.fac[fz].pz], r: 3.6 });
        if (this.parcels) this.parcels.forEach(function (o) { if (o.st >= 0 && o.st < 3) L.push({ id: 'obj-parcel-' + o.p.id, k: 'parcel:' + o.p.id, c: [o.p.x, 1.4, o.p.z], r: Math.min(o.p.w, o.p.d) / 2.1 }); });
        if (this.truckE && this.truckE.enabled) L.push({ id: 'obj-truck', k: 'truck', c: [T.x - 0.6, 1.4, this.truckE.getPosition().z], r: 2.7 });
        if (this.xs) this.xs.forEach(function (x, k) { if (x.root.enabled) L.push({ id: 'obj-saw' + (k + 2), k: 'saw', c: [x.px, 1.2, x.pz], r: 1.6 }); });
        this.workers.forEach(function (w, i) { if (w.root.enabled) L.push({ id: 'obj-worker' + i, k: 'workers', c: [w.x, 1.0, w.z], r: 1.0, bias: 0.6, w: w }); });
        return L;
    };
    G.pickZone = function (a, dir) {                                                       // ışın - küre testi; en yakın (yarıçapa göre) nesne seçilir
        var best = null, bs = 1;
        this.zoneList().forEach(function (z) {
            var v = new pc.Vec3(z.c[0], z.c[1], z.c[2]).sub(a), k = v.dot(dir), d = v.sub(dir.clone().mulScalar(k)).length(), sc = d / z.r * (z.bias || 1);
            if (sc < bs) { bs = sc; best = z; }
        });
        return best;
    };
    G.selectZone = function (z) {                                                          // seçim: görünür işaret yok, doğrudan yönetim penceresi
        this.sel = z; AUD.play('open'); if (this.openUp) this.openUp(z.k);
        try { if (navigator.vibrate && AUD.set.vib) navigator.vibrate(8); } catch (e) { /* titreşim yok */ }
    };
    G.felled = function (t) { t.regrow = this.REGROW; t.chop = 0; t.claim = null; this.burst(t.x, 0.7, t.z, 6, true); };

    // ===================== Güncelleme ve animasyonlar =====================
    G.update = function (dt, raw) {
        var s = this.sim, d = s.D;
        s.tick(Math.min(raw, 1));                       // üretim mantığı (değişmedi)
        this.saveTimer += dt; this.hudTimer += dt; this.time = (this.time || 0) + dt;
        if (this.windMats) for (var wi = 0; wi < this.windMats.length; wi++) this.windMats[wi].setParameter('uWind', this.time);
        if (this.saveTimer > 10) { this.saveTimer = 0; save(d); }
        if (this.hudTimer > 0.2) { this.hudTimer = 0; this.refreshHud(); this.syncParcels(false); if (this.sim.resDone) { var rr = RES.filter(function (q) { return q.id === this.sim.resDone; }, this)[0]; this.sim.resDone = ''; if (rr && this.toast) { this.toast('Araştırma tamamlandı: ' + rr.n + ' Sv ' + this.sim.D.res[rr.id]); AUD.play('claim'); } } }
        if (this.tweenMoney) this.tweenMoney(dt);
        this.REGROW = d.toolPlant ? 5.5 : 9; this.zoom += (this.zoomT - this.zoom) * Math.min(1, dt * 10); this.applyCamera(); this.far = this.zoom > 22; var vf = this.dev.deviceType !== 'webgpu' && this.zoom > this.zMin + (this.zMax - this.zMin) * 0.7; if (vf !== this.vfar) { this.vfar = vf; this.sun.light.castShadows = !vf; }
        if (this.far !== this.farShadow) { this.farShadow = this.far; var fs = this.far; (this.workers || []).forEach(function (w) { w.root.find(function (e) { if (e.render && e.name !== 'wBody') e.render.castShadows = !fs; return false; }); }); }
        if (d.ordersDone > this.lastOrders) { this.lastOrders = d.ordersDone; this.orderTruck = true; AUD.play('claim'); this.popup('Sipariş tamam! +$' + fmt(this.sim.lastClaim || this.lastReward), 3.5, 4.8, 2.2, '#9ff0b0'); this.burst(3.6, 2.4, 1.9, 6, 'spark'); if (this.onOrderDone) this.onOrderDone(this.sim.lastClaim || this.lastReward); }
        this.lastReward = d.orderReward;
        if (d.questIndex > this.lastQuest) { var qd = s.lastQ; this.lastQuest = d.questIndex; if (qd) { this.popup('Görev tamam! +$' + fmt(qd.reward), 3.5, 6.0, 0, '#ffe27a'); if (this.onQuestDone) this.onQuestDone(qd.reward, qd.text); } }
        this.adapt(raw); AUD.update(s.sawActive);
        this.spawnVisuals(dt); this.applyTiers();
        this.animBelts(dt); this.animMachines(dt); this.animFacilities(dt); this.animCarts(dt); this.animVeh(dt); this.animWheels(); this.animTrees(dt); this.animWorkers(dt); this.animSaw(dt);
        this.animTruck(dt); this.animCons(dt); this.animStacks(dt); this.animParts(dt); this.dayNight(dt); this.animPops(dt);
        if (this.parcels) this.stepParcels(dt);
    };

    // Uyarlanabilir kalite: kare süresi uzarsa çözünürlük ve gölge kalitesi düşer
    // Ultra: köşe gölgesi (SSAO) + parlama + renk. Açılırken oyun çökerse sonraki açılışta kendini 'Yüksek'e alır; kare hızı düşerse kapanır.
    G.setUltra = function (on) {
        var self = this, KEY = 'WoodEmpireUltraTry', f = this.cf;
        function rm() { try { localStorage.removeItem(KEY); } catch (e) { /* yok */ } }
        if (!on) { clearTimeout(this.cfT); if (f) { rm(); this.cf = null; try { f.destroy(); } catch (e) { /* yok */ } if (pc.TONEMAP_ACES2 !== undefined) this.cam.camera.toneMapping = pc.TONEMAP_ACES2; } return; }
        if (f || !this.cam || !pc.CameraFrame || !this.dev.textureHalfFloatRenderable || this.dev.deviceType === 'webgpu') return;
        try {
            if (localStorage.getItem(KEY)) { rm(); AUD.set.gfx = 'high'; return; }
            localStorage.setItem(KEY, '1');
            f = this.cf = new pc.CameraFrame(this.app, this.cam.camera);
            f.rendering.toneMapping = pc.TONEMAP_ACES2; f.rendering.samples = 4;
            f.ssao.type = pc.SSAOTYPE_LIGHTING; f.ssao.radius = 1.6; f.ssao.intensity = 0.55; f.ssao.power = 3; f.ssao.samples = 8; f.ssao.blurEnabled = true; f.ssao.scale = 0.5;
            f.bloom.intensity = 0.012; f.bloom.blurLevel = 5; f.grading.enabled = true; f.grading.saturation = 1.08; f.grading.contrast = 1.05; f.grading.brightness = 1.03;
            f.vignette.intensity = 0.35; f.vignette.inner = 0.6; f.vignette.outer = 1.4; f.update();
            this.cfT = setTimeout(rm, 6000);
        } catch (e) { this.cf = null; rm(); AUD.set.gfx = 'high'; }
    };
    G.applyGfx = function () {                         // grafik kalitesi ayarı: 'auto' dışında sabit
        var g = AUD.set.gfx; this.setUltra(g === 'ultra'); if (g === 'ultra') g = 'high'; if (g === 'auto' || !this.dev || !this.sun) return;
        var dpr = window.devicePixelRatio || 1;
        this.dev.maxPixelRatio = g === 'high' ? Math.min(dpr, 2) : g === 'med' ? Math.min(dpr, 1.5) : 1;
        this.sun.light.shadowResolution = g === 'high' ? 2048 : 1024; this.sun.light.shadowDistance = g === 'low' ? 60 : 90;
        this.qLevel = g === 'high' ? 0 : g === 'med' ? 1 : 2; this.app.resizeCanvas();
    };
    G.buildExtraSaws = function () {                  // ek testere istasyonları: genişleme sahasında görünür
        var M = this.M, self = this, i, k; this.xs = [];
        for (k = 0; k < 2; k++) {
            var root = new pc.Entity('xsaw' + k), b = this.B(), px = 0.2 + k * 4.6, pz = -10.4;
            b.add('box', M.metalDark, [0, 0.42, 0], [2.6, 0.84, 1.1]); b.add('box', M.steel, [0, 0.9, 0], [2.8, 0.1, 1.3]);
            b.add('cyl', M.steel, [-1.0, 1.5, 0.7], [0.14, 1.3, 0.14]); b.add('cyl', M.steel, [1.0, 1.5, 0.7], [0.14, 1.3, 0.14]);
            b.add('box', M.hazard, [0, 0.55, 0.57], [2.5, 0.16, 0.05], [0, 0, 0], [3, 1]); b.add('sph', M.beacon, [0, 2.4, 0], [0.2, 0.2, 0.2]);
            b.add('box', M.steel, [0, 1.0, -0.5], [2.8, 0.08, 0.08]);
            var body = b.build('xsawBody' + k, true); root.addChild(body);
            var bb = this.B(); bb.add('cyl', M.bladeTier, [0, 0, 0], [1.5, 0.05, 1.5], [90, 0, 0], [1, 1]); bb.add('cyl', M.metalDark, [0, 0, 0], [0.28, 0.12, 0.28], [90, 0, 0]);
            for (i = 0; i < 16; i++) { var a = i / 16 * 6.2832; bb.add('box', M.bladeTier, [Math.cos(a) * 0.77, Math.sin(a) * 0.77, 0], [0.13, 0.1, 0.045], [0, 0, a * 57.3 + 25]); }
            var bl = bb.build('xsawBlade' + k, true); root.addChild(bl); bl.setLocalPosition(0, 1.5, 0);
            this.put(root, px, 0, pz); root.enabled = false; this.xs.push({ root: root, blade: bl, px: px, pz: pz });
        }
    };

    // planya, kurutma fırını ve paketleme istasyonu: üretime bağlı çalışır, arızada durur
    G.buildMachines = function () {
        var M = this.M, i, b, R = {}; this.mach = R;
        M.lampOk = M.screen.clone(); M.lampOk.emissive = new pc.Color(0.2, 1, 0.45); M.lampOk.emissiveIntensity = 2; M.lampOk.update();
        // PAKETLEME İSTASYONU (Paketleme tesisi alınınca görünür): masa + bağlama kolu + paket
        b = this.B();
        b.add('box', M.metalDark, [0, 0.4, 0], [1.9, 0.8, 1.1]); b.add('box', M.steel, [0, 0.84, 0], [2.0, 0.08, 1.2]);
        b.add('box', M.steel, [-0.8, 1.35, 0], [0.12, 1.0, 0.12]); b.add('box', M.steel, [0.8, 1.35, 0], [0.12, 1.0, 0.12]);
        b.add('box', M.steel, [0, 1.85, 0], [1.8, 0.12, 0.3]); b.add('box', M.tape, [0, 0.9, 0.6], [1.9, 0.05, 0.05]);
        R.pack = this.put(b.build('packst', true), 8.0, 0, 2.6); R.pack.enabled = false;
        var bd = this.B(); bd.add('box', M.pallet, [0, 0, 0], [0.9, 0.34, 0.6]); bd.add('box', M.timber, [0, 0.0, 0], [0.92, 0.28, 0.62]); bd.add('box', M.tape, [-0.2, 0.0, 0], [0.05, 0.36, 0.64]); bd.add('box', M.tape, [0.2, 0.0, 0], [0.05, 0.36, 0.64]);
        R.bundle = this.put(bd.build('bundle', false), 8.0, 1.05, 2.6); R.bundle.enabled = false;
        R.arm = this.put(this.B().add('box', M.hazard, [0, 0, 0], [0.5, 0.1, 0.1], [0, 0, 0], [2, 1]).build('packarm', false), 8.0, 1.75, 2.6); R.arm.enabled = false;
        R.pkLamp = this.put(this.B().add('sph', M.lampOk, [0, 0, 0], [0.14, 0.14, 0.14]).build('pklamp', false), 8.8, 2.0, 2.6); R.pkLamp.enabled = false;
        R.pt = 0; R.pk = 0;
        // testere seviye kitleri: Sv3 toz emiş + boru, Sv6 kontrol dolabı + ikaz lambası, Sv9 koruyucu çatı + altın şerit
        var SX = this.SAWX; R.sk = [];
        b = this.B(); b.add('cyl', M.steel, [0, 2.2, 0], [0.9, 1.6, 0.9]); b.add('cone', M.steel, [0, 0.9, 0], [0.9, 1.0, 0.9]); b.add('cyl', M.metalDark, [0, 3.2, 0], [0.3, 0.5, 0.3]); b.add('box', M.metalDark, [-1.0, 0.5, 0], [1.4, 0.3, 0.3]);
        R.sk.push(this.put(b.build('sawKit1', true), SX + 4.8, 0, 2.6));
        b = this.B(); b.add('box', M.metalDark, [0, 0.9, 0], [0.7, 1.8, 0.45]); b.add('box', M.screen, [0, 1.25, 0.24], [0.5, 0.36, 0.02]); b.add('box', M.yellow, [0, 1.75, 0.24], [0.6, 0.06, 0.02]); b.add('cyl', M.steel, [0, 1.95, 0], [0.08, 0.2, 0.08]); b.add('sph', M.beacon, [0, 2.15, 0], [0.22, 0.22, 0.22]);
        R.sk.push(this.put(b.build('sawKit2', true), SX - 2.4, 0, 1.2));
        b = this.B(); b.add('box', M.yellow, [0, 0, 0], [3.0, 0.1, 0.1]); [-1.3, 0, 1.3].forEach(function (x) { b.add('box', M.steel, [x, 0.18, 0], [0.14, 0.26, 0.14]); b.add('sph', M.lampG, [x, 0.38, 0], [0.18, 0.18, 0.18]); });
        R.sk.push(this.put(b.build('sawKit3', true), SX - 0.2, 2.62, 1.9));
        R.sk.forEach(function (e) { e.enabled = false; });
        // Kütük römorku (toolTrail): traktör + kütük yüklü römork, ormandan yığına gidip gelir
        var tr = new pc.Entity('trail'), tb = this.B();
        this.kTractor(tr, '#c4352b', 0.85); this.kAxle(tr, -1.05, 0.3, 0.46, 0.18); tb.add('box', M.metalDark, [0, 0.45, 0.0], [0.12, 0.1, 0.7]);
        tb.add('box', M.steel, [0, 0.55, -1.0], [0.8, 0.12, 1.6]); for (i = 0; i < 4; i++) tb.add('cyl', M.bark, [-0.28 + (i % 2) * 0.56, 0.85 + Math.floor(i / 2) * 0.34, -1.0], [0.36, 1.5, 0.36], [90, 0, 0]);
        tr.addChild(tb.build('trailB', true)); this.app.root.addChild(tr); tr.enabled = false; R.trail = tr; R.trT = 0;
        // Fidan dikme makinesi (toolPlant): fidan rafı + dikme kolu, yavaş tur atar
        var pl = new pc.Entity('planter'), pb = this.B();
        this.kTractor(pl, '#2f7a4a', 0.75); pb.add('box', M.metalDark, [0, 0.5, -0.5], [0.8, 0.12, 1.0]); this.kAxle(pl, -0.62, 0.24, 0.42, 0.15);
        for (i = 0; i < 6; i++) { pb.add('cyl', M.bark, [-0.28 + (i % 3) * 0.28, 0.75, -0.6 - Math.floor(i / 3) * 0.25], [0.05, 0.5, 0.05]); pb.add('sph', M.leafB || M.grassM || M.green, [-0.28 + (i % 3) * 0.28, 1.1, -0.6 - Math.floor(i / 3) * 0.25], [0.22, 0.22, 0.22]); }
        pl.addChild(pb.build('plantB', true)); this.app.root.addChild(pl); pl.enabled = false; R.planter = pl; R.plT = 0;
        // bayrak direği (depo önü) ve kuşlar
        b = this.B(); b.add('cyl', M.steel, [0, 2.2, 0], [0.09, 4.4, 0.09]); b.add('sph', M.yellow, [0, 4.45, 0], [0.16, 0.16, 0.16]); this.put(b.build('flagpole', true), 17.4, 0, 3.6);
        R.flag = this.put(this.B().add('box', M.red, [0.5, 0, 0], [1.0, 0.6, 0.03]).add('box', M.white, [0.5, 0, 0.0], [0.3, 0.14, 0.04]).build('flag', false), 17.4, 4.1, 3.6);
        R.birds = []; for (i = 0; i < 4; i++) { var be = this.B().add('box', M.metalDark, [0, 0, 0], [0.34, 0.03, 0.1]).add('box', M.metalDark, [0.14, 0.05, 0], [0.16, 0.03, 0.08], [0, 0, 20]).add('box', M.metalDark, [-0.14, 0.05, 0], [0.16, 0.03, 0.08], [0, 0, -20]).build('bird' + i, false); this.put(be, 0, 9, 0); R.birds.push({ e: be, ph: i * 1.7, r: 9 + i * 2.5, cx: 4 + i * 2, cz: -6 + i }); }
    };
    G.animMachines = function (dt) {
        var R = this.mach, s = this.sim, d = s.D, tm = this.time || 0, i, run = s.sawActive && !this.halt, planks = this.planksV, inZ = 0;
        if (!R) return;
        R.flag.setLocalEulerAngles(0, Math.sin(tm * 2.2) * 14, 0); R.flag.setLocalScale(1 + Math.sin(tm * 3) * 0.05, 1, 1);
        if (!this.far) for (i = 0; i < R.birds.length; i++) { var bd2 = R.birds[i], a = tm * (0.18 + i * 0.03) + bd2.ph; bd2.e.setPosition(bd2.cx + Math.cos(a) * bd2.r, 9 + Math.sin(a * 2) * 0.6, bd2.cz + Math.sin(a) * bd2.r * 0.6); bd2.e.setLocalEulerAngles(Math.sin(tm * 9 + i) * 18, -a * 57.3 - 90, 0); }
        var tOn = d.toolTrail > 0, pOn = d.toolPlant > 0;
        if (R.trail.enabled !== tOn) R.trail.enabled = tOn; if (R.planter.enabled !== pOn) R.planter.enabled = pOn;
        if (tOn) { R.trT = (R.trT + dt * 0.35) % 2; var tu = R.trT < 1 ? R.trT : 2 - R.trT, tf = tu * tu * (3 - 2 * tu); R.trail.setLocalPosition(-12.5 - tf * 5, 0, 8.6); R.trail.setLocalEulerAngles(0, R.trT < 1 ? 270 : 90, 0); }
        if (pOn) { R.plT += dt * 0.12; var pa = R.plT; R.planter.setLocalPosition(-13 + Math.cos(pa) * 2.4, 0, 11.3 + Math.sin(pa) * 0.9); R.planter.setLocalEulerAngles(0, 90 - pa * 57.3, 0); }
        var pk = d.packStation > 0; if (R.pack.enabled !== pk) { R.pack.enabled = pk; R.bundle.enabled = pk; R.arm.enabled = pk; R.pkLamp.enabled = pk; }
        if (pk) {
            var packers = (d.roles.packer || 0), act = run && packers > 0; R.pk = act ? Math.min(1, R.pk + dt * 3) : Math.max(0, R.pk - dt * 3);
            if (act) R.pt += dt * (0.6 + 0.2 * packers);
            var ph = R.pt % 1, press = Math.max(0, Math.sin(ph * Math.PI * 2)) * R.pk;
            R.arm.setLocalPosition(8.0, 1.75 - press * 0.6, 2.6); R.bundle.setLocalScale(1, 0.8 + 0.2 * (1 - press * 0.3), 1);
            R.bundle.setLocalPosition(8.0, 1.05, 2.6); R.bundle.enabled = act || R.pk > 0.05 || true;
            var lampOn = act && !this.halt; if (R.pkLamp.enabled !== lampOn) R.pkLamp.enabled = lampOn;
        }
    };
    // ===================== Sanayi tesisleri (3D): arsa → inşaat → çalışan tesis =====================
    G.PADPOS = { kiln: [24.5, -0.7], planer: [24.5, -9.6], ply: [35.5, -0.7], mdf: [35.5, -9.6], door: [46.5, -0.7], furn: [46.5, -9.6], pack: [57.5, -0.7], logi: [57.5, -9.6], exp: [68.5, -5.2] };
    G.mkStack = function (name, mat, w, h, dd) {                                     // palet üstünde tahta istifi (yüksekliği stoğa göre ölçeklenir)
        var M = this.M, root = new pc.Entity(name), b = this.B(); b.add('box', M.pallet, [0, 0.1, 0], [w + 0.1, 0.16, dd + 0.1]);
        var pile = this.B(); for (var r = 0; r < 6; r++) pile.add('box', mat, [0, 0.0 + r * (h / 6), 0], [w, h / 6 - 0.02, dd], [0, 0, 0], [1, 0.4]);
        var pe = pile.build(name + 'P', true); pe.setLocalPosition(0, 0.2 + h / 12, 0); root.addChild(b.build(name + 'B', true)); root.addChild(pe); root.pile = pe; root.pileH = h; return root;
    };
    G.mkFigure = function (vest, x, z) {                                              // inşaat işçisi (basit, çekiç sallar)
        var M = this.M, root = new pc.Entity('crew'), self = this, fc = this.figN = (this.figN || 0) + 1, o = { bw: 0.44, vest: ['#f07f16', '#2f74c4', '#36984d'][fc % 3], pants: ['#33425c', '#5a4a3a'][fc % 2], skin: ['#e8b78e', '#8d5a3a', '#c98f66'][fc % 3], hair: '#2b1d14', shirt: ['#7a3b2c', '#3c5a86', '#c9c2ae'][fc % 3], beard: fc % 2 === 0 };
        root.addChild(this.figBody(o)); [-0.1, 0.1].forEach(function (lx) { var l = self.figLeg(o); l.setLocalPosition(lx, 0.72, 0); root.addChild(l); });
        var oa = this.figArm(o).build('arm', true); oa.setLocalPosition(-0.275, 1.27, 0); root.addChild(oa);
        var ab = this.figArm(o); ab.a('box', '#7a5230', [0, -0.5, 0.25], [0.05, 0.05, 0.45]); ab.a('box', '#aab2b8', [0, -0.5, 0.48], [0.09, 0.2, 0.11]);
        var arm = ab.build('figA', true); arm.setLocalPosition(0.28, 1.3, 0); root.addChild(arm); root.arm = arm; root.setLocalPosition(x, 0, z); return root;
    };
    G.buildFacilities = function () {
        var M = this.M, self = this, F = this.fac = {};
        M.lampAm = M.beacon.clone(); M.lampAm.emissive = new pc.Color(1, 0.62, 0.1); M.lampAm.emissiveIntensity = 2.2; M.lampAm.update();
        M.kGlow = M.beacon.clone(); M.kGlow.emissive = new pc.Color(1, 0.5, 0.12); M.kGlow.emissiveIntensity = 1.3; M.kGlow.update();
        this.carts = [];
        [{ home: [21.2, 3.0], pts: [[21.2, 4.2], [15.9, 4.2], [15.9, 2.9]], from: 'depot', to: 'kiln' }, { home: [21.0, -7.9], pts: [[21.0, -5.15], [29.2, -5.15], [29.2, 2.5]], from: 'kiln', to: 'planer' }, { home: [31.0, 0.6], pts: [[31.0, -5.15], [32.0, -5.15], [32.0, -3.0]], from: 'planer', to: 'ply' }, { home: [30.8, -8.4], pts: [[30.8, -13.9], [31.5, -13.9], [31.5, -12.9]], from: 'shav', to: 'mdf' },
            { home: [52.9, -2.5], pts: [[52.9, -5.15], [57.0, -5.15], [57.0, -2.8]], from: 'door', to: 'pack' }, { home: [51.1, -7.5], pts: [[51.1, -5.15], [54.8, -5.15], [54.8, -2.8]], from: 'furn', to: 'pack' }, { home: [62.1, -2.5], pts: [[62.1, -5.15], [59.5, -5.15], [59.5, -7.4]], from: 'pack', to: 'logi' }, { home: [63.9, -7.6], pts: [[63.9, -5.15], [65.6, -5.15]], from: 'logi', to: 'exp' }, { home: [40.2, -2.6], pts: [[40.2, -5.15], [43.0, -5.15], [43.0, -8.0]], from: 'ply', to: 'furn' }, { home: [42.4, -2.8], pts: [[41.9, -1.2], [43.0, -1.2], [43.0, -0.6]], from: 'planer', to: 'door' }].forEach(function (c, i) {
            var cb = self.B(); self.kCart(self.kit(cb));
            var e = cb.build('tcart' + i, true); self.kAxle(e, 0.58, 0.2, 0.4, 0.15); self.kAxle(e, -0.6, 0.2, 0.4, 0.15); var ld = new pc.Entity('load'), lb = self.B(); [0, 1, 2].forEach(function (r) { lb.add('box', i ? M.timberP : M.timber, [0, 0.62 + r * 0.17, -0.3], [0.8, 0.15, 0.85], [0, 0, 0], [1, 0.4]); });
            ld.addChild(lb.build('tload' + i, true)); e.addChild(ld); e.ld = ld; ld.enabled = false; self.put(e, c.home[0], 0, c.home[1]); e.cfg = c; e.x = c.home[0]; e.z = c.home[1]; e.yaw = 0; e.i = 0; e.dir = 1; e.w = 0; e.go = false; e.hb = [0.99, 0.97, 0.47]; e.ci = i; self.carts.push(e);
        });
        FAC_IDS.forEach(function (id) {
            var p = self.PADPOS[id], root = new pc.Entity('fac_' + id); self.put(root, p[0], 0, p[1]);
            var o = { id: id, root: root, px: p[0], pz: p[1], cyc: [], steam: [], seen: -9 }; F[id] = o;
            self.buildSite(o); if (id === 'kiln') self.buildKiln(o); else if (id === 'planer') self.buildPlaner(o); else if (id === 'ply') self.buildPly(o); else if (id === 'mdf') self.buildMdf(o); else if (FAC[id].svc) self.buildSvc(o, id); else self.buildLine(o, id);
            o.bld.enabled = o.mach.enabled = o.site.enabled = false;
        });
    };
    G.buildSite = function (o) {                                                      // inşaat alanı: malzeme yığınları, iş makinesi, ekip, iskele
        var M = this.M, b = this.B(), s = new pc.Entity('site'); o.root.addChild(s); o.site = s;
        [-3.4, -1.7, 0, 1.7, 3.4].forEach(function (x) { b.add('box', M.post, [x, 0.5, 3.4], [0.1, 1.0, 0.1]); });
        b.add('box', M.hazard, [0, 0.85, 3.4], [6.9, 0.14, 0.04], [0, 0, 0], [10, 1]); b.add('box', M.hazard, [0, 0.55, 3.4], [6.9, 0.14, 0.04], [0, 0, 0], [10, 1]);
        b.add('box', M.pallet, [-3.0, 0.2, -2.7], [1.5, 0.3, 0.9]); b.add('box', M.timber, [-3.0, 0.5, -2.7], [1.4, 0.3, 0.8], [0, 0, 0], [1, 0.4]); b.add('box', M.timber, [-3.0, 0.78, -2.7], [1.3, 0.26, 0.7], [0, 0, 0], [1, 0.4]);
        b.add('box', M.brick, [3.1, 0.3, -2.7], [1.1, 0.6, 0.8]); b.add('box', M.brick, [3.2, 0.78, -2.7], [0.9, 0.36, 0.7]);
        [0, 1, 2].forEach(function (i) { b.add('cyl', M.steel, [3.1, 0.18 + i * 0.01, -1.4 + i * 0.28], [0.26, 2.2, 0.26], [0, 0, 90]); });
        b.add('sph', M.gravel, [-3.2, 0.2, 2.1], [1.8, 0.8, 1.6]); b.add('box', M.barrel, [2.9, 0.45, 2.4], [0.7, 0.9, 0.7]); b.add('box', M.white, [2.9, 0.95, 2.4], [0.5, 0.1, 0.5]);
        s.addChild(b.build('siteS', true));
        var eb = this.B(); this.kExc(this.kit(eb));
        var exc = eb.build('exc', true), ex = new pc.Entity('excR'); ex.addChild(exc); s.addChild(ex); ex.setLocalPosition(-1.4, 0, 0.8); ex.setLocalEulerAngles(0, 30, 0);
        var boom = new pc.Entity('boom'), bb = this.B(); bb.add('box', M.yellow, [0, 0.0, 0.8], [0.2, 0.22, 1.7]); boom.addChild(bb.build('boomB', true)); ex.addChild(boom); boom.setLocalPosition(-0.1, 1.0, 0.5);
        var stick = new pc.Entity('stick'), sb = this.B(); sb.add('box', M.yellow, [0, -0.3, 0.1], [0.16, 0.18, 1.1], [-20, 0, 0]); sb.add('box', M.steel, [0, -0.85, 0.5], [0.4, 0.3, 0.3]); stick.addChild(sb.build('stickB', true)); boom.addChild(stick); stick.setLocalPosition(0, 0, 1.6);
        o.boom = boom; o.stick = stick;
        o.crew = [this.mkFigure(M.vestA, -1.0, -1.0), this.mkFigure(M.vestB, 1.4, -1.6), this.mkFigure(M.vestC, 0.4, 2.2)]; o.crew.forEach(function (c) { s.addChild(c); });
        var sl = this.B(); sl.add('box', M.concrete, [0, 0.0, -0.6], [7.2, 0.2, 5.6]); o.slab = sl.build('slab', true); o.slab.setLocalPosition(0, 0.1, 0); s.addChild(o.slab);
        var sc = this.B(); [[-3.5, -3.0], [3.5, -3.0], [-3.5, 1.8], [3.5, 1.8], [0, 1.8], [0, -3.0]].forEach(function (c) { sc.add('cyl', M.steel, [c[0], 2.2, c[1]], [0.1, 4.4, 0.1]); });
        [1.0, 2.2, 3.4].forEach(function (y) { sc.add('box', M.post, [0, y, 1.8], [7.1, 0.07, 0.07]); sc.add('box', M.post, [-3.5, y, -0.6], [0.07, 0.07, 4.9]); sc.add('box', M.post, [3.5, y, -0.6], [0.07, 0.07, 4.9]); });
        [1.0, 2.2].forEach(function (y) { sc.add('box', M.timber, [-1.7, y + 0.05, 1.8], [1.8, 0.05, 0.5]); });
        o.scaf = sc.build('scaf', true); s.addChild(o.scaf);
    };
    G.hall = function (b, w, d, h, cz) {                                              // ortak: tuğla kaide + oluklu duvar + çatı
        var M = this.M;
        b.add('box', M.concrete, [0, 0.05, cz], [w + 0.5, 0.1, d + 0.5]); b.add('box', M.brick, [0, 0.35, cz], [w + 0.1, 0.5, d + 0.1]); b.add('box', M.wallGrey, [0, 0.6 + h / 2, cz], [w, h, d], [0, 0, 0], [w / 1.4, 1]);
        b.add('box', M.roofMetal, [0, 0.6 + h + 0.12, cz], [w + 0.5, 0.22, d + 0.5], [0, 0, 0], [w / 1.2, 1]); b.add('box', M.metalDark, [0, 0.6 + h + 0.28, cz + d / 2 + 0.2], [w + 0.5, 0.12, 0.08]);
    };
    G.buildKiln = function (o) {
        var M = this.M, b = this.B(), i, DX = [-2.1, 0, 2.1];
        o.bld = new pc.Entity('bld'); o.root.addChild(o.bld); o.mach = new pc.Entity('mach'); o.root.addChild(o.mach);
        this.hall(b, 7.0, 4.6, 3.0, -0.6); this.winFrame(b, 3.52, 2.5, -0.6, 1.0, 0.8, true); this.winFrame(b, -3.52, 2.5, -0.6, 1.0, 0.8, true);
        DX.forEach(function (x) { b.add('box', M.steel, [x - 0.92, 1.8, 1.72], [0.12, 2.5, 0.12]); b.add('box', M.steel, [x + 0.92, 1.8, 1.72], [0.12, 2.5, 0.12]); b.add('box', M.steel, [x, 3.1, 1.72], [2.0, 0.14, 0.12]); });
        b.add('box', M.roofMetal, [0, 4.0, -2.6], [6.6, 0.3, 0.3]); b.add('cyl', M.metalDark, [0, 4.05, -2.55], [0.34, 6.4, 0.34], [0, 0, 90]);
        b.add('box', M.steel, [3.25, 0.65, 2.0], [0.5, 1.3, 0.35]); b.add('box', M.screen, [3.25, 1.0, 2.19], [0.36, 0.28, 0.02]); b.add('box', M.tape, [3.25, 1.55, 2.19], [0.1, 0.1, 0.02]);
        DX.forEach(function (x) { b.add('cyl', M.metalDark, [x, 4.05, -0.6], [0.6, 0.7, 0.6]); b.add('cyl', M.steel, [x, 4.45, -0.6], [0.7, 0.08, 0.7]); });
        o.bld.addChild(b.build('kilnShell', true));
        var l2 = this.B(); l2.add('box', M.barrel, [0, 3.15, -0.6], [7.06, 0.3, 4.66]); l2.add('box', M.barrel, [-3.2, 1.6, 2.0], [0.22, 2.4, 0.2]); o.lv2 = l2.build('kLv2', true); o.bld.addChild(o.lv2);
        var l4 = this.B(); for (i = 0; i < 4; i++) l4.add('box', M.glass, [-2.3 + i * 1.5, 4.0, -1.5], [1.3, 0.06, 0.8], [-18, 0, 0]); o.lv4 = l4.build('kLv4', true); o.bld.addChild(o.lv4); o.lv4.setLocalPosition(0, 0.3, 0);
        o.door = []; o.glow = []; o.blank = []; o.lamp = []; o.cart = []; o.turb = [];
        for (i = 0; i < 3; i++) {
            var x = DX[i], db = this.B(); db.add('box', M.metalDark, [0, 1.15, 0], [1.7, 2.3, 0.1]); db.add('box', M.hazard, [0, 0.2, 0.06], [1.7, 0.2, 0.04], [0, 0, 0], [4, 1]); db.add('box', M.steel, [0.6, 1.1, 0.09], [0.08, 0.5, 0.06]);
            var de = db.build('kdoor' + i, true); o.mach.addChild(de); de.setLocalPosition(x, 0.6, 1.78); o.door.push(de);
            var ge = this.B().add('box', M.kGlow, [0, 1.15, 0], [1.55, 2.2, 0.02]).build('kglow' + i, false); o.mach.addChild(ge); ge.setLocalPosition(x, 0.6, 1.69); o.glow.push(ge);
            var be = this.B().add('box', M.wallGrey, [0, 1.15, 0], [1.7, 2.3, 0.08]).add('box', M.steel, [0, 1.15, 0.05], [1.5, 0.06, 0.02]).build('kblank' + i, true); o.mach.addChild(be); be.setLocalPosition(x, 0.6, 1.76); o.blank.push(be);
            var ls = [M.lampOk, M.lampAm, M.redLamp].map(function (mt, j) { var le = this.B().add('sph', mt, [0, 0, 0], [0.2, 0.2, 0.2]).build('klamp' + i + j, false); o.mach.addChild(le); le.setLocalPosition(x, 3.55, 1.85); le.enabled = false; return le; }, this); o.lamp.push(ls);
            var tb = this.B(); [0, 1, 2].forEach(function (r) { tb.add('box', M.timber, [0, 0.52 + r * 0.2, 0], [1.2, 0.18, 0.8], [0, 0, 0], [1, 0.4]); }); var tbd = this.B(); [0, 1, 2].forEach(function (r) { tbd.add('box', M.timberP, [0, 0.52 + r * 0.2, 0], [1.2, 0.18, 0.8], [0, 0, 0], [1, 0.4]); });
            var cart = new pc.Entity('kcart' + i), cb = this.B(); cb.add('box', M.pallet, [0, 0.35, 0], [1.4, 0.14, 0.95]); cb.add('box', M.tire, [-0.5, 0.18, 0.35], [0.2, 0.2, 0.12]); cb.add('box', M.tire, [0.5, 0.18, 0.35], [0.2, 0.2, 0.12]); cb.add('box', M.tire, [-0.5, 0.18, -0.35], [0.2, 0.2, 0.12]); cb.add('box', M.tire, [0.5, 0.18, -0.35], [0.2, 0.2, 0.12]);
            cart.addChild(cb.build('kcartB', true)); cart.wet = tb.build('kcartW', true); cart.dry = tbd.build('kcartD', true); cart.addChild(cart.wet); cart.addChild(cart.dry); o.mach.addChild(cart); cart.enabled = false; o.cart.push(cart);
            var tu = this.B(); for (var k = 0; k < 4; k++) tu.add('box', M.steel, [0, 0, 0], [0.6, 0.04, 0.12], [0, k * 45, 0]); var te = tu.build('kturb' + i, true); o.mach.addChild(te); te.setLocalPosition(x, 4.55, -0.6); o.turb.push(te);
        }
        o.inS = this.mkStack('kin', this.M.timber, 1.5, 1.4, 1.0); o.outS = this.mkStack('kout', this.M.timberP, 1.5, 1.4, 1.0); o.mach.addChild(o.inS); o.mach.addChild(o.outS); o.inS.setLocalPosition(-3.3, 0, 2.9); o.outS.setLocalPosition(3.3, 0, 2.9);
        for (i = 0; i < 6; i++) { var se = this.B().add('sph', M.smoke, [0, 0, 0], [1, 1, 1]).build('ksteam' + i, false); this.put(se, 0, 0, 0); se.enabled = false; o.steam.push({ e: se, t: i * 0.55, v: i % 3 }); }
    };
    G.buildPlaner = function (o) {
        var M = this.M, b = this.B(), i;
        o.bld = new pc.Entity('bld'); o.root.addChild(o.bld); o.mach = new pc.Entity('mach'); o.root.addChild(o.mach);
        b.add('box', M.concrete, [0, 0.05, -0.2], [7.7, 0.1, 6.0]); b.add('box', M.brick, [0, 0.35, -2.8], [7.3, 0.5, 0.3]); b.add('box', M.wallGrey, [0, 2.1, -2.8], [7.2, 3.0, 0.25], [0, 0, 0], [5, 1]);
        b.add('box', M.wallGrey, [-3.55, 2.1, -1.5], [0.25, 3.0, 2.6]); b.add('box', M.wallGrey, [3.55, 2.1, -1.5], [0.25, 3.0, 2.6]); this.winFrame(b, 3.45, 2.5, -1.5, 1.0, 0.8, true);
        b.add('box', M.roofMetal, [0, 3.72, -0.1], [7.9, 0.22, 6.0], [0, 0, 0], [6, 1]); b.add('box', M.metalDark, [0, 3.9, 2.92], [7.9, 0.12, 0.08]);
        [[-3.7, 2.7], [3.7, 2.7], [-3.7, 0.0], [3.7, 0.0]].forEach(function (p) { b.add('box', M.steel, [p[0], 1.9, p[1]], [0.2, 3.6, 0.2]); });
        b.add('box', M.signPlane, [0, 3.4, 2.78], [3.0, 0.5, 0.06], [0, 0, 0], [1, 1]);
        o.bld.addChild(b.build('planerShell', true));
        var l2 = this.B(); l2.add('box', M.barrel, [0, 3.45, -0.1], [7.94, 0.22, 6.04]); o.lv2 = l2.build('pLv2', true); o.bld.addChild(o.lv2);
        var l4 = this.B(); for (i = 0; i < 4; i++) l4.add('box', M.glass, [-2.4 + i * 1.6, 4.2, -1.2], [1.4, 0.06, 0.9], [-15, 0, 0]); o.lv4 = l4.build('pLv4', true); o.bld.addChild(o.lv4);
        var mb = this.B(); mb.add('box', M.steel, [0, 0.4, 0.9], [1.9, 0.8, 1.5]); mb.add('box', M.barrel, [0, 1.3, 0.9], [1.9, 0.95, 1.5]); mb.add('box', M.metalDark, [0, 1.15, 1.66], [1.2, 0.5, 0.02]); mb.add('box', M.yellow, [0, 1.84, 0.9], [1.95, 0.1, 1.55]);
        mb.add('box', M.steel, [1.35, 0.7, 1.85], [0.5, 1.4, 0.3]); mb.add('box', M.screen, [1.35, 1.0, 2.01], [0.34, 0.26, 0.02]);
        [[-3.0, -1.1], [1.2, 3.0]].forEach(function (r) { var cx = (r[0] + r[1]) / 2, w = r[1] - r[0]; mb.add('box', M.steel, [cx, 0.85, 0.9], [w, 0.1, 1.0]); mb.add('box', M.metalDark, [cx - w / 2 + 0.15, 0.4, 0.5], [0.12, 0.8, 0.12]); mb.add('box', M.metalDark, [cx + w / 2 - 0.15, 0.4, 1.3], [0.12, 0.8, 0.12]); for (var k = 0; k < 6; k++) mb.add('cyl', M.blade, [r[0] + 0.2 + k * (w - 0.4) / 5, 0.95, 0.9], [0.1, 0.95, 0.1], [90, 0, 0]); });
        o.mach.addChild(mb.build('planerM', true));
        o.feed = [-1, 1].map(function (sx) { var fe = this.B().add('cyl', M.blade, [0, 0, 0], [0.3, 1.4, 0.3], [90, 0, 0]).add('box', M.metalDark, [0, 0, 0], [0.06, 1.42, 0.06]).build('feed', true); o.mach.addChild(fe); fe.setLocalPosition(sx * 0.95, 1.15, 0.9); return fe; }, this);
        var si = this.B(); si.add('cyl', M.steel, [0, 1.7, -1.7], [1.3, 2.8, 1.3]); si.add('tcone', M.steel, [0, 0.45, -1.7], [1.3, 0.9, 1.3], [180, 0, 0]); si.add('cyl', M.metalDark, [0, 2.45, 0.9], [0.32, 1.2, 0.32]); si.add('cyl', M.metalDark, [0, 3.05, -0.4], [0.32, 2.6, 0.32], [90, 0, 0]); si.add('cyl', M.metalDark, [0, 3.0, -1.7], [0.32, 0.5, 0.32]); si.add('box', M.hazard, [0, 1.0, -1.04], [1.2, 0.2, 0.04], [0, 0, 0], [3, 1]);
        o.mach.addChild(si.build('silo', true));
        o.shav = this.B().add('cone', M.sawdust, [0, 0.5, 0], [2.0, 1.0, 1.6]).build('shav', true); o.mach.addChild(o.shav); o.shav.setLocalPosition(2.0, 0, -1.5);
        o.lamp = [M.lampOk, M.lampAm, M.redLamp].map(function (mt, j) { var le = this.B().add('sph', mt, [0, 0, 0], [0.2, 0.2, 0.2]).build('plamp' + j, false); o.mach.addChild(le); le.setLocalPosition(1.35, 1.65, 2.0); le.enabled = false; return le; }, this);
        o.inS = this.mkStack('pin', this.M.timberP, 1.5, 1.4, 1.0); o.outS = this.mkStack('pout', this.M.timberP, 1.5, 1.6, 1.0); o.mach.addChild(o.inS); o.mach.addChild(o.outS); o.inS.setLocalPosition(-3.5, 0, 0.9); o.outS.setLocalPosition(3.5, 0, 0.9);
        o.pl = []; for (i = 0; i < 5; i++) { var pe = new pc.Entity('pl' + i), r1 = this.plankPT.clone(), r0 = this.plankT.clone(); r0.enabled = true; r1.enabled = true; r0.setLocalScale(1, 1, 1.0); pe.addChild(r0); pe.addChild(r1); pe.raw = r0; pe.pln = r1; pe.u = i / 5; o.mach.addChild(pe); o.pl.push(pe); }
        o.fw = this.mkFigure(M.vestB, 0, 0); o.fw.enabled = false;
    };

    G.mkFacMats = function () {
        var M = this.M; if (M.plyS) return;
        M.plyS = M.timber.clone(); M.plyS.diffuse = new pc.Color(1.3, 1.12, 0.78); M.plyS.update();
        M.mdfB = M.timber.clone(); M.mdfB.diffuse = new pc.Color(0.62, 0.45, 0.3); M.mdfB.update();
        M.rust = M.wallGrey.clone(); M.rust.diffuse = new pc.Color(0.78, 0.42, 0.3); M.rust.update();
        M.hotP = M.beacon.clone(); M.hotP.emissive = new pc.Color(1, 0.35, 0.1); M.hotP.emissiveIntensity = 1.1; M.hotP.update();
    };
    G.roofC = function (id) {                                                         // her fabrikanın kendi çatı rengi
        var H = { ply: ['#5aa0e6'], furn: ['#8f7bc0'], door: ['#4fae7c'], logi: ['#d98f45'], pack: ['#5f7f9c'] }[id], k = 'roof_' + id; if (!H) return 'roofBlue';
        if (!this.M[k]) { var m = this.M[k] = this.M.roofBlue.clone(); m.diffuse = new pc.Color().fromString(H[0]); m.update(); (this.M.roofBlue.kids = this.M.roofBlue.kids || []).push(m); } return k;
    };
    G.shed = function (b, w, d, h, wallM, signM, sz) {                                   // ortak: yan duvarlı açık hangar (ön açık)
        var M = this.M, hw = w / 2;
        b.add('box', M.concrete, [0, 0.05, -0.2], [w + 0.5, 0.1, d + 0.4]); b.add('box', M.brick, [0, 0.35, -d / 2 + 0.2], [w + 0.1, 0.5, 0.3]);
        b.add('box', wallM, [0, 0.6 + h / 2, -d / 2 + 0.2], [w, h, 0.25], [0, 0, 0], [w / 1.4, 1]);
        b.add('box', wallM, [-hw, 0.6 + h / 2, -0.8], [0.25, h, d - 1.0]); b.add('box', wallM, [hw, 0.6 + h / 2, -0.8], [0.25, h, d - 1.0]);
        b.add('box', M.roofMetal, [0, 0.6 + h + 0.12, -0.2], [w + 0.6, 0.22, d + 0.4], [0, 0, 0], [w / 1.2, 1]); b.add('box', M.metalDark, [0, 0.6 + h + 0.28, d / 2 - 0.1], [w + 0.6, 0.12, 0.08]);
        [[-hw, d / 2 - 0.4], [hw, d / 2 - 0.4]].forEach(function (c) { b.add('box', M.steel, [c[0], 0.6 + h / 2, c[1]], [0.2, h, 0.2]); });
        b.add('box', signM, [0, 0.6 + h - 0.4, d / 2 - 0.2], [sz || 3.0, 0.5, 0.06], [0, 0, 0], [1, 1]);
    };
    G.buildPly = function (o) {                                                         // kontrplak: yapıştırma + sıcak pres + levha istifi
        this.mkFacMats();
        var M = this.M, b = this.B(), i;
        o.bld = new pc.Entity('bld'); o.root.addChild(o.bld); o.mach = new pc.Entity('mach'); o.root.addChild(o.mach);
        this.shed(b, 7.2, 6.0, 3.0, M.rust, M.signPlyB, 3.2); this.winFrame(b, 3.6, 2.5, -1.5, 1.0, 0.8, true);
        o.bld.addChild(b.build('plyShell', true));
        var l2 = this.B(); l2.add('box', M[this.roofC(o.id)], [0, 3.85, -0.2], [7.84, 0.22, 6.44], [0, 0, 0], [5, 3]); o.lv2 = l2.build('yLv2', true); o.bld.addChild(o.lv2);
        var l4 = this.B(); for (i = 0; i < 4; i++) l4.add('box', M.glass, [-2.4 + i * 1.6, 4.5, -1.2], [1.4, 0.06, 0.9], [-15, 0, 0]); o.lv4 = l4.build('yLv4', true); o.bld.addChild(o.lv4);
        var mb = this.B();                                                                // pres çerçevesi (sabit) + yapıştırıcı tankı + masalar
        [[-1.0, -0.6], [1.0, -0.6]].forEach(function (c) { mb.add('box', M.steel, [c[0], 1.6, c[1]], [0.3, 3.2, 0.3]); mb.add('box', M.steel, [c[0], 1.6, c[1] + 1.6], [0.3, 3.2, 0.3]); });
        mb.add('box', M.metalDark, [0, 3.05, 0.2], [2.4, 0.4, 2.0]); mb.add('box', M.steel, [0, 0.55, 0.2], [2.2, 0.5, 1.9]); mb.add('cyl', M.hotP, [0, 2.9, 0.2], [0.35, 0.3, 0.35]);
        mb.add('box', M.steel, [-2.4, 0.8, 0.2], [2.6, 0.12, 1.1]); mb.add('box', M.steel, [2.6, 0.8, 0.2], [2.4, 0.12, 1.1]); [-3.5, -1.3, 1.9, 3.6].forEach(function (x) { mb.add('box', M.metalDark, [x, 0.4, 0.2], [0.12, 0.8, 0.9]); });
        mb.add('cyl', M.barrel, [-2.9, 1.0, -1.9], [1.1, 1.8, 1.1]); mb.add('cyl', M.metalDark, [-2.9, 2.05, -1.9], [0.3, 0.3, 0.3]); mb.add('cyl', M.metalDark, [-2.9, 2.6, -1.0], [0.16, 1.9, 0.16], [90, 0, 0]);
        mb.add('box', M.steel, [3.1, 0.65, 2.2], [0.5, 1.3, 0.35]); mb.add('box', M.screen, [3.1, 1.0, 2.39], [0.36, 0.28, 0.02]);
        o.mach.addChild(mb.build('plyM', true));
        var pl = this.B(); pl.add('box', M.metalDark, [0, 0, 0], [2.0, 0.35, 1.7]); pl.add('box', M.hazard, [0, -0.19, 0.86], [2.0, 0.08, 0.04], [0, 0, 0], [3, 1]); o.platen = pl.build('platen', true); o.mach.addChild(o.platen); o.platen.setLocalPosition(0, 1.5, 0.2);
        o.hot = this.B().add('box', M.hotP, [0, 0, 0], [1.9, 0.06, 1.6]).build('hotP', false); o.mach.addChild(o.hot); o.hot.setLocalPosition(0, 1.0, 0.2);
        o.lamp = [M.lampOk, M.lampAm, M.redLamp].map(function (mt, j) { var le = this.B().add('sph', mt, [0, 0, 0], [0.2, 0.2, 0.2]).build('ylamp' + j, false); o.mach.addChild(le); le.setLocalPosition(3.1, 1.65, 2.3); le.enabled = false; return le; }, this);
        o.inS = this.mkStack('yin', M.timberP, 1.5, 1.4, 1.0); o.outS = this.mkStack('yout', M.plyS, 1.6, 1.4, 1.1); o.mach.addChild(o.inS); o.mach.addChild(o.outS); o.inS.setLocalPosition(-3.8, 0, 2.6); o.outS.setLocalPosition(3.8, 0, 2.6);
        o.sh = []; for (i = 0; i < 4; i++) { var se = this.B().add('box', M.plyS, [0, 0, 0], [1.5, 0.07, 0.95], [0, 0, 0], [1, 0.4]).build('ysheet' + i, true); o.mach.addChild(se); se.u = i / 4; o.sh.push(se); }
        for (i = 0; i < 4; i++) { var sm = this.B().add('sph', M.smoke, [0, 0, 0], [1, 1, 1]).build('ysteam' + i, false); this.put(sm, 0, 0, 0); sm.enabled = false; o.steam.push({ e: sm, t: i * 0.6, v: i % 3 }); }
    };
    G.buildMdf = function (o) {                                                         // MDF: silolar, lif hattı, uzun pres, baca
        this.mkFacMats();
        var M = this.M, b = this.B(), i;
        o.bld = new pc.Entity('bld'); o.root.addChild(o.bld); o.mach = new pc.Entity('mach'); o.root.addChild(o.mach);
        this.hall(b, 7.0, 5.0, 3.4, -0.4); this.winFrame(b, 3.52, 2.6, -0.4, 1.0, 0.8, true); this.winFrame(b, -3.52, 2.6, -0.4, 1.0, 0.8, true);
        b.add('box', M.signMdfB, [0, 3.2, 2.2], [3.4, 0.5, 0.06], [0, 0, 0], [1, 1]);
        b.add('box', M.brick, [-2.4, 3.2, -2.3], [0.9, 6.4, 0.9]); b.add('box', M.metalDark, [-2.4, 6.5, -2.3], [1.05, 0.2, 1.05]);
        [-1.7, 1.7].forEach(function (x) { b.add('cyl', M.white, [x, 3.9, -1.6], [1.5, 4.6, 1.5]); b.add('tcone', M.white, [x, 1.0, -1.6], [1.5, 1.0, 1.5], [180, 0, 0]); b.add('cyl', M.hazard, [x, 1.9, -1.6], [1.52, 0.3, 1.52]); });
        o.bld.addChild(b.build('mdfShell', true));
        var l2 = this.B(); l2.add('box', M.barrel, [0, 4.05, -0.4], [7.06, 0.3, 5.06]); o.lv2 = l2.build('mLv2', true); o.bld.addChild(o.lv2);
        var l4 = this.B(); for (i = 0; i < 4; i++) l4.add('box', M.glass, [-2.3 + i * 1.5, 4.8, -1.0], [1.3, 0.06, 0.8], [-18, 0, 0]); o.lv4 = l4.build('mLv4', true); o.bld.addChild(o.lv4);
        var mb = this.B();
        mb.add('box', M.steel, [-3.0, 0.55, 1.2], [1.2, 1.1, 1.2]); mb.add('cyl', M.metalDark, [0, 0.75, 1.0], [0.9, 1.0, 0.9], [90, 0, 0]);
        mb.add('box', M.steel, [-0.4, 0.5, 1.0], [0.4, 0.2, 1.0]); mb.add('box', M.steel, [0.9, 0.35, 1.0], [3.4, 0.14, 0.9]); [-0.6, 0.9, 2.5].forEach(function (x) { mb.add('box', M.metalDark, [x, 0.17, 1.0], [0.1, 0.34, 0.8]); });
        mb.add('box', M.metalDark, [2.4, 1.2, 1.0], [2.0, 1.6, 1.3]); mb.add('box', M.yellow, [2.4, 2.05, 1.0], [2.05, 0.1, 1.35]); mb.add('box', M.hazard, [2.4, 0.5, 1.68], [2.0, 0.3, 0.04], [0, 0, 0], [4, 1]);
        mb.add('box', M.steel, [-1.2, 0.65, 2.1], [0.5, 1.3, 0.35]); mb.add('box', M.screen, [-1.2, 1.0, 2.29], [0.36, 0.28, 0.02]);
        o.mach.addChild(mb.build('mdfM', true));
        o.drum = this.B().add('cyl', M.steel, [0, 0, 0], [1.1, 1.3, 1.1], [90, 0, 0]).add('box', M.hazard, [0, 0, 0.58], [1.3, 0.12, 0.04], [0, 0, 0], [3, 1]).add('box', M.hazard, [0, 0.58, 0], [1.3, 0.04, 0.12]).build('drum', true); o.mach.addChild(o.drum); o.drum.setLocalPosition(-1.55, 0.95, 1.0);
        o.lamp = [M.lampOk, M.lampAm, M.redLamp].map(function (mt, j) { var le = this.B().add('sph', mt, [0, 0, 0], [0.2, 0.2, 0.2]).build('mlamp' + j, false); o.mach.addChild(le); le.setLocalPosition(-1.2, 1.65, 2.35); le.enabled = false; return le; }, this);
        o.inS = this.mkStack('min', M.timber, 1.2, 0.2, 1.0); o.outS = this.mkStack('mout', M.mdfB, 1.6, 1.4, 1.1); o.mach.addChild(o.outS); o.outS.setLocalPosition(3.8, 0, 2.7);
        o.shav = this.B().add('cone', M.sawdust, [0, 0.5, 0], [2.0, 1.0, 1.6]).build('mshav', true); o.mach.addChild(o.shav); o.shav.setLocalPosition(-3.8, 0, 1.0);
        o.bd = []; for (i = 0; i < 4; i++) { var se = this.B().add('box', M.mdfB, [0, 0, 0], [1.1, 0.08, 0.8]).build('mboard' + i, true); o.mach.addChild(se); se.u = i / 4; o.bd.push(se); }
        for (i = 0; i < 5; i++) { var sm = this.B().add('sph', M.smoke, [0, 0, 0], [1, 1, 1]).build('msteam' + i, false); this.put(sm, 0, 0, 0); sm.enabled = false; o.steam.push({ e: sm, t: i * 0.5, v: i % 3 }); }
    };
    G.animPly = function (o, f, d, dt, tm, act, lampI) {
        var s = this.sim, i, far = this.far, fi = clamp(d.planed / s.facCap('planer'), 0, 1), fo = clamp(d.ply / s.facCap('ply'), 0, 1);
        o.inS.pile.setLocalScale(1, Math.max(0.03, fi), 1); o.inS.pile.setLocalPosition(0, 0.2 + o.inS.pileH * Math.max(0.03, fi) / 2, 0); o.outS.pile.setLocalScale(1, Math.max(0.03, fo), 1); o.outS.pile.setLocalPosition(0, 0.2 + o.outS.pileH * Math.max(0.03, fo) / 2, 0);
        o.lamp.forEach(function (l, j) { l.enabled = j === lampI; });
        var spd = act ? s.facSpd('ply') * Math.max(0.6, s.facOpF('ply')) : 0, cyc = o.cyc[0] === undefined ? (o.cyc[0] = 0) : o.cyc[0];
        if (act) { cyc = (cyc + dt * spd / 4.0) % 1; o.cyc[0] = cyc; }
        var press = act ? (cyc < 0.5 ? 1 - cyc * 2 : (cyc - 0.5) * 2) : 1, py = 1.0 + 0.5 * smooth(press);
        o.platen.setLocalPosition(0, py, 0.2); o.hot.enabled = act && press < 0.4;
        if (act && !far && press < 0.04 && !o.pressed) { o.pressed = true; this.burst(o.px, 1.4, o.pz + 1.6, 4, false); this.puff(o.px - 1.6, 1.2, o.pz + 1.4); this.puff(o.px + 1.6, 1.2, o.pz + 1.4); } else if (press > 0.2) o.pressed = false;
        o.platen.setLocalEulerAngles(0, 0, act && press < 0.15 ? Math.sin(tm * 60) * 0.12 : 0);
        for (i = 0; i < o.sh.length; i++) {
            var se = o.sh[i]; if (act) se.u = (se.u + dt * spd / 5.0) % 1; var x = lerp(-3.4, 3.4, se.u), insidePress = Math.abs(x) < 1.0;
            se.enabled = act || d.ply > 1; se.setLocalPosition(x, insidePress ? 0.95 : 0.9, 0.2); se.setLocalScale(1, insidePress ? 1.6 : 1, 1);
        }
        if (act && !far) { var q = o.steam; for (i = 0; i < q.length; i++) { var st = q[i]; st.t += dt; if (st.t > 2.4) st.t = 0; st.e.enabled = true; var u = st.t / 2.4; this.fadeSm(st.e, u, 0.75); st.e.setPosition(o.px + 0.3 * st.v, 3.9 + u * 2.4, o.pz + 0.2); st.e.setLocalScale(0.5 + u * 1.2, 0.5 + u * 1.2, 0.5 + u * 1.2); } }
        else o.steam.forEach(function (st) { st.e.enabled = false; });
    };
    G.animMdf = function (o, f, d, dt, tm, act, lampI) {
        var s = this.sim, i, far = this.far, fo = clamp(d.mdf / s.facCap('mdf'), 0, 1), sh = clamp(d.shav / SHAV_CAP, 0, 1);
        o.outS.pile.setLocalScale(1, Math.max(0.03, fo), 1); o.outS.pile.setLocalPosition(0, 0.2 + o.outS.pileH * Math.max(0.03, fo) / 2, 0);
        o.shav.setLocalScale(0.3 + sh * 1.2, 0.2 + sh * 1.3, 0.3 + sh * 1.2); o.lamp.forEach(function (l, j) { l.enabled = j === lampI; });
        var spd = act ? s.facSpd('mdf') * Math.max(0.6, s.facOpF('mdf')) : 0;
        if (act) o.drum.rotateLocal(0, 0, 220 * dt * spd);
        for (i = 0; i < o.bd.length; i++) {
            var se = o.bd[i]; if (act) se.u = (se.u + dt * spd / 4.5) % 1; se.enabled = act || d.mdf > 1; se.setLocalPosition(lerp(-0.4, 3.2, se.u), 0.5, 1.0); se.setLocalScale(1 + (se.u > 0.45 ? 0.25 : 0), 1, 1);
        }
        if (act && !far) { var q = o.steam; for (i = 0; i < q.length; i++) { var st = q[i]; st.t += dt; if (st.t > 3.0) st.t = 0; st.e.enabled = true; var u = st.t / 3.0; this.fadeSm(st.e, u, 0.85); st.e.setPosition(o.px - 2.4 + u * 0.6, 6.7 + u * 3.0, o.pz - 2.3); st.e.setLocalScale(0.7 + u * 1.6, 0.7 + u * 1.6, 0.7 + u * 1.6); } }
        else o.steam.forEach(function (st) { st.e.enabled = false; });
    };

    G.buildLine = function (o, id) {                                                    // mobilya / kapı-panel: kapalı hangar + montaj hattı
        this.mkFacMats();
        var M = this.M, b = this.B(), i, fu = id === 'furn', pre = fu ? 'f' : 'd';
        if (!M.furnM) { M.furnW = M.wallGrey.clone(); M.furnW.diffuse = new pc.Color(0.62, 0.45, 0.8); M.furnW.update(); M.doorW = M.wallGrey.clone(); M.doorW.diffuse = new pc.Color(0.5, 0.8, 0.58); M.doorW.update(); M.furnM = M.timber.clone(); M.furnM.diffuse = new pc.Color(0.8, 0.55, 0.36); M.furnM.update(); M.doorM = M.timber.clone(); M.doorM.diffuse = new pc.Color(1.1, 0.95, 0.78); M.doorM.update(); M.fabric = M.beacon.clone(); M.fabric.emissive = new pc.Color(0.2, 0.1, 0.35); M.fabric.emissiveIntensity = 0.3; M.fabric.update(); }
        o.bld = new pc.Entity('bld'); o.root.addChild(o.bld); o.mach = new pc.Entity('mach'); o.root.addChild(o.mach);
        this.shed(b, 7.2, 6.0, 3.0, fu ? M.furnW : M.doorW, fu ? M.signFurnB : M.signDoorB, 3.4); this.winFrame(b, 3.62, 2.5, -1.5, 1.0, 0.8, true);
        b.add('box', M.steel, [-1.8, 0.6 + 3.0 + 0.7, -2.0], [0.5, 1.4, 0.5]); b.add('cyl', M.metalDark, [-1.8, 0.6 + 3.0 + 1.6, -2.0], [0.4, 0.8, 0.4]);
        o.bld.addChild(b.build(pre + 'Shell', true));
        var l2 = this.B(); l2.add('box', M[this.roofC(o.id)], [0, 3.85, -0.2], [7.84, 0.22, 6.44], [0, 0, 0], [5, 3]); o.lv2 = l2.build(pre + 'Lv2', true); o.bld.addChild(o.lv2);
        var l4 = this.B(); for (i = 0; i < 4; i++) l4.add('box', M.glass, [-2.3 + i * 1.5, 4.7, -1.0], [1.3, 0.06, 0.8], [-18, 0, 0]); o.lv4 = l4.build(pre + 'Lv4', true); o.bld.addChild(o.lv4);
        var mb = this.B();
        mb.add('box', M.steel, [0, 0.55, 1.2], [6.4, 0.14, 1.0]); [-2.8, -0.9, 0.9, 2.8].forEach(function (x) { mb.add('box', M.metalDark, [x, 0.25, 1.2], [0.14, 0.5, 0.9]); });
        mb.add('box', M.steel, [0, 0.2, -1.4], [5.6, 0.4, 1.2]); mb.add('box', M.yellow, [0, 0.55, -1.4], [5.7, 0.1, 1.25]); mb.add('box', M.metalDark, [0, 1.2, -1.9], [5.0, 1.3, 0.3]);
        mb.add('box', M.steel, [3.2, 0.65, 2.3], [0.5, 1.3, 0.35]); mb.add('box', M.screen, [3.2, 1.0, 2.49], [0.36, 0.28, 0.02]);
        o.mach.addChild(mb.build(pre + 'M', true));
        o.rot = this.B().add('cyl', fu ? M.blade : M.steel, [0, 0, 0], [1.0, 0.08, 1.0], [90, 0, 0]).add('box', M.hazard, [0, 0, 0], [0.12, 0.9, 0.1], [0, 0, 0], [1, 2]).build(pre + 'Rot', true); o.mach.addChild(o.rot); o.rot.setLocalPosition(0, 1.0, 1.2);
        o.lamp = [M.lampOk, M.lampAm, M.redLamp].map(function (mt, j) { var le = this.B().add('sph', mt, [0, 0, 0], [0.2, 0.2, 0.2]).build(pre + 'lamp' + j, false); o.mach.addChild(le); le.setLocalPosition(3.2, 1.65, 2.5); le.enabled = false; return le; }, this);
        o.inS = this.mkStack(pre + 'in', fu ? M.plyS : M.timberP, 1.5, 1.4, 1.0); o.outS = this.mkStack(pre + 'out', fu ? M.furnM : M.doorM, 1.5, 1.4, 1.1); o.mach.addChild(o.inS); o.mach.addChild(o.outS); o.inS.setLocalPosition(-3.9, 0, 2.8); o.outS.setLocalPosition(3.9, 0, 2.8);
        o.it = []; for (i = 0; i < 4; i++) { var ib = this.B(); if (fu) { ib.add('box', M.furnM, [0, 0.35, 0], [0.9, 0.7, 0.5]); ib.add('box', M.fabric, [0, 0.75, 0.1], [0.9, 0.15, 0.3]); } else { ib.add('box', M.doorM, [0, 0.55, 0], [0.8, 1.1, 0.1]); ib.add('box', M.metalDark, [0.3, 0.55, 0.07], [0.08, 0.08, 0.05]); } var ie = ib.build(pre + 'item' + i, true); o.mach.addChild(ie); ie.u = i / 4; o.it.push(ie); }
        o.shav = this.B().add('cone', M.sawdust, [0, 0.5, 0], [1.6, 0.8, 1.3]).build(pre + 'shav', true); o.mach.addChild(o.shav); o.shav.setLocalPosition(-3.9, 0, -0.8);
    };
    G.animLine = function (o, id, f, d, dt, act, lampI) {
        var s = this.sim, F = FAC[id], i, fi = clamp(d[F.rk] / s.facRawCap(id), 0, 1), fo = clamp(d[F.ok] / s.facCap(id), 0, 1), sh = clamp(d.shav / SHAV_CAP, 0, 1);
        o.inS.pile.setLocalScale(1, Math.max(0.03, fi), 1); o.inS.pile.setLocalPosition(0, 0.2 + o.inS.pileH * Math.max(0.03, fi) / 2, 0); o.outS.pile.setLocalScale(1, Math.max(0.03, fo), 1); o.outS.pile.setLocalPosition(0, 0.2 + o.outS.pileH * Math.max(0.03, fo) / 2, 0);
        o.shav.setLocalScale(0.3 + sh * 0.9, 0.2 + sh * 1.0, 0.3 + sh * 0.9); o.lamp.forEach(function (l, j) { l.enabled = j === lampI; });
        var spd = act ? s.facSpd(id) * Math.max(0.6, s.facOpF(id)) : 0;
        if (act) o.rot.rotateLocal(0, 0, 400 * dt * spd);
        for (i = 0; i < o.it.length; i++) { var e = o.it[i]; if (act) e.u = (e.u + dt * spd / 5.5) % 1; e.enabled = act || d[F.ok] > 1; e.setLocalPosition(lerp(-3.0, 3.0, e.u), 0.62, 1.2); e.setLocalScale(1, e.u < 0.45 ? 0.6 : 1, 1); }
        if (act && !this.far && Math.random() < dt * 2) this.puff(o.px + 0.0, 1.3, o.pz + 1.2);
    };

    G.buildSvc = function (o, id) {                                                      // paketleme / lojistik / ihracat
        this.mkFacMats();
        var M = this.M, b = this.B(), i, pre = id[0] + 'S';
        if (!M.cWall) { var cc = [['cRed', [0.8, 0.25, 0.2]], ['cBlue', [0.2, 0.4, 0.75]], ['cGreen', [0.2, 0.55, 0.35]], ['cOr', [0.9, 0.55, 0.15]]]; cc.forEach(function (c) { M[c[0]] = M.wallGrey.clone(); M[c[0]].diffuse = new pc.Color(c[1][0], c[1][1], c[1][2]); M[c[0]].update(); }); M.cWall = 1; M.cardb = M.timber.clone(); M.cardb.diffuse = new pc.Color(1.2, 0.95, 0.65); M.cardb.update(); }
        o.bld = new pc.Entity('bld'); o.root.addChild(o.bld); o.mach = new pc.Entity('mach'); o.root.addChild(o.mach);
        o.lamp = []; o.it = [];
        if (id === 'exp') {                                                                // konteyner sahası + portal vinç
            b.add('box', M.concrete, [0, 0.05, -0.2], [7.9, 0.1, 6.6]);
            [[-2.4, -2.0, M.cRed], [-0.8, -2.0, M.cBlue], [0.8, -2.0, M.cGreen], [2.4, -2.0, M.cOr], [-2.4, -2.0, M.cBlue, 1], [0.8, -2.0, M.cOr, 1], [-0.8, -2.0, M.cRed, 1]].forEach(function (c) { b.add('box', c[2], [c[0], 0.75 + (c[3] ? 1.3 : 0), c[1]], [1.5, 1.2, 2.4], [0, 0, 0], [3, 1]); });
            [[-3.4, 1.0], [3.4, 1.0], [-3.4, 3.0], [3.4, 3.0]].forEach(function (c) { b.add('box', M.yellow, [c[0], 2.2, c[1]], [0.3, 4.4, 0.3]); }); b.add('box', M.yellow, [-3.4, 4.4, 2.0], [0.3, 0.4, 2.3]); b.add('box', M.yellow, [3.4, 4.4, 2.0], [0.3, 0.4, 2.3]);
            b.add('box', M.signExpB, [0, 2.0, 3.6], [3.4, 0.5, 0.06], [0, 0, 0], [1, 1]); b.add('box', M.post, [-1.5, 1.0, 3.55], [0.12, 2.0, 0.12]); b.add('box', M.post, [1.5, 1.0, 3.55], [0.12, 2.0, 0.12]);
            o.bld.addChild(b.build(pre + 'Shell', true));
            var l2 = this.B(); l2.add('box', M.cRed, [-3.2, 2.5, 3.0], [1.4, 1.2, 2.4], [0, 0, 0], [3, 1]); o.lv2 = l2.build(pre + 'Lv2', true); o.bld.addChild(o.lv2);
            var l4 = this.B(); l4.add('box', M.cGreen, [3.2, 2.5, 3.0], [1.4, 1.2, 2.4], [0, 0, 0], [3, 1]); o.lv4 = l4.build(pre + 'Lv4', true); o.bld.addChild(o.lv4);
            var gb = this.B(); gb.add('box', M.yellow, [0, 4.4, 0], [7.2, 0.35, 0.35]); o.mach.addChild(gb.build(pre + 'Beam', true));
            o.trol = this.B().add('box', M.metalDark, [0, 0, 0], [0.9, 0.4, 0.7]).add('box', M.steel, [0, -0.9, 0], [0.06, 1.4, 0.06]).build(pre + 'Trol', true); o.mach.addChild(o.trol); o.trol.setLocalPosition(0, 4.3, 2.0);
            o.box = this.B().add('box', M.cBlue, [0, 0, 0], [1.3, 1.0, 2.0], [0, 0, 0], [3, 1]).build(pre + 'Box', true); o.mach.addChild(o.box); o.box.setLocalPosition(0, 2.4, 2.0);
        } else if (id === 'logi') {                                                        // geniş depo + rampalar + kamyonlar
            this.shed(b, 7.2, 6.0, 3.0, M.cOr, M.signLogiB, 3.4); this.winFrame(b, 3.62, 2.5, -1.5, 1.0, 0.8, true);
            [-2.4, 0, 2.4].forEach(function (x) { b.add('box', M.metalDark, [x, 1.1, -2.65], [1.6, 1.8, 0.12]); b.add('box', M.hazard, [x, 0.3, -2.55], [1.6, 0.2, 0.06], [0, 0, 0], [3, 1]); });
            b.add('box', M.steel, [3.2, 0.65, 2.3], [0.5, 1.3, 0.35]); b.add('box', M.screen, [3.2, 1.0, 2.49], [0.36, 0.28, 0.02]);
            o.bld.addChild(b.build(pre + 'Shell', true));
            var l2 = this.B(); l2.add('box', M[this.roofC(o.id)], [0, 3.85, -0.2], [7.84, 0.22, 6.44], [0, 0, 0], [5, 3]); o.lv2 = l2.build(pre + 'Lv2', true); o.bld.addChild(o.lv2);
            var l4 = this.B(); for (i = 0; i < 4; i++) l4.add('box', M.glass, [-2.4 + i * 1.6, 4.5, -1.2], [1.4, 0.06, 0.9], [-15, 0, 0]); o.lv4 = l4.build(pre + 'Lv4', true); o.bld.addChild(o.lv4);
            var mb = this.B(); for (i = 0; i < 3; i++) { var x = -2.4 + i * 2.4; mb.add('box', M.cardb, [x, 0.5, 0.6], [1.2, 0.8, 1.0]); mb.add('box', M.cardb, [x, 1.3, 0.6], [1.0, 0.7, 0.9]); mb.add('box', M.pallet, [x, 0.07, 0.6], [1.5, 0.14, 1.2]); } o.mach.addChild(mb.build(pre + 'M', true));
            for (i = 0; i < 3; i++) { var tb = this.B(); this.kParked(tb, 0, 0, 0, 180, { box: 1, pc: ['#2f67b5', '#c4352b', '#3c8a4e'][i] }, 1.4, 3.6); var te = tb.build(pre + 'Truck' + i, true); o.mach.addChild(te); te.setLocalPosition(-2.4 + i * 2.4, 0, -4.7); o.it.push(te); }
            o.lamp = [M.lampOk, M.lampAm, M.redLamp].map(function (mt, j) { var le = this.B().add('sph', mt, [0, 0, 0], [0.2, 0.2, 0.2]).build(pre + 'lamp' + j, false); o.mach.addChild(le); le.setLocalPosition(3.2, 1.65, 2.5); le.enabled = false; return le; }, this);
            o.fk = this.B().add('box', M.yellow, [0, 0.5, 0], [0.8, 0.8, 1.1]).add('box', M.steel, [0, 0.8, 0.7], [0.1, 1.4, 0.1]).add('box', M.cardb, [0, 0.9, 0.9], [0.8, 0.6, 0.6]).build(pre + 'Fork', true); o.mach.addChild(o.fk);
        } else {                                                                            // paketleme: bant + sarma makinesi + koli yığını
            this.shed(b, 7.2, 6.0, 3.0, M.cBlue, M.signPackB, 3.4); this.winFrame(b, 3.62, 2.5, -1.5, 1.0, 0.8, true);
            o.bld.addChild(b.build(pre + 'Shell', true));
            var l2 = this.B(); l2.add('box', M[this.roofC(o.id)], [0, 3.85, -0.2], [7.84, 0.22, 6.44], [0, 0, 0], [5, 3]); o.lv2 = l2.build(pre + 'Lv2', true); o.bld.addChild(o.lv2);
            var l4 = this.B(); for (i = 0; i < 4; i++) l4.add('box', M.glass, [-2.4 + i * 1.6, 4.5, -1.2], [1.4, 0.06, 0.9], [-15, 0, 0]); o.lv4 = l4.build(pre + 'Lv4', true); o.bld.addChild(o.lv4);
            var mb = this.B(); mb.add('box', M.steel, [0, 0.55, 1.0], [6.4, 0.14, 1.0]); [-2.8, -0.9, 0.9, 2.8].forEach(function (x) { mb.add('box', M.metalDark, [x, 0.25, 1.0], [0.14, 0.5, 0.9]); });
            mb.add('box', M.yellow, [0.9, 1.3, 1.0], [1.4, 0.2, 1.4]); [0.2, 1.6].forEach(function (x) { mb.add('box', M.steel, [x, 0.9, 1.6], [0.15, 0.9, 0.15]); mb.add('box', M.steel, [x, 0.9, 0.4], [0.15, 0.9, 0.15]); });
            mb.add('box', M.steel, [3.2, 0.65, 2.3], [0.5, 1.3, 0.35]); mb.add('box', M.screen, [3.2, 1.0, 2.49], [0.36, 0.28, 0.02]); o.mach.addChild(mb.build(pre + 'M', true));
            o.rot = this.B().add('cyl', M.hazard, [0, 0, 0], [1.0, 0.1, 1.0], [0, 0, 0], [3, 1]).build(pre + 'Rot', true); o.mach.addChild(o.rot); o.rot.setLocalPosition(-1.2, 1.2, 1.0);
            o.lamp = [M.lampOk, M.lampAm, M.redLamp].map(function (mt, j) { var le = this.B().add('sph', mt, [0, 0, 0], [0.2, 0.2, 0.2]).build(pre + 'lamp' + j, false); o.mach.addChild(le); le.setLocalPosition(3.2, 1.65, 2.5); le.enabled = false; return le; }, this);
            for (i = 0; i < 4; i++) { var ib = this.B().add('box', M.cardb, [0, 0.4, 0], [0.8, 0.55, 0.7]).add('box', M.tape, [0, 0.69, 0], [0.82, 0.03, 0.12]).build(pre + 'item' + i, true); o.mach.addChild(ib); ib.u = i / 4; o.it.push(ib); }
            var pk = this.B(); for (i = 0; i < 6; i++) { pk.add('box', M.cardb, [(i % 3) * 0.9, 0.4 + Math.floor(i / 3) * 0.6, 0], [0.8, 0.55, 0.7]); } var pe = pk.build(pre + 'Pile', true); o.mach.addChild(pe); pe.setLocalPosition(3.0, 0.1, -1.8);
        }
    };
    G.animSvc = function (o, id, f, d, dt, tm, act, lampI) {
        var s = this.sim, i, spd = act ? s.facSpd(id) * Math.max(0.6, s.facOpF(id)) : 0;
        o.lamp.forEach(function (l, j) { l.enabled = j === lampI; });
        if (id === 'exp') {
            var cy = o.cyc[0] === undefined ? (o.cyc[0] = 0) : o.cyc[0]; if (act) { cy = (cy + dt * spd / 7) % 1; o.cyc[0] = cy; }
            var ph = cy * 4, tx, ty, hold; if (ph < 1) { tx = lerp(2.0, -1.6, smooth(ph)); ty = 1.0; hold = 0; } else if (ph < 2) { tx = -1.6; ty = lerp(1.0, 3.0, smooth(ph - 1)); hold = 1; } else if (ph < 3) { tx = lerp(-1.6, 2.0, smooth(ph - 2)); ty = 3.0; hold = 1; } else { tx = 2.0; ty = lerp(3.0, 1.0, smooth(ph - 3)); hold = 0; }
            o.trol.setLocalPosition(tx, 4.3, 2.0); o.box.setLocalPosition(tx, 4.0 - (ty > 0 ? 3.0 - ty : 0) - 1.0, 2.0); o.box.enabled = true;
        } else if (id === 'logi') {
            var u = o.cyc[0] === undefined ? (o.cyc[0] = 0) : o.cyc[0]; if (act) { u = (u + dt * spd / 5) % 1; o.cyc[0] = u; } var tri = u < 0.5 ? u * 2 : 2 - u * 2;
            o.fk.setLocalPosition(lerp(-2.4, 2.4, tri), 0, lerp(0.6, -2.6, Math.abs(Math.sin(u * 3.14159))) ); o.fk.setLocalEulerAngles(0, u < 0.5 ? 150 : -30, 0);
            o.it.forEach(function (t, k) { t.setLocalPosition(-2.4 + k * 2.4, 0, -4.7 + (act && k === Math.floor(u * 3) ? 0.6 * Math.sin(tm * 9) * 0.1 : 0)); });
        } else {
            if (act) o.rot.rotateLocal(0, 400 * dt * spd, 0);
            for (i = 0; i < o.it.length; i++) { var e = o.it[i]; if (act) e.u = (e.u + dt * spd / 5) % 1; e.enabled = act || f.out > 1; e.setLocalPosition(lerp(-3.0, 3.0, e.u), 0.62, 1.0); }
        }
        if (act && !this.far && Math.random() < dt * 1.5) this.puff(o.px, 1.2, o.pz + 1.5);
    };
    G.animCarts = function (dt) {                                                        // depo → fırın → planya arası taşıma araçları
        var d = this.sim.D, i, busy = 0;
        for (i = 0; i < this.carts.length; i++) {
            var c = this.carts[i], cf = c.cfg, dest = d.fac[cf.to], srcOk = cf.from === 'depot' ? d.planks > 6 : cf.from === 'kiln' ? d.dry > 4 : cf.from === 'planer' ? d.planed > 4 : cf.from === 'ply' ? d.ply > 4 : cf.from === 'furn' ? d.furn > 3 : cf.from === 'door' ? d.door > 3 : cf.from === 'pack' || cf.from === 'logi' ? d.fac[cf.from].act > 0 : d.shav > 6, ready = dest.st === 2 && dest.act > 0 && srcOk; c.rdy = ready;
            c.enabled = dest.st === 2; if (ready) busy++;
            if (!c.enabled) continue;
            var pts = cf.pts, n = pts.length, tx, tz, LZ = function (q) { return q[1] === -5.15 ? (Math.abs(pts[1][0] - pts[0][0]) < 2 ? (cf.home[1] < -5 ? YL : YR) : (pts[1][0] > pts[0][0] ? 1 : -1) * c.dir > 0 ? YR : YL) : q[1]; };
            if (!c.go) { if (ready && !(c.ci === 0 && this.truck.state === 'in') && !(c.ci >= 4 && c.ci <= 7 && this.carts[c.ci ^ 1].go) && !(c.ci === 1 && ((c.cd = (c.cd || 0) - dt) > 0 || this.gate))) { if (c.ci === 1) { this.gate = c; c.cd = 5; } c.go = true; c.i = 0; c.dir = 1; c.w = 0; } else { c.ld.enabled = false; }
                tx = cf.home[0]; tz = cf.home[1]; if (this.cartMove(c, tx, tz, dt) && this.gate === c && !c.go) this.gate = null; continue; }
            if (c.w > 0) { c.w -= dt; if (c.w <= 0) c.ld.enabled = true; continue; }
            if (c.dir === 1) { tx = pts[c.i][0]; tz = LZ(pts[c.i]); if (this.cartMove(c, tx, tz, dt)) { c.i++; if (c.i >= n) { c.dir = -1; c.i = n - 1; c.w = 0.7; if (cf.from === 'depot') this.pop = 1; } } }
            else { if (c.i < 0) { tx = cf.home[0]; tz = cf.home[1]; if (this.cartMove(c, tx, tz, dt)) { c.go = false; c.ld.enabled = false; this.burst(cf.home[0] + 0.5, 0.8, cf.home[1], 2, false); } } else { tx = pts[c.i][0]; tz = LZ(pts[c.i]); if (this.cartMove(c, tx, tz, dt)) c.i--; } }
        }
        this.liftTasks = busy;
    };
    // ===================== Araç seti: profil gövdeler, torna tekerlekler, ortak boya malzemesi (az çizim çağrısı) =====================
    // Yan profilden (z,y) dışbükey gövde; kenarları pahlı
    function profGeo(pts, w, c) {
        c = c || 0; var g = { positions: [], normals: [], uvs: [], indices: [] }, n = pts.length, cz = 0, cy = 0, i;
        pts.forEach(function (p) { cz += p[0] / n; cy += p[1] / n; });
        function tri(a, b, d, nx, ny, nz) {
            var o = g.positions.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
            var f = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz;
            [a, b, d].forEach(function (p) { g.positions.push(p[0], p[1], p[2]); g.normals.push(nx, ny, nz); g.uvs.push(p[2], p[1]); }); g.indices.push(o, o + (f > 0 ? 1 : 2), o + (f > 0 ? 2 : 1));
        }
        var ins = pts.map(function (p) { var dz = cz - p[0], dy = cy - p[1], l = Math.hypot(dz, dy) || 1; return [p[0] + dz / l * c * 1.3, p[1] + dy / l * c * 1.3]; }), h = w / 2;
        for (i = 0; i < n; i++) {
            var a = pts[i], b = pts[(i + 1) % n], ia = ins[i], ib = ins[(i + 1) % n], nz = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nz, ny) || 1; nz /= l; ny /= l;
            if ((a[0] - cz) * nz + (a[1] - cy) * ny < 0) { nz = -nz; ny = -ny; }
            var x = h - c; tri([-x, a[1], a[0]], [x, a[1], a[0]], [x, b[1], b[0]], 0, ny, nz); tri([-x, a[1], a[0]], [x, b[1], b[0]], [-x, b[1], b[0]], 0, ny, nz);
            [-1, 1].forEach(function (s) {
                if (c) { var k = 0.7071; tri([s * x, a[1], a[0]], [s * x, b[1], b[0]], [s * h, ib[1], ib[0]], s * k, ny * k, nz * k); tri([s * x, a[1], a[0]], [s * h, ib[1], ib[0]], [s * h, ia[1], ia[0]], s * k, ny * k, nz * k); }
                tri([s * h, cy, cz], [s * h, ia[1], ia[0]], [s * h, ib[1], ib[0]], s, 0, 0);
            });
        }
        return g;
    }
    // X ekseni etrafında torna: [x, yarıçap] listesi (soldan sağa); dış yüz normalleri kendiliğinden doğru
    function latheGeo(pr, n) {
        var g = { positions: [], normals: [], uvs: [], indices: [] }, i, j;
        for (i = 0; i < pr.length - 1; i++) {
            var a = pr[i], b = pr[i + 1], dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1, nx = -dr / l, nr = dx / l, o = g.positions.length / 3;
            for (j = 0; j <= n; j++) { var t = j / n * Math.PI * 2, s = Math.sin(t), c = Math.cos(t); [a, b].forEach(function (p) { g.positions.push(p[0], p[1] * c, p[1] * s); g.normals.push(nx, nr * c, nr * s); g.uvs.push(j / n, p[0]); }); }
            for (j = 0; j < n; j++) { var q = o + j * 2; g.indices.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
        }
        return g;
    }
    var VC = { dark: '#23272b', mid: '#4a5258', chrome: '#c4cdd3', rub: '#1d1e20', rim: '#b9c2c8', amber: '#ff9d1c', red: '#d8301f', plate: '#f2efe2' };
    // k(şekil, renk ya da malzeme, konum, ölçü, dönüş): renk verilirse tek ortak boya malzemesine köşe rengi olarak işlenir
    G.kit = function (b) {
        var M = this.M;
        if (!M.vp) {
            var mk = function (gl) { var m = M.white.clone(); m.diffuse = new pc.Color(1, 1, 1); m.diffuseMap = null; m.vertexColorGamma = true; m.gloss = gl; m.update(); return m; };
            M.vp = mk(0.72); M.vr = mk(0.25);
        }
        var k = function (kind, c, p, s, rot, uv) {
            if (typeof c === 'string') { var q = new pc.Color().fromString(c); b.tint = [q.r, q.g, q.b]; b.add(kind, k.one || q.r + q.g + q.b < 0.75 ? M.vr : M.vp, p, s, rot, uv); b.tint = null; } else b.add(kind, c, p, s, rot, uv);
            return k;
        };
        k.prof = function (c, pts, w, x, ch) { return k(profGeo(pts, w, ch), c, [x || 0, 0, 0], [1, 1, 1]); };
        k.b = b; return k;
    };
    // Tekerlek: yuvarlak omuzlu lastik, içe çökük jant, bijonlar (dönüş gözle görülür)
    G.kWheel = function (k, x, y, z, r, w, side, rim) {
        var h = w / 2, yw = side > 0 ? 0 : 180;
        k(latheGeo([[-h, 0], [-h, 0.86 * r], [-h * 0.62, r], [h * 0.62, r], [h, 0.88 * r], [h, 0.62 * r], [h * 0.7, 0.6 * r]], 18), VC.rub, [x, y, z], [1, 1, 1], [0, yw, 0]);
        k(latheGeo([[h * 0.7, 0.62 * r], [h * 0.9, 0.58 * r], [h * 0.35, 0.44 * r], [h * 0.35, 0.24 * r], [h * 1.05, 0.2 * r], [h * 1.05, 0]], 14), rim || VC.rim, [x, y, z], [1, 1, 1], [0, yw, 0]);
        for (var i = 0; i < 5; i++) { var t = i / 5 * 6.2832; k('cyl', VC.dark, [x + side * h * 0.37, y + Math.cos(t) * 0.345 * r, z + Math.sin(t) * 0.345 * r], [0.15 * r, 0.02, 0.15 * r], [0, 0, 90]); }
    };
    // Dingil: tek parça, kendi ekseninde döner; tekerlek listesi [x, yarıçap, genişlik]
    G.kAxle = function (parent, z, r, tr, w, rim, twin) {
        var k = this.kit(this.B()), self = this; k.one = true; [-1, 1].forEach(function (s) { self.kWheel(k, s * tr, 0, 0, r, w, s, rim); if (twin) self.kWheel(k, s * (tr - w * 1.08), 0, 0, r, w, s, rim); }); k('cyl', VC.dark, [0, 0, 0], [r * 0.3, tr * 1.8, r * 0.3], [0, 0, 90]);
        var e = k.b.build('axle', false); e.setLocalPosition(0, r, z); parent.addChild(e); return e;
    };
    // Aracın gerçek yer değiştirmesinden dingil dönüşü (geri giderken ters döner)
    G.rollVeh = function (e, fx, fz) {
        var ax = e._ax; if (!ax) { ax = e._ax = e.find(function (n) { return n.name === 'axle'; }).map(function (n) { return { e: n, r: n.getLocalPosition().y, a: Math.random() * 360 }; }); e._pp = e.getPosition().clone(); return; }
        var p = e.getPosition(), v = this._rv || (this._rv = new pc.Vec3()), d; v.set(fx, 0, fz); e.getWorldTransform().transformVector(v, v);
        d = (p.x - e._pp.x) * v.x + (p.z - e._pp.z) * v.z; e._pp.copy(p); if (Math.abs(d) < 1e-4 || Math.abs(d) > 3 || this.far) return;
        for (var i = 0; i < ax.length; i++) { var q = ax[i]; q.a = (q.a + d / q.r * 57.2958) % 360; q.e.setLocalEulerAngles(q.a, 0, 0); }
    };
    // Tekerlek yuvası: yarım daire koyu kemer (dış yüzü x konumunda)
    function arch(k, s, x, r, z) { var p = [], i; for (i = 0; i <= 10; i++) { var t = -1.75 + 3.5 * i / 10; p.push([z + Math.sin(t) * r * 1.2, r + Math.cos(t) * r * 1.2]); } k.prof(VC.dark, p, 0.24, s * (x - 0.12), 0); }
    // Eğimli cam: iki profil noktası arasına oturan koyu çerçeve + cam
    function pane(k, M, a, b, w, x, thin) {
        var dz = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dz, dy), t = Math.atan2(dz, dy), nz = Math.cos(t), ny = -Math.sin(t), mz = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, d = t * 57.2958;
        k('box', VC.dark, [x || 0, my + ny * 0.006, mz + nz * 0.006], [w, L * 0.94, 0.03], [d, 0, 0]); k('box', M.glass, [x || 0, my + ny * 0.016, mz + nz * 0.016], [w - 0.09, L * 0.94 - 0.09, 0.03], [d, 0, 0]);
        if (!thin) [-0.22, 0.2].forEach(function (q) { k('box', VC.dark, [q * w, my - L * 0.2 + ny * 0.04, mz + nz * 0.04 - dz * 0.2], [0.02, L * 0.5, 0.015], [d, 0, 28]); });
    }
    function sidePane(k, M, pts, x) { [-1, 1].forEach(function (s) { k.prof(M.glass, pts, 0.03, s * x, 0); }); }
    // Ön yüz: panjurlu ızgara, farlar, sis farları, tampon, plaka, basamak
    G.kFace = function (k, w, zF, y0, y1, paint) {
        var M = this.M, i, h = y1 - y0; k('box', VC.dark, [0, y0 + h * 0.52, zF + 0.012], [w * 0.56, h * 0.62, 0.04]);
        for (i = 0; i < 4; i++) k('box', VC.chrome, [0, y0 + h * (0.3 + i * 0.15), zF + 0.035], [w * 0.5, 0.022, 0.03]);
        k('box', VC.chrome, [0, y0 + h * 0.86, zF + 0.03], [w * 0.2, 0.05, 0.03]);
        k('box', paint, [0, y0 - 0.02, zF + 0.05], [w * 1.03, 0.2, 0.2]); k('box', VC.dark, [0, y0 - 0.13, zF + 0.03], [w * 0.94, 0.08, 0.16]); k('box', VC.plate, [0, y0 - 0.02, zF + 0.155], [w * 0.2, 0.08, 0.012]);
        [-1, 1].forEach(function (s) { k('box', VC.dark, [s * w * 0.39, y0 + h * 0.42, zF + 0.012], [w * 0.19, 0.2, 0.05]); k('box', M.lamp, [s * w * 0.385, y0 + h * 0.42, zF + 0.035], [w * 0.13, 0.13, 0.04]); k('box', VC.amber, [s * w * 0.475, y0 + h * 0.42, zF + 0.03], [w * 0.035, 0.13, 0.04]); k('ball', M.lamp, [s * w * 0.36, y0 - 0.03, zF + 0.15], [0.09, 0.09, 0.04]); });
    };
    // Kabin (önü düz kamyon): profil gövde, ön cam, yan camlar, kapı, ayna, güneşlik, tavan lambaları
    G.kCab = function (k, w, zF, L, y0, top, paint, o) {
        o = o || {}; var M = this.M, H = top - y0, zR = zF - L, belt = y0 + H * 0.48, A = [zF, belt], B = [zF - H * 0.15, top - 0.12], ws = [[zR + L * 0.3, belt + 0.03], [zF - 0.13, belt + 0.03], [B[0] - 0.09, top - 0.17], [zR + L * 0.3, top - 0.17]];
        k.prof(paint, [[zR, y0], [zF - 0.02, y0], [zF, y0 + 0.06], A, B, [B[0] - 0.1, top], [zR + 0.08, top], [zR, top - 0.08]], w, 0, 0.05);
        pane(k, M, A, B, w * 0.9); sidePane(k, M, ws, w / 2);
        this.kFace(k, w, zF, y0, belt, paint); k('box', VC.dark, [0, top - 0.06, B[0] + 0.06], [w * 0.9, 0.035, 0.18], [12, 0, 0]);
        [-1, 1].forEach(function (s) {
            var x = s * (w / 2 + 0.002); k('box', VC.dark, [x, y0 + H * 0.29, zR + L * 0.27], [0.012, H * 0.4, 0.016]); k('box', VC.dark, [x, y0 + H * 0.36, zF - 0.1], [0.012, H * 0.24, 0.016]); k('box', VC.chrome, [x, belt - 0.09, zR + L * 0.38], [0.035, 0.03, 0.13]);
            k('box', VC.dark, [s * (w / 2 + 0.07), belt + 0.2, zF - 0.02], [0.16, 0.025, 0.025]); k('box', VC.dark, [s * (w / 2 + 0.13), belt + 0.13, zF - 0.02], [0.09, 0.27, 0.05]); k('box', VC.chrome, [s * (w / 2 + 0.13), belt + 0.13, zF - 0.048], [0.07, 0.23, 0.01]);
            k('box', VC.mid, [s * (w / 2 - 0.02), y0 - 0.1, zR + 0.1], [0.12, 0.05, 0.2]);
        });
        if (o.lamps !== false) [-0.36, 0, 0.36].forEach(function (q) { k('box', VC.amber, [q * w, top + 0.02, B[0] - 0.16], [0.09, 0.045, 0.06]); });
        if (o.stack) [-1, 1].forEach(function (s) { k('cyl', VC.chrome, [s * w * 0.4, y0 + H * 0.62, zR - 0.08], [0.09, H * 1.1, 0.09]); k('cyl', VC.dark, [s * w * 0.4, y0 + H * 1.19, zR - 0.08], [0.07, 0.06, 0.07]); k('cyl', VC.mid, [s * w * 0.4, y0 + H * 0.4, zR - 0.08], [0.13, H * 0.4, 0.13]); });
        if (o.wind) k.prof(paint, [[zR + 0.02, top - 0.01], [B[0] - 0.22, top - 0.01], [B[0] - 0.3, top + 0.06], [zR + 0.02, top + o.wind]], w * 0.84, 0, 0.03);
    };
    // Şasi, yakıt depoları, çamurluklar, arka tampon ve lambalar
    G.kChassis = function (k, w, zF, zB, y, r, axR, axF, hx) {
        var M = this.M; [-1, 1].forEach(function (s) {
            k('box', VC.dark, [s * w * 0.2, y - 0.1, (zF + zB) / 2], [0.1, 0.16, zF - zB - 0.1]);
            var gz = (axF + axR[0]) / 2 - 0.02, gl = Math.min(0.75, axF - axR[0] - r * 2 - 0.15); if (gl > 0.2) { k('cyl', VC.chrome, [s * w * 0.36, y - 0.22, gz], [0.3, gl, 0.3], [90, 0, 0]); [-0.3, 0.3].forEach(function (q) { k('cyl', VC.dark, [s * w * 0.36, y - 0.22, gz + q * gl], [0.315, 0.03, 0.315], [90, 0, 0]); }); }
            arch(k, s, hx + 0.008, r, axF);
            k('box', VC.dark, [s * w * 0.36, y - 0.42, axR[axR.length - 1] - r - 0.1], [w * 0.22, 0.32, 0.03]);
            k('box', VC.dark, [s * w * 0.36, y - 0.1, zB - 0.01], [w * 0.2, 0.13, 0.05]); k('box', M.redLamp, [s * w * 0.385, y - 0.1, zB - 0.035], [w * 0.1, 0.09, 0.03]); k('box', VC.amber, [s * w * 0.31, y - 0.1, zB - 0.035], [w * 0.05, 0.09, 0.03]);
        });
        k('box', VC.mid, [0, y - 0.32, zB + 0.03], [w * 0.86, 0.07, 0.06]); k('box', VC.plate, [0, y - 0.12, zB - 0.03], [w * 0.2, 0.08, 0.02]);
    };
    // Direksiyon başındaki oturan operatör (tek çizim)
    G.kDriver = function (n, hat) {
        var o = { bw: 0.42, vest: ['#f07f16', '#2f74c4', '#36984d'][n % 3], pants: '#33425c', skin: ['#e8b78e', '#8d5a3a', '#c98f66'][n % 3], hair: '#2b1d14', shirt: ['#7a3b2c', '#3c5a86', '#c9c2ae'][n % 3], hat: hat || '#f2c62b', more: function (f) {
            [-1, 1].forEach(function (s) { f.a('cap', o.pants, [s * 0.11, 0.76, 0.2], [0.16, 0.26, 0.16], [90, 0, 0]); f.a('cap', o.pants, [s * 0.11, 0.56, 0.4], [0.14, 0.22, 0.14]); f.a('box', '#4a3322', [s * 0.11, 0.38, 0.45], [0.13, 0.1, 0.25]);
                f.a('cap', o.shirt, [s * 0.25, 1.12, 0.1], [0.12, 0.2, 0.13], [-40, 0, 0]); f.a('cap', o.shirt, [s * 0.2, 1.02, 0.3], [0.11, 0.18, 0.11], [80, 0, 0]); f.a('ball', '#d9b56a', [s * 0.16, 1.04, 0.44], [0.11, 0.11, 0.11]); }); } };
        return this.figBody(o);
    };
    // Forklift gövdesi (ölçü 1): karşı ağırlık, koruma kafesi, koltuk, direksiyon, direk, tüp, çalışma lambaları
    G.kLift = function (root, paint, n) {
        var k = this.kit(this.B()), M = this.M;
        k.prof(paint, [[-1.12, 0.42], [-0.9, 0.24], [-0.35, 0.24], [-0.35, 1.02], [-0.98, 1.02], [-1.14, 0.86]], 1.02, 0, 0.07);                                        // karşı ağırlık
        k('box', VC.dark, [0, 0.98, -1.05], [0.6, 0.02, 0.03]); [0.5, 0.62, 0.74].forEach(function (y) { k('box', VC.dark, [0, y, -1.13], [0.56, 0.04, 0.05]); });
        k.prof(paint, [[-0.4, 0.26], [0.62, 0.26], [0.8, 0.42], [0.8, 0.62], [0.3, 0.62], [0.22, 0.56], [-0.4, 0.56]].filter(function (p, i) { return i !== 5; }), 0.86, 0, 0.04);
        k.prof(paint, [[0.44, 0.6], [0.8, 0.6], [0.8, 0.94], [0.68, 1.08], [0.58, 1.08]], 0.84, 0, 0.04);                                                                // ön panel
        k('box', VC.dark, [0, 1.09, 0.62], [0.5, 0.03, 0.14]); k('cyl', VC.dark, [0, 1.1, 0.42], [0.04, 0.34, 0.04], [-52, 0, 0]); k('cyl', VC.rub, [0, 1.2, 0.29], [0.34, 0.035, 0.34], [38, 0, 0]);
        k('box', VC.mid, [0, 0.78, -0.18], [0.66, 0.34, 0.56]); k('box', VC.rub, [0, 0.98, -0.14], [0.52, 0.11, 0.5]); k('box', VC.rub, [0, 1.24, -0.42], [0.5, 0.5, 0.1], [-8, 0, 0]);
        k('cyl', '#d9dfe2', [0, 1.2, -0.82], [0.34, 0.74, 0.34], [0, 0, 90]); [-0.2, 0.2].forEach(function (x) { k('cyl', VC.dark, [x, 1.2, -0.82], [0.36, 0.04, 0.36], [0, 0, 90]); });
        [-1, 1].forEach(function (s) {
            k('box', VC.dark, [s * 0.44, 1.56, 0.62], [0.065, 1.02, 0.065], [-14, 0, 0]); k('box', VC.dark, [s * 0.44, 1.56, -0.56], [0.065, 1.08, 0.065], [5, 0, 0]); k('box', VC.dark, [s * 0.44, 2.08, 0], [0.075, 0.07, 1.16]);
            k('box', paint, [s * 0.5, 0.64, 0.32], [0.2, 0.06, 0.74]); k('box', VC.mid, [s * 0.5, 0.36, -0.12], [0.12, 0.05, 0.34]);
            k('box', VC.dark, [s * 0.36, 1.9, 0.56], [0.14, 0.11, 0.07]); k('box', M.lamp, [s * 0.36, 1.9, 0.6], [0.1, 0.075, 0.03]); k('box', M.redLamp, [s * 0.4, 0.94, -1.1], [0.1, 0.07, 0.04]);
            k('box', VC.mid, [s * 0.3, 1.2, 0.98], [0.09, 2.2, 0.12]); k('box', VC.dark, [s * 0.235, 1.2, 0.99], [0.03, 2.1, 0.07]); k('cyl', VC.chrome, [s * 0.17, 1.0, 0.95], [0.05, 1.7, 0.05]);
            k('box', VC.dark, [s * 0.36, 0.72, 0.86], [0.06, 0.06, 0.3], [18, 0, 0]);
        });
        for (var i = 0; i < 6; i++) k('box', VC.dark, [0, 2.08, -0.5 + i * 0.2], [0.86, 0.04, 0.05]); k('box', VC.mid, [0, 2.28, 0.98], [0.7, 0.07, 0.13]); k('box', VC.mid, [0, 0.2, 0.98], [0.7, 0.08, 0.13]); k('box', VC.mid, [0, 1.3, 0.94], [0.68, 0.06, 0.05]);
        k('cyl', VC.dark, [0.34, 2.13, -0.44], [0.12, 0.05, 0.12]); k('ball', M.beacon, [0.34, 2.2, -0.44], [0.15, 0.17, 0.15]);
        root.addChild(k.b.build('forkBody', true)); this.kAxle(root, 0.62, 0.32, 0.5, 0.24, paint === '#f5b80a' ? '#e8e4d8' : '#f5b80a'); this.kAxle(root, -0.66, 0.26, 0.47, 0.2, paint === '#f5b80a' ? '#e8e4d8' : '#f5b80a');
        var dr = this.kDriver(n || 0); dr.setLocalScale(0.86, 0.86, 0.86); dr.setLocalPosition(0, 0.42, -0.16); root.addChild(dr); root.drv = dr;
    };
    // Çatal taşıyıcı: sırt ızgarası + konik uçlu çatallar (merkez y=0)
    G.kForks = function (k) {
        k('box', VC.dark, [0, -0.1, 0], [0.84, 0.08, 0.07]); k('box', VC.dark, [0, 0.16, 0], [0.84, 0.08, 0.07]); [-0.36, -0.18, 0, 0.18, 0.36].forEach(function (x) { k('box', VC.dark, [x, 0.34, 0], [0.035, 0.44, 0.04]); }); k('box', VC.dark, [0, 0.56, 0], [0.76, 0.045, 0.045]);
        [-0.25, 0.25].forEach(function (x) { k('box', VC.mid, [x, 0.0, 0.06], [0.11, 0.42, 0.05]); k.prof(VC.mid, [[0.04, -0.225], [1.1, -0.215], [1.1, -0.2], [0.5, -0.175], [0.04, -0.175]], 0.11, x, 0); });
    };
    // Karayolu araçları
    G.roadVeh = function (b, t, w, l) {
        var M = this.M, k = this.kit(b), paint = t.pc || (t.logs ? '#c4352b' : t.box ? '#2f67b5' : t.cont ? '#e08a1e' : t.flat ? '#3c8a4e' : '#eceff1'), i, r = 0.35, zF = l / 2, zB = -l / 2;
        if (t.van) return this.kVan(k, w, l, paint);
        var L = Math.min(1.25, l * 0.27), axF = zF - 0.52, axR = l > 4.8 ? [zB + 1.45, zB + 0.62] : [zB + 1.3, zB + 0.52], y = 0.8, bF = zF - L - (t.logs ? 0.26 : 0.16), bl = bF - zB, bz = (bF + zB) / 2;
        t.ax = [[axF, r, w / 2 - 0.07, 0.24, 0], [axR[0], r, w / 2 - 0.13, 0.22, 1], [axR[1], r, w / 2 - 0.13, 0.22, 1]];
        this.kChassis(k, w, zF, zB, y, r, axR, axF, w * 0.49);
        this.kCab(k, w * 0.98, zF, L, 0.56, t.cont ? 2.12 : 2.02, paint, { stack: t.logs || t.flat, wind: t.box ? 0.26 : t.cont ? 0.2 : 0 });
        if (!t.logs) { k('box', VC.mid, [0, y + 0.02, bz], [w * 0.98, 0.09, bl]); [-1, 1].forEach(function (s) { k('box', VC.dark, [s * w * 0.47, y - 0.09, (axR[0] + axR[1]) / 2], [w * 0.14, 0.04, r * 2 + axR[0] - axR[1] + 0.12]); for (i = 0; i < 4; i++) k('box', i % 2 ? '#f2efe2' : VC.red, [s * w * 0.492, y + 0.02, bz + (i - 1.5) * bl * 0.25], [0.012, 0.05, bl * 0.16]); }); }
        if (t.logs) {
            k('box', VC.dark, [0, y - 0.02, bz], [w * 0.5, 0.1, bl]); k('box', VC.mid, [0, y + 0.5, bF + 0.02], [w * 0.92, 0.86, 0.05]); for (i = 0; i < 5; i++) k('box', VC.dark, [(i - 2) * w * 0.19, y + 0.5, bF - 0.01], [0.035, 0.84, 0.04]);
            [0.32, -0.02, -0.38].forEach(function (q) { k('box', paint, [0, y + 0.06, bz + q * bl], [w * 0.98, 0.1, 0.13]); [-1, 1].forEach(function (s) { k('box', VC.mid, [s * w * 0.47, y + 0.52, bz + q * bl], [0.06, 0.95, 0.08]); }); });
            [[-0.44, 0], [0, 0], [0.44, 0], [-0.22, 1], [0.22, 1], [-0.44, 2], [0, 2], [0.44, 2]].forEach(function (g, j) { var x = g[0] * (w / 1.4) * 0.94, yy = y + 0.32 + g[1] * 0.31, d = 0.37 + (j * 7 % 3) * 0.02, ln = bl * (0.93 + (j * 5 % 4) * 0.02);
                k('cyl', M.bark, [x, yy, bz - 0.03], [d, ln, d], [90, 0, 0]); [-1, 1].forEach(function (s) { k('cyl', '#d9b37c', [x, yy, bz - 0.03 + s * ln / 2], [d * 0.86, 0.02, d * 0.86], [90, 0, 0]); k('cyl', '#b98a52', [x, yy, bz - 0.03 + s * (ln / 2 + 0.006)], [d * 0.4, 0.02, d * 0.4], [90, 0, 0]); }); });
            [0.18, -0.2].forEach(function (q) { k('box', VC.amber, [0, y + 1.15, bz + q * bl], [w * 0.88, 0.02, 0.06]); });
        }
        if (t.box || t.cont) {
            var c = t.box ? '#eef1f2' : '#3f8bab', d2 = t.box ? '#cfd6da' : '#2f7391', h = t.box ? 1.24 : 1.36, y1 = y + 0.07, yc = y1 + h / 2, nR = Math.round(bl / 0.2);
            k('box', c, [0, yc, bz], [w * 0.95, h, bl]); k('box', d2, [0, y1 + h, bz], [w * 0.99, 0.06, bl + 0.02]); k('box', d2, [0, y1 + 0.03, bz], [w * 0.99, 0.08, bl + 0.02]);
            [-1, 1].forEach(function (s) {
                [zB + 0.03, bF - 0.03].forEach(function (z) { k('box', d2, [s * w * 0.472, yc, z], [0.08, h, 0.08]); });
                if (t.cont) for (i = 1; i < nR; i++) k('box', d2, [s * w * 0.478, yc, zB + i * bl / nR], [0.03, h * 0.84, 0.07]);
                else { k('box', paint, [s * w * 0.476, y1 + 0.22, bz], [0.012, 0.12, bl * 0.97]); k('box', M.sign, [s * w * 0.48, yc + 0.12, bz], [bl * 0.72, bl * 0.18, 0.02], [0, s * 90, 0]); }
                k('box', d2, [s * w * 0.225, yc, zB - 0.012], [w * 0.43, h * 0.9, 0.03]); [0.1, 0.32].forEach(function (q) { k('cyl', VC.chrome, [s * w * q, yc, zB - 0.045], [0.03, h * 0.9, 0.03]); k('box', VC.chrome, [s * w * q, y1 + h * 0.36, zB - 0.055], [0.1, 0.035, 0.03]); });
            });
            if (t.box) { k('box', VC.mid, [0, y1 + h - 0.24, bF + 0.09], [w * 0.62, 0.36, 0.16]); for (i = 0; i < 3; i++) k('box', VC.dark, [0, y1 + h - 0.33 + i * 0.09, bF + 0.175], [w * 0.5, 0.03, 0.02]); }
            else for (i = 1; i < 6; i++) k('box', d2, [0, y1 + h + 0.035, zB + i * bl / 6], [w * 0.86, 0.02, 0.09]);
        }
        if (t.flat) {
            k('box', M.timber, [0, y + 0.075, bz], [w * 0.94, 0.05, bl * 0.99], [0, 0, 0], [1, 2]); k('box', VC.mid, [0, y + 0.42, bF - 0.03], [w * 0.94, 0.66, 0.05]); for (i = 0; i < 5; i++) k('box', VC.dark, [(i - 2) * w * 0.19, y + 0.42, bF - 0.065], [0.035, 0.62, 0.03]);
            [0.235, -0.255].forEach(function (q) { var pz = bz + q * bl, pl = bl * 0.45; [0, 1].forEach(function (r2) { var by = y + 0.16 + r2 * 0.44; [-0.36, 0, 0.36].forEach(function (g) { k('box', '#7d5a36', [0, by, pz + g * pl], [w * 0.86, 0.07, 0.08]); }); for (var f = 0; f < 4; f++) k('box', M.timberP || M.timber, [0, by + 0.08 + f * 0.085, pz], [w * 0.84, 0.078, pl], [0, 0, 0], [1, 0.4]); });
                [-0.25, 0.25].forEach(function (g) { k('box', VC.dark, [0, y + 0.98, pz + g * pl], [w * 0.86, 0.015, 0.04]); [-1, 1].forEach(function (s) { k('box', VC.dark, [s * w * 0.425, y + 0.56, pz + g * pl], [0.015, 0.86, 0.04]); }); }); });
            [-1, 1].forEach(function (s) { [0.44, 0, -0.46].forEach(function (q) { k('box', VC.mid, [s * w * 0.475, y + 0.4, bz + q * bl], [0.05, 0.66, 0.07]); }); });
        }
    };
    // Panelvan
    G.kVan = function (k, w, l, paint) {
        var M = this.M, zF = l / 2, zB = -l / 2, r = 0.31, aF = zF - 0.5, aR = zB + 0.52; this._vanAx = [[aF, r, w / 2 - 0.05, 0.2, 0], [aR, r, w / 2 - 0.05, 0.2, 0]];
        k.prof(paint, [[zB, 0.36], [zF - 0.04, 0.36], [zF, 0.46], [zF - 0.02, 0.8], [zF - 0.14, 0.9], [zF - 0.52, 1.02], [zB, 1.02]], w, 0, 0.05);
        k.prof(paint, [[zB, 0.98], [zF - 0.5, 0.98], [zF - 0.92, 1.62], [zF - 1.02, 1.68], [zB + 0.08, 1.68], [zB, 1.6]], w * 0.97, 0, 0.05);
        pane(k, M, [zF - 0.5, 1.0], [zF - 0.9, 1.6], w * 0.86); sidePane(k, M, [[zF - 1.18, 1.06], [zF - 0.68, 1.06], [zF - 0.99, 1.54], [zF - 1.18, 1.54]], w * 0.485);
        k('box', VC.dark, [0, 0.66, zF + 0.002], [w * 0.5, 0.16, 0.03]); k('box', VC.chrome, [0, 0.66, zF + 0.015], [w * 0.44, 0.02, 0.02]); k('box', VC.dark, [0, 0.42, zF], [w * 0.98, 0.14, 0.1]); k('box', VC.plate, [0, 0.44, zF + 0.055], [w * 0.24, 0.07, 0.01]);
        k('box', VC.dark, [0, 0.42, zB], [w * 0.98, 0.12, 0.08]); k('box', VC.dark, [0, 1.0, zB - 0.002], [0.015, 1.1, 0.015]); [-1, 1].forEach(function (s) {
            k('box', M.lamp, [s * w * 0.38, 0.68, zF - 0.005], [w * 0.17, 0.13, 0.04]); k('box', M.redLamp, [s * w * 0.44, 0.88, zB - 0.005], [w * 0.08, 0.26, 0.03]); k('box', M.glass, [s * w * 0.22, 1.32, zB - 0.004], [w * 0.36, 0.34, 0.02]);
            [aF, aR].forEach(function (z) { arch(k, s, w / 2 + 0.008, r, z); });
            k('box', '#1f5b3a', [s * w * 0.5, 0.86, -0.1], [0.012, 0.1, l * 0.8]); k('box', '#e3b23c', [s * w * 0.5, 0.78, -0.1], [0.012, 0.03, l * 0.8]); k('box', M.sign, [s * w * 0.49, 1.3, zB + 0.62], [0.96, 0.24, 0.016], [0, s * 90, 0]);
            k('box', VC.dark, [s * w * 0.503, 0.72, zF - 1.22], [0.01, 0.6, 0.014]); k('box', VC.chrome, [s * w * 0.503, 0.96, zF - 1.1], [0.02, 0.025, 0.1]); k('box', VC.dark, [s * (w / 2 + 0.07), 1.12, zF - 0.72], [0.14, 0.13, 0.07]);
            k('box', VC.mid, [s * w * 0.36, 1.73, -0.25], [0.035, 0.05, 1.5]);
        });
        [-0.8, -0.2, 0.3].forEach(function (z) { k('box', VC.mid, [0, 1.76, z], [w * 0.8, 0.03, 0.05]); }); k('cyl', '#c9ced2', [-0.2, 1.83, -0.25], [0.12, 1.4, 0.12], [90, 0, 0]); k('box', VC.dark, [0, 1.74, zF - 1.16], [w * 0.5, 0.06, 0.14]); k('ball', M.beacon, [0.2, 1.8, zF - 1.16], [0.13, 0.13, 0.13]); k('ball', M.beacon, [-0.2, 1.8, zF - 1.16], [0.13, 0.13, 0.13]);
    };
    // Tekerlekli yükleyici
    G.kLoader = function (k, w, l, paint) {
        var M = this.M, r = 0.46, aF = l * 0.3, aB = -l * 0.24; this._vanAx = [[aF, r, w / 2 - 0.13, 0.34, 0, paint], [aB, r, w / 2 - 0.13, 0.34, 0, paint]];
        k.prof(paint, [[-l * 0.5, 0.5], [-l * 0.44, 0.4], [-0.1, 0.4], [-0.1, 1.12], [-l * 0.42, 1.06], [-l * 0.5, 0.94]], w * 0.62, 0, 0.06); for (var i = 0; i < 4; i++) k('box', VC.dark, [0, 0.6 + i * 0.09, -l * 0.5 - 0.005], [w * 0.42, 0.045, 0.03]);
        [-1, 1].forEach(function (s) { for (var j = 0; j < 4; j++) k('box', VC.dark, [s * w * 0.312, 0.9, -l * 0.4 + j * 0.09], [0.015, 0.16, 0.04]); k('box', paint, [s * w * 0.4, 0.98, aB], [w * 0.24, 0.06, r * 1.9]); k('box', paint, [s * w * 0.4, 0.84, aB - r * 1.05], [w * 0.24, 0.3, 0.05], [-14, 0, 0]); k('box', paint, [s * w * 0.4, 0.98, aF - 0.05], [w * 0.24, 0.05, r * 1.7]); });
        k('box', VC.dark, [0, 0.56, l * 0.06], [w * 0.3, 0.3, 0.5]); k.prof(paint, [[l * 0.12, 0.42], [l * 0.42, 0.42], [l * 0.42, 0.7], [l * 0.32, 1.02], [l * 0.16, 1.02]], w * 0.46, 0, 0.04);
        k('box', paint, [0, 1.12, -0.12], [w * 0.58, 0.12, 0.8]); k.prof(M.glass, [[-0.44, 1.16], [0.24, 1.16], [0.16, 1.78], [-0.4, 1.78]], w * 0.52, 0, 0.02);
        [-1, 1].forEach(function (s) { k('box', VC.dark, [s * w * 0.255, 1.47, 0.2], [0.055, 0.66, 0.055], [-7, 0, 0]); k('box', VC.dark, [s * w * 0.255, 1.47, -0.42], [0.055, 0.66, 0.055], [4, 0, 0]); k('box', VC.dark, [s * w * 0.255, 1.47, -0.12], [0.035, 0.64, 0.04]); k('box', M.lamp, [s * w * 0.2, 1.88, 0.2], [0.12, 0.08, 0.05]); k('box', M.redLamp, [s * w * 0.24, 0.86, -l * 0.5], [0.1, 0.07, 0.03]); });
        k('box', paint, [0, 1.81, -0.12], [w * 0.62, 0.08, 0.86]); k('ball', M.beacon, [0, 1.92, -0.3], [0.15, 0.15, 0.15]); k('cyl', VC.chrome, [w * 0.18, 1.3, -l * 0.34], [0.07, 0.44, 0.07]);
        [-1, 1].forEach(function (s) { k('box', paint, [s * w * 0.2, 0.86, l * 0.5], [0.09, 0.16, 0.9], [24, 0, 0]); k('cyl', VC.chrome, [s * w * 0.12, 0.82, l * 0.42], [0.05, 0.6, 0.05], [108, 0, 0]); });
        var bz = l * 0.66; k('box', VC.mid, [0, 0.16, bz + 0.28], [w * 1.02, 0.05, 0.62]); k('box', VC.mid, [0, 0.42, bz - 0.02], [w * 1.02, 0.54, 0.05]); k('box', VC.mid, [0, 0.7, bz + 0.09], [w * 1.02, 0.05, 0.28], [-20, 0, 0]);
        [-1, 1].forEach(function (s) { k.prof(VC.mid, [[bz - 0.03, 0.14], [bz + 0.58, 0.14], [bz + 0.24, 0.72], [bz - 0.03, 0.72]], 0.045, s * w * 0.5, 0); }); for (i = 0; i < 6; i++) k('box', VC.chrome, [(i - 2.5) * w * 0.18, 0.15, bz + 0.64], [0.08, 0.04, 0.14]);
        k('ball', M.sawdust, [0, 0.3, bz + 0.22], [w * 0.88, 0.46, 0.46]);
    };
    G.yardVeh = function (b, t, w, l) { this.kLoader(this.kit(b), w, l, '#e8871e'); };
    // Saha taşıyıcısı: küçük kabinli elektrikli platform aracı
    G.kCart = function (k) {
        var M = this.M, y = '#f5b80a'; k('box', VC.dark, [0, 0.36, -0.12], [0.84, 0.12, 1.66]); k('box', M.pallet, [0, 0.45, -0.34], [0.94, 0.07, 1.16], [0, 0, 0], [1, 1]); k('box', VC.mid, [0, 0.42, -0.94], [0.94, 0.12, 0.05]);
        k.prof(y, [[0.28, 0.3], [0.9, 0.3], [0.94, 0.42], [0.9, 0.74], [0.28, 0.74]], 0.92, 0, 0.05); k.prof(M.glass, [[0.32, 0.72], [0.88, 0.72], [0.76, 1.22], [0.32, 1.22]], 0.8, 0, 0.02);
        [-1, 1].forEach(function (s) { k('box', VC.dark, [s * 0.4, 0.98, 0.82], [0.05, 0.54, 0.05], [-13, 0, 0]); k('box', VC.dark, [s * 0.4, 0.98, 0.32], [0.05, 0.54, 0.05]); k('box', M.lamp, [s * 0.32, 0.56, 0.925], [0.15, 0.1, 0.03]); k('box', M.redLamp, [s * 0.4, 0.42, -0.97], [0.09, 0.07, 0.03]); });
        k('box', y, [0, 1.25, 0.54], [0.9, 0.06, 0.62]); k('ball', M.beacon, [0, 1.33, 0.46], [0.13, 0.13, 0.13]); k('box', VC.dark, [0, 0.36, 0.93], [0.9, 0.1, 0.06]); k('box', VC.mid, [0, 0.72, 0.24], [0.9, 0.5, 0.04]);
    };
    // Otomobil (park alanı) – (ox,oz) konumunda, yaw ile
    G.kCar = function (b, ox, oy, oz, yaw, paint, wheels) {
        var k = this.kit(b), M = this.M, self = this, pv = b.xf; b.xf = new pc.Mat4().setTRS(new pc.Vec3(ox, oy, oz), new pc.Quat().setFromEulerAngles(0, yaw, 0), pc.Vec3.ONE);
        k.prof(paint, [[-1.12, 0.3], [1.1, 0.3], [1.16, 0.42], [1.1, 0.6], [0.5, 0.72], [-1.04, 0.74], [-1.15, 0.62]], 1.04, 0, 0.06); k.prof(M.glass, [[-0.92, 0.71], [0.56, 0.69], [0.12, 1.06], [-0.62, 1.08]], 0.9, 0, 0.03); k.prof(paint, [[-0.68, 1.05], [0.16, 1.03], [0.06, 1.12], [-0.6, 1.13]], 0.88, 0, 0.02);
        [-1, 1].forEach(function (s) { k('box', M.lamp, [s * 0.38, 0.54, 1.12], [0.2, 0.1, 0.05]); k('box', M.redLamp, [s * 0.4, 0.62, -1.12], [0.18, 0.09, 0.04]); k('box', paint, [s * 0.43, 0.88, -0.22], [0.05, 0.36, 0.06]); k('box', paint, [s * 0.56, 0.78, 0.36], [0.1, 0.07, 0.06]); [0.68, -0.68].forEach(function (z) { arch(k, s, 0.528, 0.25, z); if (wheels !== false) self.kWheel(k, s * 0.46, 0.25, z, 0.25, 0.19, s); }); });
        k('box', VC.dark, [0, 0.36, 1.12], [0.9, 0.09, 0.08]); k('box', VC.dark, [0, 0.36, -1.12], [0.9, 0.09, 0.08]); b.xf = pv;
    };
    // Duran kamyon: tekerlekleriyle tek parça
    G.kParked = function (b, ox, oy, oz, yaw, t, w, l) {
        var pv = b.xf, k, self = this; b.xf = new pc.Mat4().setTRS(new pc.Vec3(ox, oy, oz), new pc.Quat().setFromEulerAngles(0, yaw, 0), pc.Vec3.ONE); this.roadVeh(b, t, w, l); k = this.kit(b);
        t.ax.forEach(function (a) { [-1, 1].forEach(function (s) { self.kWheel(k, s * a[2], a[1], a[0], a[1], a[3], s); }); }); b.xf = pv;
    };
    // Ana sevkiyat kamyonu: burunlu kabin, ahşap kasa (ileri yön +Z; çağıran -X'e çevirir)
    G.kMainTruck = function (root) {
        var M = this.M, C = M.truckCab, k = this.kit(this.B()), r = 0.44, w = 1.9, i;
        this.kChassis(k, w, 3.15, -2.82, 0.92, r, [0.05, -1.75], 2.25, 0.88);
        k.prof(C, [[1.1, 0.56], [2.62, 0.56], [2.62, 1.36], [2.36, 2.06], [2.26, 2.12], [1.2, 2.12], [1.1, 2.04]], 1.76, 0, 0.06);                                        // kabin
        k.prof(C, [[2.5, 0.6], [3.2, 0.6], [3.26, 0.7], [3.2, 1.18], [3.08, 1.27], [2.5, 1.36]], 1.5, 0, 0.07);                                                            // motor kaputu
        pane(k, M, [2.62, 1.38], [2.37, 2.03], 1.56); sidePane(k, M, [[1.6, 1.42], [2.48, 1.42], [2.3, 1.94], [1.6, 1.94]], 0.88);
        this.kFace(k, 1.5, 3.24, 0.62, 1.24, C); k('box', VC.chrome, [0, 0.56, 3.32], [1.92, 0.2, 0.16]); k('box', VC.plate, [0, 0.57, 3.41], [0.4, 0.12, 0.012]); k('box', VC.dark, [0, 2.0, 2.47], [1.6, 0.04, 0.24], [14, 0, 0]);
        k('box', VC.dark, [0, 1.335, 2.85], [0.04, 0.03, 0.5], [9, 0, 0]);
        [-1, 1].forEach(function (s) {
            [[-62, 0.1], [-31, 0], [0, 0], [31, 0], [62, 0.1]].forEach(function (a) { var t = a[0] * 0.01745, R = r + 0.1; k('box', C, [s * 0.86, r + Math.cos(t) * R, 2.25 + Math.sin(t) * R], [0.32, 0.055, 0.33], [a[0], 0, 0]); });                // ön çamurluk kemeri
            [0.05, -1.75].forEach(function (z) { [-50, -17, 17, 50].forEach(function (a) { var t = a * 0.01745, R = r + 0.07; k('box', VC.dark, [s * 0.76, r + Math.cos(t) * R, z + Math.sin(t) * R], [0.42, 0.035, 0.32], [a, 0, 0]); }); });
            k('box', VC.dark, [s * 0.882, 1.04, 1.52], [0.012, 0.76, 0.018]); k('box', VC.chrome, [s * 0.885, 1.3, 1.68], [0.035, 0.035, 0.15]); k('box', VC.chrome, [s * 0.86, 0.5, 1.45], [0.16, 0.06, 0.4]);
            k('box', VC.dark, [s * 0.96, 1.72, 2.42], [0.2, 0.03, 0.03]); k('box', VC.dark, [s * 1.05, 1.62, 2.42], [0.1, 0.34, 0.06]); k('box', VC.chrome, [s * 1.05, 1.62, 2.386], [0.08, 0.3, 0.012]);
            k('cyl', VC.mid, [s * 0.72, 1.3, 0.98], [0.16, 0.8, 0.16]); k('cyl', VC.chrome, [s * 0.72, 1.98, 0.98], [0.11, 0.9, 0.11]); k('cyl', VC.dark, [s * 0.72, 2.45, 0.98], [0.085, 0.05, 0.085]);
            for (i = 0; i < 4; i++) k('box', i % 2 ? '#f2efe2' : VC.red, [s * 0.975, 0.96, 0.3 - i * 0.95], [0.012, 0.06, 0.5]);
            // kasa: iki sıra tahta, çelik dikmeler
            if (s > 0) [1.2, 1.42, 1.64].forEach(function (y) { k('box', M.timber, [s * 0.93, y, -0.98], [0.06, 0.17, 3.62], [0, 0, 0], [1, 1]); }); if (s > 0) for (i = 0; i < 4; i++) k('box', VC.mid, [s * 0.96, 1.4, 0.72 - i * 1.13], [0.05, 0.86, 0.09]);
        });
        [-0.36, 0, 0.36].forEach(function (q) { k('box', VC.amber, [q * 1.76, 2.14, 2.2], [0.12, 0.05, 0.08]); });
        k('box', M.timber, [0, 1.0, -0.98], [1.88, 0.1, 3.68], [0, 0, 0], [1, 2]); k('box', VC.mid, [0, 0.93, -0.98], [1.9, 0.06, 3.7]);
        k('box', VC.mid, [0, 1.5, 0.84], [1.84, 1.0, 0.06]); for (i = 0; i < 6; i++) k('box', VC.dark, [(i - 2.5) * 0.3, 1.5, 0.8], [0.04, 0.96, 0.04]); [1.2, 1.42].forEach(function (y) { k('box', M.timber, [0, y, -2.82], [1.84, 0.17, 0.06], [0, 0, 0], [1, 1]); });
        var sd = this.kit(this.B()); [0.14, 0.36, 0.58].forEach(function (y) { sd('box', M.timber, [0, y, 0], [0.06, 0.17, 3.62], [0, 0, 0], [1, 1]); }); for (i = 0; i < 4; i++) sd('box', VC.mid, [-0.03, 0.34, 1.7 - i * 1.13], [0.05, 0.74, 0.09]);   // depo tarafındaki açılır yan kapak
        var g = new pc.Entity('truckG'); g.setLocalEulerAngles(0, -90, 0); root.addChild(g); g.addChild(k.b.build('truckBody', true)); var self = this; root.side = sd.b.build('truckSide', true); root.side.setLocalPosition(-0.93, 1.06, -0.98); g.addChild(root.side);
        [[2.25, 0], [0.05, 1], [-1.75, 1]].forEach(function (a) { self.kAxle(g, a[0], r, 0.82, 0.24, null, a[1]); });
    };
    // Traktör (kütük römorku ve fidan aracı)
    G.kTractor = function (root, paint, zo) {
        var k = this.kit(this.B()), M = this.M, z = zo || 0;
        k.prof(paint, [[z + 0.1, 0.5], [z + 0.86, 0.5], [z + 0.9, 0.62], [z + 0.84, 0.94], [z + 0.1, 1.0]], 0.52, 0, 0.05); k('box', VC.dark, [0, 0.7, z + 0.89], [0.36, 0.26, 0.03]); k('box', VC.dark, [0, 0.5, z + 0.1], [0.4, 0.2, 1.4]);
        k.prof(M.glass, [[z - 0.56, 0.92], [z + 0.14, 0.92], [z + 0.06, 1.5], [z - 0.5, 1.5]], 0.74, 0, 0.02); k('box', paint, [0, 1.54, z - 0.22], [0.86, 0.07, 0.72]); k('box', paint, [0, 0.8, z - 0.22], [0.74, 0.26, 0.7]); k('cyl', VC.dark, [0.17, 1.2, z + 0.5], [0.06, 0.5, 0.06]); k('ball', M.beacon, [0, 1.62, z - 0.35], [0.12, 0.12, 0.12]);
        [-1, 1].forEach(function (s) { k('box', VC.dark, [s * 0.36, 1.2, z + 0.1], [0.05, 0.6, 0.05], [-8, 0, 0]); k('box', VC.dark, [s * 0.36, 1.2, z - 0.53], [0.05, 0.6, 0.05], [6, 0, 0]); k('box', M.lamp, [s * 0.16, 0.86, z + 0.89], [0.12, 0.08, 0.03]); [-40, 0, 40].forEach(function (a) { var t = a * 0.01745; k('box', paint, [s * 0.48, 0.44 + Math.cos(t) * 0.5, z - 0.35 + Math.sin(t) * 0.5], [0.24, 0.045, 0.37], [a, 0, 0]); }); });
        root.addChild(k.b.build('tractor', true)); this.kAxle(root, z - 0.35, 0.44, 0.48, 0.22, '#e8c12c'); this.kAxle(root, z + 0.62, 0.27, 0.4, 0.17, '#e8c12c');
    };
    // Ekskavatör alt gövdesi: palet, makaralar, dönen kule, kabin
    G.kExc = function (k) {
        var M = this.M, y = '#f2b20c';
        [-1, 1].forEach(function (s) { k.prof(VC.rub, [[-0.95, 0.12], [-0.8, 0], [0.8, 0], [0.95, 0.12], [0.95, 0.3], [0.8, 0.42], [-0.8, 0.42], [-0.95, 0.3]], 0.36, s * 0.56, 0.02); for (var i = 0; i < 5; i++) k('cyl', VC.mid, [s * 0.74, 0.2, -0.68 + i * 0.34], [0.24, 0.03, 0.24], [0, 0, 90]); for (i = 0; i < 9; i++) k('box', VC.mid, [s * 0.56, 0.425, -0.76 + i * 0.19], [0.37, 0.025, 0.06]); });
        k('cyl', VC.dark, [0, 0.46, 0], [0.8, 0.14, 0.8]); k.prof(y, [[-1.0, 0.55], [0.62, 0.55], [0.62, 0.78], [-0.3, 0.86], [-0.3, 1.16], [-0.92, 1.16], [-1.04, 1.0]].filter(function (p, i) { return i !== 3; }), 1.24, 0, 0.05); k('box', VC.dark, [0, 0.86, -1.03], [0.8, 0.3, 0.03]);
        k.prof(M.glass, [[-0.26, 0.84], [0.6, 0.8], [0.5, 1.5], [-0.26, 1.5]], 0.56, 0.32, 0.02); k('box', y, [0.32, 1.54, 0.12], [0.62, 0.07, 0.84]); [0.05, 0.59].forEach(function (x) { k('box', VC.dark, [x, 1.16, 0.55], [0.05, 0.7, 0.05], [-8, 0, 0]); k('box', VC.dark, [x, 1.16, -0.25], [0.05, 0.7, 0.05]); }); k('box', y, [0.32, 0.88, 0.17], [0.6, 0.18, 0.84]); k('ball', M.beacon, [0.32, 1.63, -0.1], [0.13, 0.13, 0.13]); k('cyl', VC.chrome, [-0.36, 1.28, -0.7], [0.07, 0.3, 0.07]);
    };
    // Lojistik araçları: satın alınan her araç servis yolunda gerçek olarak gidip gelir
    G.buildVeh = function () {
        var M = this.M, self = this; this.veh = [];
        var RD = { g: 'road', xA: 27, xB: 72, zR: 6.45, zL: 4.75, v: 2.6, tw: 3.4 }, FY = { g: 'yard', xA: 22, xB: 56, zR: -4.75, zL: -5.55, v: 1.7, tw: 1.4 };
        function cf(o, e) { return Object.assign({}, o, e); }
        var T = { fl1: cf(FY, { m: M.yellow, w: 1.0, l: 1.5, lift: 1 }), fl2: cf(FY, { m: M.yellow, w: 1.3, l: 2.0, lift: 1 }),
            lt: cf(RD, { m: M.barrel, w: 1.4, l: 3.6, logs: 1 }), ht: cf(RD, { m: M.steel, w: 1.5, l: 4.0, box: 1 }), cc: cf(RD, { m: M.hazard, w: 1.6, l: 4.6, cont: 1 }) }, cnt = {};
        T.van = cf(RD, { m: M.white, w: 1.2, l: 2.6, van: 1 }); T.flat = cf(RD, { m: M.red, w: 1.5, l: 5.2, flat: 1 }); T.wl = cf(RD, { m: M.pbMat && M.pbMat.orange || M.yellow, w: 1.5, l: 2.6, loader: 1 });
        var AMB = [{ id: 'van', max: 1, amb: function (d) { return d.sawLevel >= 2; } }, { id: 'flat', max: 1, amb: function (d) { return d.totalEarned >= 3000; } }, { id: 'wl', max: 1, amb: function (d) { return d.totalEarned >= 800; } }];
        VEH.concat(AMB).forEach(function (v) {
            var t = T[v.id], k, max = v.max;
            for (k = 0; k < max; k++) {
                                var b = self.B(), l = t.l, w = t.w, e;
                if (t.lift) { e = new pc.Entity('veh_' + v.id + k); var lr = new pc.Entity('liftR'), lc = self.B(); t.sc = v.id === 'fl1' ? 0.82 : 0.9; t.sx = v.id === 'fl1' ? 0.72 : 0.75; lr.setLocalScale(t.sx, t.sc, t.sc); e.hb = [1.16 * t.sc, 2.22 * t.sc, 0.625 * t.sx]; e.addChild(lr); self.kLift(lr, v.id === 'fl1' ? '#e8661e' : '#f5b80a', k + 1); self.kForks(self.kit(lc)); var fc = lc.build('forks', true); fc.setLocalPosition(0, 0.36, 1.1); lr.addChild(fc); }
                else { t.ax = null; if (t.loader) self.yardVeh(b, t, w, l); else self.roadVeh(b, t, w, l); e = b.build('veh_' + v.id + k, true); (t.ax || self._vanAx).forEach(function (a) { self.kAxle(e, a[0], a[1], a[2], a[3], a[5], a[4]); }); }
                e.enabled = false; e.vid = v.id; e.vk = k; e.amb = v.amb; e.cfg = t; e.x = t.xA; e.sl = cnt[t.g] = (cnt[t.g] || 0) + 1; e.sl--; e.sp = null; self.app.root.addChild(e); self.veh.push(e);
            }
        });
        this.veh.forEach(function (e) { e.N = cnt[e.cfg.g]; });
        var pb = this.B(); pb.add('box', M.asphalt, [16.0, 0.05, -8.7], [9.2, 0.06, 6.0], [0, 0, 0], [4, 3]);                             // forklift park alanı (depo arkası)
        for (var q = 0; q < 5; q++) { var qx = 17.8 - q * 1.3; pb.add('box', M.lane, [qx - 0.65, 0.09, -10.0], [0.06, 0.01, 3.0]); if (!q) pb.add('box', M.lane, [qx + 0.65, 0.09, -10.0], [0.06, 0.01, 3.0]); pb.add('box', M.hazard, [qx, 0.14, -11.55], [0.8, 0.14, 0.14], [0, 0, 0], [2, 1]); }
        this.liftPark = pb.build('liftPark', false); this.app.root.addChild(this.liftPark); this.liftPark.enabled = false;
    };
    // Saha trafiği: her araç yönlü bir dikdörtgendir; ilerlemeden önce önündeki yerin boş olduğuna bakar (YR: doğuya, YL: batıya giden şerit)
    var YR = -4.68, YL = -5.73;
    function obb(x, z, yaw, hb, m) { var t = yaw * 0.0174533, fx = Math.sin(t), fz = Math.cos(t), o = (hb[1] - hb[0]) / 2; return [x + fx * o, z + fz * o, fx, fz, (hb[0] + hb[1]) / 2 + m, hb[2] + m]; }
    function obbHit(A, B) {
        var o = 9, dx = A[0] - B[0], dz = A[1] - B[1], i, vx, vz, g; if (dx * dx + dz * dz > 25) return 0;
        for (i = 0; i < 4; i++) {
            var S = i < 2 ? A : B; vx = i % 2 ? -S[3] : S[2]; vz = i % 2 ? S[2] : S[3];
            g = A[4] * Math.abs(A[2] * vx + A[3] * vz) + A[5] * Math.abs(-A[3] * vx + A[2] * vz) + B[4] * Math.abs(B[2] * vx + B[3] * vz) + B[5] * Math.abs(-B[3] * vx + B[2] * vz) - Math.abs(dx * vx + dz * vz);
            if (g <= 0) return 0; if (g < o) o = g;
        }
        return o;
    }
    G.yardFree = function (me, nx, nz, ny) {
        var self = this, i, q, L = this._yl, cur, px = me.fa ? me.fa.x : me.x, pz = me.fa ? me.fa.z : me.z, py = me.fa ? me.fa.yaw : me.yaw;
        if (!L) L = this._yl = this.carts.concat(this.veh.filter(function (v) { return v.cfg.lift; }));
        var B = obb(nx, nz, ny, me.hb, 0.02);
        for (i = 0; i < L.length; i++) {
            q = L[i]; if (q === me || !q.enabled) continue; var a = q.fa || q; if (q.cfg.lift && !q.fa) continue;
            var O = obb(a.x, a.z, a.yaw, q.hb, 0), h = obbHit(B, O); if (!h) continue;
            cur = obbHit(obb(px, pz, py, me.hb, 0.02), O); if (cur && h < cur) continue;                       // zaten değiyorsa yalnızca uzaklaşmaya izin ver
            return false;
        }
        return true;
    };
    // Kavşak ayırma: yola giren ya da yoldan ayrılan taşıyıcı dönüş yerini boşken ayırır; ayrılmış yere başka araç girmez
    G.junction = function (c, jx) {
        if (c.jx === jx) return true; var i, L = this._yl; if (!L) return true;
        for (i = 0; i < L.length; i++) { var q = L[i], a = q.fa || q; if (q === c || !q.enabled || q.cfg.lift && !q.fa) continue; if (q.jx !== undefined && q.jx !== null && Math.abs(q.jx - jx) < 3) return false;
            if (a.z > -3.6 || a.z < -6.8) continue; var b = q.cfg.lift ? q.hb[0] : 1, f = q.cfg.lift ? q.hb[1] : 1; if (a.x + f > jx - 1.8 && a.x - b < jx + 1.8) return false; }
        c.jx = jx; return true;
    };
    G.jClosed = function (me, x, nx) {                                                       // x → nx hareketi başkasının ayırdığı kavşağa yeni giriyor mu
        var i, L = this._yl, b = me.cfg.lift ? me.hb[0] : 1, f = me.cfg.lift ? me.hb[1] : 1;
        for (i = 0; L && i < L.length; i++) { var q = L[i]; if (q === me || q.jx === undefined || q.jx === null || !q.enabled) continue; var l = q.jx - 1.8, r = q.jx + 1.8; if (nx + f > l && nx - b < r && !(x + f > l && x - b < r)) return true; }
        return false;
    };
    // Akıllı forklift: gerçek stok görevlerini (hazır taşıma işleri) araçlar arasında paylaştırır; park → al → yükle → git → indir → park
    G.liftAI = function (e, dt, d) {
        var a = e.fa, self = this, c = e.cfg, li = e.li === undefined ? (e.li = this.liN = (this.liN === undefined ? 0 : this.liN + 1)) : e.li, bx = 17.8 - li * 1.3, bz = -10.4, AZ = -7.0, sz = c.sc;
        if (!a) { a = e.fa = { st: 'park', x: bx, z: bz, yaw: 0, t: 0, task: null, blk: 0 }; var lb = this.B().add('box', this.M.timberP || this.M.timber, [0, 0.24 * sz + 0.24, 1.68 * sz], [0.86 * c.sx, 0.36, 0.95 * sz]).add('box', this.M.pallet, [0, 0.24 * sz, 1.68 * sz], [0.95 * c.sx, 0.1, 1.0 * sz]).build('fkload' + e.vk, true); e.addChild(lb); e.ld = lb; lb.enabled = false; }
        if (!this.ftAs) this.ftAs = {};
        var spd = (d.roles.forklift >= 1 ? 1 : 0.55) * 2.6, tx = bx;
        function cl(x) { return Math.max(28, Math.min(c.xB, x)); }
        var take = function (minX) {
            var n = self.carts.length; self.tkI = self.tkI || 0;
            for (var z = 0; z < n; z++) { var ix = (self.tkI + z) % n, cc = self.carts[ix], cf = cc.cfg; if (!cc.rdy || !cc.enabled || self.ftAs[ix]) continue;
                var sx = cl(cf.from === 'depot' ? c.xA : self.fac[cf.from] ? self.fac[cf.from].px : c.xA), ex = cl(self.fac[cf.to].px); if (sx < minX || ex < minX) continue;
                a.task = { k: ix, sx: sx, dx: ex }; self.ftAs[ix] = e; self.tkI = ix + 1; return true; }
            return false;
        };
        var home = a.home = a.st === 'park' && a.x < 21 && Math.abs(a.z - bz) < 0.03;
        if (home) {
            if (this.gate === e) this.gate = null; a.t -= dt;
            a.wait = (a.wait || 0) + dt; var first = true; this.veh.forEach(function (v) { var q = v.fa; if (v !== e && q && v.enabled && q.home && (q.wait > a.wait || q.task && !a.task)) first = false; });
            if (first && !a.task && a.t <= 0) take(0);                                   // en uzun bekleyen forklift işi alır
            if (a.task && !this.gate) {                                                 // giriş boşken çıkılır; yolda en çok 3 forklift
                var out = 0, near = false; this.veh.forEach(function (v) { var q = v.fa; if (v === e || !q || !v.enabled || !v.cfg.lift) return; if (q.x > 20.5) { out++; if (q.x < 35.2 || q.st === 'park') near = true; } });
                if (!near && out < 3 && !(this.carts[1].rdy && this.carts[1].enabled && this.carts[1].cd < -8)) { this.gate = e; a.st = 'toSrc'; a.leg = 0; a.wait = 0; a.jobs = 0; }
            }
        }
        if (a.st === 'toSrc') tx = a.task.sx; else if (a.st === 'toDst') tx = a.task.dx;
        var yw = function (to, r) { var q = ((to - a.yaw + 540) % 360) - 180; a.yaw += Math.max(-r * dt, Math.min(r * dt, q)); return Math.abs(q) < 1; };
        if (home && a.st === 'park') { /* bekliyor */ }
        else if (a.x < 20.4 && a.st === 'toSrc') {                                          // yerinden düz çık, yola doğru dön
            if (a.leg === 0) { a.z = Math.min(AZ, a.z + spd * 0.7 * dt); if (a.z >= AZ) a.leg = 1; }
            else { var gx = 20.42 - a.x, gz = YL - a.z, gd = Math.hypot(gx, gz) || 1, tr = Math.atan2(gx, gz) * 57.2958, lft = 90 - tr; yw(a.x > 19.2 ? 90 : tr, 130); var gs = spd * dt * (Math.abs(tr - a.yaw) > 20 && Math.abs(lft) < 60 ? 0.35 : 1); a.x += gx / gd * gs; a.z += gz / gd * gs; }
        }
        else if (a.x < 20.4 && a.st === 'park') {                                           // geri geri yerine hizalan, dön, park et
            if (Math.abs(a.x - bx) > 0.03 && a.z > AZ - 0.05) { var hx = bx - a.x, hz = AZ - a.z, hs = Math.min(1, spd * 0.8 * dt / Math.hypot(hx, hz)); a.x += hx * hs; a.z += hz * hs; yw(90 - clamp(hz / (hx || 1) * 57.3, -30, 30), 90); }
            else if (yw(0, 110)) { a.x = bx; a.yaw = 0; a.z = Math.max(bz, a.z - spd * 0.6 * dt); }
        }
        else if (a.st === 'load' || a.st === 'unload') { a.t -= dt; if (a.t <= 0) { if (a.st === 'load') { a.st = 'toDst'; e.ld.enabled = true; } else { a.st = 'park'; a.t = 2; e.ld.enabled = false; delete this.ftAs[a.task.k]; a.task = null; a.jobs = (a.jobs || 0) + 1; if (a.jobs < 3 && a.x > 36.3 && take(37)) a.st = 'toSrc'; } } }
        else {
            var dx = tx - a.x, dir = dx > 0 ? 1 : -1, stp = Math.min(Math.abs(dx), spd * dt), nx = a.x, nz = a.z, ny = 90, zone = a.x <= 22.2;
            if (Math.abs(dx) < 0.05) { if (a.st === 'toSrc') { a.st = 'load'; a.t = 1.0; } else if (a.st === 'toDst') { a.st = 'unload'; a.t = 1.0; } }
            else {
                if (this.gate === e && a.x > 34.5 && dir > 0) this.gate = null;
                if (dir < 0 && a.x < 36.2 && this.gate !== e) { if (!this.gate) this.gate = e; else stp = 0; }
                var lane = dir > 0 ? YR : YL;
                if (stp > 0 || !zone && Math.abs(lane - a.z) > 0.02) {
                    if (zone) { nx = a.x + dir * stp; nz = a.z + clamp(YL - a.z, -dt, dt); }
                    else { var zd = lane - a.z, zs = Math.min(Math.abs(zd), 1.3 * dt) * (zd > 0 ? 1 : -1); nx = a.x + dir * stp * (Math.abs(zd) > 0.4 ? 0.45 : 1); nz = a.z + zs; ny = stp > 0 ? 90 - clamp(zs / stp * 30, -10, 10) * dir : 90; }
                    ny = a.yaw + (ny - a.yaw) * Math.min(1, dt * 5);
                    // manevra seçenekleri: tam hareket → yalnız şerit değiştir → şeritteysen düz git → uzun beklemede bulunduğun şeridin akışına uy
                    var ok = false, side = Math.abs(lane - a.z) > 0.02 && !zone, fl = a.z > (YR + YL) / 2 ? 1 : -1;
                    if (!this.jClosed(e, a.x, nx) && this.yardFree(e, nx + dir * 0.12, nz, ny) && this.yardFree(e, nx, nz, ny)) ok = true;
                    else if (side && this.yardFree(e, a.x, nz, a.yaw)) { nx = a.x; ny = a.yaw; ok = true; }
                    else if (side && a.blk > 0.8 && this.yardFree(e, a.x + fl * stp * 0.6, a.z, a.yaw)) { nx = a.x + fl * stp * 0.6; nz = a.z; ny = a.yaw; ok = 2; }
                    if (ok) { a.x = nx; a.z = nz; a.yaw = ny; if (ok === true) a.blk = 0; } else { a.blk += dt; if (this.yardFree(e, a.x, a.z, a.yaw + (90 - a.yaw) * Math.min(1, dt * 4))) a.yaw += (90 - a.yaw) * Math.min(1, dt * 4); if (a.blk > 12) { a.x += dir * stp; a.z = nz; this.ghost = (this.ghost || 0) + 1; } }
                }
            }
        }
        e.setLocalPosition(a.x, 0.075, a.z); e.setLocalEulerAngles(0, a.yaw, 0);
    };
    G.animWheels = function () {
        var i, L = this.veh; if (L) for (i = 0; i < L.length; i++) if (L[i].enabled) this.rollVeh(L[i], 0, 1);
        if (this.truckE.enabled) this.rollVeh(this.truckE, -1, 0); for (i = 0; this.convoy && i < this.convoy.length; i++) if (this.convoy[i] && this.convoy[i].enabled) this.rollVeh(this.convoy[i], -1, 0);
        this.rollVeh(this.fork.root, 0, 1); if (this.mach) { if (this.mach.trail.enabled) this.rollVeh(this.mach.trail, 0, 1); if (this.mach.planter.enabled) this.rollVeh(this.mach.planter, 0, 1); }
        for (i = 0; i < this.carts.length; i++) if (this.carts[i].enabled) this.rollVeh(this.carts[i], 0, 1);
    };
    G.animVeh = function (dt) {
        if (!this.veh) return; var d = this.sim.D, i, lp = d.veh.fl1 + d.veh.fl2 > 0; if (this.liftPark.enabled !== lp) this.liftPark.enabled = lp;
        for (i = 0; i < this.veh.length; i++) {
            var e = this.veh[i], c = e.cfg, on = c.van || c.flat || c.loader ? e.amb(d) : d.veh[e.vid] > e.vk; if (e.enabled !== on) { e.enabled = on; if (on) this.burst(c.xA, 0.6, c.zR, 4, false); } if (!on) continue;
            if (c.lift) { this.liftAI(e, dt, d); continue; }
            // kapalı döngü: sağ şeritte ileri, uçta U dönüşü, sol şeritte geri; tüm araçlar aynı hızda eşit aralıklı
            var Lx = c.xB - c.xA, Tt = 3, C = 2 * Lx + 2 * Tt;
            if (e.sp === null) e.sp = e.sl * C / e.N; if (e.kk === undefined) e.kk = 1; if (c.lift) { var tk = (this.liftTasks > 0 || this.sim.sawActive || d.planks + d.dry + d.planed > 5) ? (d.roles.forklift >= 1 ? 1 : 0.55) : 0; e.kk += (tk - e.kk) * Math.min(1, dt * 2); } e.sp = (e.sp + c.v * dt * e.kk) % C;
            var q = e.sp, x, z, yaw;
            if (q < Lx) { x = c.xA + q; z = c.zR; yaw = 90; }
            else if (q < Lx + Tt) { var u = (q - Lx) / Tt, su = u * u * (3 - 2 * u); x = c.xB + Math.sin(Math.PI * u) * 1.0; z = c.zR + (c.zL - c.zR) * su; yaw = 90 + 180 * su; }
            else if (q < 2 * Lx + Tt) { x = c.xB - (q - Lx - Tt); z = c.zL; yaw = 270; }
            else { var u2 = (q - 2 * Lx - Tt) / Tt, s2 = u2 * u2 * (3 - 2 * u2); x = c.xA - Math.sin(Math.PI * u2) * 1.0; z = c.zL + (c.zR - c.zL) * s2; yaw = 270 + 180 * s2; }
            e.setLocalPosition(x, c.g === 'road' ? 0.085 : 0.075, z); e.setLocalEulerAngles(0, yaw, 0);
        }
    };
    // Seviye ve hat sayısına göre görsel kademe: altın şerit (Sv8), güneş paneli (Sv12), uyarı kulesi (Sv16), ek konveyör hatları (makine 3 / 5)
    G.animTier = function (o, f, id, dt) {
        var M = this.M, i;
        if (!o.tier) {
            var rf = id === 'kiln' ? 3.5 : id === 'planer' ? 3.7 : 4.2, t = o.tier = {};
            t.trim = this.B().add('box', M.yellow, [0, rf, 3.05], [7.4, 0.12, 0.1]).add('box', M.yellow, [0, rf, -3.05], [7.4, 0.12, 0.1]).build(id + 'Trim', false);
            var sb = this.B(); for (i = 0; i < 3; i++) sb.add('box', M.glass, [-2.2 + i * 2.2, rf + 0.35, 0.2], [1.9, 0.06, 1.3], [-12, 0, 0]);
            t.solar = sb.build(id + 'Solar', true);
            t.tower = this.B().add('cyl', M.metalDark, [3.6, rf + 1.1, -2.6], [0.18, 2.2, 0.18]).add('sph', M.beacon, [3.6, rf + 2.3, -2.6], [0.4, 0.4, 0.4]).build(id + 'Tower', true);
            [t.trim, t.solar, t.tower].forEach(function (e) { o.bld.addChild(e); e.enabled = false; });
            t.belts = [];
            for (i = 0; i < 2; i++) {
                var bb = this.B(); bb.add('box', M.steel, [0, 0.5, 0], [6.4, 0.12, 0.8]); [-2.8, 0, 2.8].forEach(function (x) { bb.add('box', M.metalDark, [x, 0.25, 0], [0.14, 0.5, 0.7]); });
                var be = bb.build(id + 'Belt' + i, true); o.mach.addChild(be); be.setLocalPosition(0, 0, -2.0 - i * 1.2); be.enabled = false; be.cr = [];
                for (var k = 0; k < 4; k++) { var cr = this.B().add('box', M.timber || M.barrel, [0, 0, 0], [0.7, 0.45, 0.55]).build(id + 'Cr' + i + k, false); be.addChild(cr); cr.u = k / 4; be.cr.push(cr); }
                t.belts.push(be);
            }
        }
        var t2 = o.tier; t2.trim.enabled = f.lvl >= 8; t2.solar.enabled = f.lvl >= 12; t2.tower.enabled = f.lvl >= 16;
        for (i = 0; i < 2; i++) {
            var be2 = t2.belts[i], on = f.m >= 3 + i * 2; if (be2.enabled !== on) be2.enabled = on; if (!on || this.far) continue;
            be2.cr.forEach(function (c) { if (f.act > 0) c.u = (c.u + dt * 0.18) % 1; c.setLocalPosition(-3 + c.u * 6, 0.78, 0); });
        }
    };
    G.cartMove = function (c, tx, tz, dt) {
        var dx = tx - c.x, dz = tz - c.z, dist = Math.hypot(dx, dz);
        if (dist < 0.06) { if (c.jx !== undefined && c.jx !== null && (c.z > -3.95 || c.z < -6.45)) c.jx = null; c.setLocalPosition(c.x, 0.07, c.z); return true; }
        var yaw = Math.atan2(dx, dz) * 57.2958, ofs = Math.abs(((yaw - c.yaw + 540) % 360 + 360) % 360 - 180), st = Math.min(dist, 3.0 * dt * (ofs > 60 ? 0.05 : ofs > 12 ? 0.3 : 1)), nx = c.x + dx / dist * st, nz = c.z + dz / dist * st, yd = ((yaw - c.yaw + 540) % 360 + 360) % 360 - 180, ny = Math.abs(yd) < 0.5 ? yaw : c.yaw + Math.max(-300 * dt, Math.min(300 * dt, yd * Math.min(1, dt * 10)));
        // yola giriş (dik hareket, şeride yöneliş) ve yoldan çıkış (yatay hareket, sonraki nokta dik) kavşağı ayırır
        var onRoad = c.z < -3.95 && c.z > -6.45, vert = Math.abs(dx) < 0.1, P = c.cfg.pts, road = P[0][1] === -5.15, JX = P[1] && Math.abs(P[1][0] - P[0][0]) < 2 ? (P[0][0] + P[1][0]) / 2 : tx;
        if (road && c.ci !== 0 && c.ci !== 3 && c.ci !== 9) {
            if (c.jx !== undefined && c.jx !== null && onRoad && c.jx !== JX && Math.abs(Math.abs(((c.yaw % 360) + 540) % 360 - 180) - 90) < 6 && Math.abs(c.z - tz) < 0.1) c.jx = null;      // şeride oturdu: kavşağı bırak
            var stop = false; if (vert && !onRoad && tz < -3.9 && tz > -6.5) stop = !this.junction(c, JX);
            else if (!vert && onRoad && P.length > 2 && Math.abs(dx) < 2.6 && Math.abs(dx) > 0.1 || !vert && onRoad && c.dir < 0 && Math.abs(dx) < 2.6) stop = c.jx !== JX && !this.junction(c, JX) && Math.abs(dx) < 2.5;
            else if (c.jx !== undefined && c.jx !== null && (Math.abs(c.x - c.jx) > 2.3 || !onRoad && !(tz < -3.9 && tz > -6.5))) c.jx = null;
            if (!stop && !vert && onRoad && this.jClosed(c, c.x, nx)) stop = true;
            if (stop) { if (this.yardFree(c, c.x, c.z, ny)) { c.yaw = ny; c.setLocalEulerAngles(0, ny, 0); } c.blk = (c.blk || 0) + dt; if (c.blk < 15) return false; this.ghost = (this.ghost || 0) + 1; }
        }
        if (this.yardFree(c, nx, nz, ny)) { c.x = nx; c.z = nz; c.yaw = ny; c.blk = 0; }
        else if (this.yardFree(c, nx, nz, c.yaw)) { c.x = nx; c.z = nz; }
        else { if (this.yardFree(c, c.x, c.z, ny)) c.yaw = ny; c.blk = (c.blk || 0) + dt; if (c.blk > 12) { c.x = nx; c.z = nz; c.yaw = ny; this.ghost = (this.ghost || 0) + 1; } }
        c.setLocalPosition(c.x, 0.07, c.z); c.setLocalEulerAngles(0, c.yaw, 0); return false;
    };
    G.facWorkerSpot = function (id, slot) { var o = this.fac[id]; return id !== 'kiln' && id !== 'planer' ? [o.px - 0.8 + slot * 1.8, o.pz + 3.2] : id === 'kiln' ? [o.px - 1.2 + slot * 2.4, o.pz + 3.9] : [o.px - 0.5 + slot * 1.6, o.pz + 3.2]; };
    G.animFacilities = function (dt) {
        var s = this.sim, d = s.D, self = this, tm = this.time || 0, id;
        if (this.facSeen === undefined) this.facSeen = s.facDone || 0;
        if (s.facDone !== undefined && s.facDone !== this.facSeen) { this.facSeen = s.facDone; var lo = this.fac[s.facLast]; if (lo) { this.burst(lo.px, 2.5, lo.pz + 1, 10, 'spark'); this.burst(lo.px, 1.0, lo.pz + 2, 8, false); this.popup(FAC[s.facLast].n + ' hazır!', lo.px, 5.5, lo.pz + 1, '#7bdc98'); AUD.play('claim'); if (this.toast) this.toast(FAC[s.facLast].n + ' tamamlandı! Operatör ata.'); } }
        for (id in this.fac) {
            var o = this.fac[id], f = d.fac[id], st = f.st, pe = this.padE && this.padE[id], stg = s.facStage(id), p = st === 1 ? 1 - f.t / f.tot : 1;
            var padOn = st === 0 && !s.facReq(id), padVis = st === 0;
            if (pe && pe.enabled !== padVis) pe.enabled = padVis;
            if (pe && o.padSeen !== padOn) { if (padOn && o.padSeen !== undefined) { this.burst(o.px, 1.5, o.pz, 10, 'spark'); this.popup('Yeni arsa açıldı!', o.px, 4.5, o.pz, '#ffd36b'); AUD.play('claim'); if (this.toast) this.toast(FAC[id].n + ' için arsa açıldı'); } }
            o.padSeen = padOn;
            var siteOn = st === 1; if (o.site.enabled !== siteOn) o.site.enabled = siteOn;
            var bOn = st === 2 || stg >= 2; if (o.bld.enabled !== bOn) o.bld.enabled = bOn;
            var mOn = st === 2 || stg >= 3; if (o.mach.enabled !== mOn) o.mach.enabled = mOn;
            if (st === 0) continue;
            if (st === 1) {
                o.slab.enabled = stg >= 1; if (stg === 1) o.slab.setLocalScale(1, smooth((p - 0.2) / 0.2), 1);
                o.scaf.enabled = stg === 2 || (stg === 3 && p < 0.92); if (stg === 2) { var k = Math.max(0.03, smooth((p - 0.4) / 0.45)); o.bld.setLocalScale(1, k, 1); } else o.bld.setLocalScale(1, 1, 1);
                if (stg === 3) { var ms = smooth((p - 0.85) / 0.15); o.mach.setLocalScale(1, Math.max(0.03, ms), 1); } else o.mach.setLocalScale(1, 1, 1);
                o.boom.setLocalEulerAngles(-25 + Math.sin(tm * 1.6) * 22, 0, 0); o.stick.setLocalEulerAngles(30 + Math.sin(tm * 1.6 + 1.2) * 28, 0, 0);
                o.crew.forEach(function (c, i) { c.arm.setLocalEulerAngles(-70 + Math.sin(tm * 6 + i * 2) * 40, 0, 0); c.setLocalEulerAngles(0, 90 + i * 70 + Math.sin(tm * 0.5 + i) * 10, 0); });
                if (!this.far && stg >= 1 && Math.sin(tm * 6) > 0.97) this.burst(o.px + 0.5, 0.4, o.pz + 0.5, 1, false);
                continue;
            }
            o.bld.setLocalScale(1, 1, 1); o.mach.setLocalScale(1, 1, 1);
            o.lv2.enabled = f.lvl >= 2; o.lv4.enabled = f.lvl >= 4;
            this.animTier(o, f, id, dt);
            var act = f.act > 0, lampI = (!f.run || f.why === 'broken' || f.why === 'repair') ? 2 : (f.why === 'full' || (f.run && s.facOpN(id) < 1)) ? 1 : 0;
            if (id === 'kiln') this.animKiln(o, f, d, dt, tm, act, lampI); else if (id === 'planer') this.animPlaner(o, f, d, dt, tm, act, lampI); else if (id === 'ply') this.animPly(o, f, d, dt, tm, act, lampI); else if (id === 'mdf') this.animMdf(o, f, d, dt, tm, act, lampI); else if (FAC[id].svc) this.animSvc(o, id, f, d, dt, tm, act, lampI); else this.animLine(o, id, f, d, dt, act, lampI);
        }
    };
    G.animKiln = function (o, f, d, dt, tm, act, lampI) {
        var s = this.sim, i, DX = [-2.1, 0, 2.1], far = this.far;
        var fillW = clamp(d.planks / s.storageCap, 0, 1), fillD = clamp(d.dry / s.facCap('kiln'), 0, 1);
        o.inS.pile.setLocalScale(1, Math.max(0.03, fillW), 1); o.inS.pile.setLocalPosition(0, 0.2 + o.inS.pileH * Math.max(0.03, fillW) / 2, 0); o.outS.pile.setLocalScale(1, Math.max(0.03, fillD), 1); o.outS.pile.setLocalPosition(0, 0.2 + o.outS.pileH * Math.max(0.03, fillD) / 2, 0);
        for (i = 0; i < 3; i++) {
            var on = i < f.m; o.door[i].enabled = on; o.glow[i].enabled = on && act; o.blank[i].enabled = !on;
            o.lamp[i].forEach(function (l, j) { l.enabled = on && j === lampI; });
            var c = o.cart[i], ph = o.cyc[i] === undefined ? (o.cyc[i] = i * 0.31) : o.cyc[i];
            if (on && act) { ph += dt / (11 / Math.max(0.6, s.facThru('kiln') / (f.m * KILN_CH / KILN_T))); if (ph >= 1) ph -= 1; o.cyc[i] = ph; }
            var x = DX[i], open = 0, cx = -3.3, cz = 2.9, cs = 1, wet = true, show = on && act;
            if (ph < 0.3) { var u = smooth(ph / 0.3); cx = lerp(-3.3, x, u); cz = lerp(2.9, 2.9, u); open = u; }
            else if (ph < 0.45) { var u2 = smooth((ph - 0.3) / 0.15); cx = x; cz = lerp(2.9, 1.5, u2); open = 1 - smooth((ph - 0.38) / 0.07); cs = 1 - u2 * 0.9; }
            else if (ph < 0.7) { show = false; open = 0; }
            else if (ph < 0.85) { var u3 = smooth((ph - 0.7) / 0.15); cx = x; cz = lerp(1.5, 2.9, u3); open = u3; cs = 0.1 + 0.9 * u3; wet = false; }
            else { var u4 = smooth((ph - 0.85) / 0.15); cx = lerp(x, 3.3, u4); cz = 2.9; open = 1 - u4; wet = false; }
            if (!on || !act) { open = 0; show = false; }
            c.enabled = show; c.setLocalPosition(cx, 0, cz); c.setLocalScale(cs, cs, cs); c.wet.enabled = wet; c.dry.enabled = !wet;
            o.door[i].setLocalPosition(x, 0.6 + open * 2.0, 1.78);
            if (on) o.turb[i].rotateLocal(0, (act ? 420 : 40) * dt, 0);
            if (on && act && !far && open > 0.6 && Math.random() < dt * 2) this.puff(o.px + x, 1.4, o.pz + 2.0);
        }
        for (i = 0; i < o.steam.length; i++) {
            var sp = o.steam[i], vi = i % 3; if (vi >= f.m) { sp.e.enabled = false; continue; }
            if (act || sp.t > 0) { sp.t += dt; if (sp.t > 3) sp.t = act ? 0 : -1; }
            var on2 = sp.t > 0 && sp.t <= 3; sp.e.enabled = on2 && !far;
            if (on2) { var kk = sp.t / 3, sc = 0.35 + kk * 0.85; this.fadeSm(sp.e, kk, 0.75); sp.e.setPosition(o.px + DX[vi] + kk * 0.6, 4.8 + kk * 2.2, o.pz - 0.6); sp.e.setLocalScale(sc, sc, sc); }
        }
    };
    G.animPlaner = function (o, f, d, dt, tm, act, lampI) {
        var s = this.sim, i, far = this.far, LX = -3.4, RX = 3.4;
        var fillD = clamp(d.dry / s.facCap('kiln'), 0, 1), fillP = clamp(d.planed / s.facCap('planer'), 0, 1), sh = clamp(d.shav / SHAV_CAP, 0, 1);
        o.inS.pile.setLocalScale(1, Math.max(0.03, fillD), 1); o.inS.pile.setLocalPosition(0, 0.2 + o.inS.pileH * Math.max(0.03, fillD) / 2, 0); o.outS.pile.setLocalScale(1, Math.max(0.03, fillP), 1); o.outS.pile.setLocalPosition(0, 0.2 + o.outS.pileH * Math.max(0.03, fillP) / 2, 0);
        o.shav.setLocalScale(0.3 + sh * 1.2, 0.2 + sh * 1.3, 0.3 + sh * 1.2); o.lamp.forEach(function (l, j) { l.enabled = j === lampI; });
        var spd = act ? 1.35 * s.facSpd('planer') * Math.max(0.6, s.facOpF('planer')) : 0;
        if (act) { o.feed.forEach(function (fe, k) { fe.rotateLocal(0, 0, (k ? -1 : 1) * 380 * dt); }); }
        for (i = 0; i < o.pl.length; i++) {
            var pe = o.pl[i]; if (act) pe.u = (pe.u + dt * spd / 5.5) % 1;
            var x = lerp(LX + 0.2, RX - 0.2, pe.u), pln = x > 0; pe.enabled = act || d.dry > 1 || d.planed > 1;
            pe.raw.enabled = !pln; pe.pln.enabled = pln; pe.setLocalPosition(x, 1.0, 0.9);
            if (act && !far && Math.abs(x) < 0.15 && Math.random() < 0.6) { this.burst(o.px, 1.2, o.pz + 1.8, 2, false); this.burst(o.px + 0.2, 1.3, o.pz + 1.7, 1, true); }
        }
        o.mach.setLocalPosition(0, act ? Math.sin(tm * 55) * 0.006 : 0, act ? Math.cos(tm * 47) * 0.006 : 0);       // çalışırken hafif titreşim
        if (act && !far && Math.random() < dt * 5) this.burst(o.px + (Math.random() - 0.5) * 2, 1.1, o.pz + 1.8, 1, true);   // talaş savrulması
        if (act && !far && Math.random() < dt * 3) this.puff(o.px + 2.0, 0.9, o.pz - 1.2);
    };
    G.adapt = function (raw) {
        if (this.time < 5 || /noadapt/.test(location.search) || (AUD.set.gfx !== 'auto' && !this.cf)) return;
        this.fpsAcc += raw; this.fpsN++;
        if (this.fpsAcc < 3) return;
        var avg = this.fpsAcc / this.fpsN; this.fpsAcc = 0; this.fpsN = 0;
        if (this.cf) { if (avg > 0.034) { AUD.set.gfx = 'high'; this.applyGfx(); if (this.toast) this.toast('Ultra bu cihazda yavaş · Yüksek kaliteye geçildi'); } return; }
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
        if (this.mach && this.mach.sk) this.mach.sk.forEach(function (e, k) { e.enabled = d.sawLevel >= [3, 6, 9][k]; });
        M.lampG.diffuse = new pc.Color(0.2, 0.9, 0.3); M.lampG.emissive = new pc.Color(0.2, 0.95, 0.35); M.lampG.emissiveIntensity = 1.6; M.lampG.update();
        var tt = tierOf(d.truckLevel); M.truckCab.diffuse = new pc.Color().fromString(['#c8372d', '#2f6fc4', '#d9a521', '#8c4bd0'][tt]); M.truckCab.update();
        this.truckE.bar.enabled = d.truckLevel >= 3;
    };

    G.upFx = function (n) {
        if (this.hudFloat) this.hudFloat(n === 'İşçi Al' ? 'İşçi alındı' : n + ' geliştirildi');
        var d = this.sim.D, pos = { 'İşçi Al': [-10, 2.8, 0, 'İşçi +' + 1], 'Balta': [-10, 2.8, 0, 'Balta Sv ' + d.axeLevel], 'Testere': [3.5, 3.6, 0, 'Testere Sv ' + d.sawLevel], 'Depo': [12.4, 4.6, 0, 'Depo Sv ' + d.storageLevel], 'Sevkiyat': [12.4, 3.0, 5.6, 'Sevkiyat Sv ' + d.truckLevel] }[n];
        if (!pos) return; this.burst(pos[0], pos[1] - 1.2, pos[2], 8, 'spark');
    };

    G.spawnVisuals = function (dt) {
        var s = this.sim, d = s.D, i;
        // kütük platformundaki yığın gerçek d.logs değerine bağlı
        var want = d.logs < 0.5 ? 0 : clamp(Math.ceil(d.logs / this.sim.yardCap * this.deck.length), 1, this.deck.length);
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
        if (R.operator > 0) vr.push('operator'); if (R.shipper > 0) vr.push('shipper'); if (R.depot > 0) vr.push('depot'); if (R.packer > 0) vr.push('packer'); FAC_IDS.forEach(function (fid2) { var rl = FAC[fid2].role, k2; for (k2 = 0; k2 < R[rl]; k2++) vr.push(rl); }); for (i = 0; i < R.techop; i++) vr.push('techop'); for (i = 0; i < R.qc; i++) vr.push('qc'); for (i = 0; i < R.driver; i++) vr.push('driver'); for (i = 0; i < R.manager; i++) vr.push('manager');
        for (i = 0; i < nh; i++) vr.push('hauler');
        for (i = 0; i < R.forester && vr.length < 12; i++) vr.push('forester');
        this.visRoles = vr;
        while (this.workers.length < vr.length) this.makeWorker(this.workers.length);
        var pw = d.forestLogs < 0.5 ? 0 : clamp(Math.ceil(d.forestLogs / this.sim.forestCap * this.pileLogs.length), 1, this.pileLogs.length);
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
        var s = this.sim, d = s.D, i, SX = this.SAWX, cutting = false, BV = 4.2, halt = d.sawCond <= 0 || d.repairT > 0; this.halt = halt;
        this.logs.sort(function (a, b) { return b.x - a.x; });
        var boost = clamp(this.pendingBelt * 0.35 + this.logs.length * 0.18, 0, 2.6);      // kütük çoksa bant ve kesim hızlanır
        for (i = 0; i < this.logs.length; i++) {
            var lg = this.logs[i], front = lg.x + 0.65, inCut = front > SX && lg.x - 0.65 < SX;
            var v = inCut ? 1.1 + boost : BV;
            if (!inCut && front > SX - 1.0 && lg.x < SX) v = Math.min(BV, 1.6 + boost);   // bıçağa yaklaşırken yavaşlar
            var nx = halt ? lg.x : lg.x + v * dt;
            if (i > 0) nx = Math.min(nx, this.logs[i - 1].x - 1.45);
            lg.x = Math.max(lg.x, nx);
            lg.e.setLocalPosition(lg.x, 0.9, 0);
            if (inCut) { cutting = !halt; var cp = clamp((lg.x - (SX - 0.65)) / 1.3, 0, 1); lg.e.setLocalScale(1 - 0.15 * cp, 1, 1);
                if (!lg.p1 && cp > 0.5) { lg.p1 = true; this.spawnPlank(-0.2, 0); } }
            if (lg.x >= SX + 0.7 && !halt) {
                if (!lg.p1) this.spawnPlank(-0.2, 0);
                for (var pn = 1; pn < PLANKS_PER_LOG; pn++) this.spawnPlank(0.2, -0.15);
                this.burst(SX + 0.5, 1.0, 0.5, 4, false); lg.e.destroy(); this.logs.splice(i, 1); i--;
            }
        }
        this.cutting = cutting;
        for (i = this.planksV.length - 1; i >= 0; i--) {
            var pk = this.planksV[i];
            if (pk.y > 0.72 || pk.vy > 0) { pk.vy -= 9.5 * dt; pk.y += pk.vy * dt; if (pk.y <= 0.72) { pk.y = 0.72; pk.vy = pk.vy < -1.5 ? -pk.vy * 0.25 : 0; } }
            if (!halt || pk.y > 0.74) pk.x += (pk.y > 0.74 ? 1.2 : 2.2) * dt;
            pk.e.setLocalPosition(pk.x, pk.y, pk.z); pk.e.setLocalEulerAngles(0, 0, pk.y > 0.74 ? -12 : 0);
            if (pk.x >= this.BELT2 - 0.3) { this.arrived = Math.min(12, (this.arrived || 0) + 1); pk.e.destroy(); this.planksV.splice(i, 1); this.pop = 1; this.burst(this.BELT2 + 0.2, 0.9, pk.z, 1, false); }
        }
        // bant yalnızca malzeme akarken döner; üretim durunca durur
        this.scroll(this.M.beltA, !halt && (this.logs.length > 0 || s.sawActive) ? BV * dt : 0);
        this.scroll(this.M.beltB, !halt && this.planksV.length > 0 ? 2.2 * dt : 0);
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

    // Konveyör, kütük yığınları ve binalar: işçi hedefe giden doğruyu bunlardan biri kesiyorsa en kısa köşeden dolanır
    var OBST = [[-5.4, 9.5, -0.62, 0.62], [-7.3, -5.65, -1.35, 1.35], [-7.35, -5.0, -4.3, -2.5], [-12.65, -11.15, -0.85, 0.85], [0.9, 15.6, -2.6, 2.5]];
    function segHit(x0, z0, x1, z1, r, m) {                                          // doğru parçası m kadar daraltılmış dikdörtgeni keser mi
        var t0 = 0, t1 = 1, d = [x1 - x0, z1 - z0], o = [x0, z0], lo = [r[0] + m, r[2] + m], hi = [r[1] - m, r[3] - m];
        for (var a = 0; a < 2; a++) { if (Math.abs(d[a]) < 1e-6) { if (o[a] <= lo[a] || o[a] >= hi[a]) return false; } else { var u = (lo[a] - o[a]) / d[a], v = (hi[a] - o[a]) / d[a]; if (u > v) { var q = u; u = v; v = q; } t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 >= t1) return false; } }
        return true;
    }
    function inRect(x, z, r) { return x > r[0] && x < r[1] && z > r[2] && z < r[3]; }
    function detour(x, z, tx, tz) {
        for (var i = 0; i < OBST.length; i++) {
            var r = OBST[i]; if (inRect(x, z, r) || inRect(tx, tz, r) || !segHit(x, z, tx, tz, r, 0.04)) continue;
            var best = null, bd = 1e9, C = [[r[0], r[2]], [r[0], r[3]], [r[1], r[2]], [r[1], r[3]]];
            for (var k = 0; k < 4; k++) { var c = C[k], l0 = Math.hypot(c[0] - x, c[1] - z), l = l0 + Math.hypot(c[0] - tx, c[1] - tz); if (l0 < 0.12 || segHit(x, z, c[0], c[1], r, 0.04)) continue; if (segHit(c[0], c[1], tx, tz, r, 0.04)) l += 4; if (l < bd) { bd = l; best = c; } }
            if (best) return best;
        }
        return null;
    }
    G.moveTo = function (w, tx, tz, speed, dt) {
        if (w.fresh) { w.fresh = false; w.x = tx; w.z = tz; }                            // oyun açılırken herkes görev yerinde başlar
        var gx = tx, gz = tz, wp = Math.hypot(tx - w.x, tz - w.z) > 0.6 ? detour(w.x, w.z, tx, tz) : null; if (wp) { tx = wp[0]; tz = wp[1]; }
        var dx = tx - w.x, dz = tz - w.z, dist = Math.hypot(dx, dz);
        if (dist < 0.08) return tx === gx && tz === gz;
        var st = Math.min(dist, speed * dt); w.x += dx / dist * st; w.z += dz / dist * st;
        var yaw = Math.atan2(dx, dz) * 57.2958, dy = ((yaw - w.yaw + 540) % 360) - 180; w.yaw += dy * Math.min(1, dt * 12);
        w.phase += dt * 11; w.walking = true;
        return false;
    };

    G.poseWorker = function (w, axeA, lean, mode) {
        var carrying = w.carry.enabled || w.pcarry.enabled;
        var tier = this.sim.D.toolAuto ? 3 : this.sim.D.toolHarv ? 2 : this.sim.D.toolSaw ? 1 : 0; w.tier = tier;
        for (var ti = 0; ti < w.tools.length; ti++) { var ton = w.role === 'forester' && !carrying && ti === tier; if (w.tools[ti].enabled !== ton) w.tools[ti].enabled = ton; }
        w.root.setLocalPosition(w.x, w.walking ? Math.abs(Math.sin(w.phase)) * 0.06 : 0, w.z); w.root.setLocalEulerAngles(lean, w.yaw, 0);
        if (this.far) return;
        var sw = w.walking ? Math.sin(w.phase) * 34 : 0, aL, aR, st = w.state, tm = this.time || 0;
        w.legs[0].setLocalEulerAngles(sw, 0, 0); w.legs[1].setLocalEulerAngles(-sw, 0, 0);
        if (carrying) { aL = aR = -78 + Math.sin(w.phase * 0.5) * 3; }
        else if (mode === 'work') { aL = -55 + Math.sin(tm * 3 + w.phase) * 6; aR = -60 + Math.sin(tm * 2.3) * 6; }
        else if (mode === 'signal') { aL = -20; aR = -150 + Math.sin(tm * 6) * 18; }
        else if (st === 'chop' || st === 'buck') { aR = -50 + axeA * 0.6; aL = aR * 0.85; }
        else if (!w.walking) {                                                       // bekleme: nefes alma, ara sıra esneme / etrafa bakma
            var ph2 = (tm * 0.09 + (w.seed || (w.seed = Math.random() * 10))) % 1, rest = ph2 < 0.09 ? Math.sin(ph2 / 0.09 * Math.PI) : 0;
            aL = Math.sin(tm * 1.6 + w.seed) * 3 - rest * 150; aR = (w.role === 'forester' ? -22 : 0) + Math.sin(tm * 1.5 + w.seed + 1) * 3 - rest * 150;
            w.root.setLocalEulerAngles(lean, w.yaw + Math.sin(tm * 0.5 + w.seed) * 6, 0);
        }
        else { aL = -sw * 0.8; aR = w.role === 'forester' ? -22 + sw * 0.35 : sw * 0.8; }
        w.arms[0].setLocalEulerAngles(aL, 0, 0); w.arms[1].setLocalEulerAngles(aR, 0, 0);
        w.tools[tier].setLocalEulerAngles(axeA, 0, 0);
    };
    G.faceTo = function (w, tx, tz, dt) { var yaw = Math.atan2(tx - w.x, tz - w.z) * 57.2958; w.yaw += (((yaw - w.yaw + 540) % 360) - 180) * Math.min(1, dt * 8); };

    G.setLook = function (w, role) {
        var L = { forester: ['hatO', 'gog'], hauler: ['belt'], operator: ['hatW', 'ear', 'gog'], depot: ['hatW', 'belt'], packer: ['cap', 'clip'], shipper: ['cap', 'clip'], forklift: ['hatO', 'belt'], techop: ['hatW', 'belt', 'gog'], kilnop: ['hatW', 'ear'], planeop: ['hatW', 'ear', 'gog'], plyop: ['hatW', 'gog'], mdfop: ['hatW', 'ear'], furnop: ['cap', 'belt'], doorop: ['hatO', 'ear'], qc: ['hatW', 'clip'], driver: ['cap'], manager: ['hatW', 'clip'] }[role] || [];
        if (!L.some(function (k) { return k.indexOf('hat') === 0 || k === 'cap'; })) L = L.concat('hatY');
        Object.keys(w.acc).forEach(function (k) { w.acc[k].enabled = L.indexOf(k) >= 0; });
    };
    G.animWorkers = function (dt) {
        var d = this.sim.D, full = d.forestLogs >= this.sim.forestCap - 0.5, self = this, hasH = d.roles.hauler > 0, s = this.sim;
        this.workers.forEach(function (w, idx) {
            var role = self.visRoles[idx]; w.root.enabled = !!role; if (!role) return;
            if (w.role !== role) {                                                       // görev değişti: eski işi bırak
                if (w.tree) { if (w.tree.claim === w) w.tree.claim = null; if (w.tree.tclaim === w) w.tree.tclaim = null; w.tree = null; }
                self.setLook(w, role); w.role = role; w.state = role === 'forester' ? 'seek' : 'hidle'; w.carry.enabled = false; w.pcarry.enabled = false; w.t = 0;
            }
            w.walking = false; var axeA = -35, lean = 0, mode = '';
            if (role === 'operator') {
                if (self.moveTo(w, self.OPX, self.OPZ, 1.5, dt)) { self.faceTo(w, self.SAWX, 0.4, dt); mode = s.sawActive ? 'work' : ''; lean = s.sawActive ? -3 : 0; }
            } else if (role === 'shipper') {
                var loading = self.truck.state === 'load';
                var tx = loading ? self.truck.x + 1.0 : 16.9, tz = loading ? 7.5 : 3.6;
                if (self.moveTo(w, tx, tz, 2.2, dt)) { self.faceTo(w, loading ? self.truck.x + 1.0 : 15.6, loading ? 5.6 : 2.4, dt); mode = loading ? 'signal' : ''; }
            } else if (role === 'depot' || role === 'packer') {
                var wk = s.sawActive && !self.halt, pkr = role === 'packer' && d.packStation > 0, ax = 9.95, az = 1.75 + (idx % 2) * 0.5;
                var bx = pkr ? 8.0 + (idx % 2) * 0.8 : 12.9 + (idx % 2) * 0.9, bz = pkr ? 3.6 : 1.4;
                if (w.state !== 'dA' && w.state !== 'dL' && w.state !== 'dB') w.state = 'dA';
                if (w.state === 'dA') { if (!wk) { if (self.moveTo(w, bx, bz, 1.6, dt)) { self.faceTo(w, pkr ? 8.0 : 14.6, pkr ? 2.6 : -0.6, dt); } } else if (self.moveTo(w, ax, az, 1.7, dt)) { w.state = 'dL'; w.t = 0; } }
                if (w.state === 'dL') { w.t += dt; lean = 8; axeA = -20; self.faceTo(w, 9.5, 0, dt); if (w.t > 0.5) { w.pcarry.enabled = true; w.state = 'dB'; } }
                if (w.state === 'dB') { if (self.moveTo(w, bx, bz, 1.7, dt)) { w.pcarry.enabled = false; self.burst(bx, 0.9, bz, 1, false); w.state = 'dA'; if (pkr) self.mach.pt += 0.5; } }
                if (w.state === 'dA' && !wk) mode = '';
            } else if (role === 'techop') {
                var tg = null, tj, tid; for (tj = 0; tj < FAC_IDS.length; tj++) { tid = FAC_IDS[tj]; var tf = d.fac[tid]; if (tf.st === 2 && (tf.rt > 0 || tf.cond < 45)) { tg = tid; break; } }
                var tsl = 0, tq; for (tq = 0; tq < idx; tq++) if (self.visRoles[tq] === role) tsl++;
                if (tg) { var tfo = self.fac[tg], tsp = self.facWorkerSpot(tg, 2 + tsl); if (self.moveTo(w, tsp[0] + 1.0, tsp[1] + 0.6, Math.max(2.2, Math.min(9, Math.hypot(w.x - tsp[0], w.z - tsp[1]) / 3.5)), dt)) { self.faceTo(w, tfo.px, tfo.pz, dt); mode = 'work'; lean = -3; if (!self.far && Math.random() < dt * 3) self.burst(tfo.px + 0.5, 1.2, tfo.pz + 2, 1, 'spark'); } }
                else if (self.moveTo(w, 22.5 + tsl * 1.2, 4.6, Math.max(1.6, Math.min(9, Math.hypot(w.x - 22.5, w.z - 4.6) / 3.5)), dt)) { self.faceTo(w, 24.5, -0.7, dt); }
            } else if (roleFac(role)) {
                var fid = roleFac(role), slot = 0, q2; for (q2 = 0; q2 < idx; q2++) if (self.visRoles[q2] === role) slot++;
                var fo = self.fac[fid], sp = self.facWorkerSpot(fid, slot);
                if (self.moveTo(w, sp[0], sp[1], Math.max(1.8, Math.min(9, Math.hypot(w.x - sp[0], w.z - sp[1]) / 3.5)), dt)) { self.faceTo(w, fo.px - 1.0 + slot * 1.6, fo.pz + 1.5, dt); mode = d.fac[fid].act ? 'work' : ''; lean = d.fac[fid].act ? -3 : 0; }
            } else if (role === 'qc' || role === 'manager' || role === 'driver') {
                var qs = 0, qq; for (qq = 0; qq < idx; qq++) if (self.visRoles[qq] === role) qs++;
                var qx = role === 'manager' ? 21.0 : role === 'qc' ? 19.0 + qs * 1.3 : 12.0 + qs * 1.2, qz = role === 'manager' ? 5.6 : role === 'qc' ? 5.0 : 6.2;
                if (self.moveTo(w, qx, qz, Math.max(1.6, Math.min(9, Math.hypot(w.x - qx, w.z - qz) / 3.5)), dt)) { self.faceTo(w, 20, 0, dt); mode = role === 'qc' ? 'work' : ''; lean = 0; }
            } else if (role === 'forklift') {
                if (self.moveTo(w, 10.9, 3.4, 1.8, dt)) { self.faceTo(w, self.truck.x, 5.6, dt); mode = self.truck.state === 'load' ? 'signal' : ''; }
            } else if (role === 'hauler') {
                if (w.state === 'hidle') { if (d.forestLogs >= 1 && d.logs < s.yardCap - 0.5) w.state = 'hgo'; else self.moveTo(w, -10.4, -1.5 + (idx % 3) * 0.5, 1.2, dt); }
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
                    var ph = (w.t % 0.5) / 0.5, ct = [1.6, 1.1, 0.8, 0.55][w.tier || 0];
                    if (w.tier) {                                                              // motorlu araç: sürekli kesim, titreşim ve talaş
                        axeA = -62 + Math.sin(w.t * 70) * 3; lean = -7; tr.shake = 0.6; w.sawT = (w.sawT || 0) + dt;
                        if (w.sawT > 0.07) { w.sawT = 0; self.burst(tr.x + 0.4, 0.95, tr.z, 1, true); self.burst(tr.x + 0.4, 0.9, tr.z, 1, 'dust'); }
                    } else {
                        axeA = ph < 0.7 ? lerp(-35, -95, smooth(ph / 0.7)) : lerp(-95, 42, (ph - 0.7) / 0.3);
                        lean = ph < 0.7 ? -8 * smooth(ph / 0.7) : lerp(-8, 20, (ph - 0.7) / 0.3);
                        if (ph < w.strike) { self.burst(tr.x + 0.4, 0.9, tr.z, 4, true); self.burst(tr.x + 0.4, 0.9, tr.z, 1, 'dust'); tr.shake = 1; }
                    }
                    tr.chop = clamp(w.t / ct, 0, 1);
                    w.strike = ph;
                    if (w.t > ct) { self.felled(tr); tr.tclaim = w; w.mode = 2; w.state = 'fallwait'; w.t = 0; }
                }
            }
            if (w.state === 'fallwait') { w.t += dt; axeA = -20; lean = -3; if (w.t > 0.95) w.state = 'walk'; }
            if (w.state === 'buck') {
                var tb = w.tree, bx = tb.x - tb.dir * 1.9;
                w.t += dt; var yb = Math.atan2(bx - w.x, tb.z - w.z) * 57.2958; w.yaw += (((yb - w.yaw + 540) % 360) - 180) * Math.min(1, dt * 10);
                var cyc = [0.55, 0.38, 0.28, 0.2][w.tier || 0], pb = (w.t % cyc) / cyc;
                if (w.tier) { axeA = -60 + Math.sin(w.t * 70) * 3; lean = -5; } else {
                axeA = pb < 0.7 ? lerp(-35, -95, smooth(pb / 0.7)) : lerp(-95, 42, (pb - 0.7) / 0.3);
                lean = pb < 0.7 ? -6 * smooth(pb / 0.7) : lerp(-6, 16, (pb - 0.7) / 0.3); }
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
        var self2 = this, s = this.sim, tm = this.time || 0, working = (s.sawActive || this.logs.length > 0) && !this.halt, cut = this.cutting;
        var target = cut ? 1500 : (working ? 650 : 0);                                      // üretim durunca bıçak da durur
        this.bladeV = (this.bladeV || 0) + (target - (this.bladeV || 0)) * Math.min(1, dt * (target > this.bladeV ? 6 : 2.5));
        if (this.bladeV > 1) this.blade.rotateLocal(0, 0, -this.bladeV * dt);
        if (this.xs) { var sc = s.D.sawCount; this.xs.forEach(function (x, k) { var on = sc > k + 1; if (x.root.enabled !== on) x.root.enabled = on; if (on && self2.bladeV > 1) x.blade.rotateLocal(0, 0, -self2.bladeV * dt); }); }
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
            if (on) { var kk = p.t / 3; p.e.setPosition(5.2 + kk * 1.1, 5.6 + kk * 2.8, -1.3 - kk * 0.6); var sc = 0.4 + kk * 1.0; p.e.setLocalScale(sc, sc, sc); this.fadeSm(p.e, kk, 0.9); }
        }
    };

    G.burst = function (x, y, z, n, kind) {
        n = Math.round(n * (AUD.set.fxd === undefined ? 1 : AUD.set.fxd));
        kind = kind === true ? 'chip' : (kind || 'dust');
        for (var i = 0; i < this.parts.length && n > 0; i++) {
            var p = this.parts[i]; if (p.life > 0 || p.kind !== kind) continue;
            var sp = kind === 'spark' ? 2.2 : 1;
            p.life = (kind === 'spark' ? 0.3 : 0.5) + Math.random() * 0.5; p.vx = (Math.random() - 0.3) * 2.4 * sp; p.vy = (1.4 + Math.random() * 2.2) * (kind === 'dust' ? 0.8 : 1); p.vz = (Math.random() - 0.1) * 2.6 * sp;
            p.e.enabled = true; p.e.setPosition(x, y, z); p.e.setLocalScale(1, 1, 1); n--;
        }
    };
    G.fadeSm = function (e, u, k) {                                                    // duman: çabuk belirir, yavaşça dağılır
        if (this.far) k *= 0.8; var mi = e.render.meshInstances; for (var i = 0; i < mi.length; i++) mi[i].setParameter('material_opacity', clamp(u * 7, 0, 1) * Math.pow(1 - clamp(u, 0, 1), 0.8) * k);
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
            var u = f.t / 1.1, sc = 0.16 + u * 0.55; this.fadeSm(f.e, u, 0.6); f.e.setPosition(f.x + u * 0.6, f.y + u * 1.4, f.z); f.e.setLocalScale(sc, sc, sc);
        }
        for (i = 0; i < this.motes.length && !this.far; i++) {
            var m = this.motes[i]; m.x += Math.sin(tm * 0.3 + m.ph) * 0.25 * dt + 0.15 * dt; m.y += Math.sin(tm * 0.5 + m.ph * 2) * 0.1 * dt; if (m.x > 24) m.x = -9;
            m.e.setPosition(m.x, m.y, m.z + Math.sin(tm * 0.2 + m.ph) * 1.5);
        }
    };

    // Kamyon güzergâhı: batıdan gidiş şeridi → rampanın doğusunda dönüş → geliş şeridinde yanaşma. s: alınan yol (m)
    var TX0 = -61, TXU = 16.4, TZ1 = 6.74, TLT = 8;
    G.truckLen = function (park) { return TXU - TX0 + TLT + TXU - park; };
    G.truckRun = function (s, park, dt) { var L1 = TXU - TX0, L = this.truckLen(park), v = s < L1 ? clamp(4.6 + (L1 - s) * 0.9, 4.6, 12) : s < L1 + TLT ? 4.6 : clamp(1 + (L - s) * 1.6, 1, 7); return Math.min(L, s + v * dt); };
    G.truckPos = function (s) {
        var L1 = TXU - TX0; if (s <= L1) return [TX0 + s, TZ1, 180]; if (s >= L1 + TLT) return [TXU - (s - L1 - TLT), 4.75, 0];
        var u = (s - L1) / TLT, k = smooth(u); return [TXU + Math.sin(Math.PI * u) * 1.3, lerp(TZ1, 4.75, k) + Math.sin(Math.PI * u) * 1.7, 180 + 180 * k];
    };
    G.animTruck = function (dt) {
        var T = this.truck, te = this.truckE, f = this.fork, tm = this.time || 0, DOCK = this.DOCKX - 0.55, trips = 3, TL = 3.2, RET = 1.0, d = this.sim.D, self = this;
        T.fl = Math.min(3, d.fleet || 0); var HX = 15.6, HZ = 2.4, SX = [10.7, 12.4, 14.1], CX = [-0.4, 0.95, 2.3];
        if (T.state === 'idle') {
            if ((this.soldSinceTruck >= 8 || this.orderTruck) && !this.fs) {
                this.soldSinceTruck = 0; this.orderTruck = false; T.state = 'in'; te.cargo.forEach(function (c) { c.enabled = false; });
                var fl = this.sim.D.planks / this.sim.storageCap; this.order3 = [0, 1, 2].sort(function (a, b) { return clamp(fl * 3 - b, 0, 1) - clamp(fl * 3 - a, 0, 1) || a - b; });
                T.s = -(Math.min(3, d.fleet || 0)) * 32; T.v = 12;
            }
        } else if (T.state === 'in') { T.s = this.truckRun(T.s, DOCK, dt); if (T.s >= this.truckLen(DOCK)) { T.state = 'load'; T.t = 0; } }
        else if (T.state === 'load') {
            T.t += dt;
            if (T.t >= trips * TL + RET + 0.2) { T.state = 'out'; var earned = d.totalEarned - this.lastEarned; this.lastEarned = d.totalEarned; AUD.play('cash'); this.popup('+$' + fmt(earned), this.DOCKX, 3.6, 4.75, '#ffd35a'); this.burst(this.DOCKX, 1.2, 4.75, 4, 'spark'); }
        }
        else if (T.state === 'out') { T.ot = (T.ot || 0) + dt; if (T.ot > T.fl * 1.1) { T.v = Math.min(12, T.v + 5 * dt); T.x -= T.v * dt; } if (T.x < -61) { T.state = 'idle'; T.x = -62; te.cargo.forEach(function (c) { c.enabled = false; }); } }
        var moving = T.state === 'in' && T.s > 0 || T.state === 'out' && T.ot > T.fl * 1.1, tz = 4.75, tyaw = 0;
        if (T.state === 'in') { var tp = this.truckPos(Math.max(0, T.s)); T.x = tp[0]; tz = tp[1]; tyaw = tp[2]; } else if (T.state === 'load') { T.x = DOCK; T.ot = 0; T.v = 1; }
        te.setLocalPosition(T.x, 0.09 + (moving ? Math.abs(Math.sin(tm * 22)) * 0.025 : 0), tz); te.setLocalEulerAngles(0, tyaw, 0);
        te.enabled = T.state !== 'idle' && !(T.state === 'in' && T.s <= 0);
        // filo: ek araçlar önden gelip rampanın ilerisinde sıralanır, çıkışta da önden ayrılır (birbirinin içinden geçmez)
        if (!this.convoy) this.convoy = [];
        for (var ci = 1; ci <= 3; ci++) {
            var cv = this.convoy[ci - 1], want = d.fleet >= ci, cpk = DOCK - 7 * ci;
            if (want && !cv) { cv = te.clone(); cv.cargo = [cv.children[1], cv.children[2], cv.children[3]]; this.convoy[ci - 1] = cv; this.put(cv, -62, 0, 4.75); cv.st = 'idle'; }
            if (!cv) continue;
            if (T.state === 'in' && cv.st !== 'in' && cv.st !== 'park' && want) { cv.st = 'in'; cv.s = T.s + 32 * ci; cv.n = ci; }
            if (T.state === 'idle') cv.st = 'idle'; if (T.state === 'load') cv.st = cv.st === 'in' ? 'park' : cv.st; if (T.state === 'out' && cv.st === 'park') { cv.st = 'out'; cv.v = 1; cv.x = cpk; }
            var cz = 4.75, cyaw = 0, cmv = false, vis = want && cv.st !== 'idle';
            if (cv.st === 'in') { cv.s = this.truckRun(cv.s, cpk, dt); if (cv.s <= 0) vis = false; var cp = this.truckPos(Math.max(0, cv.s)); cv.x = cp[0]; cz = cp[1]; cyaw = cp[2]; cmv = true; if (cv.s >= this.truckLen(cpk)) cv.st = 'park'; }
            else if (cv.st === 'park') cv.x = cpk; else if (cv.st === 'out' && T.ot > (T.fl - ci) * 1.1) { cv.v = Math.min(12, cv.v + 5 * dt); cv.x -= cv.v * dt; cmv = true; if (cv.x < -61) cv.st = 'gone'; }
            if (cv.st === 'gone') vis = false; if (cv.enabled !== vis) cv.enabled = vis; if (!vis) continue;
            cv.setLocalPosition(cv.x, 0.09 + (cmv ? Math.abs(Math.sin(tm * 22 + ci)) * 0.025 : 0), cz); cv.setLocalEulerAngles(0, cyaw, 0);
            for (var cc = 0; cc < 3; cc++) if (cv.cargo[cc].enabled !== te.cargo[cc].enabled) cv.cargo[cc].enabled = te.cargo[cc].enabled;
        }
        if (moving || T.state === 'load') { this.puffT += dt; if (this.puffT > (moving ? 0.16 : 0.45)) { this.puffT = 0; this.puff(T.x - 1.5, 2.25, tz - 0.25); } }
        // forklift: depodan palet alır, kamyona yükler (sipariş tamamlanınca)
        var fx = HX, fz = HZ, fyaw = 0, fy = 0.35, pallet = false, ZT = 2.6, ZP = 2.3, ZW = 1.7, ZL = 2.62;                    // ZT: raf önü, ZW: kamyon önü bekleme, ZL: kasaya yanaşma
        var so = T.state === 'load' && T.t < trips * TL ? 1 : 0; T.sd = T.sd || 0; if (T.sd !== so) { T.sd = clamp(T.sd + (so ? 2.2 : -1.3) * dt, 0, 1); te.side.setLocalEulerAngles(0, 0, 172 * smooth(T.sd)); }
        if (T.state === 'load') {
            for (var dn = 0; dn < trips && dn < Math.floor(T.t / TL); dn++) if (!te.cargo[dn].enabled) te.cargo[dn].enabled = true;      // düşük FPS'te kare atlansa da yük eksik kalmaz
            if (T.t < trips * TL) {
                var trip = Math.floor(T.t / TL), p = (T.t - trip * TL) / TL, si = this.order3[trip], sx = SX[si], bx = T.x + CX[trip];
                var x0 = trip === 0 ? HX : T.x + CX[trip - 1], z0 = trip === 0 ? HZ : ZW, y0 = trip === 0 ? 0.32 : 1.2;
                if (p < 0.07 && trip > 0) { var ur = smooth(p / 0.07); fx = x0; fz = lerp(ZL, ZW, ur); fy = 1.2; }                       // önce kasadan geri çık
                else if (p < 0.2) { var ps = trip > 0 ? 0.07 : 0, u0 = smooth((p - ps) / (0.2 - ps)); fx = lerp(x0, sx, u0); fz = lerp(z0, ZT, u0); fyaw = 180 * u0; fy = lerp(y0, 0.32, u0); }
                else if (p < 0.32) { var u1 = smooth((p - 0.2) / 0.12); fx = sx; fz = lerp(ZT, ZP, u1); fyaw = 180; fy = 0.32; }
                else if (p < 0.44) { var u2 = smooth((p - 0.32) / 0.12); fx = sx; fz = ZP; fyaw = 180; fy = lerp(0.32, 0.7, u2); pallet = true; this.dip[si] = Math.max(this.dip[si], 1); }
                else if (p < 0.56) { var u3 = smooth((p - 0.44) / 0.12); fx = sx; fz = lerp(ZP, ZT, u3); fyaw = 180; fy = lerp(0.7, 0.55, u3); pallet = true; }
                else if (p < 0.78) { var u4 = (p - 0.56) / 0.22; fx = lerp(sx, bx, smooth(u4)); fz = lerp(ZT, ZW, smooth(clamp(u4 * 2, 0, 1))); fyaw = 180 * (1 - smooth(clamp((u4 - 0.1) / 0.8, 0, 1))); fy = lerp(0.55, 1.5, smooth(clamp((u4 - 0.4) / 0.6, 0, 1))); pallet = true; }
                else if (p < 0.9) { var u5 = smooth((p - 0.78) / 0.12); fx = bx; fz = lerp(ZW, ZL, u5); fy = 1.5; pallet = true; }
                else { var u6 = smooth((p - 0.9) / 0.1); fx = bx; fz = ZL; fy = lerp(1.5, 1.2, u6); pallet = u6 < 0.8; if (!pallet && !te.cargo[trip].enabled) { te.cargo[trip].enabled = true; this.burst(bx, 1.3, 4.75, 4, false); } }
            } else {                                                                         // yük bitti: forklift park yerine döner
                var q = smooth(clamp((T.t - trips * TL) / RET, 0, 1)), lx = T.x + CX[trips - 1];
                var qb = clamp(q / 0.3, 0, 1), qg = clamp((q - 0.3) / 0.7, 0, 1); fx = lerp(lx, HX, qg); fz = qg > 0 ? lerp(ZW, HZ, qg) : lerp(ZL, ZW, qb); fy = lerp(1.2, 0.35, qg);
            }
        }
        if (!this.fs && T.state === 'idle' && (this.arrived || 0) >= 4 && !this.halt) {      // depo içi sevkiyat: bant ucundan palet alıp raflara taşır
            this.arrived -= 4; this.fk = ((this.fk || 0) + 1) % 3; var sxk = SX[this.fk];
            this.fs = { x: HX, z: HZ, yaw: 0, fy: 0.35, pal: false, i: 0, w: 0, k: this.fk, path: [{ x: 9.9, z: 3.4, fy: 0.32 }, { w: 0.4, fy: 0.7, pal: true }, { x: sxk, z: 3.4, fy: 0.7, pal: true }, { x: sxk, z: 2.5, fy: 0.7, pal: true },
                { w: 0.4, fy: 0.32, pal: false, pop: true }, { x: sxk, z: 3.4, fy: 0.32 }, { x: HX, z: HZ, fy: 0.35 }] };
        }
        if (this.fs) {
            var F = this.fs, wp = F.path[F.i];
            if (!wp) { this.fs = null; }
            else if (wp.w !== undefined) { F.w += dt; F.fy += (wp.fy - F.fy) * Math.min(1, dt * 5); F.pal = !!wp.pal; if (F.w >= wp.w) { F.w = 0; if (wp.pop) { this.pop = 1; this.burst(SX[F.k], 1.0, 2.3, 3, false); } F.i++; } }
            else {
                var ddx = wp.x - F.x, ddz = wp.z - F.z, dd = Math.hypot(ddx, ddz), stp = Math.min(dd, 3.2 * dt);
                if (dd > 0.02) { F.x += ddx / dd * stp; F.z += ddz / dd * stp; var ty = Math.atan2(ddx, ddz) * 57.2958; F.yaw += (((ty - F.yaw + 540) % 360) - 180) * Math.min(1, dt * 7); }
                F.fy += (wp.fy - F.fy) * Math.min(1, dt * 5); F.pal = !!wp.pal;
                if (dd <= 0.05) F.i++;
            }
            if (this.fs) { fx = F.x; fz = F.z; fyaw = F.yaw; fy = F.fy; pallet = F.pal; }
        }
        var fmoved = Math.abs(fx - this.fprev[0]) + Math.abs(fz - this.fprev[1]) + Math.abs(fyaw - this.fprev[2]) > 0.004; this.fprev[0] = fx; this.fprev[1] = fz; this.fprev[2] = fyaw;
        if (fmoved) { this.fpuffT += dt; if (this.fpuffT > 0.3) { this.fpuffT = 0; this.puff(fx, 1.0, fz - 1.0); } }
        f.root.setLocalPosition(fx, 0.08, fz); f.root.setLocalEulerAngles(0, fyaw, 0); f.car.setLocalPosition(0, fy, 1.1); f.pallet.enabled = pallet; var dv = fmoved || d.roles.forklift > 0; if (f.drv.enabled !== dv) f.drv.enabled = dv;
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

    // Mevsim görünümü: yaprak ve zemin malzemelerinin rengi/dokusu değişir; kışın kar dokusu, sonbahar ve kışta düşen yaprak/kar
    var SEA_COL = [
        { leafF: '#f2b8d0', leafC: '#c4e59a' }, {},
        { leafA: '#f3c56a', leafC: '#e89a3c', leafD: '#c8692c', leafF: '#f5c93f', _g: [1.35, 1.25, 0.8], _b: [1.45, 1.05, 0.7] },
        { _s: 1, _g: [0.95, 1, 1.06], _b: [1.7, 1.9, 2.1] }];
    G.seasonLook = function (dt) {
        this.seaT = (this.seaT || 0) - dt; if (this.seaT > 0) return; this.seaT = 0.5;
        var M = this.M, i = this.sim.seasonI, C = SEA_COL[i], self = this, L = ['leafA', 'leafB', 'leafC', 'leafD', 'leafE', 'leafF', 'leafG', 'leafH', 'leafI', 'leafJ'], G0 = ['ground', 'grass', 'grassDark', 'grassLight'];
        if (C._s && !this.snowL) {
            this.snowL = mkTex(this.dev, 64, 64, function (x, w, h, r) { x.fillStyle = '#e9f1f5'; x.fillRect(0, 0, w, h); for (var k = 0; k < 90; k++) { x.fillStyle = k % 3 ? 'rgba(96,140,112,.5)' : 'rgba(190,210,222,.8)'; x.beginPath(); x.arc(r() * w, r() * h, 1 + r() * 2.6, 0, TAU); x.fill(); } }, 71);
            this.snowG = mkTex(this.dev, 256, 256, function (x, w, h, r) { x.fillStyle = '#dde6ec'; x.fillRect(0, 0, w, h); for (var k = 0; k < 260; k++) { x.fillStyle = k % 9 === 0 ? 'rgba(120,140,104,.35)' : k % 2 ? 'rgba(255,255,255,.35)' : 'rgba(182,200,214,.3)'; x.beginPath(); x.ellipse(r() * w, r() * h, 2 + r() * 12, 1 + r() * 6, r() * 3, 0, TAU); x.fill(); } }, 72);
        }
        L.concat(G0).forEach(function (k) {
            var m = M[k]; if (!m) return; var gr = G0.indexOf(k) >= 0, sn = gr ? self.snowG : self.snowL;
            if (!m._sea) m._sea = { c: m.diffuse.clone() };
            if (m.diffuseMap !== self.snowG && m.diffuseMap !== self.snowL) m._sea.t = m.diffuseMap;                     // sonradan yüklenen doku da yakalanır
            var t = C._s ? sn : m._sea.t; if (m._sea.i === i && m.diffuseMap === t) return; m._sea.i = i; m.diffuseMap = t;
            if (C._s) m.diffuse = gr ? new pc.Color(C._g[0], C._g[1], C._g[2]) : new pc.Color(1, 1, 1).lerp(new pc.Color(1, 1, 1), new pc.Color().fromString('#a9c4b4'), k === 'leafB' || k === 'leafJ' || k === 'leafD' ? 0.45 : 0.1);
            else if (gr) m.diffuse = C._g ? new pc.Color(m._sea.c.r * C._g[0], m._sea.c.g * C._g[1] * 0.72, m._sea.c.b * C._g[2]) : m._sea.c.clone();
            else m.diffuse = C[k] ? new pc.Color().fromString(C[k]) : m._sea.c.clone();
            m.update();
        });
        if (this.bbMat && this.bbMat._i !== i) { this.bbMat._i = i; var b = C._b || [1.1, 1.2, 1]; this.bbMat.diffuse = new pc.Color(b[0], b[1], b[2]); this.bbMat.emissive = C._s ? new pc.Color(0.1, 0.13, 0.15) : new pc.Color(0, 0, 0); this.bbMat.update(); }
        this.speciesLook(); this.fallFx(i);
        (this.spMats || []).forEach(function (q) { if (q.i === i) return; q.i = i; q.m.diffuse = C._s ? new pc.Color(q.c.r * 0.4 + 0.58, q.c.g * 0.4 + 0.6, q.c.b * 0.4 + 0.62) : q.c.clone(); q.m.emissive = C._s ? new pc.Color(0.16, 0.17, 0.18) : new pc.Color(0, 0, 0); q.m.update(); });
    };
    // düşen kar ve yaprak: yalnız CSS dönüşümü kullanan birkaç öğe, 3B yükü yok
    G.fallFx = function (i) {
        var on = i === 3 || i === 2 ? i : 0; if (AUD.set.fxd < 0.5) on = 0; if (this.fallOn === on) return; this.fallOn = on;
        var w = document.getElementById('we-fall'); if (w) w.remove(); if (!on) return; w = document.createElement('div'); w.id = 'we-fall';
        for (var k = 0, h = ''; k < (on === 3 ? 26 : 10); k++) { var z = on === 3 ? 3 + Math.random() * 4 : 7 + Math.random() * 5; h += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;width:' + z.toFixed(1) + 'px;height:' + (on === 3 ? z : z * 0.6).toFixed(1) + 'px;background:' + (on === 3 ? '#fff' : ['#e89a3c', '#c8692c', '#f5c93f'][k % 3]) + ';animation-duration:' + (on === 3 ? 7 + Math.random() * 7 : 9 + Math.random() * 8).toFixed(1) + 's;animation-delay:-' + (Math.random() * 14).toFixed(1) + 's"></i>'; }
        w.className = on === 3 ? 'sn' : 'lf'; w.innerHTML = h; document.body.appendChild(w);
    };
    // kesim alanındaki ağaçların üçte ikisi seçilen türe dönüşür
    G.speciesLook = function () {
        var sp = this.sim.D.sp, self = this, n = this.trees.length; if (this.spSeen === sp && this.spN === n) return; this.spSeen = sp; this.spN = n;
        if (!this.spProto) this.spProto = {};
        if (!this.spProto[sp] && sp !== 'cam') {
            var M = this.M, keep = {}, K = { kavak: 6, mese: 1, kiraz: 5, ceviz: 1 }[sp], sub = sp === 'kiraz' ? { leafG: '#e58aa6', leafH: '#c9607f', leafI: '#f4b3c6' } : sp === 'ceviz' ? { leafA: '#8f9a3a', leafD: '#6b6a28', leafB: '#a8a548', leafC: '#7d8232' } : null, tb = this.B();
            if (sub) for (var k in sub) { keep[k] = M[k]; var m = M[k].clone(); m.diffuseMap = sp === 'kiraz' ? null : M.leafB._sea ? M.leafB._sea.t : M.leafB.diffuseMap; m.diffuse = new pc.Color().fromString(sub[k]); m.update(); M[k] = m; (this.spMats = this.spMats || []).push({ m: m, c: m.diffuse.clone() }); }
            this.addTree(tb, 0, 0, sp === 'ceviz' ? 1.12 : 1, K, 40); for (k in keep) M[k] = keep[k];
            this.spProto[sp] = tb.build('sp_' + sp, true); this.spProto[sp].enabled = false;
        }
        this.trees.forEach(function (t, k) {
            var pr = sp === 'cam' || k % 3 === 2 ? self.treeProtos[k % self.treeProtos.length] : self.spProto[sp]; if (t.pr === pr || (!t.pr && sp === 'cam')) return; t.pr = pr;
            var c = pr.clone(), o = t.m; c.enabled = o.enabled; c.setLocalScale(o.getLocalScale()); t.e.addChild(c); t.m = c; o.destroy();
        });
    };

    G.dayNight = function (dt) {
        var d = this.sim.D, M = this.M;
        var day = clamp(0.55 + 0.6 * Math.sin(d.playTime / 240 * TAU), 0, 1);
        this.sun.light.intensity = 0.2 + 1.55 * day;
        this.sun.light.color = new pc.Color(0.45 + 0.6 * day, 0.52 + 0.43 * day, 0.9 - 0.18 * day);
        this.fill.light.intensity = 0.15 + 0.25 * (1 - day);
        this.cam.camera.clearColor = new pc.Color(0.04 + 0.51 * day, 0.06 + 0.69 * day, 0.14 + 0.76 * day);
        this.app.scene.ambientLight = new pc.Color(0.2 + 0.42 * day, 0.22 + 0.44 * day, 0.32 + 0.42 * day);
        if (this.sky) this.app.scene.skyboxIntensity = 0.38 + 0.54 * day;
        this.nightTimer += dt; this.seasonLook(dt);
        if (this.nightTimer > 0.3) {
            this.nightTimer = 0; var glow = clamp((0.6 - day) * 3, 0, 1);
            M.win.emissiveIntensity = glow * 1.6; M.win.update(); M.lamp.emissiveIntensity = glow * 2; M.lamp.update();
            this.lamps.forEach(function (l) { l.light.intensity = glow * 2.2; });
            if (M.pbMat && M.pbMat.glassB) { M.pbMat.glassB.emissive = new pc.Color(1, 0.82, 0.45); M.pbMat.glassB.emissiveIntensity = glow * 1.3; M.pbMat.glassB.update(); }
            if (M.lamp2 === undefined) M.lamp2 = M.lampOk || null; if (M.lampAm) { M.lampAm.emissiveIntensity = 2.2 + glow * 1.5; M.lampAm.update(); }
            if (M.signDepo) { M.signDepo.emissiveMap = M.signDepo.diffuseMap; M.signDepo.emissive = new pc.Color(1, 0.9, 0.7); M.signDepo.emissiveIntensity = glow * 0.35; M.signDepo.update(); }
            this.sun.light.shadowIntensity = 1 - glow * 0.5;
        }
    };

    // ===================== Arayüz =====================
    // ===================== Tasarım sistemi =====================
    // Her rengin tek bir görevi var; arayüz yalnızca bu jetonlardan beslenir.
    var DS = {
        surface: '#142a1d', surfaceHi: '#1b3626', surfaceTop: '#27472f', ink: '#0e1d15',      // koyu orman yeşili: tüm paneller ve kartlar
        action: '#f5b83d', actionDark: '#d98f14', actionText: '#2a1a00',                      // sıcak altın: yalnızca satın alma / önemli aksiyon ve para
        wood: '#b98245', woodLight: '#e0b27a', woodDark: '#7a4f26',                           // ahşap kahvesi: sipariş, kütük/tahta, ikincil vurgu
        steel: '#aab4bd', steelDark: '#6b7680',                                               // metalik gri: makine ve nötr etiketler
        ok: '#4cc072', warn: '#e8452f', info: '#4fa3e8',                                      // ilerleme/başarı, uyarı/tehlike, bilgi
        text: '#f4f7f2'
    };
    var K = DS.ink;
    function ring(n, r1, r2, fill, tooth) { var s = '', i; for (i = 0; i < n; i++) { var a = i / n * 6.2832, b = a + 0.5 * 6.2832 / n; s += '<path d="M' + (12 + Math.cos(a) * r1).toFixed(1) + ' ' + (12 + Math.sin(a) * r1).toFixed(1) + 'L' + (12 + Math.cos(a + 0.12) * r2).toFixed(1) + ' ' + (12 + Math.sin(a + 0.12) * r2).toFixed(1) + 'L' + (12 + Math.cos(b - 0.12) * r2).toFixed(1) + ' ' + (12 + Math.sin(b - 0.12) * r2).toFixed(1) + 'L' + (12 + Math.cos(b) * r1).toFixed(1) + ' ' + (12 + Math.sin(b) * r1).toFixed(1) + 'z" fill="' + fill + '" stroke="' + K + '" stroke-width="1" stroke-linejoin="round"/>'; } return s; }
    var ICONS = {
        coin: '<circle cx="12" cy="12" r="10" fill="url(#weG)" stroke="' + K + '" stroke-width="1.4"/><circle cx="12" cy="12" r="7.3" fill="none" stroke="#b8780c" stroke-width="1.2"/><path d="M5.6 9.6a7 7 0 0 1 8.6-3.8" fill="none" stroke="#fff6c8" stroke-opacity=".85" stroke-width="1.5" stroke-linecap="round"/><text x="12" y="16.3" text-anchor="middle" font-size="11.5" font-weight="900" font-family="Arial,Helvetica,sans-serif" fill="#9a5f08">$</text>',
        log: '<ellipse cx="6.2" cy="12" rx="3" ry="7.2" fill="#6b4220" stroke="' + K + '" stroke-width="1.3"/><path d="M6.2 4.8h10.6v14.4H6.2z" fill="url(#weW)"/><path d="M6.2 4.8h10.6M6.2 19.2h10.6" stroke="' + K + '" stroke-width="1.3"/><path d="M9 8.2h5.5M8 12h7.5M9.5 15.8h5" stroke="#7a4f26" stroke-opacity=".75" stroke-width="1" stroke-linecap="round"/><ellipse cx="16.8" cy="12" rx="3" ry="7.2" fill="#ecc896" stroke="' + K + '" stroke-width="1.3"/><ellipse cx="16.8" cy="12" rx="1.9" ry="4.6" fill="none" stroke="#b98245" stroke-width="1"/><ellipse cx="16.8" cy="12" rx=".7" ry="1.8" fill="#b98245"/>',
        plank: '<rect x="2.5" y="15.6" width="19" height="4.6" rx="1.2" fill="url(#weWL)" stroke="' + K + '" stroke-width="1.3"/><rect x="4.5" y="10.4" width="17" height="4.6" rx="1.2" fill="url(#weWL)" stroke="' + K + '" stroke-width="1.3"/><rect x="2.5" y="5.2" width="19" height="4.6" rx="1.2" fill="url(#weW)" stroke="' + K + '" stroke-width="1.3"/><path d="M5 7.5h8M8 12.7h7M5 17.9h6" stroke="#7a4f26" stroke-opacity=".7" stroke-width="1" stroke-linecap="round"/><path d="M18.6 5.8v3.4M19 11v3.4M18.6 16.2v3.4" stroke="#b98245" stroke-width="1.2"/>',
        axe: '<path d="M5 20.5L16.5 7" stroke="' + DS.woodDark + '" stroke-width="3.2" stroke-linecap="round"/><path d="M5 20.5L16.5 7" stroke="' + DS.wood + '" stroke-width="1.6" stroke-linecap="round"/><path d="M12.5 4.2c4.2-1.4 8 .6 8 5-2.2 2.3-5.4 2.4-8.4.2z" fill="' + DS.steel + '" stroke="' + K + '" stroke-width="1.4" stroke-linejoin="round"/>',
        saw: ring(10, 7.2, 10.4, DS.steel) + '<circle cx="12" cy="12" r="7.4" fill="' + DS.steel + '" stroke="' + K + '" stroke-width="1.4"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.2"/><circle cx="12" cy="12" r="1.9" fill="' + DS.steelDark + '"/>',
        depot: '<path d="M2.5 11L12 4.5l9.5 6.5v9.5h-19z" fill="' + DS.wood + '" stroke="' + K + '" stroke-width="1.4" stroke-linejoin="round"/><rect x="7.5" y="12.5" width="9" height="8" fill="' + DS.woodDark + '"/><path d="M2.5 11L12 4.5l9.5 6.5" fill="none" stroke="' + DS.action + '" stroke-width="1.8" stroke-linejoin="round"/>',
        truck: '<rect x="1.5" y="7.5" width="12" height="9" rx="1.4" fill="' + DS.woodLight + '" stroke="' + K + '" stroke-width="1.4"/><path d="M13.5 10h4l3.5 3.4v3.1h-7.5z" fill="' + DS.warn + '" stroke="' + K + '" stroke-width="1.4" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="2.2" fill="' + K + '"/><circle cx="17" cy="17.5" r="2.2" fill="' + K + '"/>',
        worker: '<path d="M4.5 21.5c0-5 3.1-7.2 7.5-7.2s7.5 2.2 7.5 7.2z" fill="' + DS.info + '" stroke="' + K + '" stroke-width="1.4" stroke-linejoin="round"/><circle cx="12" cy="9.6" r="4" fill="#f1c9a0" stroke="' + K + '" stroke-width="1.4"/><path d="M7.2 9.2a4.8 4.2 0 0 1 9.6 0z" fill="' + DS.action + '" stroke="' + K + '" stroke-width="1.4" stroke-linejoin="round"/>',
        cart: '<path d="M2.5 6.5h3l2 9.5h11" fill="none" stroke="' + K + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10.2" cy="10.6" r="3" fill="' + DS.wood + '" stroke="' + K + '" stroke-width="1.3"/><circle cx="16.4" cy="10.6" r="3" fill="' + DS.woodLight + '" stroke="' + K + '" stroke-width="1.3"/><circle cx="9" cy="19" r="1.9" fill="' + K + '"/><circle cx="17" cy="19" r="1.9" fill="' + K + '"/>',
        gear: ring(8, 7.4, 10.4, DS.steel) + '<circle cx="12" cy="12" r="7.6" fill="' + DS.steel + '" stroke="' + K + '" stroke-width="1.4"/><circle cx="12" cy="12" r="3.2" fill="' + DS.surface + '" stroke="' + K + '" stroke-width="1.2"/>',
        box: '<rect x="3.5" y="6" width="17" height="14" rx="1.8" fill="' + DS.woodLight + '" stroke="' + K + '" stroke-width="1.4"/><path d="M3.5 11h17M12 6v14" stroke="' + DS.woodDark + '" stroke-width="1.5"/><path d="M3.5 6l2-3h13l2 3" fill="' + DS.wood + '" stroke="' + K + '" stroke-width="1.4" stroke-linejoin="round"/>',
        shelf: '<path d="M4 3.5v17M20 3.5v17" stroke="' + DS.steelDark + '" stroke-width="2.2" stroke-linecap="round"/><path d="M4 9h16M4 15h16" stroke="' + DS.steel + '" stroke-width="2"/><rect x="6" y="4.6" width="5" height="4" rx=".8" fill="' + DS.wood + '"/><rect x="12.5" y="10.6" width="5.5" height="4" rx=".8" fill="' + DS.woodLight + '"/><rect x="6" y="16.6" width="6" height="3.4" rx=".8" fill="' + DS.wood + '"/>',
        forklift: '<rect x="5" y="8.5" width="9" height="7.5" rx="1.2" fill="' + DS.action + '" stroke="' + K + '" stroke-width="1.4"/><path d="M14.5 3.5v15M14.5 17.5h6" stroke="' + K + '" stroke-width="2.2" stroke-linecap="round"/><circle cx="8" cy="18.4" r="2" fill="' + K + '"/><circle cx="13" cy="18.4" r="2" fill="' + K + '"/>',
        lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.2" fill="' + DS.steel + '" stroke="' + K + '" stroke-width="1.4"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="' + K + '" stroke-width="2"/><circle cx="12" cy="15.5" r="1.4" fill="' + K + '"/>',
        warn: '<path d="M12 2.8l10 17.7H2z" fill="' + DS.action + '" stroke="' + K + '" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 9.5v5" stroke="' + K + '" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.4" r="1.2" fill="' + K + '"/>',
        clip: '<rect x="4.5" y="4" width="15" height="17.5" rx="2.2" fill="' + DS.woodLight + '" stroke="' + K + '" stroke-width="1.4"/><rect x="8.5" y="2" width="7" height="4.4" rx="1.2" fill="' + DS.steel + '" stroke="' + K + '" stroke-width="1.3"/><path d="M8 11.2h8M8 15h5.5" stroke="' + DS.woodDark + '" stroke-width="1.6" stroke-linecap="round"/>',
        target: '<circle cx="12" cy="12" r="9.5" fill="#fff" stroke="' + K + '" stroke-width="1.4"/><circle cx="12" cy="12" r="6.3" fill="' + DS.warn + '"/><circle cx="12" cy="12" r="3.3" fill="#fff"/><circle cx="12" cy="12" r="1.3" fill="' + DS.warn + '"/>',
        check: '<circle cx="12" cy="12" r="10" fill="' + DS.ok + '" stroke="' + K + '" stroke-width="1.4"/><path d="M7 12.4l3.3 3.3L17 9" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
        bolt: '<path d="M13.5 2L5 13.5h6L10 22l9-12.5h-6z" fill="' + DS.action + '" stroke="' + K + '" stroke-width="1.4" stroke-linejoin="round"/>',
        wrench: '<path d="M14.5 3.5a5 5 0 0 0-4.7 6.6L3.6 16.3a1.8 1.8 0 0 0 0 2.5l1.6 1.6a1.8 1.8 0 0 0 2.5 0l6.2-6.2a5 5 0 0 0 6.6-4.7l-3.2 3.2-3-.8-.8-3z" fill="' + DS.steel + '" stroke="' + K + '" stroke-width="1.4" stroke-linejoin="round"/>',
        contract: '<rect x="4.5" y="3.5" width="15" height="18" rx="2" fill="url(#weW)" stroke="' + K + '" stroke-width="1.4"/><rect x="6.5" y="6.8" width="11" height="12.8" rx="1" fill="#f4ead0" stroke="' + K + '" stroke-width="1"/><rect x="8.4" y="1.8" width="7.2" height="4.4" rx="1.2" fill="url(#weS)" stroke="' + K + '" stroke-width="1.3"/><path d="M8.5 10.2h7M8.5 12.8h7M8.5 15.4h3.6" stroke="#7a4f26" stroke-width="1.2" stroke-linecap="round"/><circle cx="15.6" cy="17.2" r="2.5" fill="url(#weG)" stroke="' + K + '" stroke-width="1"/>',
        mission: '<ellipse cx="6.5" cy="21" rx="3.2" ry="1.2" fill="' + K + '" fill-opacity=".4"/><path d="M6.5 21V3.2" stroke="' + K + '" stroke-width="3.2" stroke-linecap="round"/><path d="M6.5 21V3.2" stroke="' + DS.wood + '" stroke-width="1.6" stroke-linecap="round"/><path d="M7.2 4.2h12l-2.8 4.2 2.8 4.2h-12z" fill="url(#weG)" stroke="' + K + '" stroke-width="1.3" stroke-linejoin="round"/>',
        stop: '<path d="M8.5 3h7L21 8.5v7L15.5 21h-7L3 15.5v-7z" fill="' + DS.warn + '" stroke="' + K + '" stroke-width="1.4" stroke-linejoin="round"/><rect x="8" y="8" width="3" height="8" rx="1" fill="#fff"/><rect x="13" y="8" width="3" height="8" rx="1" fill="#fff"/>',
        up: '<path d="M12 5l8 11H4z" fill="currentColor"/>', down: '<path d="M12 19L4 8h16z" fill="currentColor"/>',
        plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>', minus: '<path d="M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
        close: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
        center: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'
    };
    function ic(n, px) { px = px || 22; return '<svg class="ic" width="' + px + '" height="' + px + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; }

    G.buildHud = function () {
        var self = this, sim = this.sim, i;
        var css = document.createElement('style');
        var V = ':root{--s9:' + DS.ink + ';--s8:' + DS.surface + ';--s7:' + DS.surfaceHi + ';--s6:' + DS.surfaceTop + ';--ac:' + DS.action + ';--acd:' + DS.actionDark + ';--act:' + DS.actionText + ';--wd:' + DS.wood + ';--wdl:' + DS.woodLight + ';--wdd:' + DS.woodDark + ';--st:' + DS.steel + ';--std:' + DS.steelDark + ';--ok:' + DS.ok + ';--wn:' + DS.warn + ';--in:' + DS.info + ';--tx:' + DS.text + ';--bg:rgba(14,29,21,.80);--bd:rgba(255,255,255,.13);--gr:' + DS.ok + '}';
        css.textContent = V +
            '.we,.we *{box-sizing:border-box}.ic{flex:none;display:block}' +
            '.we{position:fixed;left:0;right:0;z-index:10;color:var(--tx);font-family:ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:700;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;pointer-events:none}' +
            '.we button{font-family:inherit;touch-action:manipulation;-webkit-tap-highlight-color:transparent}' +
            '#we-top{top:0;padding:calc(env(safe-area-inset-top) + 6px) calc(env(safe-area-inset-right) + 10px) 0 calc(env(safe-area-inset-left) + 10px)}' +
            '.we-row{display:flex;gap:6px}' +
            '.we-pill{flex:1;min-width:0;height:48px;position:relative;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:5px 9px 6px;background:linear-gradient(180deg,var(--s6) 0,var(--s7) 48%,var(--s8) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),inset 0 -2px 0 rgba(0,0,0,.28),0 3px 8px rgba(0,0,0,.38);display:flex;flex-direction:column;justify-content:space-between;transition:border-color .25s}' +
            '.we-pill.money{flex:1.35;justify-content:center;border-color:rgba(245,184,61,.5);background:linear-gradient(180deg,#2d4b2b 0,#1d3a24 50%,#12281a 100%);box-shadow:inset 0 1px 0 rgba(255,222,140,.25),inset 0 -2px 0 rgba(0,0,0,.3),0 3px 8px rgba(0,0,0,.4)}.we-pill.money .we-bar{display:none}' +
            '.we-pill .t{display:flex;align-items:center;gap:6px;min-width:0}.we-pill .ic{filter:drop-shadow(0 1px 1px rgba(0,0,0,.5))}.we-pill .v{flex:1;min-width:0;font-size:clamp(14px,4.4vw,18px);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;line-height:20px;transition:color .3s}.we-pill .v small{font-size:.66em;opacity:.6;font-weight:700}' +
            '.we-pill.money .v{color:#ffd45e;font-size:clamp(15px,4.8vw,21px);text-shadow:0 1px 0 rgba(0,0,0,.5)}.we-pill.money .v.dn{color:#ff9a86}.we-pill.money .v.sm{font-size:clamp(12px,3.6vw,16px)}' +
            '.we-pill .tag{display:none;position:absolute;right:8px;top:-7px;font-size:9px;line-height:13px;padding:0 6px;box-shadow:0 1px 3px rgba(0,0,0,.5);border-radius:6px;background:var(--wn);color:#fff;letter-spacing:.06em}.we-pill.full .tag{display:inline-block}' +
            '.we-bar{height:5px;background:rgba(0,0,0,.38);box-shadow:inset 0 1px 1px rgba(0,0,0,.45);border-radius:3px;overflow:hidden}.we-bar i{display:block;height:100%;width:0;border-radius:3px;background:linear-gradient(#7bdc98,var(--ok));transition:width .5s cubic-bezier(.3,.7,.3,1),background .3s}' +
            '.we-pill.logs .we-bar i{background:linear-gradient(#d49a5c,var(--wd))}.we-pill.planks .we-bar i{background:linear-gradient(#f4dcb0,var(--wdl))}' +
            '.we-pill.hi{border-color:rgba(245,184,61,.6)}.we-pill.hi .we-bar i{background:linear-gradient(#ffd067,var(--acd))}.we-pill.full{border-color:var(--wn)}.we-pill.full .we-bar i{background:linear-gradient(#ff8a70,var(--wn))}' +
            '.we-pill.pulse{animation:weAlert .6s 2}@keyframes weAlert{50%{box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 0 12px rgba(232,69,47,.75)}}' +
            '.we-pill.gain{animation:weGain .35s}@keyframes weGain{40%{transform:scale(1.035)}}' +
            '#we-alert.shk.in{animation:weSlide .3s cubic-bezier(.2,.8,.3,1),weShake .3s .3s}' +
            '.we-pill.bump{animation:weBump .5s}@keyframes weBump{35%{transform:scale(1.05);border-color:var(--ac);box-shadow:inset 0 1px 0 rgba(255,222,140,.25),0 0 14px rgba(245,184,61,.55)}}' +
            '.gc{position:relative;margin-top:6px;min-height:52px;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:7px 9px 7px 11px;display:flex;align-items:center;gap:9px;overflow:hidden;background:linear-gradient(180deg,var(--s6) 0,var(--s7) 50%,var(--s8) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),inset 0 -2px 0 rgba(0,0,0,.28),0 3px 8px rgba(0,0,0,.35)}' +
            '.gc::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px}.gc.order::before{background:linear-gradient(var(--wdl),var(--wdd))}.gc.quest::before{background:linear-gradient(#7bdc98,#2f8a4e)}' +
            '.gc .art{flex:none;width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 30%,rgba(255,255,255,.18),rgba(0,0,0,.3));box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}.gc .art .ic{filter:drop-shadow(0 1px 1px rgba(0,0,0,.5))}' +
            '.gc .m{flex:1;min-width:0}.gc .l1{display:flex;align-items:center;gap:6px;min-width:0;font-size:clamp(12px,3.3vw,13.5px);line-height:16px}.gc .no{flex:none;font-size:9.5px;letter-spacing:.07em;padding:1px 6px;border-radius:6px;background:rgba(0,0,0,.38);color:#f0d3a2}.gc.quest .no{color:#9ee9b4}.gc .ti{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}' +
            '.gc .l2{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px;font-size:11px;line-height:16px}.gc .pg{opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}' +
            '.gc .rw{flex:none;display:inline-flex;align-items:center;gap:3px;color:#ffd45e;background:rgba(0,0,0,.38);border:1px solid rgba(245,184,61,.4);border-radius:8px;padding:0 6px 0 3px;font-size:11.5px;line-height:16px}.gc .we-bar{margin-top:4px}' +
            '.gc.order .we-bar i{background:linear-gradient(#f4dcb0,var(--wd))}.gc.quest .we-bar i{background:linear-gradient(#7bdc98,var(--ok))}' +
            '.gc .sk{display:none;pointer-events:auto;position:relative;flex:none;border:0;border-radius:9px;height:28px;padding:0 9px;font-size:11px;background:rgba(255,255,255,.12);color:var(--tx)}.gc .sk::before{content:"";position:absolute;inset:-9px -4px}.gc.guide .sk{display:block}.gc.rdy .sk,.gc.rdy .rw{display:none}.gc.order.rdy .ti{display:none}.gc.order.rdy .pg{font-size:12px;opacity:1}' +
            '.gc .cl{pointer-events:auto;display:none;position:relative;flex:none;border:0;border-radius:10px;height:34px;padding:0 12px;font-size:13px;background:linear-gradient(var(--ac),var(--acd));color:var(--act);box-shadow:0 2px 0 #8a5a0c,0 0 10px rgba(245,184,61,.35);animation:weRdy .5s 2}.gc .cl::before{content:"";position:absolute;inset:-8px -4px}.gc.rdy .cl{display:block}@keyframes weRdy{50%{transform:scale(1.07)}}' +
            '.gc.ent{animation:weEnter .38s cubic-bezier(.2,.8,.3,1)}@keyframes weEnter{from{opacity:0;transform:translateY(-8px) scale(.97)}}' +
            '.gc .done{position:absolute;inset:0;display:none;align-items:center;justify-content:center;gap:8px;background:linear-gradient(90deg,#1d5a33,#2a7a45);font-size:14px;z-index:1}.gc.fin .done{display:flex;animation:weIn .3s}.gc.fin{animation:weGlow .9s}@keyframes weIn{from{transform:translateY(100%)}}@keyframes weGlow{40%{box-shadow:0 0 16px rgba(120,255,160,.6)}}' +
            '.we-sub{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px}.cp{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px 0 7px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:linear-gradient(var(--s7),var(--s8));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 2px 5px rgba(0,0,0,.3);font-size:11px;color:var(--tx);font-family:inherit;font-weight:700;white-space:nowrap}' +
            '.cp.up{color:#8ee6a6}.cp.dn{color:#ff9a86}.cp.grow{border-color:rgba(245,184,61,.6);color:#ffd45e}.cp.ex{pointer-events:auto;position:relative}.cp.ex::before{content:"";position:absolute;inset:-8px -4px}.cp .ic{filter:none}' +
            '#we-alert{pointer-events:auto;display:none;flex:1 1 100%;align-items:center;gap:8px;min-height:38px;padding:4px 6px 4px 5px;border-radius:12px;border:1px solid var(--al,#e8452f);background:linear-gradient(180deg,rgba(44,26,20,.95),rgba(24,14,12,.95));box-shadow:0 3px 8px rgba(0,0,0,.4);font-size:12px;line-height:1.25}#we-alert.on{display:flex}#we-alert.in{animation:weSlide .3s cubic-bezier(.2,.8,.3,1)}@keyframes weSlide{from{opacity:0;transform:translateY(-10px)}}' +
            '#we-alert .ai{flex:none;width:28px;height:28px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.4);border:2px solid var(--al)}#we-alert .at{flex:1;min-width:0}#we-alert .cn{flex:none;font-size:10px;padding:1px 6px;border-radius:7px;background:rgba(255,255,255,.14)}' +
            '#we-alert button{position:relative;flex:none;border:0;border-radius:9px;height:28px;font-size:12px;color:var(--tx);background:rgba(255,255,255,.12);padding:0 9px}#we-alert button::before{content:"";position:absolute;inset:-8px -3px}#we-alert .go{background:linear-gradient(var(--ac),var(--acd));color:var(--act)}' +
            '#we-alert{position:relative;overflow:hidden;min-height:36px}#we-alert .at b{display:block;font-size:12.5px;line-height:15px}#we-alert .at small{display:block;font-size:10.5px;line-height:13px;opacity:.78;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
            '#we-alert .ap{display:none;position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(0,0,0,.45)}#we-alert.rep .ap{display:block}#we-alert .ap i{display:block;height:100%;width:0;background:linear-gradient(#8cc8f5,var(--in));transition:width .25s linear}' +
            '.we-pill{height:44px;padding:4px 9px 6px}.we-menu{width:44px!important;height:44px!important}.gc{margin-top:5px;min-height:46px;padding:5px 9px 8px 11px}.gc .art{width:34px;height:34px}.gc .art .ic{width:26px;height:26px}' +
            '.gc .we-bar{position:absolute;left:4px;right:0;bottom:0;height:3px;margin:0!important;border-radius:0;box-shadow:none}.gc .we-bar i{border-radius:0}.gc.new .no::after{content:" · YENİ";color:#ffd45e}' +
            '.we-sub{margin-top:5px}.cp{height:22px}' +
            '.oq{pointer-events:auto;display:flex;gap:6px;overflow-x:auto;scroll-snap-type:x mandatory;margin-top:5px;scrollbar-width:none;overscroll-behavior-x:contain;touch-action:pan-x;-webkit-overflow-scrolling:touch}.oq::-webkit-scrollbar{display:none}.oq .gc{flex:0 0 calc(100% - 30px);margin-top:0;scroll-snap-align:start}.gc.pv{opacity:.72}.gc.pv .cl,.gc.pv .sk,.gc.pv:not(.prog) .we-bar,.gc.pv .done{display:none!important}.gc.off{display:none!important}.gc.pv .rw{display:inline-flex!important}' +
            '#we-fx{position:fixed;inset:0;pointer-events:none;z-index:12;overflow:hidden}.fxp{position:absolute;left:0;top:0;width:9px;height:9px;margin:-4px 0 0 -4px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3b0,#f5b83d 55%,#b97a0c);will-change:transform,opacity}.fxt{position:absolute;left:0;top:0;font:800 clamp(14px,4vw,18px) ui-rounded,system-ui,sans-serif;color:#ffd45e;text-shadow:0 2px 5px rgba(0,0,0,.7);white-space:nowrap;will-change:transform,opacity}' +
            '#we-bot{bottom:0;padding:6px 0 calc(env(safe-area-inset-bottom) + 6px);background:linear-gradient(transparent,rgba(8,18,12,.7) 35%)}' +
            '#we-cards{display:flex;gap:8px;overflow-x:auto;padding:4px calc(env(safe-area-inset-right) + 10px) 2px calc(env(safe-area-inset-left) + 10px);pointer-events:auto;scroll-snap-type:x mandatory;scroll-padding-left:10px;-webkit-overflow-scrolling:touch;scrollbar-width:none;overscroll-behavior-x:contain}#we-cards::-webkit-scrollbar{display:none}' +
            '#we-dots{display:flex;justify-content:center;gap:6px;padding:5px 0 0}#we-dots i{width:6px;height:6px;border-radius:3px;background:rgba(255,255,255,.28);transition:all .2s}#we-dots i.on{width:16px;background:var(--ac)}' +
            '.we-card{flex:0 0 calc((100vw - 28px - env(safe-area-inset-left) - env(safe-area-inset-right)) / 2);width:calc((100vw - 28px - env(safe-area-inset-left) - env(safe-area-inset-right)) / 2);min-width:0;max-width:210px;overflow:hidden;scroll-snap-align:start;border:1px solid var(--bd);border-radius:18px;background:linear-gradient(var(--s6),var(--s7) 60%,var(--s8));padding:8px;display:flex;flex-direction:column;gap:4px;box-shadow:0 4px 12px rgba(0,0,0,.35);cursor:pointer;position:relative;transition:transform .12s}' +
            '.we-card .h{display:flex;align-items:center;gap:8px}.we-card .art{width:42px;height:42px;flex:none;border-radius:12px;background:radial-gradient(circle at 50% 35%,rgba(255,255,255,.2),rgba(0,0,0,.25));display:flex;align-items:center;justify-content:center}.we-card .art svg{width:38px;height:38px}' +
            '.we-card .n{font-size:12px;letter-spacing:.07em}.we-card .lv{font-size:12px;display:flex;align-items:center;gap:5px;margin-top:1px;white-space:nowrap;overflow:hidden}.we-card .hm{min-width:0;flex:1}.we-card .lv b{color:var(--ac);font-size:13px}.we-card .tr{font-size:9.5px;border-radius:7px;padding:1px 6px;background:rgba(0,0,0,.38)}' +
            '.we-card .bar{height:5px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden}.we-card .bar i{display:block;height:100%;width:0;background:var(--ok);transition:width .25s,background .25s}' +
            '.we-card .f{font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.we-card .x{font-size:10.5px;color:#9ee9b4;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:13px}' +
            '.we-card .c{margin-top:1px;text-align:center;border:0;border-radius:12px;min-height:40px;padding:0 6px;font-size:13.5px;background:linear-gradient(var(--ac),var(--acd));color:var(--act);box-shadow:0 2px 0 #8a5a0c}.we-card .c:active{transform:translateY(1px);box-shadow:none}' +
            '.dis{background:#4a4f4a!important;color:#b5b9b4!important;box-shadow:none!important}.we-card:active{transform:scale(.985)}' +
            '.we-card.warn{border-color:var(--wn);animation:weAlert .6s 4}.we-card .badge{display:none;position:absolute;top:-1px;right:10px;background:var(--wn);color:#fff;font-size:10px;border-radius:9px;padding:2px 8px}.we-card.warn .badge{display:block}' +
            '.we-card.flash{animation:weFlash .6s}@keyframes weFlash{0%{box-shadow:0 0 0 0 rgba(120,255,160,.9)}100%{box-shadow:0 0 0 14px rgba(120,255,160,0)}}@keyframes weShake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}.shake{animation:weShake .25s}' +
            '.we-card .lv b.up,.sstat b.up{animation:weNum .5s}@keyframes weNum{40%{transform:scale(1.5);color:#fff}}' +
            '.we-pop{position:fixed;left:0;top:0;z-index:11;pointer-events:none;font:800 clamp(15px,4.4vw,20px) ui-rounded,system-ui,sans-serif;color:#ffd35a;text-shadow:0 2px 6px rgba(0,0,0,.7),0 0 2px #000;white-space:nowrap;will-change:transform}' +
            '#we-zoom{position:fixed;right:calc(env(safe-area-inset-right) + 10px);bottom:calc(env(safe-area-inset-bottom) + 16px);display:flex;flex-direction:column;gap:8px;z-index:10;pointer-events:auto}' +
            '#we-zoom button{width:44px;height:44px;border-radius:14px;border:1px solid var(--bd);background:var(--bg);color:var(--tx);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}#we-zoom button:active{background:var(--s6)}' +
            '#we-toast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 90px);transform:translate(-50%,20px);z-index:30;background:var(--wn);color:#fff;border-radius:14px;padding:10px 16px;font:700 14px ui-rounded,system-ui,sans-serif;opacity:0;pointer-events:none;transition:all .25s;max-width:86vw;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.4)}#we-toast.on{opacity:1;transform:translate(-50%,0)}#we-toast.ok{background:#2b8a4e}' +
            '#we-modal{position:fixed;inset:0;z-index:20;display:none;background:rgba(0,0,0,.58);align-items:flex-end;justify-content:center;pointer-events:auto;opacity:0;transition:opacity .2s}#we-modal.vis{display:flex}#we-modal.on{opacity:1}' +
            '#we-sheet{width:100%;max-width:520px;max-height:90vh;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;background:linear-gradient(var(--s7),var(--s8) 40%,var(--s9));border:1px solid var(--bd);border-bottom:0;border-radius:26px 26px 0 0;padding:16px 16px calc(env(safe-area-inset-bottom) + 16px);color:var(--tx);font-family:ui-rounded,system-ui,sans-serif;position:relative;transform:translateY(40px);transition:transform .25s cubic-bezier(.2,.9,.3,1)}#we-modal.on #we-sheet{transform:none}' +
            '#we-sheet .x{position:absolute;right:12px;top:10px;width:44px;height:44px;border-radius:14px;border:0;background:rgba(255,255,255,.12);color:#fff;display:flex;align-items:center;justify-content:center;z-index:2}' +
            '#we-sheet .hero{display:flex;align-items:center;gap:14px;padding-right:48px}#we-sheet .big{width:92px;height:92px;border-radius:22px;background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.22),rgba(0,0,0,.28));display:flex;align-items:center;justify-content:center;flex:none}#we-sheet .big svg{width:78px;height:78px}.big.pop{animation:wePop .5s}@keyframes wePop{40%{transform:scale(1.18) rotate(-4deg)}}' +
            '#we-sheet h3{margin:0;font-size:20px}#we-sheet .sub{font-size:13px;opacity:.8;margin-top:3px}#we-sheet .tag{display:inline-block;margin-top:5px;border-radius:9px;padding:2px 9px;font-size:12px;background:rgba(0,0,0,.35)}' +
            '#we-sheet .desc{font-size:13px;opacity:.85;margin:12px 0 6px;font-weight:600;line-height:1.4}#we-sheet .bar{height:9px;border-radius:5px;background:rgba(255,255,255,.14);overflow:hidden;margin:4px 0}#we-sheet .bar i{display:block;height:100%;width:0;background:var(--ok);transition:width .25s}#we-sheet .bar i.hi{background:var(--wn)}' +
            '#we-sheet .row{display:flex;align-items:center;gap:6px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:14px}#we-sheet .row .l{flex:1;opacity:.85;font-weight:600}#we-sheet .row .a{opacity:.5}#we-sheet .row .nx{color:#7dff9d;min-width:56px;text-align:right}#we-sheet .row .nw{min-width:56px;text-align:right}' +
            '#we-sheet .stk{margin:8px 0}#we-sheet .stk .tl{display:flex;justify-content:space-between;font-size:13px;font-weight:600}' +
            '#we-sheet .lockrow{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.05);border:1px dashed rgba(255,255,255,.2);border-radius:12px;padding:8px 10px;margin-top:8px;font-size:12.5px;opacity:.7}#we-sheet .lockrow b{display:block;font-size:13px}' +
            '#we-sheet .warn{background:rgba(232,69,47,.2);border:1px solid var(--wn);border-radius:12px;padding:8px 10px;font-size:13px;margin-top:10px;display:none}#we-sheet .warn.on{display:block}' +
            '#we-sheet .buy{margin-top:14px;width:100%;border:0;border-radius:16px;min-height:54px;font-size:17px;background:linear-gradient(var(--ac),var(--acd));color:var(--act);box-shadow:0 3px 0 #8a5a0c}#we-sheet .buy:active{transform:translateY(2px);box-shadow:none}#we-sheet .buy.conf{background:linear-gradient(#7be39a,#3fae63);box-shadow:0 3px 0 #1f6b3a}' +
            '#we-sheet .ok{position:absolute;left:50%;top:14px;transform:translate(-50%,-30px);background:#2fa85a;color:#fff;border-radius:14px;padding:6px 16px;font-size:14px;opacity:0;pointer-events:none;transition:all .3s;z-index:3}#we-sheet .ok.on{opacity:1;transform:translate(-50%,0)}' +
            '#we-sheet .sum{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:10px}#we-sheet .sum div{background:rgba(255,255,255,.07);border-radius:12px;padding:6px 2px;text-align:center;font-size:10.5px;opacity:1}#we-sheet .sum b{display:block;font-size:15px;margin-top:2px;color:var(--ac);font-variant-numeric:tabular-nums}#we-sheet .sum .bad b{color:#ffb4a4}' +
            '#we-sheet .chain{display:flex;gap:4px;margin-top:10px}#we-sheet .chip{flex:1;min-width:0;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:6px 2px;text-align:center;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px}#we-sheet .chip b{font-size:13px}#we-sheet .chip.bn{border-color:var(--wn);background:rgba(232,69,47,.22)}' +
            '#we-sheet .cnote{font-size:13px;margin:8px 0 2px;opacity:.9}#we-sheet .cidle{font-size:12.5px;background:rgba(245,184,61,.18);border:1px solid var(--ac);border-radius:10px;padding:6px 9px;margin:6px 0}#we-sheet .sec{font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.65;margin:12px 0 4px}' +
            '#we-sheet .srow{background:rgba(255,255,255,.06);border-radius:16px;padding:9px 10px;margin-bottom:6px}#we-sheet .srow.lock{opacity:.55}#we-sheet .st{display:flex;align-items:center;gap:8px}#we-sheet .nm{flex:1;display:flex;gap:10px;align-items:center;min-width:0}#we-sheet .nm .ib{width:40px;height:40px;border-radius:12px;background:rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;flex:none}#we-sheet .nm small{display:block;font-size:11px;opacity:.65;font-weight:600}#we-sheet .nm b{font-size:14px}' +
            '#we-sheet .cnt{font-size:14px;min-width:44px;text-align:center}#we-sheet .cnt b{color:var(--ac);font-size:17px;display:inline-block}#we-sheet .pm{width:44px;height:44px;border-radius:13px;border:0;background:rgba(255,255,255,.16);color:#fff;display:flex;align-items:center;justify-content:center}#we-sheet .pm:active{transform:scale(.93)}#we-sheet .pm.dis{opacity:.35}' +
            '#we-sheet .sstat{font-size:11.5px;opacity:.82;margin-top:6px;font-weight:600;line-height:1.4}#we-sheet .hire{display:flex;flex-wrap:wrap;gap:6px}#we-sheet .hire button{flex:1;min-width:46%;min-height:44px;border:1px solid rgba(255,255,255,.18);border-radius:12px;background:rgba(255,255,255,.06);color:#fff;font-size:13px;display:flex;align-items:center;justify-content:center;gap:6px}#we-sheet .hire button.on{background:rgba(245,184,61,.25);border-color:var(--ac);color:var(--ac)}' +
            '#we-rep{top:26%;left:7%;right:7%;background:linear-gradient(var(--s7),var(--s9));border:1px solid var(--bd);padding:22px 18px;border-radius:22px;text-align:center;display:none;font-size:clamp(14px,4vw,19px);pointer-events:auto;box-shadow:0 10px 40px rgba(0,0,0,.6);z-index:25}' +
            '#we-rep h2{margin:0 0 8px;color:var(--ac);font-size:1.25em}#we-rep .big{font-size:1.5em;color:var(--ok)}#we-rep button{margin-top:14px;background:linear-gradient(var(--ac),var(--acd));color:var(--act);border:0;border-radius:14px;min-height:46px;padding:0 36px;font:inherit}' +
            '#we-sheet .act{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.07);border:1px solid var(--bd);border-radius:14px;padding:8px 10px;margin-top:8px}#we-sheet .act .at{flex:1;min-width:0;font-size:13.5px}#we-sheet .act small{display:block;font-size:11.5px;opacity:.75;font-weight:600;margin-top:2px;line-height:1.3}#we-sheet .act button{flex:none;min-height:44px;min-width:100px;max-width:46%;border:0;border-radius:12px;padding:0 10px;font-size:13px;background:linear-gradient(var(--ac),var(--acd));color:var(--act);box-shadow:0 2px 0 #8a5a0c}' +
            '#we-bot{display:none!important}' +
            '.we-menu{pointer-events:auto;flex:none;position:relative;width:48px;height:48px;border-radius:14px;border:1px solid var(--bd);background:var(--bg);color:var(--tx);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}.we-menu:active{background:var(--s6)}.we-menu.dot::after{content:"";position:absolute;top:-3px;right:-3px;width:13px;height:13px;border-radius:7px;background:var(--wn);border:2px solid var(--s9)}' +
            '#we-sheet .act .bar{margin-top:6px;height:5px}#we-sheet .act .bar i{display:block;height:100%;background:var(--ok);border-radius:3px;width:0}' +
            '@media (orientation:landscape) and (max-height:520px){#we-top{display:flex;flex-wrap:wrap;gap:0 6px;padding-top:calc(env(safe-area-inset-top) + 4px)}.we-row{flex:1 1 100%}.we-pill{height:38px;padding:3px 9px 4px}.we-pill .v{font-size:15px;line-height:17px}.we-pill.money .v{font-size:17px}.gc{flex:1 1 calc(50% - 3px);margin-top:4px;min-height:42px;padding:4px 8px 4px 10px}.gc .art{width:30px;height:30px}.gc .art .ic{width:24px;height:24px}.gc .we-bar{margin-top:3px}.we-sub{flex:1 1 100%;margin-top:4px}#we-alert{flex:0 1 auto;max-width:62%;min-height:32px;padding:2px 5px}' +
            '.we-card{flex-basis:calc((100vw - 46px - env(safe-area-inset-left) - env(safe-area-inset-right)) / 4);width:calc((100vw - 46px - env(safe-area-inset-left) - env(safe-area-inset-right)) / 4);padding:6px}.we-card .art{width:32px;height:32px}.we-card .art svg{width:28px;height:28px}.we-card .x{display:none}.we-card .c{min-height:44px}#we-dots{padding-top:2px}#we-toast{bottom:calc(env(safe-area-inset-bottom) + 60px)}#we-zoom{flex-direction:row;gap:6px}}' +
            '@media (max-width:359px){.gc.rdy .no{display:none}.we-pill.money{flex:1.2}.we-menu{width:40px!important}.we-row{gap:5px}.we-pill:not(.money) .v{font-size:13px}.we-pill .v small{font-size:.56em!important}.we-pill:not(.money) .ic{width:19px;height:19px}.we-pill .v small{font-size:.62em}.we-pill.money .ic{display:none}.we-pill.money .v,.we-pill.money .v.sm{font-size:13.5px}.we-pill{padding-left:7px;padding-right:7px}.we-pill .t{gap:4px}.we-card .tr{display:none}.we-card .f{font-size:11.5px}}' +
            '@media (orientation:landscape) and (max-height:520px){.oq{flex:1 1 calc(50% - 3px);margin-top:4px;min-width:0}.oq .gc{flex-basis:calc(100% - 24px)}}' +
            '@media (prefers-reduced-motion:reduce){*{animation-duration:.01s!important;transition-duration:.01s!important}}';
        document.head.appendChild(css);
        function el(tag, cls, parent, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; (parent || document.body).appendChild(e); return e; }
        // --- DOM'u yalnızca değer değişince güncelle ---
        function setT(e, v) { if (e._v !== v) { e._v = v; e.textContent = v; } }
        function setH(e, v) { if (e._v !== v) { e._v = v; e.innerHTML = v; } }
        function setW(e, p) { p = Math.round(Math.max(0, Math.min(100, p)) * 10) / 10; if (e._w !== p) { e._w = p; e.style.width = p + '%'; } }
        function setC(e, c, on) { on = !!on; if (e['_c' + c] !== on) { e['_c' + c] = on; e.classList.toggle(c, on); } }
        this.dom = { setT: setT, setH: setH, setW: setW, setC: setC };
        var toastT = 0, toastE = el('div', '', null); toastE.id = 'we-toast';
        function toast(msg, ok) { if (msg.indexOf('Yetersiz') === 0 && self.alertMoney !== undefined) self.alertMoney = { text: msg, until: performance.now() / 1000 + 4 }; toastE.textContent = msg; toastE.className = 'on' + (ok ? ' ok' : ''); clearTimeout(toastT); toastT = setTimeout(function () { toastE.className = ''; }, 1900); }
        this.toast = toast;

        // ---------- Üst panel ----------
        var dfs = el('div', '', null); dfs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
        dfs.innerHTML = '<svg width="0" height="0" aria-hidden="true"><defs>' +
            '<linearGradient id="weG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset=".55" stop-color="#f5b83d"/><stop offset="1" stop-color="#c9820f"/></linearGradient>' +
            '<linearGradient id="weW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d49a5c"/><stop offset=".55" stop-color="#b98245"/><stop offset="1" stop-color="#7a4f26"/></linearGradient>' +
            '<linearGradient id="weWL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4dcb0"/><stop offset="1" stop-color="#d9ab70"/></linearGradient>' +
            '<linearGradient id="weS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d5dce2"/><stop offset="1" stop-color="#7d8892"/></linearGradient></defs></svg>';
        var top = el('div', 'we', null); top.id = 'we-top';
        var row = el('div', 'we-row', top);
        function pill(cls, icon, label) { var p = el('div', 'we-pill ' + cls, row); p.setAttribute('aria-label', label); var t = el('div', 't', p, ic(icon, cls === 'money' ? 26 : 22)); var v = el('div', 'v', t); el('span', 'tag', t, 'DOLU'); var bar = el('div', 'we-bar', p); var f = el('i', '', bar); p.addEventListener('animationend', function () { p.classList.remove('pulse', 'gain'); }); return { p: p, v: v, bar: bar, fill: f }; }
        this.hMoney = pill('money', 'coin', 'Para'); this.hLogs = pill('logs', 'log', 'Kütük'); this.hPlanks = pill('planks', 'plank', 'Tahta');
        var menuBtn = this.menuBtn = el('button', 'we-menu', row, ic('gear', 24)); menuBtn.setAttribute('aria-label', 'Menü'); menuBtn.addEventListener('click', function () { openMenu(); });
        function goal(cls, icon) {
            var g = el('div', 'gc ' + cls, top); var art = el('div', 'art', g, ic(icon, 28)); var m = el('div', 'm', g);
            var l1 = el('div', 'l1', m), no = el('span', 'no', l1), ti = el('span', 'ti', l1), l2 = el('div', 'l2', m), pg = el('span', 'pg', l2), rw = el('span', 'rw', l2);
            var bar = el('div', 'we-bar', m), f = el('i', '', bar), sk = el('button', 'sk', g, 'Geç'), cb = el('button', 'cl', g), dn = el('div', 'done', g);
            return { g: g, art: art, no: no, ti: ti, pg: pg, rw: rw, f: f, sk: sk, dn: dn, cb: cb };
        }
        this.gOrder = goal('order', 'contract'); this.gQuest = goal('quest', 'mission');
        var oq = el('div', 'oq', null); top.insertBefore(oq, this.gOrder.g); oq.appendChild(this.gOrder.g);
        this.gPv = [goal('order pv', 'contract'), goal('order pv', 'contract'), goal('order pv', 'contract'), goal('order pv', 'contract')]; this.gPv.forEach(function (p) { oq.appendChild(p.g); });
        var CUST = ['Yerel Marangoz', 'İnşaat Şirketi', 'Mobilya Atölyesi', 'Liman Sevkiyatı', 'Yapı Marketi', 'Parke Üreticisi', 'Tekne Yapımcısı', 'Palet Fabrikası'], DELIV = ['Kamyonet', 'Kamyon', 'Tır'];
        function cust(n) { return CUST[n % CUST.length] + ' · ' + DELIV[(n * 5 + 1) % DELIV.length]; }
        function vib() { try { if (navigator.vibrate && AUD.set.vib) navigator.vibrate(15); } catch (e) { /* titreşim yok */ } }
        this.gOrder.cb.addEventListener('click', function () { if (sim.claimOrder()) { AUD.play('claim'); self.refreshHud(); vib(); } });
        this.gQuest.cb.addEventListener('click', function () { if (sim.claimQuest()) { AUD.play('claim'); self.refreshHud(); vib(); } });
        this.gQuest.sk.addEventListener('click', function () { if (sim.D.guide < GUIDE.length) { sim.D.guide++; AUD.play('close'); self.refreshHud(); } });
        var sub = el('div', 'we-sub', top);
        var cMk = el('button', 'cp', sub), cEx = el('button', 'cp ex', sub); cEx.setAttribute('aria-label', 'Finans');
        var hAlert = el('div', '', sub); hAlert.id = 'we-alert'; var aIc = el('div', 'ai', hAlert), aTx = el('div', 'at', hAlert), aCn = el('span', 'cn', hAlert), aGo = el('button', 'go', hAlert), aNo = el('button', '', hAlert, ic('close', 14));
        aNo.setAttribute('aria-label', 'Kapat'); aCn.style.display = 'none';
        cEx.addEventListener('click', function () { if (self.openFin) self.openFin(); });
        var cLv = el('button', 'cp ex lvc', sub), cBf = el('span', 'cp bfc', sub), cEv = el('button', 'cp ex evc', sub); sub.insertBefore(cLv, cMk); sub.insertBefore(cEv, hAlert); sub.insertBefore(cBf, hAlert); cLv.setAttribute('aria-label', 'Şirket seviyesi'); cBf.style.display = cEv.style.display = 'none';
        cMk.style.pointerEvents = 'auto'; cMk.setAttribute('aria-label', 'Mevsim ve pazar'); cMk.addEventListener('click', function () { H.sv = 'talep'; self.openHub('sto'); });
        cLv.addEventListener('click', function () { H.cv = 'gen'; self.openHub('co'); });
        var ec = el('div', 'we', null); ec.id = 'we-ev'; ec.style.display = 'none'; ec.innerHTML = '<div class="eh"><span class="ei">' + ic('bolt', 24) + '</span><div><b></b><small></small></div><button class="ex2" aria-label="Kapat">' + ic('close', 18) + '</button></div><div class="et"><i></i></div><div class="eo"></div>';
        var eT = ec.querySelector('b'), eS = ec.querySelector('small'), eB = ec.querySelector('.et i'), eO = ec.querySelector('.eo'), evCur = null, evOpen = false;
        ec.querySelector('.ex2').addEventListener('click', function () { evOpen = false; ec.style.display = 'none'; AUD.play('close'); });
        cEv.addEventListener('click', function () { if (!sim.ev) return; evOpen = true; AUD.play('open'); self.updEv(); });
        this.updEv = function () {
            var v = sim.ev, d = sim.D, B = d.buf; cEv.style.display = v ? '' : 'none'; if (v) setH(cEv, ic('bolt', 13) + 'Fırsat ' + Math.ceil(v.t) + ' sn'); cBf.style.display = B.length ? '' : 'none';
            if (B.length) setT(cBf, B.map(function (b) { return BUFN[b.k] + ' ×' + String(b.m).replace('.', ',') + ' ' + Math.ceil(b.t) + 'sn'; }).join(' · '));
            if (sim.evNew && self.evSeen !== sim.evNew) { self.evSeen = sim.evNew; if (v) AUD.play('neworder'); }
            if (!v || !evOpen) { if (evCur) { evCur = null; ec.style.display = 'none'; } if (!v) evOpen = false; return; }
            if (evCur !== v) {
                evCur = v; ec.style.display = ''; eT.textContent = v.e.n; eS.textContent = v.e.d; eO.innerHTML = '';
                v.e.o.forEach(function (o, i) { var c = sim.evCost(i), g = o.r ? '+$' + fmt(o.r * v.m) : c ? '−$' + fmt(c) : 'Ücretsiz', b = el('button', '', eO, '<b>' + o.t + '</b><small>' + o.s + '</small><em>' + g + '</em>'); b.addEventListener('click', function () { var r = sim.evPick(i); if (!r) return; if (!r.ok) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(r.need) + ' daha gerekli'); return; } evOpen = false; evCur = null; ec.style.display = 'none'; AUD.play(r.bad ? 'err' : 'claim'); toast(r.t, !r.bad); if (r.gain) self.moneyBump(r.gain); self.refreshHud(); }); });
            }
            setW(eB, v.t / EV_LIFE * 100);
        };
        // seviye ve bölüm afişi: sırayla gösterilir, dokunmayı engellemez
        var bn = el('div', 'we', null), bnQ = [], bnT = 0; bn.id = 'we-ban';
        this.banner = function (t, s1, s2) { var l = bnQ[bnQ.length - 1]; if (l && l[0].indexOf('ŞİRKET') === 0 && t.indexOf('ŞİRKET') === 0) bnQ.pop(); bnQ.push([t, s1, s2]); if (!bnT) nextBan(); };
        function nextBan() { if (bnQ.length && (modal.classList.contains('vis') || evOpen)) { bnT = setTimeout(nextBan, 700); return; } var q = bnQ.shift(); if (!q) { bnT = 0; return; } bn.innerHTML = '<div class="k">' + q[0] + '</div><div class="m">' + q[1] + '</div>' + (q[2] ? '<div class="s">' + q[2] + '</div>' : ''); bn.className = 'we on'; AUD.play('claim'); bnT = setTimeout(function () { bn.className = 'we'; bnT = setTimeout(nextBan, 350); }, 3200); }
        this.updProg = function () {
            var d = sim.D, ls = sim.lvScore; setH(cLv, '<span class="lb"><i style="width:' + Math.round((sim.companyLevel > d.lvSeen ? 1 : ls - Math.floor(ls)) * 20) * 5 + '%"></i></span>Sv ' + d.lvSeen); self.updEv();
            if (sim.rvLost) { toast(sim.rvLost.replace(' saldırıyor', '') + ' pazar payından 5 puan aldı'); sim.rvLost = ''; }
            if (sim.spOut) { toast(sim.spOut + ' ağaçları bitti, ekip çama geçti', true); sim.spOut = ''; }
            if (self.seaI === undefined) self.seaI = sim.seasonI; else if (self.seaI !== sim.seasonI) { self.seaI = sim.seasonI; self.banner('YENİ MEVSİM', sim.season.ic + ' ' + sim.season.n, sim.season.d); }
            if (sim.lvUp) { var u = sim.lvUp; sim.lvUp = null; self.banner('ŞİRKET SEVİYESİ ' + u.l, u.t || titleOf(u.l), '+$' + fmt(u.r) + (u.b ? ' · +1 Usta Nişanı' : '') + (u.u.length ? '<br>Açıldı: ' + u.u.join(', ') : '')); }
            if (sim.chDone) { var c = sim.chDone; sim.chDone = null; self.banner('BÖLÜM ' + c.i + ' TAMAM', c.n, '+2 Usta Nişanı · +1 Usta Mektubu' + (sim.chapter ? '<br>Sıradaki: ' + sim.chapter.n : '')); }
        };
        this.gQuest.g.style.pointerEvents = 'auto'; this.gQuest.g.addEventListener('click', function (e) { if (e.target.closest('button') || sim.D.guide < self.GUIDE.length) return; H.mode = 'task'; self.openHub('ord'); });

        // ---------- Rehber görevleri (gerçek oyun verisiyle ilerler) ----------
        var GUIDE = [
            { t: 'İlk kütükler', desc: 'Ağaçlara dokun', icon: 'log', val: function (d) { return d.totalLogs; }, target: 3, reward: 15 },
            { t: 'İlk işçi', desc: 'Bekleme alanına dokun, işçi al', icon: 'worker', val: function (d) { return d.workers; }, target: 1, reward: 25 },
            { t: 'Testereyi çalıştır', desc: 'Testere makinesine dokun, geliştir', icon: 'saw', val: function (d) { return d.sawLevel; }, target: 1, reward: 40 },
            { t: 'İlk tahtalar', desc: 'Tahta sat', icon: 'plank', val: function (d) { return d.totalPlanksSold; }, target: 10, reward: 40 },
            { t: 'İlk sipariş', desc: 'Siparişi doldur ve teslim al', icon: 'contract', val: function (d) { return d.ordersDone; }, target: 1, reward: 60 },
            { t: 'Depoyu büyüt', desc: 'Depoya dokun, geliştir', icon: 'depot', val: function (d) { return d.storageLevel; }, target: 1, reward: 80 },
            { t: 'Operatör ata', desc: 'Personel ekranında testereye operatör ver', icon: 'gear', val: function (d) { return d.roles.operator; }, target: 1, reward: 100 },
            { t: 'Sevkiyatı hızlandır', desc: 'Kamyona dokun, geliştir', icon: 'truck', val: function (d) { return d.truckLevel; }, target: 2, reward: 120 },
            { t: 'Yeni orman bölgesi', desc: 'Şirket ekranı, Arazi bölümünden ikinci ormanı aç', icon: 'axe', val: function (d) { return d.region2; }, target: 1, reward: 300 }
        ];
        this.GUIDE = GUIDE;
        function enter(g) { g.classList.remove('ent'); void g.offsetWidth; g.classList.add('ent'); }
        this.stepGuide = function (silent) {
            var d = sim.D;
            while (d.guide < GUIDE.length && GUIDE[d.guide].val(d) >= GUIDE[d.guide].target) {
                var g = GUIDE[d.guide]; d.guide++;
                if (!silent) { d.money += g.reward; d.totalEarned += g.reward; self.onGuideDone(g); }
            }
        };
        if (sim.D.guide < 0) sim.D.guide = sim.D.tut >= 5 ? GUIDE.length : 0;
        this.stepGuide(true);

        // ---------- Para: sayı geçişi ve ödül efektleri ----------
        var fxLayer = el('div', '', null); fxLayer.id = 'we-fx'; var fxN = 0, dnT = 0;
        var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches);
        this.shownMoney = sim.D.money; setT(this.hMoney.v, '$' + fmt(Math.floor(this.shownMoney))); setC(this.hMoney.v, 'sm', fmt(Math.floor(this.shownMoney)).length > 6);
        this.tweenMoney = function (dt) {                       // ekrandaki sayı gerçek bakiyeye yumuşakça yaklaşır
            var t = sim.D.money, sh = this.shownMoney, df = t - sh;
            if (df === 0) return;
            sh = Math.abs(df) < 0.5 ? t : sh + df * Math.min(1, dt * 7);
            this.shownMoney = sh; var mt = '$' + fmt(Math.floor(sh)); setT(this.hMoney.v, mt); setC(this.hMoney.v, 'sm', mt.length > 6);
        };
        this.rewardFx = function (amt) {
            if (!amt || amt <= 0) return;
            AUD.play('cash');
            self.fxActive = true; setTimeout(function () { self.fxActive = false; }, 700);
            if (!fxLayer.firstChild && !fxN) { /* boş katman */ }
            var r = self.hMoney.p.getBoundingClientRect(), ox = r.left + 22, oy = r.top + r.height / 2;
            if (fxN < 24 && fxLayer.animate) {
                var t = el('div', 'fxt', fxLayer, '+$' + fmt(amt)); t.style.left = (r.left + r.width * 0.3) + 'px'; t.style.top = (r.bottom + 2) + 'px'; fxN++;
                t.animate([{ opacity: 0, transform: 'translateY(-6px) scale(.8)' }, { opacity: 1, transform: 'translateY(6px) scale(1.05)', offset: 0.2 }, { opacity: 1, transform: 'translateY(16px) scale(1)', offset: 0.7 }, { opacity: 0, transform: 'translateY(28px)' }], { duration: reduce ? 400 : 1200, easing: 'ease-out' }).onfinish = function () { t.remove(); fxN--; };
                var big = amt >= Math.max(25, sim.D.money * 0.08), n = reduce ? 0 : Math.round((big ? 10 : 5) * AUD.set.fxd), i;
                for (i = 0; i < n && fxN < 24; i++) {
                    var p = el('i', 'fxp', fxLayer), a = -1.1 + (i / Math.max(1, n - 1)) * 3.4 + Math.random() * 0.3, sp = 26 + Math.random() * 30; fxN++;
                    p.style.left = ox + 'px'; p.style.top = oy + 'px';
                    p.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: 'translate(' + (Math.cos(a) * sp).toFixed(1) + 'px,' + (Math.sin(a) * sp * 0.7 + 18).toFixed(1) + 'px) scale(.35)', opacity: 0 }], { duration: 550 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = (function (e) { return function () { e.remove(); fxN--; }; })(p);
                }
            }
        };
        this.moneyBump = function (amt) { var p = self.hMoney.p; p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); if (amt > 0) self.rewardFx(amt); };
        this.hudFloat = function (text) {
            if (!fxLayer.animate || fxN >= 24 || reduce) return;
            var t = el('div', 'fxt', fxLayer, text); t.style.left = '50%'; t.style.top = (row.getBoundingClientRect().bottom + 4) + 'px'; fxN++;
            t.animate([{ opacity: 0, transform: 'translate(-50%,-6px) scale(.85)' }, { opacity: 1, transform: 'translate(-50%,4px) scale(1)', offset: 0.25 }, { opacity: 1, transform: 'translate(-50%,12px)', offset: 0.7 }, { opacity: 0, transform: 'translate(-50%,22px)' }], { duration: 1100, easing: 'ease-out' }).onfinish = function () { t.remove(); fxN--; };
        };
        this.spendFx = function () { var v = self.hMoney.v; v.classList.add('dn'); clearTimeout(dnT); dnT = setTimeout(function () { v.classList.remove('dn'); }, 700); };
        function finCard(g, text, reward) {
            g.dn.innerHTML = ic('check', 24) + '<span>' + text + ' · +$' + fmt(reward) + '</span>'; g.g.classList.add('fin'); self.moneyBump(reward);
            setTimeout(function () { g.g.classList.remove('fin'); enter(g.g); }, 2000);
        }
        this.onOrderDone = function (reward) { finCard(self.gOrder, 'Sipariş ödülü alındı', reward); };
        this.onQuestDone = function (reward, text) { finCard(self.gQuest, 'Ödül alındı', reward); };
        this.onGuideDone = function (g) { AUD.play('claim'); finCard(self.gQuest, 'Görev tamam · ödül alındı', g.reward); };

        // ---------- Sipariş ve görev kartları ----------
        this.updGoals = function () {
            var d = sim.D, q = sim.quest, go = self.gOrder, gq = self.gQuest;
            self.stepGuide(false);
            var Q = d.readyQ, k0 = d.ordersDone + Q.length, need = d.orderNeed, prog = Math.min(sim.orderProgress, need), items = [], j, rdy = Q.length > 0;
            if (rdy) {
                setT(go.no, 'SİPARİŞ #' + (d.ordersDone + 1) + (Q.length > 1 ? ' · ' + Q.length + ' HAZIR' : '')); setT(go.ti, cust(d.ordersDone)); setT(go.pg, cust(d.ordersDone)); setH(go.rw, '$' + fmt(Q[0].reward));
                setW(go.f, 100); setT(go.cb, 'Teslim al $' + fmt(Q[0].reward));
            } else {
                setT(go.no, 'SİPARİŞ #' + (d.ordersDone + 1)); setT(go.ti, cust(d.ordersDone)); setT(go.pg, 'Kereste tahta · ' + Math.floor(prog) + ' / ' + need); setH(go.rw, '$' + fmt(d.orderReward)); setW(go.f, prog / need * 100);
            }
            setC(go.g, 'rdy', rdy);
            for (j = 1; j < Q.length; j++) items.push({ t: 'r', n: d.ordersDone + j, rw: Q[j].reward });
            if (rdy) items.push({ t: 'a', n: k0, rw: d.orderReward });
            for (j = 1; items.length < 3; j++) { var nd = sim.orderFor(k0 + j); items.push({ t: 'n', n: k0 + j, rw: nd.reward, nd: nd.need }); }
            self.gPv.forEach(function (p, i) {
                var it = items[i]; setC(p.g, 'off', !it); if (!it) return;
                setC(p.g, 'prog', it.t === 'a');
                setT(p.no, (it.t === 'n' ? 'SIRADA #' : it.t === 'r' ? 'HAZIR #' : 'SİPARİŞ #') + (it.n + 1)); setT(p.ti, cust(it.n));
                setT(p.pg, it.t === 'a' ? 'Kereste tahta · ' + Math.floor(prog) + ' / ' + need : it.t === 'r' ? 'Kereste tahta · teslim sırasında' : 'Kereste tahta · ' + it.nd + ' tahta');
                setH(p.rw, (it.t === 'n' ? '~$' : '$') + fmt(it.rw)); if (it.t === 'a') setW(p.f, prog / need * 100);
            });
            var idx = k0; if (idx !== self.seenIdx) { if (self.seenIdx !== undefined) { go.g.classList.add('new'); setTimeout(function () { go.g.classList.remove('new'); }, 3000); setTimeout(function () { AUD.play('neworder'); }, 450); } self.seenIdx = idx; }
            if (d.ordersDone !== self.seenOrd) { oq.scrollLeft = 0; if (self.seenOrd !== undefined && !go.g.classList.contains('fin')) enter(go.g); self.seenOrd = d.ordersDone; }
            var gd = d.guide, key;
            if (gd < GUIDE.length) {
                var g = GUIDE[gd], cur = Math.min(g.val(d), g.target); key = 'g' + gd;
                setT(gq.no, 'GÖREV ' + (gd + 1) + '/' + GUIDE.length); setT(gq.ti, g.t); setT(gq.pg, g.desc + (g.target > 1 ? ' · ' + Math.floor(cur) + '/' + g.target : ''));
                setH(gq.rw, '$' + fmt(g.reward)); setW(gq.f, cur / g.target * 100); setH(gq.art, ic(g.icon, 28)); setC(gq.g, 'guide', true); setC(gq.g, 'rdy', false);
            } else if (q) {
                var c2 = Math.min(q.val(d), q.target); key = 'q' + q.id;
                var cp = sim.chapter, dn = cp ? cp.g.filter(function (g) { return d.gd[g.id]; }).length : 0; setT(gq.no, cp ? 'BÖLÜM ' + (d.ch + 1) + ' · ' + dn + '/' + cp.g.length : 'USTA HEDEFİ ' + (d.egN + 1)); setT(gq.ti, q.text); setT(gq.pg, fmt(Math.floor(c2)) + ' / ' + fmt(q.target));
                setH(gq.rw, '$' + fmt(q.reward)); setW(gq.f, c2 / q.target * 100); setH(gq.art, ic('target', 28)); setC(gq.g, 'guide', false); setC(gq.g, 'rdy', d.questReady); setT(gq.cb, 'Al +$' + fmt(q.reward));
            } else {
                key = 'end'; setT(gq.no, 'TAMAM'); setT(gq.ti, 'Tüm hedefler tamamlandı'); setT(gq.pg, ''); setH(gq.rw, ''); setW(gq.f, 100); setH(gq.art, ic('check', 28)); setC(gq.g, 'guide', false); setC(gq.g, 'rdy', false);
            }
            if (key !== self.seenMis) { if (self.seenMis !== undefined && !gq.g.classList.contains('fin')) enter(gq.g); self.seenMis = key; }
        };

        // ---------- Piyasa ve gider çipleri ----------
        this.updChips = function () {
            var d = sim.D, mk = sim.market(d.playTime), up = sim.market(d.playTime + 20) >= mk, pct = Math.round((mk - 1) * 100);
            setH(cMk, sim.season.ic + ' ' + sim.season.n + ' ' + ic(up ? 'up' : 'down', 11) + (pct >= 0 ? '+' : '') + pct + '%'); setC(cMk, 'up', up); setC(cMk, 'dn', !up);
            var ex = sim.wage + (sim.sawActive ? sim.power : 0), st = sim.wage + sim.power, now = performance.now();
            if (self.exPrev === undefined) self.exPrev = st; if (st > self.exPrev + 0.02) self.exGrow = now + 6000; self.exPrev = st;
            var gr = now < (self.exGrow || 0);
            setH(cEx, 'Gider −$' + ex.toFixed(1) + '/sn' + (gr ? ic('up', 11) : '')); setC(cEx, 'grow', gr);
        };

        // ---------- Uyarı yöneticisi ----------
        var AT = {
            fixed: { pri: 0, c: '#4cc072', i: 'check', k: '', b: '' }, repair: { pri: 0, c: '#4fa3e8', i: 'wrench', k: '', b: '' },
            machine: { pri: 1, c: '#e8742f', i: 'wrench', k: 'repair', b: 'Tamir' }, stop: { pri: 2, c: '#c23b3b', i: 'stop', k: '', b: '' },
            full: { pri: 3, c: '#e8452f', i: 'depot', k: 'storage', b: 'Depo' }, logs: { pri: 4, c: '#d98f14', i: 'log', k: 'workers', b: 'Personel' },
            staff: { pri: 5, c: '#4fa3e8', i: 'worker', k: 'workers', b: 'Ata' }, money: { pri: 6, c: '#f5b83d', i: 'coin', k: '', b: '' },
            newfac: { pri: 5.5, c: '#4fa3e8', i: 'gear', k: 'fac:kiln', b: 'İncele' }, facstop: { pri: 5.2, c: '#e8742f', i: 'gear', k: 'fac:kiln', b: 'Aç' },
            order: { pri: 7, c: '#4cc072', i: 'check', k: 'claim', b: 'Teslim al' }
        };
        var alSince = {}, alDis = {}, alCur = '', apI = el('div', 'ap', hAlert); apI = el('i', '', apI);
        this.alertMoney = null;
        this.updAlerts = function () {
            var d = sim.D, now = performance.now() / 1000, act = {}, id, n = 0, best = null, bt = '', bd = '';
            var rep = d.repairT > 0, broken = d.sawCond <= 0 && !rep, full = d.planks >= sim.storageCap - 0.5;
            if (sim.repaired !== self.seenRep) { if (self.seenRep !== undefined) { self.fixedUntil = now + 3; AUD.play('fix'); } self.seenRep = sim.repaired; }
            if (rep) act.repair = ['Testere makinesi tamir ediliyor', 0, 'Üretim duruyor · %' + Math.round((1 - d.repairT / REPAIR_TIME) * 100)];
            else if (now < (self.fixedUntil || 0)) act.fixed = ['Testere makinesi tamir edildi', 0, 'Üretim yeniden başladı'];
            if (broken) act.machine = ['Testere makinesi arızalı', 1, 'Üretim durdu'];
            if (full) act.full = ['Depo dolu', 1.5, 'Sevkiyatı veya depoyu geliştir'];
            if (d.totalLogs >= 3 && d.logs < 0.5 && !sim.sawActive && !broken && !rep && !full) act.logs = ['Kütük yetersiz', 2, 'Testere boşta bekliyor'];
            if (d.workers > 0 && sim.idleWorkers > 0) act.staff = ['Görevsiz işçi var', 2, 'Personel ekranından görev ata']; else if (d.workers > 0 && d.roles.operator < 1) act.staff = ['Operatör yok', 2, 'Testere yavaş çalışıyor'];
            if (!sim.sawActive && !broken && !rep && !full && d.totalLogs >= 3 && sim.bottleneck) act.stop = ['Üretim durdu', 12, sim.bottleneck];
            if (self.alertMoney && now < self.alertMoney.until) act.money = ['Yetersiz bakiye', 0, self.alertMoney.text.replace(/^Yetersiz bakiye · /, '')];
            FAC_IDS.forEach(function (fid) {
                var f = d.fac[fid], F2 = FAC[fid];
                if (f.st === 2 && (f.why === 'broken' || f.why === 'repair') && !act.facstop) { act.facstop = [F2.n + (f.why === 'broken' ? ' arızalı' : ' bakımda'), 0.5, f.why === 'broken' ? 'Üretim durdu · panelden tamir et' : 'Bakım sürüyor'], AT.facstop.k = 'fac:' + fid; }
                else if (f.st === 2 && f.run && (f.why === 'full' || sim.facOpN(fid) < 1) && !act.facstop) { act.facstop = [F2.n + (f.why === 'full' ? ': çıkış stoku dolu' : ': operatör yok'), 6, f.why === 'full' ? 'Ürün satılmıyor veya sonraki tesis yavaş' : (F2.svc ? 'Verim düşük' : 'Üretim durdu · operatör ata')], AT.facstop.k = 'fac:' + fid; }
                else if (f.st === 0 && !sim.facReq(fid) && d.totalPlanksSold >= 120 && d.money >= (f.land ? F2.cost : sim.facLandCost(fid)) * 0.7 && !act.newfac) { act.newfac = [F2.n + (f.land ? ' kurulabilir' : ' için arsa satılık'), 4, f.land ? 'Daha değerli ürün · arsa senin' : 'Arsayı satın alıp inşa et'], AT.newfac.k = 'fac:' + fid; }
            });
            if (d.readyQ.length) act.order = ['Sipariş hazır', 0.3, d.readyQ.length > 1 ? d.readyQ.length + ' sipariş teslim bekliyor' : 'Ödülünü teslim al'];
            for (id in AT) {
                if (!act[id]) { delete alSince[id]; continue; }
                if (alSince[id] === undefined) alSince[id] = now;
                if (now - alSince[id] < act[id][1] || (alDis[id] || 0) > now) continue;
                n++; if (!best || AT[id].pri < AT[best].pri) { best = id; bt = act[id][0]; bd = act[id][2]; }
            }
            if (!best) { if (alCur) { alCur = ''; hAlert.classList.remove('on', 'in', 'rep'); } return; }
            var a = AT[best];
            if (best !== alCur) {
                alCur = best; hAlert.style.setProperty('--al', a.c); aIc.innerHTML = ic(a.i, 20);
                aGo.style.display = a.b ? '' : 'none'; setT(aGo, a.b); hAlert.classList.toggle('shk', best === 'machine' || best === 'stop' || best === 'full'); hAlert.classList.add('on'); hAlert.classList.remove('in'); void hAlert.offsetWidth; hAlert.classList.add('in');
            }
            if (best === 'machine') setT(aGo, 'Tamir $' + fmt(sim.repairCost));
            setH(aTx, '<b>' + bt + '</b><small>' + bd + '</small>'); setC(hAlert, 'rep', best === 'repair'); if (best === 'repair') setW(apI, (1 - d.repairT / REPAIR_TIME) * 100);
            aCn.style.display = n > 1 ? '' : 'none'; setT(aCn, '+' + (n - 1));
        };
        aGo.addEventListener('click', function () {
            var a = AT[alCur]; if (!a) return;
            if (a.k === 'claim') { if (sim.claimOrder()) { AUD.play('claim'); self.refreshHud(); vib(); } }
            else if (a.k === 'repair') { var c = sim.repairCost; if (sim.D.money < c) { toast('Yetersiz bakiye · $' + fmt(c - sim.D.money) + ' daha gerekli'); AUD.play('err'); } else if (sim.repairSaw()) { AUD.play('buy'); self.spendFx(); self.refreshHud(); vib(); } }
            else if (a.k) self.openUp(a.k);
        });
        aNo.addEventListener('click', function () { if (alCur) { alDis[alCur] = performance.now() / 1000 + 60; self.updAlerts(); } });   // yalnızca gizler, arıza sürer

        // ---------- Kamera kontrolleri ----------
        var zoom = el('div', '', null); zoom.id = 'we-zoom';
        [['plus', 'Yakınlaştır', function () { self.zoomT = clamp(self.zoomT * 0.8, self.zMin, self.zMax); }], ['minus', 'Uzaklaştır', function () { self.zoomT = clamp(self.zoomT * 1.25, self.zMin, self.zMax); }],
            ['center', 'Kamerayı sıfırla', function () { self.pan.set(0, 0, 0); self.zoomT = clamp(Math.max(10, 14.5 / Math.max(0.3, innerWidth / innerHeight)), self.zMin, self.zMax); }]].forEach(function (z) {
            var b = el('button', '', zoom, ic(z[0], 22)); b.setAttribute('aria-label', z[1]); b.addEventListener('click', z[2]);
        });

        // ---------- Alt geliştirme paneli ----------
        var bot = el('div', 'we', null); bot.id = 'we-bot'; var cards = el('div', '', bot); cards.id = 'we-cards'; var dots = el('div', '', bot); dots.id = 'we-dots';
        // geliştirme tanımları: değerler Sim'den okunur, "sonraki" değerler Sim'in kendi formülleriyle (nextSim) hesaplanır
        var WR = CUT_RATE;
        function nextSim(field) { var c = Object.assign({}, sim.D); c.roles = Object.assign({}, c.roles); c.xp = Object.assign({}, c.xp); if (field === 'workers') c.workers = Math.min(sim.maxWorkers, c.workers + 1); else c[field] = c[field] + 1; return new Sim(c); }
        var f1 = function (v) { return v.toFixed(1); }, f2 = function (v) { return v.toFixed(2); };
        var EQUIP = ['Başlangıç Baltası', 'Mavi Çelik Balta', 'Altın Balta', 'Elmas Balta'], TRUCKS = ['Kereste Kamyonu', 'Mavi Kamyon', 'Altın Kamyon', 'Elmas Kamyon'];
        var TSTATE = { idle: 'Rampada bekliyor', 'in': 'Rampaya geliyor', load: 'Yükleniyor', out: 'Teslimata çıktı' };
        function lock(t, n) { return [t, n]; }
        this.ups = [
            { k: 'workers', icn: 'worker', fx: 'İşçi Al', n: 'İŞÇİLER', title: 'Personel Yönetimi', lvl: function () { return sim.D.workers; }, tier: function () { return Math.min(3, Math.floor(sim.D.workers / 5)); },
              lv: function () { return '<b>' + sim.D.workers + '/' + sim.maxWorkers + '</b>'; }, bar: function () { return sim.D.workers / sim.maxWorkers; }, info: function () { return 'Kesim ' + f1(sim.cutRate) + ' · Zincir ' + f1(sim.chain().flow) + '/sn'; },
              adv: function (n) { return 'Yeni işçi: −$' + f1(n.wage - sim.wage) + '/sn gider'; },
              cost: function () { return sim.workerCost; }, max: function () { return sim.D.workers >= sim.maxWorkers; }, buy: function () { return sim.buyWorker(); }, btn_: function (c) { return 'İşçi al · $' + fmt(c); },
              desc: 'İşçilere görev ata: ormanda kesim, kütük taşıma, testere operatörlüğü ve sevkiyat. Zincirin en yavaş halkası üretimi belirler.', next: 'workers', custom: true, rows: [] },
            { k: 'axe', icn: 'axe', fx: 'Balta', n: 'BALTA', title: 'Balta ve Kesim Ekipmanı', lvl: function () { return sim.D.axeLevel; }, tier: function () { return tierOf(sim.D.axeLevel); },
              lv: function () { return '<b>Sv ' + sim.D.axeLevel + '</b>'; }, bar: function () { return (sim.D.axeLevel % 3) / 3; }, info: function () { return sim.logsPerTap + ' kütük/dokunuş'; },
              adv: function (n) { return 'Sonraki: +' + (n.logsPerTap - sim.logsPerTap) + ' kütük/dokunuş'; },
              cost: function () { return sim.axeCost; }, max: function () { return false; }, buy: function () { return sim.buyAxe(); }, btn_: function (c) { return 'Geliştir · $' + fmt(c); },
              desc: 'Ağaçlara dokunarak kestiğin kütük miktarını artırır. Her 3 seviyede balta ve işçilerin baltası yeni aşamaya geçer.', next: 'axeLevel',
              rows: [['Kesim başına kütük', function (s) { return '+' + s.logsPerTap; }], ['Kesim verimliliği', function (s) { return Math.round(s.logsPerTap * 100) + '%'; }]],
              xrows: [['Mevcut ekipman', function () { return EQUIP[tierOf(sim.D.axeLevel)]; }], ['Ekipman seviyesi', function () { return sim.D.axeLevel; }], ['Orman işçisi aleti', function () { return sim.D.toolAuto ? 'Otomatik Hasat Hattı (×3.6)' : sim.D.toolHarv ? 'Endüstriyel Kesici (×2.2)' : sim.D.toolSaw ? 'Motorlu Testere (×1.5)' : 'Balta (×1.0)'; }], ['Alet gideri', function () { return '−$' + f2(sim.toolUpkeep) + '/sn'; }]],
              acts: TOOLS.map(function (t) { return { t: t.n, d: function () { var st = sim.toolState(t); return st.indexOf('lock:') === 0 ? st.slice(5) : t.d; }, cost: function () { return t.cost; }, st: function () { return sim.toolState(t); }, buy: function () { return sim.buyTool(t.id); }, btn: 'Satın al' }; }) },
            { k: 'saw', icn: 'saw', fx: 'Testere', n: 'TESTERE', title: 'Testere Makinesi', lvl: function () { return sim.D.sawLevel; }, tier: function () { return tierOf(sim.D.sawLevel); },
              lv: function () { return '<b>Sv ' + sim.D.sawLevel + '</b>'; }, bar: function () { return (sim.D.sawLevel % 3) / 3; }, info: function () { return f2(sim.effSawRate) + ' kütük/sn' + (sim.D.sawCond < 99.5 ? ' · %' + Math.round(sim.D.sawCond) : ''); },
              adv: function (n) { return 'Sonraki: +' + f2(n.effSawRate - sim.effSawRate) + ' kütük/sn'; },
              cost: function () { return sim.sawCost; }, max: function () { return false; }, buy: function () { return sim.buySaw(); }, btn_: function (c) { return 'Geliştir · $' + fmt(c); },
              desc: 'Kütükleri tahtaya çeviren ana makine. Seviye arttıkça bıçak, ışıklar ve tahta kalitesi gelişir.', next: 'sawLevel',
              rows: [['Kesim kapasitesi', function (s) { return f2(s.effSawRate) + ' kütük/sn'; }], ['Üretim hızı', function (s) { return f2(s.effSawRate * PLANKS_PER_LOG) + ' tahta/sn'; }], ['Tahta kalitesi', function (s) { return 'x' + f2(s.quality); }], ['Enerji tüketimi', function (s) { return '−$' + f2(s.power) + '/sn'; }]],
              xrows: [['Operatör etkisi', function () { return sim.D.roles.operator >= 1 ? '×' + f2(sim.opFactor) + ' (atanmış)' : '×' + f2(NO_OPERATOR) + ' (operatör yok)'; }], ['Makine sayısı', function () { return sim.D.sawCount; }], ['Makine durumu', function () { var c = sim.D.sawCond; return '%' + Math.round(c) + (c <= 0 ? ' · ARIZALI' : c < 30 ? ' · aşınmış' : ' · iyi'); }], ['Durum', function () { return sim.machInfo('saw').label; }], ['Giriş stoku (kütük)', function () { var m = sim.machInfo('saw'); return Math.floor(m.inV) + ' / ' + Math.round(m.inCap); }], ['Çıkış stoku (yaş tahta)', function () { var m = sim.machInfo('saw'); return Math.floor(m.outV) + ' / ' + Math.round(m.outCap); }], ['Enerji kullanımı', function () { return '$' + (sim.sawActive ? sim.power * 3600 : 0).toFixed(0) + '/sa'; }]],
              acts: [{ t: 'Bakım ve onarım', d: function () { return sim.D.roles.operator >= 1 ? 'Operatör var: makine arızalanmaz ama %' + SAW_FLOOR + ' altına aşınır, hız düşer' : 'Operatör yok: makine %0 olunca arızalanır ve durur'; }, cost: function () { return sim.repairCost; }, st: function () { return sim.D.repairT > 0 ? 'owned:Tamir sürüyor' : sim.D.sawCond >= 99.5 ? 'owned:Makine sağlam' : ''; }, buy: function () { return sim.repairSaw(); }, btn: 'Bakım yap' },
                { t: 'Ek testere makinesi', d: function () { return 'Makine ' + sim.D.sawCount + '/' + SAW_MAX + ' · kapasite +%70 · enerji gideri artar · ek makineler batıdaki genişleme sahasında görünür'; }, cost: function () { return sim.sawMachineCost; }, st: function () { return sim.D.sawCount >= SAW_MAX ? 'owned:Makine sayısı dolu' : ''; }, buy: function () { return sim.buySawMachine(); }, btn: 'Satın al' }],
              locks: [] },
            { k: 'storage', icn: 'depot', fx: 'Depo', n: 'DEPO', title: 'Depo ve Stok', lvl: function () { return sim.D.storageLevel; }, tier: function () { return tierOf(sim.D.storageLevel); },
              lv: function () { return '<b>Sv ' + sim.D.storageLevel + '</b>'; }, bar: function () { return sim.D.planks / sim.storageCap; }, info: function () { return Math.floor(sim.D.planks) + '/' + sim.storageCap + ' tahta'; },
              adv: function (n) { return 'Sonraki: +' + (n.storageCap - sim.storageCap) + ' kapasite'; },
              cost: function () { return sim.storageCost; }, max: function () { return false; }, buy: function () { return sim.buyStorage(); }, btn_: function (c) { return 'Genişlet · $' + fmt(c); },
              desc: 'Üretilen tahtalar satılana kadar depoda bekler. Depo dolarsa testere durur.', next: 'storageLevel',
              rows: [['Tahta kapasitesi', function (s) { return s.storageCap; }]],
              xbars: [['Tahta stoku', function () { return [sim.D.planks, sim.storageCap, Math.floor(sim.D.planks) + ' / ' + sim.storageCap]; }], ['Kütük stoku (fabrika yığını)', function () { return [sim.D.logs, sim.yardCap, Math.floor(sim.D.logs) + ' / ' + sim.yardCap]; }], ['Kesim alanı (taşınmayı bekleyen)', function () { return [sim.D.forestLogs, sim.forestCap, Math.floor(sim.D.forestLogs) + ' / ' + sim.forestCap]; }]],
              xrows: [['Paketleme fiyat etkisi', function () { return '×' + f2(sim.packMul); }], ['Depo çalışanı etkisi', function () { return '+' + (sim.storageCap - sim.baseStorageCap) + ' tahta (' + sim.D.roles.depot + ' çalışan)'; }], ['Kütük yığını kapasitesi', function () { return sim.yardCap; }]],
              acts: [{ t: 'Kütük yığınını genişlet', d: function () { return 'Kapasite ' + sim.yardCap + ' → ' + (sim.yardCap + 25) + ' kütük'; }, cost: function () { return sim.yardCost; }, st: function () { return sim.D.yardLevel >= YARD_MAX ? 'owned:Maksimum' : ''; }, buy: function () { return sim.buyYard(); }, btn: 'Genişlet' },
                { t: 'Paketleme istasyonu', d: function () { return sim.D.sawLevel < 2 && !sim.D.packStation ? 'Testere Sv 2 gerekli' : 'Paketleme işçisi tahtaları paketler: satış fiyatı +%10/işçi (en çok 2)'; }, cost: function () { return PACK_COST; }, st: function () { return sim.D.packStation ? 'owned:Kurulu' : sim.D.sawLevel < 2 ? 'lock:Testere Sv 2' : ''; }, buy: function () { return sim.buyPack(); }, btn: 'Kur' }],
              locks: [lock('Ayrı paket stoku', 'Henüz oyunda yok; paketler ayrı depolanmaz, satış fiyatına yansır')] },
            { k: 'truck', icn: 'truck', fx: 'Sevkiyat', n: 'SEVKİYAT', title: 'Sevkiyat', lvl: function () { return sim.D.truckLevel; }, tier: function () { return tierOf(sim.D.truckLevel); },
              lv: function () { return '<b>Sv ' + sim.D.truckLevel + '</b>'; }, bar: function () { return (sim.D.truckLevel % 3) / 3; }, info: function () { return f1(sim.effSellRate) + ' tahta/sn'; },
              adv: function (n) { return 'Sonraki: +' + f1(n.effSellRate - sim.effSellRate) + ' tahta/sn'; },
              cost: function () { return sim.truckCost; }, max: function () { return false; }, buy: function () { return sim.buyTruck(); }, btn_: function (c) { return 'Geliştir · $' + fmt(c); },
              desc: 'Tahtaları depodan alıp satar, siparişleri teslim eder. Kamyon her 3 seviyede yenilenir.', next: 'truckLevel',
              rows: [['Yükleme hızı', function (s) { return f1(s.effSellRate) + ' tahta/sn'; }], ['Sipariş teslim süresi', function (s) { var left = Math.max(0, s.D.orderNeed - s.orderProgress); return Math.ceil(left / s.effSellRate) + ' sn'; }]],
              xrows: [['Aktif araç', function () { return TRUCKS[tierOf(sim.D.truckLevel)]; }], ['Teslimat durumu', function () { return TSTATE[self.truck.state] || ''; }], ['Teslim edilen sipariş', function () { return sim.D.ordersDone; }], ['Filo', function () { var n = ['Kamyon']; for (var i = 0; i < sim.D.fleet; i++) n.push(VEHICLES[i].n); return n.join(' + '); }]],
              acts: [{ t: function () { return sim.D.fleet >= FLEET_MAX ? 'Araç filosu' : VEHICLES[sim.D.fleet].n + ' satın al'; }, d: function () { var v = VEHICLES[Math.min(sim.D.fleet, FLEET_MAX - 1)]; return 'Sevkiyat +%' + Math.round(v.add * 100) + ' · −$' + f2(v.upkeep) + '/sn gider · sahnede konvoy olarak görünür'; }, cost: function () { return sim.fleetCost; }, st: function () { return sim.D.fleet >= FLEET_MAX ? 'owned:Filo dolu' : ''; }, buy: function () { return sim.buyVehicle(); }, btn: 'Satın al' }],
              locks: [lock('Farklı araç modelleri', 'Henüz yok; ek araçlar ana kamyonun kopyası olarak görünür')] }
        ];
        function doBuy(u, card, quiet) {
            var c = u.cost();
            if (u.max()) return false;
            if (sim.D.money < c) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(c - sim.D.money) + ' daha gerekli'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); return false; }
            if (!u.buy()) return false;
            AUD.play('buy'); self.upFx(u.fx); self.refreshHud(); try { if (navigator.vibrate && AUD.set.vib) navigator.vibrate(12); } catch (e) { /* titreşim yok */ }
            card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
            var f = el('div', 'we-pop', null, '−$' + fmt(c)), r = card.offsetParent ? card.getBoundingClientRect() : { left: innerWidth / 2 - 40, width: 80, top: innerHeight * 0.55 }; f.style.transform = 'translate(' + (r.left + r.width / 2 - 24) + 'px,' + (r.top - 6) + 'px)'; f.style.color = '#ff9d8a';
            f.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 -40px' }], { duration: 800 }).onfinish = function () { f.remove(); };
            return true;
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
        this.artSvg = artSvg;
        var nxCache = {}; this.nextOf = function (u) { return nextSim(u.next); };
        var step = 0;
        this.ups.forEach(function (u) {
            u.card = el('div', 'we-card', cards); u.card.setAttribute('role', 'button');
            u.eBadge = el('div', 'badge', u.card, 'DOLU!');
            var h = el('div', 'h', u.card); u.eArt = el('div', 'art', h); var hm = el('div', 'hm', h); u.eN = el('div', 'n', hm, u.n); u.eLv = el('div', 'lv', hm);
            u.eBar = el('div', 'bar', u.card); u.eBarI = el('i', '', u.eBar); u.eF = el('div', 'f', u.card); u.eX = el('div', 'x', u.card);
            u.btn = el('button', 'c', u.card);
            u.btn.addEventListener('click', function (e) { e.stopPropagation(); doBuy(u, u.card); });
            u.card.addEventListener('click', function () { openModal(u); });
        });
        for (i = 0; i < this.ups.length; i++) el('i', '', dots);
        var dotEls = dots.children, dotRaf = 0;
        function updDots() {
            dotRaf = 0; var c0 = cards.children[0], c1 = cards.children[1]; step = c1 ? c1.offsetLeft - c0.offsetLeft : 160;
            var first = Math.round(cards.scrollLeft / Math.max(1, step)); for (var k = 0; k < dotEls.length; k++) setC(dotEls[k], 'on', k === first || k === first + 1);
        }
        cards.addEventListener('scroll', function () { if (!dotRaf) dotRaf = requestAnimationFrame(updDots); }, { passive: true });
        this.updDots = updDots;

        // ---------- Detay / yönetim penceresi ----------
        var modal = el('div', '', null); modal.id = 'we-modal'; var sheet = el('div', '', modal); sheet.id = 'we-sheet'; var cur = null, confT = 0, hideT = 0;
        function closeModal() { hubTab = ''; document.body.classList.remove('hub-on'); modal.classList.remove('on'); cur = null; menuOn = false; finOn = false; facId = ''; AUD.play('close');  clearTimeout(hideT); hideT = setTimeout(function () { modal.classList.remove('vis'); modal.classList.remove('hubm'); }, 230); }
        modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
        function sumTile(parent, label) { var d = el('div', '', parent, label); var b = el('b', '', d); return { d: d, b: b }; }
        function staffUI(u, sheet) {
            var sm = el('div', 'sum', sheet); u.sT = { tot: sumTile(sm, 'Çalışan'), idle: sumTile(sm, 'Boşta'), wage: sumTile(sm, 'Maaş/sn'), out: sumTile(sm, 'Katkı') };
            var chain = el('div', 'chain', sheet);
            u.cChips = [['cut', 'axe', 'Kesim'], ['haul', 'cart', 'Taşıma'], ['saw', 'saw', 'Testere'], ['sell', 'truck', 'Satış']].map(function (c) {
                var e = el('div', 'chip', chain, ic(c[1], 22) + '<span>' + c[2] + '</span>'); var v = el('b', '', e); return { k: c[0], e: e, v: v };
            });
            u.cNote = el('div', 'cnote', sheet); u.cIdle = el('div', 'cidle', sheet);
            el('div', 'sec', sheet, 'Görev dağılımı');
            u.cRows = [];
            var order = ['forester', 'hauler', 'operator', 'depot', 'packer', 'shipper', 'forklift', 'kilnop', 'planeop', 'plyop', 'mdfop', 'furnop', 'doorop', 'packop', 'logiop', 'expop', 'techop', 'qc', 'driver', 'manager'];
            order.forEach(function (id) {
                var r = ROLES.filter(function (q) { return q.id === id; })[0];
                var rw = el('div', 'srow', sheet), tp = el('div', 'st', rw), nm = el('div', 'nm', tp, '<div class="ib">' + ic(r.ic, 28) + '</div><div><b>' + r.n + '</b><small>' + r.area + '</small></div>');
                var cnt = el('div', 'cnt', tp), mi = el('button', 'pm', tp, ic('minus', 20)), pl = el('button', 'pm', tp, ic('plus', 20)), stat = el('div', 'sstat', rw);
                mi.setAttribute('aria-label', r.n + ' azalt'); pl.setAttribute('aria-label', r.n + ' artır');
                mi.addEventListener('click', function () { sim.manual(); if (sim.moveWorker(r.id, 'idle')) self.refreshHud(); });
                pl.addEventListener('click', function () { if (sim.moveWorker('idle', r.id)) { sim.manual(); self.refreshHud(); } else toast(!sim.roleOpen(r.id) ? 'Kilitli: ' + r.req[2] + ' gerekli' : sim.D.roles[r.id] >= sim.slots(r.id) ? 'Bu görev alanı dolu' : 'Boşta işçi yok'); });
                u.cRows.push({ r: r, rw: rw, cnt: cnt, mi: mi, pl: pl, stat: stat, n: -1 });
            });
            el('div', 'sec', sheet, 'Yeni işçi görevi');
            var hr = el('div', 'hire', sheet); u.cHire = [{ id: 'auto', n: 'Otomatik', ic: 'target' }].concat(ROLES).map(function (r) {
                var b = el('button', '', hr, ic(r.ic, 20) + '<span>' + r.n.split(' ')[0] + '</span>'); b.addEventListener('click', function () { if (r.id !== 'auto' && !sim.roleOpen(r.id)) { toast('Kilitli: ' + r.req[2] + ' gerekli'); return; } sim.D.hireRole = r.id; self.refreshHud(); }); return { r: r, b: b };
            });
        }
        function staffUpd(u) {
            var ch = sim.chain(), d = sim.D, nm = { cut: 'Kesim', haul: 'Taşıma', saw: 'Testere', sell: 'Satış' };
            setT(u.sT.tot.b, d.workers + '/' + sim.maxWorkers); setT(u.sT.idle.b, String(sim.idleWorkers)); setC(u.sT.idle.d, 'bad', sim.idleWorkers > 0);
            setT(u.sT.wage.b, '$' + f1(sim.wage)); setT(u.sT.out.b, f1(ch.flow) + '/sn');
            u.cChips.forEach(function (c) { setT(c.v, f1(ch[c.k]) + '/sn'); setC(c.e, 'bn', c.k === ch.limiting); });
            setH(u.cNote, 'Zincir hızı: <b>' + f1(ch.flow) + ' kütük/sn</b> · Darboğaz: <b>' + nm[ch.limiting] + '</b>');
            u.cIdle.textContent = sim.idleWorkers > 0 ? 'Görevsiz ' + sim.idleWorkers + ' işçi var (maaş alıyor, üretmiyor)' : ''; u.cIdle.style.display = sim.idleWorkers > 0 ? 'block' : 'none';
            u.cRows.forEach(function (x) {
                var id = x.r.id, n = d.roles[id], e = Math.round(sim.eff(id) * 100), spd, con;
                if (id === 'forester') { spd = f1(CUT_RATE) + ' kütük/sn'; con = f1(sim.cutRate) + ' kütük/sn'; }
                else if (id === 'hauler') { spd = f1(HAUL_RATE) + ' kütük/sn'; con = f1(sim.haulRate) + ' kütük/sn (taban ' + f1(HAUL_BASE) + ')'; }
                else if (id === 'operator') { spd = 'testere ×' + f2(sim.opFactor); con = f2(sim.effSawRate) + ' kütük/sn' + (n < 1 ? ' (operatörsüz %' + Math.round(NO_OPERATOR * 100) + ')' : ''); }
                else if (id === 'depot') { spd = 'kapasite +%' + Math.round(12 * sim.eff('depot')) + '/kişi'; con = '+' + (sim.storageCap - sim.baseStorageCap) + ' tahta kapasitesi'; }
                else if (id === 'packer') { spd = 'fiyat +%' + Math.round(10 * sim.eff('packer')) + '/kişi'; con = 'satış fiyatı ×' + f2(sim.packMul); }
                else if (id === 'forklift') { spd = 'yükleme ×' + f2(sim.forkFactor); con = f2(sim.effSellRate) + ' tahta/sn'; }
                else if (id === 'qc') { spd = 'ürün kalitesi +%' + Math.round(4 * Math.min(2, n) * sim.eff('qc')); con = 'tüm tesislerin satış değeri'; }
                else if (id === 'driver') { spd = 'sevkiyat +%' + Math.round(6 * Math.min(3, n) * sim.eff('driver')); con = f2(sim.effSellRate) + ' tahta/sn'; }
                else if (id === 'manager') { spd = 'tüm tesis hızı +%' + Math.round(8 * Math.min(1, n) * sim.eff('manager')); con = 'fabrika geneli verim'; }
                else if (id === 'techop') { spd = 'otomatik tamir ×' + f2(Math.min(2, n)); con = 'arızayı kendisi onarır'; }
                else if (roleFac(id)) { var fk = roleFac(id); spd = 'tesis hızı ×' + f2(sim.facOpF(fk)); con = d.fac[fk].st === 2 ? f1(sim.facThru(fk)) + (FAC[fk].svc ? ' ürün/sn' : fk === 'kiln' || fk === 'planer' ? ' tahta/sn' : ' ' + FAC[fk].ou + '/sn') : 'tesis kurulmadı'; }
                else { spd = 'yükleme ×' + f2(sim.shipFactor); con = f2(sim.effSellRate) + ' tahta/sn' + (n < 1 ? ' (personelsiz %' + Math.round(NO_SHIPPER * 100) + ')' : ''); }
                if (x.n !== n) { if (x.n >= 0) { x.cnt.innerHTML = '<b class="up">' + n + '</b>/' + sim.slots(x.r.id); } else x.cnt.innerHTML = '<b>' + n + '</b>/' + sim.slots(x.r.id); x.n = n; }
                var lk = !sim.roleOpen(id); setC(x.rw, 'lock', lk); setC(x.mi, 'dis', n <= 0); setC(x.pl, 'dis', lk || sim.idleWorkers <= 0 || n >= sim.slots(x.r.id));
                if (lk) { setT(x.stat, 'Kilitli · ' + x.r.req[2] + ' gerekli'); return; }
                setT(x.stat, 'Maaş $' + f2(x.r.wage) + '/sn · Hız ' + spd + ' · Verim %' + e + ' · Katkı ' + con);
            });
            u.cHire.forEach(function (h) { setC(h.b, 'on', d.hireRole === h.r.id); setC(h.b, 'dis', h.r.id !== 'auto' && !sim.roleOpen(h.r.id)); });
        }
        function actBuy(u, a, box) {
            var c = a.cost(); if (a.st()) return;
            if (sim.D.money < c) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(c - sim.D.money) + ' daha gerekli'); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); return; }
            if (a.buy()) { AUD.play('buy'); self.upFx(u.fx); self.refreshHud(); try { if (navigator.vibrate && AUD.set.vib) navigator.vibrate(12); } catch (e) { /* titreşim yok */ } toast((typeof a.t === 'function' ? a.t() : a.t) + ' tamam'); }
        }
        function openModal(u) {
            cur = u; facId = ''; sheet.innerHTML = ''; u.mKey = null; u.conf = false;
            var x = el('button', 'x', sheet, ic('close', 22)); x.setAttribute('aria-label', 'Kapat'); x.addEventListener('click', closeModal);
            u.mOk = el('div', 'ok', sheet, 'Geliştirildi!');
            var hero = el('div', 'hero', sheet); u.mArt = el('div', 'big', hero); var ht = el('div', '', hero); el('h3', '', ht, u.title); u.mSub = el('div', 'sub', ht); u.mTag = el('span', 'tag', ht);
            el('div', 'desc', sheet, u.desc);
            u.mRows = []; u.mX = []; u.mB = []; u.mA = [];
            if (u.custom) staffUI(u, sheet);
            else {
                if (u.k !== 'storage') { u.mBar = el('div', 'bar', sheet); u.mBarI = el('i', '', u.mBar); u.mBarT = el('div', '', sheet); u.mBarT.style.cssText = 'font-size:12px;opacity:.75;font-weight:600'; } else u.mBar = null;
                el('div', 'sec', sheet, 'Yükseltince'); var hd = el('div', 'row hd', sheet); el('span', 'l', hd, ''); el('span', 'nw', hd, 'Şimdi'); el('span', 'a', hd, ' '); el('span', 'nx', hd, 'Sonraki'); hd.style.fontSize = '11px'; hd.style.opacity = '.7';
                u.mRows = u.rows.map(function (r) { var row = el('div', 'row', sheet); el('span', 'l', row, r[0]); var a = el('span', 'nw', row), ar = el('span', 'a', row, '→'), b = el('span', 'nx', row); return { f: r[1], a: a, b: b, ar: ar }; });
                if ((u.xbars || []).length || (u.xrows || []).length) el('div', 'sec', sheet, 'Anlık durum');
                (u.xbars || []).forEach(function (b) { var w = el('div', 'stk', sheet); var tl = el('div', 'tl', w, '<span>' + b[0] + '</span>'); var tv = el('span', '', tl); var bar = el('div', 'bar', w); var f = el('i', '', bar); u.mB.push({ f: b[1], tv: tv, fill: f }); });
                (u.xrows || []).forEach(function (r) { var row = el('div', 'row', sheet); el('span', 'l', row, r[0]); var v = el('span', 'nw', row); v.style.minWidth = '0'; u.mX.push({ f: r[1], v: v }); });
            }
            if ((u.acts || []).length || (u.locks || []).length) el('div', 'sec', sheet, 'Ekipman ve işlemler');
            (u.acts || []).forEach(function (a) {
                var w = el('div', 'act', sheet), tx = el('div', 'at', w), tt = el('b', '', tx), dd = el('small', '', tx), bt = el('button', '', w);
                bt.addEventListener('click', function () { actBuy(u, a, w); }); u.mA.push({ a: a, tt: tt, dd: dd, bt: bt });
            });
            (u.locks || []).forEach(function (l) { el('div', 'lockrow', sheet, ic('lock', 22) + '<div><b>' + l[0] + '</b>' + l[1] + '</div>'); });
            u.mWarn = el('div', 'warn', sheet); sheet.insertBefore(u.mWarn, sheet.querySelector('.hero').nextSibling); u.mBuy = el('button', 'buy', el('div', 'bft', sheet)); skin();
            u.mBuy.addEventListener('click', function () {
                var now = performance.now(); if (now - (u.lastClick || 0) < 220) return; u.lastClick = now;   // çifte dokunuşa karşı koruma
                var c = u.cost(), big = c >= 100 && c >= sim.D.money * 0.5 && sim.D.money >= c;
                if (big && !u.conf) { u.conf = true; clearTimeout(confT); confT = setTimeout(function () { u.conf = false; }, 4500); self.refreshHud(); return; }
                u.conf = false;
                if (doBuy(u, u.card)) { u.mArt.classList.remove('pop'); void u.mArt.offsetWidth; u.mArt.classList.add('pop'); u.mOk.classList.add('on'); setTimeout(function () { u.mOk.classList.remove('on'); }, 900); }
                else { u.mBuy.classList.remove('shake'); void u.mBuy.offsetWidth; u.mBuy.classList.add('shake'); }
            });
            clearTimeout(hideT); modal.classList.add('vis'); sheet.scrollTop = 0; void modal.offsetWidth; modal.classList.add('on'); self.refreshHud();
        }
        this.updModal = function () {
            var u = cur; if (!u) return; var d = sim.D, nx = nextSim(u.next), mx = u.max(), c = u.cost(), t = u.tier();
            var key = u.lvl() + '|' + t; if (u.mKey !== key) { u.mKey = key; u.mArt.innerHTML = artSvg(u.k, t, u.lvl()); }
            setT(u.mSub, u.k === 'workers' ? d.workers + '/' + sim.maxWorkers + ' çalışan · ' + sim.idleWorkers + ' görevsiz' : 'Seviye ' + u.lvl()); setT(u.mTag, 'Aşama: ' + TIERN[t]); u.mTag.style.color = TIERC[t];
            if (u.custom) staffUpd(u);
            else {
                if (u.mBar) { setW(u.mBarI, u.bar() * 100); setT(u.mBarT, 'Sonraki aşamaya: ' + (3 - u.lvl() % 3) + ' seviye'); }
                u.mRows.forEach(function (r) { setT(r.a, String(r.f(sim))); setT(r.b, mx ? '—' : String(r.f(nx))); });
                u.mX.forEach(function (r) { setT(r.v, String(r.f())); });
                u.mB.forEach(function (b) { var v = b.f(); setT(b.tv, v[2]); setW(b.fill, v[0] / v[1] * 100); setC(b.fill, 'hi', v[0] / v[1] > 0.9); });
            }
            u.mA.forEach(function (x) {
                var a = x.a, st = a.st(), ac = a.cost(), lk = st.indexOf('lock:') === 0, ow = st.indexOf('owned') === 0, pr = d.money < ac;
                setT(x.tt, typeof a.t === 'function' ? a.t() : a.t); setT(x.dd, a.d());
                setT(x.bt, ow ? (st.slice(6) || 'Sahip') : lk ? 'Kilitli' : pr ? 'Yetersiz bakiye · $' + fmt(ac - d.money) : a.btn + ' · $' + fmt(ac)); setC(x.bt, 'dis', !!st || pr);
            });
            var w = '';
            if (u.k === 'saw' && d.repairT > 0) w = 'Testere tamir ediliyor, üretim duruyor.'; else if (u.k === 'saw' && d.sawCond <= 0) w = 'Testere arızalı! Üretim durdu. Bakım yap veya operatör ata.';
            if (u.k === 'storage' && d.planks >= sim.storageCap - 0.5) w = 'Depo dolu! Testere durdu. Sevkiyatı veya depoyu geliştir.';
            setT(u.mWarn, w); setC(u.mWarn, 'on', w);
            var poor = d.money < c && !mx;
            setT(u.mBuy, mx ? 'MAKSİMUM SEVİYE' : poor ? 'Yetersiz bakiye · $' + fmt(c - d.money) + ' eksik' : u.conf ? 'Onayla · $' + fmt(c) : u.btn_(c));
            setC(u.mBuy, 'dis', mx || poor); setC(u.mBuy, 'conf', u.conf);
        };
        // ================= YENİ ARAYÜZ: ortak bileşenler, alt gezinme ve 5 ana ekran =================
        var hubTab = '', hubRoot = null, H = {}, hubT = 0, incEma = 0, incPrev = -1, incAt = 0;
        var HCSS = document.createElement('style'); HCSS.textContent = [
            '#we-nav{position:fixed;left:0;right:0;bottom:0;z-index:30;display:flex;justify-content:center;pointer-events:none;padding:0 8px calc(env(safe-area-inset-bottom) + 6px)}',
            '#we-nav .nv{pointer-events:auto;display:flex;gap:4px;width:100%;max-width:520px;background:linear-gradient(#17301f,#0f2217);border:1px solid rgba(245,184,61,.28);border-radius:20px;padding:5px;box-shadow:0 6px 22px rgba(0,0,0,.55)}',
            '#we-nav button{flex:1;min-width:0;height:54px;border:0;border-radius:15px;background:transparent;color:#cfc7a6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:700 10.5px ui-rounded,system-ui,sans-serif;position:relative;transition:transform .12s,background .2s,color .2s}',
            '#we-nav button:active{transform:scale(.92)}#we-nav button.on{background:linear-gradient(#f5c24a,#d99a1a);color:#2a1b00;box-shadow:0 2px 10px rgba(245,184,61,.35)}#we-nav button .dot{position:absolute;top:6px;right:calc(50% - 20px);width:9px;height:9px;border-radius:50%;background:#ff6a4d;border:2px solid #0f2217;display:none}#we-nav button .dot.on{display:block}',
            '#we-zoom{bottom:calc(env(safe-area-inset-bottom) + 84px)!important}',
            '#we-modal{bottom:calc(env(safe-area-inset-bottom) + 72px)}#we-modal.hubm{background:rgba(0,0,0,.18)}#we-modal #we-sheet{max-height:min(72vh,calc(100vh - 172px));border-radius:22px;border-bottom:1px solid var(--bd);padding-bottom:14px}',
            '.h-card,.h-gauge,.h-btn,.h-seg,.h-sum div,.h-list{box-sizing:border-box}.h-list{width:100%}',
            '.h-top{display:flex;align-items:center;gap:10px;margin:-2px 0 10px}.h-top h2{margin:0;flex:1;font-size:21px;color:#f4ecd0;letter-spacing:.01em}.h-top .x{position:static!important}',
            '.h-sub{font-size:12px;color:#b9b18f;margin:-6px 0 8px;font-weight:600}',
            '.h-sum{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px}.h-sum div{background:rgba(255,255,255,.06);border:1px solid rgba(245,184,61,.14);border-radius:14px;padding:7px 4px;text-align:center;font-size:10.5px;color:#b9b18f;font-weight:700}.h-sum b{display:block;font-size:17px;color:#f5c24a;margin-top:1px}.h-sum b.neg{color:#ff8a70}.h-sum b.pos{color:#8fe3a1}',
            '.h-sec{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:#a79f7d;margin:12px 2px 6px;font-weight:800}',
            '.h-list{display:flex;flex-direction:column;gap:7px}',
            '.h-card{display:flex;align-items:center;gap:10px;background:linear-gradient(#173222,#112619);border:1px solid rgba(245,184,61,.16);border-radius:16px;padding:8px 10px;min-height:64px;color:#f4ecd0;text-align:left;font:inherit;width:100%;position:relative;transition:transform .12s,border-color .2s}',
            'button.h-card:active{transform:scale(.97)}.h-card.c-lk{opacity:.55}.h-card.c-bd{border-color:rgba(255,106,77,.55)}.h-card.c-gd{border-color:rgba(143,227,161,.35)}',
            '.h-th{flex:none;width:58px;height:46px;border-radius:12px;background:linear-gradient(#2c5a3a,#1c3d28);display:flex;align-items:center;justify-content:center;overflow:hidden;border:1px solid rgba(255,255,255,.08)}.h-th svg{display:block}',
            '.h-mid{flex:1;min-width:0}.h-nm{font-size:14.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.h-ln{font-size:11.5px;color:#b9b18f;font-weight:600;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.h-bar{height:6px;border-radius:4px;background:rgba(255,255,255,.1);margin-top:5px;overflow:hidden}.h-bar i{display:block;height:100%;width:0;border-radius:4px;background:linear-gradient(#ffd45e,#e5a21b);transition:width .35s ease}.h-bar.g i{background:linear-gradient(#8fe3a1,#3fb866)}.h-bar.r i{background:linear-gradient(#ff9a80,#e5532f)}',
            '.h-tag{flex:none;font-size:10.5px;font-weight:800;border-radius:999px;padding:3px 8px;background:rgba(255,255,255,.1);color:#dcd5b4;white-space:nowrap}.h-tag.t-ok{background:rgba(63,184,102,.22);color:#8fe3a1}.h-tag.t-wn{background:rgba(245,184,61,.2);color:#f5c24a}.h-tag.t-bd{background:rgba(229,83,47,.25);color:#ff9a80}.h-tag.t-bl{background:rgba(79,163,232,.22);color:#8ec9ff}.h-tag.t-lk{background:rgba(255,255,255,.08);color:#9b9577}',
            '.h-btn{flex:none;border:0;border-radius:13px;min-height:40px;padding:0 14px;background:linear-gradient(#f5c24a,#d99a1a);color:#2a1b00;font:800 13px ui-rounded,system-ui,sans-serif;box-shadow:0 2px 0 #9b6b0c;transition:transform .1s}.h-btn:active{transform:translateY(2px) scale(.96);box-shadow:none}.h-btn.dis{background:rgba(255,255,255,.1);color:#8d8868;box-shadow:none}.h-btn.sm{min-height:34px;padding:0 10px;font-size:12px}',
            '.h-seg{display:flex;gap:4px;background:rgba(255,255,255,.06);border-radius:13px;padding:3px;margin-bottom:8px}.h-seg button{flex:1;border:0;border-radius:10px;min-height:34px;background:transparent;color:#cfc7a6;font:800 12.5px ui-rounded,system-ui,sans-serif}.h-seg button.on{background:#f5c24a;color:#2a1b00}',
            '.h-gauge{background:linear-gradient(#173222,#112619);border:1px solid rgba(245,184,61,.2);border-radius:16px;padding:10px 12px;margin-bottom:8px}.h-gauge .t{display:flex;justify-content:space-between;font-size:12.5px;color:#b9b18f;font-weight:700}.h-gauge .t b{color:#f4ecd0;font-size:20px}.h-gauge .h-bar{height:10px;margin-top:6px}',
            '.h-pm{flex:none;display:flex;align-items:center;gap:4px}.h-pm button{width:34px;height:34px;border-radius:12px;border:0;background:rgba(255,255,255,.14);color:#f4ecd0;display:flex;align-items:center;justify-content:center}.h-pm button.dis{opacity:.35}.h-pm span{min-width:26px;text-align:center;font-weight:800;color:#f5c24a;font-size:16px}',
            '.h-av{flex:none;width:46px;height:46px;border-radius:50%;background:linear-gradient(#2c5a3a,#1c3d28);border:2px solid rgba(245,184,61,.5);display:flex;align-items:center;justify-content:center;overflow:hidden}',
            '.h-coin{position:fixed;z-index:60;pointer-events:none;width:22px;height:22px;border-radius:50%;background:radial-gradient(#ffe38a,#e0a21c);border:2px solid #b97d0b;box-shadow:0 2px 6px rgba(0,0,0,.4)}',
            '.h-empty{padding:18px;text-align:center;color:#a79f7d;font-weight:700;font-size:13px}',
            '.h-chips{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0}.h-chip{background:rgba(255,255,255,.06);border:1px solid rgba(245,184,61,.14);border-radius:13px;padding:7px 4px;text-align:center;font-size:10.5px;color:#b9b18f;font-weight:700}.h-chip b{display:block;font-size:15px;color:#f4ecd0;margin-top:1px}',
            '.h-grid4{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:8px 0}.h-grid4 .h-btn{width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:5px 6px;min-height:50px;line-height:1.15}.h-grid4 .h-btn small{font-size:10.5px;font-weight:700;opacity:.8}',
            '#we-sheet details.hdet{margin-top:8px;border-top:1px solid rgba(255,255,255,.08);padding-top:6px}#we-sheet details.hdet summary{font-weight:800;color:#f5c24a;font-size:13px;padding:8px 2px;list-style:none}#we-sheet details.hdet summary::after{content:" ▾"}',
            '.h-th{width:72px!important;height:60px!important;position:relative;border-radius:14px!important}.h-th .ic,.h-th>svg.ic{width:34px;height:34px}.h-lv{position:absolute;left:4px;top:4px;font-size:9.5px;font-weight:900;color:#2a1b00;background:#f5c24a;border-radius:7px;padding:1px 6px}',
            '.h-tr{display:flex;align-items:center;gap:6px}.h-tr .h-nm{flex:1;min-width:0}',
            '.h-card{min-height:74px!important}.h-card .h-th{background:linear-gradient(#2c5a3a,#1c3d28)}.h-card .h-th:has(svg[width="72"]){background:linear-gradient(#5d9ec0,#a6d3c8 76%)}',
            '.h-oc{flex-direction:column;align-items:stretch!important;gap:8px!important;padding:11px 12px!important}.h-oc .r1{display:flex;align-items:center;gap:10px}.h-oc .h-rew{flex:none;font-weight:900;font-size:15px;color:#2a1b00;background:linear-gradient(#f5c24a,#d99a1a);border-radius:999px;padding:4px 11px;box-shadow:0 2px 0 #9b6b0c}.h-oc .h-bar{margin:0;height:8px}.h-oc .r3{display:flex;align-items:center;gap:8px}.h-oc .h-nm{white-space:normal;line-height:1.2}',
            '.h-grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.h-pc{flex-direction:column;align-items:stretch!important;gap:3px!important;padding:10px!important;min-height:0!important}.h-pc .tp{display:flex;align-items:flex-start;justify-content:space-between}.h-pc .pi{width:52px;height:52px;border-radius:14px;background:linear-gradient(#2c5a3a,#1c3d28);display:flex;align-items:center;justify-content:center;color:#c99a5a;border:1px solid rgba(255,255,255,.08)}.h-pc .pv b{font-size:24px;color:#f4ecd0}.h-pc .pv span{font-size:13px;color:#a79f7d;font-weight:700}.h-pc .h-bar{margin-top:3px}',
            'body .gc.order,body.hub-on .gc,body.hub-on .we-sub,body.hub-on #we-alert{display:none!important}#we-modal.hubm #we-sheet{max-height:calc(100vh - 172px)!important}',
            '.we-pill .v{font-size:clamp(13px,3.9vw,17px)!important;text-overflow:clip}.we-pill.money .v{font-size:clamp(14px,4.2vw,19px)!important}.we-pill .v small{font-size:.62em!important}',
            '@keyframes hpop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.12);opacity:1}100%{transform:scale(1)}}.h-pop{animation:hpop .4s ease-out}',
            '#we-sheet .row{background:rgba(255,255,255,.06);border:1px solid var(--bd);border-radius:14px;padding:10px 12px;margin-bottom:6px;border-bottom:1px solid var(--bd)}#we-sheet .row .l{opacity:1;font-weight:700;font-size:13.5px}#we-sheet .row .nw{color:#f5c24a;font-weight:800}#we-sheet .row .a{color:#f5c24a;opacity:.6}#we-sheet .row .nx{font-weight:800}' +
            '#we-sheet .srow{border:1px solid var(--bd);border-radius:14px;background:rgba(255,255,255,.06)}#we-sheet .bar{height:8px;border-radius:4px;background:rgba(0,0,0,.35)}#we-sheet .bar i{background:linear-gradient(90deg,#3f9a52,#f5c24a)}' +
            '#we-sheet .hero .tag{background:rgba(245,194,74,.16);border:1px solid rgba(245,194,74,.45);color:#f5c24a;font-weight:700}#we-sheet .desc{background:rgba(0,0,0,.2);border-radius:12px;padding:10px 12px;font-weight:500}' +
            '#we-sheet .stk,#we-sheet .sum div,#we-sheet .chip,#we-sheet .warn{border-radius:14px}' +
            '#we-sheet .pcd{background:rgba(255,255,255,.06);border:1px solid var(--bd);border-radius:14px;padding:9px 12px;margin-bottom:6px}#we-sheet .pcd.dim{opacity:.55}#we-sheet .pcd .pch{display:flex;align-items:center;gap:10px}#we-sheet .pcd .pci{width:40px;height:40px;border-radius:12px;background:rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;color:#f5c24a;flex:none}#we-sheet .pcd .pcm{flex:1;min-width:0}#we-sheet .pcd b{font-size:15px}#we-sheet .pcd .pcl{font-size:13px;font-weight:700;color:#f5c24a;opacity:.95}#we-sheet .pcd .pcx{display:none;white-space:pre-line;font-size:12.5px;line-height:1.55;opacity:.9;margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.1)}#we-sheet .pcd.open .pcx{display:block}' +
            '#we-alert{background:linear-gradient(180deg,rgba(26,48,36,.96),rgba(14,28,20,.96))!important;border-color:rgba(245,194,74,.7)!important;box-shadow:0 3px 10px rgba(0,0,0,.35)}#we-alert .ai{border-color:#f5c24a!important}#we-alert button.go{background:linear-gradient(#f5c24a,#d9a02a)!important;color:#241a05!important;font-weight:800}' +
            '@keyframes hslide{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}#we-modal.on #we-sheet{animation:hslide .22s ease-out}'+'@keyframes hfade{from{opacity:0}to{opacity:1}}#we-modal.on{animation:hfade .18s ease-out}@keyframes hcard{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}.h-card{animation:hcard .28s ease-out both}.h-card:nth-child(2){animation-delay:.04s}.h-card:nth-child(3){animation-delay:.08s}.h-card:nth-child(4){animation-delay:.12s}.h-card:nth-child(n+5){animation-delay:.16s}.h-btn,#we-nav button,.we-card{transition:transform .12s ease,filter .12s}.h-btn:active,#we-nav button:active{transform:scale(.94);filter:brightness(1.1)}@media (prefers-reduced-motion:reduce){.h-card,#we-modal.on,#we-modal.on #we-sheet{animation:none}}'
        ].join('\n'); document.head.appendChild(HCSS);
        // ================= ARAYÜZ TEMASI: koyu yeşil üst bant + krem sayfa + açık kartlar =================
        document.documentElement.lang = 'tr';
        var TCSS = document.createElement('style'); TCSS.textContent = [
            '#we-sheet{--ink:#2b2314;--mut:#6d5f45;--ln:#e2d4b4;--card:#fffaee;--tx:var(--ink);--bd:var(--ln);--ac:#8a5a06;--ok:#237a3d;--wn:#bf3617;--gold:linear-gradient(#ffd15c,#eda51f);background:linear-gradient(#f3e9d1,rgba(239,227,199,.995))!important;color:var(--ink);padding:0 14px 14px!important;border:0!important;box-shadow:0 0 0 2px #17351f;scrollbar-width:none;font-weight:600}#we-sheet::-webkit-scrollbar{display:none}',
            '#we-sheet,#we-sheet button,#we-nav button,#we-rep button{font-family:ui-rounded,"SF Pro Rounded",system-ui,-apple-system,"Segoe UI",sans-serif}#we-sheet button{font-weight:800;-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
            // üst bant
            '#we-sheet .h-top,#we-sheet .hero{position:sticky;top:0;z-index:6;margin:0 -14px 12px;padding:9px 10px 9px 16px;background:linear-gradient(#23502f,#17381f);border-bottom:3px solid #d9a02a;color:#fff6dd;--ok:#8fe8a5;--wn:#ff9d85;--ac:#ffd15c;--tx:#fff6dd}',
            '#we-sheet .h-top h2{color:#fff6dd;font-size:20px;font-weight:800;letter-spacing:0}#we-sheet .hero{gap:12px}#we-sheet .hero>div:nth-child(2){flex:1;min-width:0}#we-sheet .hero h3{font-size:19px;line-height:1.15;color:#fff6dd}#we-sheet .hero .sub{font-size:12.5px;opacity:1;color:#cfdcbd;margin-top:2px;line-height:1.3}',
            '#we-sheet *{box-sizing:border-box}#we-sheet .h-card{animation:none}#we-sheet.opn .h-card{animation:hcard .2s ease-out backwards}#we-sheet .h-list .h-card:not(:has(.h-th,.h-av)){min-height:58px!important}#we-sheet .big{width:58px;height:58px;border-radius:15px;background:#0f2816;color:#ffd15c}#we-sheet .big svg{width:48px;height:48px}#we-sheet .hero .tag{margin-top:4px;padding:1px 9px;font-size:11.5px;border-radius:999px;background:#0f2816;border:0}',
            '#we-sheet .h-top .x,#we-sheet .hero .x{position:static!important;flex:none;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.12);color:#fff6dd}#we-sheet .x:active{background:rgba(255,255,255,.25)}',
            // başlık, metin, kartlar
            '#we-sheet .h-sec,#we-sheet .sec{font-size:15px;letter-spacing:0;text-transform:none;color:var(--ink);opacity:1;font-weight:800;margin:18px 2px 7px}#we-sheet .h-sub{color:var(--mut)}#we-sheet .desc{background:none;padding:0 2px;margin:0 0 10px;opacity:1;color:var(--mut);font-size:13.5px;line-height:1.45}',
            '#we-sheet .h-card,#we-sheet .h-gauge,#we-sheet .act,#we-sheet .srow,#we-sheet .pcd{background:var(--card);border:1px solid var(--ln);border-radius:16px;color:var(--ink);box-shadow:0 1px 0 #d8c8a2}',
            '#we-sheet .h-card.c-lk{opacity:1;background:#eadfc4;box-shadow:none}#we-sheet .h-card.c-lk .h-nm{color:#6d5f45}#we-sheet .h-card.c-lk .h-th{filter:saturate(.45)}#we-sheet .h-card.c-bd{border-color:#d9694c;background:#fff1ea}#we-sheet .h-card.c-gd{border-color:#a9cda6}',
            '#we-sheet .h-nm{color:var(--ink);font-size:15px}#we-sheet .h-ln{color:var(--mut);font-size:12.5px}#we-sheet .h-th,#we-sheet .h-pc .pi{border:0;color:#ffd15c}#we-sheet .h-lv{background:#fff6dd;color:#17381f}#we-sheet .h-av{border:2px solid #fff;box-shadow:0 0 0 1px var(--ln)}',
            '#we-sheet .h-bar,#we-sheet .bar{background:#e4d7b8;height:7px;border-radius:4px}#we-sheet .h-bar i,#we-sheet .bar i{background:#d99a1c}#we-sheet .h-bar.g i{background:#3c9a55}#we-sheet .h-bar.r i,#we-sheet .bar i.hi{background:#d2482a}#we-sheet .h-gauge .h-bar{height:11px;border-radius:6px}',
            '#we-sheet .h-tag{background:#e9dec3;color:#5d5038;font-size:11px}#we-sheet .h-tag.t-ok{background:#d5ecd3;color:#1d6533}#we-sheet .h-tag.t-wn{background:#fbe4ae;color:#744a00}#we-sheet .h-tag.t-bd{background:#fbd5c8;color:#a12a0f}#we-sheet .h-tag.t-bl{background:#d3e6f5;color:#1f5580}#we-sheet .h-tag.t-lk{background:#ddd0b0;color:#6d5f45}',
            // özet kutuları tek şerit
            '#we-sheet .h-sum,#we-sheet .h-chips,#we-sheet .sum{gap:0;background:#1d4328;border-radius:16px;overflow:hidden;margin:0 0 10px;padding:8px 0}#we-sheet .h-sum div,#we-sheet .h-chip,#we-sheet .sum div{background:none!important;border:0;border-radius:0;border-left:1px solid rgba(255,246,221,.16);color:#c6d4b4;font-size:11.5px;font-weight:600;padding:3px 4px}#we-sheet .h-sum div:nth-child(3n+1),#we-sheet .h-chip:nth-child(3n+1),#we-sheet .sum div:first-child{border-left:0}#we-sheet .h-sum b,#we-sheet .h-chip b,#we-sheet .sum b{color:#fff6dd;font-size:18px;font-weight:800;font-variant-numeric:tabular-nums}#we-sheet .h-sum b.pos{color:#9beab0}#we-sheet .h-sum b.neg,#we-sheet .sum .bad b{color:#ffab95}#we-sheet .h-card+.h-sum,#we-sheet .h-card+.h-chips{margin-top:10px}',
            '#we-sheet .h-gauge .t{color:var(--mut);align-items:baseline}#we-sheet .h-gauge .t b{color:var(--ink);font-size:22px}',
            // düğmeler
            '#we-sheet .h-btn,#we-sheet .buy,#we-sheet .act button,#we-rep button{background:var(--gold);color:#33210a;box-shadow:0 2px 0 #a96f0d;border:0}#we-sheet .h-btn{min-height:42px;border-radius:13px;font-size:13.5px}#we-sheet .h-btn.sm{min-height:40px;font-size:12.5px}#we-sheet .h-btn.dis,#we-sheet .buy.dis,#we-sheet .act button.dis{background:#dccfaf!important;color:#75684c!important;box-shadow:none!important}',
            '#we-sheet .act button.conf,#we-sheet .buy.conf{background:linear-gradient(#54b56d,#2f8c49);color:#fff;box-shadow:0 2px 0 #1c5f30}',
            '#we-sheet .h-seg{background:#e0d3b1;border-radius:14px;padding:4px}#we-sheet .h-seg button{color:#5d5038;border-radius:11px;min-height:38px;padding:0 4px}#we-sheet .h-seg button.on{background:#1d4328;color:#fff6dd}',
            '#we-sheet .h-pm button,#we-sheet .pm{background:#1d4328;color:#fff6dd;width:42px;height:42px;border-radius:13px}#we-sheet .h-pm button.dis,#we-sheet .pm.dis{background:#dccfaf!important;color:#93866a!important;opacity:1}#we-sheet .h-pm span,#we-sheet .cnt b{color:var(--ink)}#we-sheet .cnt{color:var(--mut)}',
            // sabit satın alma alanı
            '#we-sheet .bft{position:sticky;bottom:-14px;z-index:5;margin:12px -14px -14px;padding:10px 14px 14px;background:#f1e6cc;box-shadow:0 -8px 14px -8px rgba(70,50,15,.35)}#we-sheet .bft .buy{margin:0;border-radius:15px;font-size:17px;min-height:54px;box-shadow:0 3px 0 #a96f0d}',
            // bilgi tabloları
            '#we-sheet .gp{margin:0 0 4px}#we-sheet .row,#we-sheet .kv{display:flex;align-items:center;gap:8px;background:var(--card);border:solid var(--ln);border-width:0 1px 1px;border-radius:0;margin:0;padding:9px 13px;min-height:42px}#we-sheet .row:first-child,#we-sheet .kv:first-child,#we-sheet .sec+.row,#we-sheet .sec+.kv,#we-sheet .stk+.row{border-top-width:1px;border-top-left-radius:16px;border-top-right-radius:16px}#we-sheet .row:not(:has(+ .row)),#we-sheet .kv:not(:has(+ .kv)){border-bottom-left-radius:16px;border-bottom-right-radius:16px;box-shadow:0 1px 0 #d8c8a2}',
            '#we-sheet .row .l{color:var(--mut);font-weight:600;font-size:13.5px}#we-sheet .row .nw{color:var(--ink);font-weight:800;font-variant-numeric:tabular-nums}#we-sheet .row .a{color:#a08c62;opacity:1}#we-sheet .row .nx{color:var(--ok);font-weight:800}#we-sheet .row.hd{min-height:30px;padding:5px 13px;background:#e8dcbd;opacity:1!important;font-size:12px!important}#we-sheet .row.hd span{color:var(--mut)!important;font-weight:700;font-size:12px}',
            '#we-sheet .kv .at{flex:1;min-width:0;font-size:13.5px}#we-sheet .kv .at b{font-weight:600;color:var(--mut)}#we-sheet .kv small{display:block;font-size:11.5px;color:#8a7b5c;font-weight:500;line-height:1.3}#we-sheet .kv small:empty{display:none}#we-sheet .kv button{flex:none;max-width:62%;background:none;border:0;padding:0;font-size:14px;color:var(--ink);text-align:right;pointer-events:none;font-variant-numeric:tabular-nums}',
            '#we-sheet .act{padding:10px 12px;margin:0 0 8px}#we-sheet .act .at b{font-weight:800;font-size:14.5px;color:var(--ink)}#we-sheet .act small{color:var(--mut);opacity:1;font-size:12.5px}#we-sheet .act .bar{height:6px}#we-sheet .stk{background:var(--card);border:1px solid var(--ln);padding:9px 13px;margin:0 0 8px}#we-sheet .stk .tl{color:var(--mut)}#we-sheet .stk .tl span+span{color:var(--ink);font-weight:800}',
            '#we-sheet .lockrow{background:#eadfc4;border:1px dashed #c4b286;opacity:1;color:var(--mut)}#we-sheet .warn{background:#fbd5c8;border:0;color:#8d240c;font-weight:700}#we-sheet .cidle{background:#fbe4ae;border:0;color:#6b4500}#we-sheet .chip{background:var(--card);border-color:var(--ln)}#we-sheet .chip.bn{background:#fbd5c8;border-color:#d9694c}#we-sheet .cnote{opacity:1;color:var(--mut)}#we-sheet .nm .ib{background:#1d4328;color:#ffd15c}#we-sheet .nm small,#we-sheet .sstat{opacity:1;color:var(--mut);font-size:12px}#we-sheet .hire button{background:var(--card);border:1px solid var(--ln);color:var(--ink)}#we-sheet .hire button.on{background:#1d4328;border-color:#1d4328;color:#fff6dd}#we-sheet .hire button.dis{background:#e4d7b8!important;color:#8a7b5c!important}',
            '#we-sheet .pcd .pci{background:#1d4328;color:#ffd15c}#we-sheet .pcd .pcl{color:var(--mut);opacity:1}#we-sheet .pcd .pcx{color:var(--mut);opacity:1;border-color:var(--ln)}#we-sheet .h-pc .pv b{color:var(--ink)}#we-sheet .h-pc .pv span,#we-sheet .h-empty{color:var(--mut)}#we-sheet .h-oc .h-rew{background:#1d4328;color:#ffd15c;box-shadow:none}',
            '#we-sheet details{margin:14px 0 0;border:0!important;padding:0!important}#we-sheet details>summary{list-style:none;display:flex;align-items:center;justify-content:space-between;min-height:46px;padding:0 14px!important;border-radius:14px;background:#e4d7b5;color:var(--ink)!important;font-weight:800;font-size:14px!important}#we-sheet details>summary::-webkit-details-marker{display:none}#we-sheet details>summary::after{content:""!important;width:8px;height:8px;border:solid var(--mut);border-width:0 2.5px 2.5px 0;transform:rotate(45deg);transition:transform .2s;margin-right:3px}#we-sheet details[open]>summary::after{transform:rotate(225deg)}#we-sheet details[open]>summary{margin-bottom:10px}',
            // anahtar ve seçici
            '#we-sheet .act button.sw{position:relative;min-width:56px;width:56px;min-height:32px;height:32px;padding:0;border-radius:999px;font-size:0;background:#c9ba94;box-shadow:inset 0 1px 3px rgba(60,40,10,.35);transition:background .2s}#we-sheet .act button.sw::after{content:"";position:absolute;left:3px;top:3px;width:26px;height:26px;border-radius:50%;background:#fffdf6;box-shadow:0 1px 3px rgba(0,0,0,.4);transition:transform .2s}#we-sheet .act button.sw.on{background:#2f8c49}#we-sheet .act button.sw.on::after{transform:translateX(24px)}#we-sheet .act button.sw::before{content:"";position:absolute;inset:-7px}',
            '#we-sheet .act.sgw{flex-direction:column;align-items:stretch;gap:8px}#we-sheet .act.sgw>button{display:none}#we-sheet .act.sgw .h-seg{margin:0}#we-sheet .act.sgw .h-seg button{min-width:0;max-width:none;flex:1;background:transparent;box-shadow:none;color:#5d5038;font-size:12.5px;min-height:38px}#we-sheet .act.sgw .h-seg button.on{background:#1d4328;color:#fff6dd}',
            // alt gezinme
            '#we-nav .nv{background:linear-gradient(#23502f,#143019);border:0;border-radius:22px;padding:5px;box-shadow:0 0 0 2px #0e2413,0 6px 18px rgba(0,0,0,.45)}#we-nav button{color:#d5dfc4;font-size:11px;font-weight:700;border-radius:17px}#we-nav button.on{background:#f1e6cc;color:#17381f;box-shadow:none;font-weight:800}#we-nav button .dot{border-color:#17381f}',
            // üst gösterge
            '#we-top{padding-top:calc(env(safe-area-inset-top) + 10px)}.we-pill .tag{top:-8px;right:6px}.we-pill,.we-menu{height:48px!important;border:0!important;border-radius:15px;background:linear-gradient(#23502f,#143019)!important;box-shadow:0 0 0 2px #0e2413,0 4px 10px rgba(0,0,0,.35)!important}.we-menu.dot::after{border-radius:50%!important;border-color:#143019!important}.we-menu{width:48px!important;color:#fff6dd;backdrop-filter:none;-webkit-backdrop-filter:none}.we-pill{padding:4px 8px 7px 7px;justify-content:center}.we-pill .t{gap:6px}.we-pill .v small{display:block;font-size:10.5px!important;line-height:11px;opacity:1;color:#b9c9a6;font-weight:600}.we-pill:not(.money) .v{line-height:17px;font-size:16px!important}.we-pill .we-bar{position:absolute;left:8px;right:8px;bottom:4px;height:4px;background:#0c1f11}.we-pill.full{box-shadow:0 0 0 2px #e8452f,0 4px 10px rgba(0,0,0,.35)!important}.we-pill.full .v{color:#ffb09c}.we-row{gap:9px}',
            '.gc{border:0;border-radius:15px;background:#f1e6cc!important;color:#2b2314;box-shadow:0 0 0 2px #17351f,0 4px 10px rgba(0,0,0,.35);padding-left:9px}.gc::before{display:none}.gc .art{background:#1d4328;box-shadow:none}.gc .no,.gc.quest .no{background:#1d4328;color:#fff6dd;letter-spacing:0;font-size:10.5px}.gc.new .no::after{color:#ffd15c}.gc .pg{opacity:1;color:#6d5f45;font-size:12px}.gc .rw{background:#1d4328;border:0;color:#ffd15c}.gc .we-bar{background:#d9caa5}.gc.quest .we-bar i{background:#3c9a55}.gc .sk{background:#dccfaf;color:#4c4029}.gc .cl{background:linear-gradient(#ffd15c,#eda51f);color:#33210a;box-shadow:0 2px 0 #a96f0d}.gc .done{color:#fff6dd}',
            '.we-sub{gap:7px;margin-top:8px}.cp{height:26px;border:0;border-radius:999px;background:#17381f;box-shadow:0 0 0 1.5px #0e2413,0 2px 5px rgba(0,0,0,.3);font-size:12px;padding:0 11px 0 8px}#we-alert{background:#fff1ea!important;color:#5a1a0a;border:0!important;border-radius:14px;box-shadow:0 0 0 2px var(--al,#d2482a),0 4px 10px rgba(0,0,0,.35)!important}#we-alert .ai{background:#1d4328;border-color:transparent!important}#we-alert .at small{opacity:1;color:#7c4a3b;font-size:11.5px}#we-alert button{background:#ecd3c7;color:#5a1a0a}#we-alert button.go{background:linear-gradient(#ffd15c,#eda51f)!important;color:#33210a!important}#we-alert .cn{background:#ecd3c7}',
            '#we-zoom button{border:0;border-radius:50%;background:#17381f;color:#fff6dd;box-shadow:0 0 0 2px #0e2413,0 3px 8px rgba(0,0,0,.35);backdrop-filter:none;-webkit-backdrop-filter:none}#we-toast{background:#a92f14;border-radius:999px;padding:11px 20px;bottom:calc(env(safe-area-inset-bottom) + 96px)}#we-toast.ok{background:#237a3d}',
            // çevrimdışı kazanç
            '#we-rep{max-width:400px;margin:0 auto;background:#f1e6cc;color:#4c4029;border:0;box-shadow:0 0 0 3px #17351f,0 18px 50px rgba(0,0,0,.6);padding:0 18px 20px;font-size:15px;line-height:1.55;overflow:hidden;--gold:linear-gradient(#ffd15c,#eda51f)}#we-rep h2{margin:0 -18px 14px;padding:14px;background:linear-gradient(#23502f,#17381f);border-bottom:3px solid #d9a02a;color:#fff6dd;font-size:20px}#we-rep .big{display:block;font-size:34px;line-height:1.3;color:#237a3d;font-weight:900}#we-rep button{width:100%;min-height:52px;border-radius:15px;font-size:17px;font-weight:800}',
            '@media (orientation:landscape) and (max-height:520px){.we-row{flex-direction:row-reverse}.we-pill,.we-menu{height:40px!important}.we-pill .v small{display:inline!important}.we-pill .v{line-height:18px!important}#we-modal{justify-content:flex-start;bottom:0;padding-left:calc(env(safe-area-inset-left) + 8px)}#we-modal #we-sheet,#we-modal.hubm #we-sheet{max-height:calc(100vh - 84px)!important;max-width:460px}#we-modal{bottom:calc(env(safe-area-inset-bottom) + 72px)}#we-rep{top:8%}}',
            '.we-pill.money .v{font-size:clamp(14px,4.3vw,19px)!important}@media (max-width:392px){.we-row{gap:7px}.we-pill{padding-left:6px;padding-right:5px}.we-pill .t{gap:4px}.we-pill.money{flex:1.5}.we-pill.money .ic{width:22px;height:22px}.we-menu{width:44px!important}}',
            '@media (max-width:359px){.we-pill.money .ic{display:none}.we-row{gap:7px}.we-pill:not(.money) .v{font-size:14px!important}}',
            '.lvc{color:#ffd15c!important}.lvc .lb{width:26px;height:6px;border-radius:3px;background:rgba(255,255,255,.18);overflow:hidden}.lvc .lb i{display:block;height:100%;background:#f5c24a}.evc{background:linear-gradient(#ffd15c,#eda51f)!important;color:#33210a!important;font-weight:800;animation:evp 1.200s ease-in-out infinite}.bfc{background:#235c36!important;color:#d9ffe2!important}@keyframes evp{50%{transform:scale(1.060)}}',
            '#we-ev{left:12px;right:12px;margin:0 auto;max-width:420px;bottom:calc(env(safe-area-inset-bottom) + 92px);background:#f1e6cc;color:#2b2314;border-radius:20px;box-shadow:0 0 0 3px #17351f,0 14px 40px rgba(0,0,0,.5);padding:12px;z-index:16;pointer-events:auto;animation:hslide .22s ease-out}#we-ev .eh{display:flex;align-items:center;gap:10px}#we-ev .eh>div{flex:1;min-width:0}#we-ev .eh b{display:block;font-size:17px;font-weight:900}#we-ev .eh small{display:block;font-size:13px;color:#6d5f45;line-height:1.3}#we-ev .ei{flex:none;width:44px;height:44px;border-radius:13px;background:#1d4328;color:#ffd15c;display:flex;align-items:center;justify-content:center}#we-ev .ex2{flex:none;width:40px;height:40px;border:0;border-radius:50%;background:#dccfaf;color:#4c4029;display:flex;align-items:center;justify-content:center}#we-ev .et{height:5px;border-radius:3px;background:#d9caa5;margin:10px 0;overflow:hidden}#we-ev .et i{display:block;height:100%;background:#d9822a}',
            '#we-ev .eo{display:grid;grid-template-columns:1fr 1fr;gap:9px}#we-ev .eo button{border:0;border-radius:15px;padding:10px 8px;background:#1d4328;color:#fff6dd;box-shadow:0 3px 0 #0e2413;text-align:center;min-height:92px;display:flex;flex-direction:column;align-items:center;gap:3px}#we-ev .eo button:active{transform:translateY(2px);box-shadow:none}#we-ev .eo b{font-size:14.500px}#we-ev .eo small{font-size:12px;color:#cfe0bd;line-height:1.25;flex:1}#we-ev .eo em{font-style:normal;font-weight:800;color:#ffd15c;font-size:13.500px}',
            '#we-ban{top:34%;left:0;right:0;z-index:40;pointer-events:none;text-align:center;opacity:0;transform:scale(.9);transition:all .3s;padding:14px 20px 16px;background:linear-gradient(90deg,transparent,rgba(16,40,24,.94) 18%,rgba(16,40,24,.94) 82%,transparent);color:#fff6dd}#we-ban.on{opacity:1;transform:none}#we-ban .k{color:#ffd15c;font-size:13px;font-weight:900;letter-spacing:.080em}#we-ban .m{font-size:25px;font-weight:900;line-height:1.2}#we-ban .s{font-size:14px;color:#cfe0bd;margin-top:4px;line-height:1.4}',
            '#we-sheet .rv-a{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}#we-sheet .rv-a button{border:0;border-radius:12px;padding:8px 4px;min-height:78px;background:#1d4328;color:#fff6dd;box-shadow:0 3px 0 #0e2413;display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center}#we-sheet .rv-a button:active{transform:translateY(2px);box-shadow:none}#we-sheet .rv-a b{font-size:13px}#we-sheet .rv-a small{font-size:11px;color:#cfe0bd;line-height:1.2;flex:1}#we-sheet .rv-a em{font-style:normal;font-weight:800;font-size:12.500px;color:#ffd15c}#we-sheet .rv-a .dis{opacity:.5}',
            '.we-pill.money .v.sm{font-size:clamp(12px,3.6vw,16px)!important}#we-sheet .h-oc .r3 .h-btn{width:auto}',
            '#we-fall{position:fixed;inset:0;z-index:2;pointer-events:none;overflow:hidden}#we-fall i{position:absolute;top:-14px;border-radius:50%;opacity:.8;animation:wefall linear infinite;will-change:transform}#we-fall.lf i{border-radius:70% 0 70% 0}@keyframes wefall{to{transform:translate3d(-60px,105vh,0) rotate(420deg)}}@media (prefers-reduced-motion:reduce){#we-fall{display:none}}',
            '@media (prefers-reduced-motion:reduce){#we-sheet *,.evc{transition:none!important;animation:none!important}}'
        ].join('\n'); document.head.appendChild(TCSS);
        // Kapatma düğmesini üst banda alır, bölümleri gruplar ve ikincil bölümleri açılır listeye taşır
        function skin(order, more, moreT) {
            var h = sheet.querySelector('.hero'), x = sheet.querySelector('.x'); if (h && x) h.appendChild(x);
            var g = null, G2 = {}, L = [], k = [].slice.call(sheet.children);
            k.forEach(function (e) {
                if (e.classList.contains('sec')) { g = el('section', 'gp', sheet); g._t = e.textContent; G2[g._t] = g; L.push(g); sheet.insertBefore(g, e); }
                if (e.classList.contains('bft')) { g = null; return; }
                if (g) g.appendChild(e);
            });
            if (order) order.forEach(function (t) { if (G2[t]) sheet.appendChild(G2[t]); });
            if (more) { var a = more.filter(function (t) { return G2[t]; }); if (a.length) { var d = el('details', 'hdet', sheet); el('summary', '', d, moreT); a.forEach(function (t) { d.appendChild(G2[t]); }); } }
            var f = sheet.querySelector('.bft'); if (f) sheet.appendChild(f);
        }
        var nav = el('div', '', null); nav.id = 'we-nav'; var nv = el('div', 'nv', nav);
        var TABS = [['fac', 'Tesisler', 'saw'], ['ord', 'Siparişler', 'contract'], ['sto', 'Depo', 'shelf'], ['stf', 'Personel', 'worker'], ['co', 'Şirket', 'depot']], navB = {};
        TABS.forEach(function (t) { var b = el('button', '', nv, ic(t[2], 24) + '<span>' + t[1] + '</span><i class="dot"></i>'); b.setAttribute('aria-label', t[1]); navB[t[0]] = b; b.addEventListener('click', function () { var now = performance.now(); if (now - (H.nvc || 0) < 200) return; H.nvc = now; if (hubTab === t[0]) { closeModal(); return; } openHub(t[0]); }); });
        var WALL = { kiln: '#7b8794', planer: '#4f78a3', ply: '#a8503a', mdf: '#8a8a93', furn: '#7f5bb0', door: '#4f9b6d', pack: '#2f62b8', logi: '#cc862b', exp: '#2a7fa8' };
        function glyph(id) {
            switch (id) {
                case 'kiln': return '<path d="M0-8C5-3 6 1 3.5 5 2 7-2 7-3.5 5-6 1-2-2 0-8z" fill="#ff8a3d"/><path d="M0-2C2 0 2.5 2 1 4-1 4-2 2 0-2z" fill="#ffd45e"/>';
                case 'planer': return '<circle r="6.5" fill="none" stroke="#dfe6ee" stroke-width="3" stroke-dasharray="2.3 1.9"/><circle r="4" fill="#9fb0c2"/><circle r="1.6" fill="#223"/>';
                case 'ply': return '<rect x="-7" y="-7" width="14" height="4" rx="1" fill="#e9c27f"/><rect x="-6" y="-2" width="14" height="4" rx="1" fill="#b98245"/><rect x="-7" y="3" width="14" height="4" rx="1" fill="#e9c27f"/>';
                case 'mdf': return '<rect x="-7" y="-6" width="14" height="12" rx="1.5" fill="#8a6444" stroke="#5a3f28"/><circle cx="-3" cy="-2" r=".9" fill="#5a3f28"/><circle cx="2" cy="0" r=".9" fill="#5a3f28"/><circle cx="-2" cy="3" r=".9" fill="#5a3f28"/><circle cx="3" cy="3.5" r=".9" fill="#5a3f28"/>';
                case 'furn': return '<path d="M-4-8V1h8M4 1v7M-4 1v7" fill="none" stroke="#f0cf96" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
                case 'door': return '<rect x="-5" y="-8" width="10" height="16" rx="1.5" fill="#7fc29a" stroke="#2f6a4a"/><rect x="-3" y="-6" width="6" height="5" fill="#5aa67e"/><circle cx="3" cy="2" r="1" fill="#ffd45e"/>';
                case 'pack': return '<path d="M-7-3l7-4 7 4v8l-7 4-7-4z" fill="#d9a35a" stroke="#8a5a2a"/><path d="M-7-3l7 4 7-4M0 1v8" fill="none" stroke="#8a5a2a"/>';
                case 'logi': return '<rect x="-8" y="-5" width="10" height="9" fill="#f0b94a"/><path d="M2-2h5l2 3v3H2z" fill="#4f7fc8"/><circle cx="-4" cy="5" r="2" fill="#222"/><circle cx="5" cy="5" r="2" fill="#222"/>';
                default: return '<rect x="-6" y="-8" width="5" height="4" fill="#c0402e"/><rect x="-1" y="-8" width="5" height="4" fill="#2f9a5a"/><rect x="-6" y="-4" width="10" height="4" fill="#e08a1c"/><path d="M-9 1h18l-3 6H-6z" fill="#2a4f8a"/>';
            }
        }
        function thumb(id, mode) {
            var c = WALL[id] || '#778', body;
            if (id === 'exp') body = '<rect x="6" y="34" width="16" height="12" fill="#c0402e"/><rect x="24" y="34" width="16" height="12" fill="#2f62b8"/><rect x="14" y="22" width="16" height="12" fill="#e08a1c"/><rect x="42" y="34" width="14" height="12" fill="#2f9a5a"/><path d="M4 14h40M8 14v32M44 14v8" stroke="#e8b81f" stroke-width="2.4" fill="none"/>';
            else if (id === 'pack') body = '<rect x="6" y="26" width="42" height="20" fill="' + c + '"/><path d="M3 27L27 12l24 15z" fill="#22408a"/><rect x="12" y="34" width="9" height="12" fill="#161d2b"/><rect x="25" y="34" width="9" height="12" fill="#161d2b"/><rect x="38" y="34" width="7" height="6" fill="#e0b070"/>';
            else if (id === 'logi') body = '<rect x="4" y="28" width="46" height="18" fill="#d9a042"/><rect x="4" y="25" width="46" height="4" fill="#8a5d18"/><rect x="10" y="33" width="10" height="13" fill="#3a2a10"/><rect x="24" y="33" width="10" height="13" fill="#3a2a10"/><rect x="38" y="33" width="8" height="13" fill="#3a2a10"/><path d="M50 46l8-3v3z" fill="#555"/>';
            else body = '<rect x="6" y="26" width="42" height="20" fill="' + c + '"/><rect x="38" y="26" width="10" height="20" fill="#000" opacity=".16"/><path d="M3 27L27 12l24 15z" fill="#2b3342"/><path d="M3 27L27 12l3 2L8 27z" fill="#fff" opacity=".1"/><rect x="21" y="34" width="10" height="12" fill="#1a1f29"/><rect x="10" y="31" width="7" height="6" fill="#9fc6e8" opacity=".85"/>'
                + (id === 'kiln' ? '<rect x="38" y="6" width="7" height="18" fill="#6b3a2a"/><rect x="37" y="5" width="9" height="3" fill="#4a2619"/><circle cx="43" cy="2" r="3" fill="#fff" opacity=".55"/>' : '') + (id === 'mdf' ? '<rect x="40" y="4" width="8" height="22" rx="3" fill="#9a9aa4"/><rect x="40" y="9" width="8" height="2" fill="#6a6a74"/>' : '') + (id === 'planer' || id === 'ply' || id === 'furn' || id === 'door' ? '<rect x="34" y="40" width="10" height="5" fill="#e0b070"/>' : '');
            var over = '';
            if (mode === 'lock') over = '<rect width="72" height="60" fill="#0a1a10" opacity=".62"/><rect x="27" y="26" width="18" height="14" rx="3" fill="#cfc7a6"/><path d="M31 26v-4a5 5 0 0110 0v4" fill="none" stroke="#cfc7a6" stroke-width="3"/><circle cx="36" cy="33" r="2" fill="#2a2a2a"/>';
            else if (mode === 'land') over = '<rect width="72" height="60" fill="#0a1a10" opacity=".4"/><rect x="33" y="22" width="3" height="26" fill="#8a5d2a"/><rect x="18" y="16" width="34" height="16" rx="3" fill="#f5c24a" stroke="#9b6b0c"/><text x="35" y="28.5" text-anchor="middle" font-size="12" font-weight="900" fill="#3a2600" font-family="system-ui">$</text>';
            else if (mode === 'build') over = '<rect width="72" height="60" fill="#0a1a10" opacity=".3"/><path d="M0 46h72v6H0z" fill="#f5c24a"/><path d="M0 46l6 6M12 46l6 6M24 46l6 6M36 46l6 6M48 46l6 6M60 46l6 6" stroke="#222" stroke-width="3"/><path d="M60 46V12h-18" stroke="#e8742f" stroke-width="3" fill="none"/><path d="M42 12v10" stroke="#ddd" stroke-width="1.5"/>';
            var em = mode === 'on' || !mode ? '<g transform="translate(57 45)"><circle r="11" fill="#10241a" stroke="#f5c24a" stroke-width="1.6"/><g transform="scale(.85)">' + glyph(id) + '</g></g>' : '';
            return '<svg width="72" height="60" viewBox="0 0 72 60"><rect y="46" width="72" height="14" fill="#3f7d4b"/><rect y="52" width="72" height="3" fill="#2d2f33" opacity=".5"/>' + body + over + em + '</svg>';
        }
        function avatar(col) { return '<svg width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="17" r="7" fill="#f0c8a0"/><path d="M12 15a8 8 0 0116 0z" fill="' + col + '"/><rect x="11" y="14" width="18" height="3" rx="1.5" fill="' + col + '"/><path d="M6 40c1-9 7-13 14-13s13 4 14 13z" fill="' + col + '" opacity=".9"/><circle cx="17.5" cy="18" r="1" fill="#222"/><circle cx="22.5" cy="18" r="1" fill="#222"/></svg>'; }
        function matSvg(col, n) { var s = ''; for (var i = 0; i < (n || 3); i++) s += '<rect x="' + (6 + (i % 2) * 3) + '" y="' + (30 - i * 8) + '" width="30" height="6" rx="1.5" fill="' + col + '" stroke="rgba(0,0,0,.25)"/>'; return '<svg width="42" height="40" viewBox="0 0 42 40"><rect x="4" y="36" width="34" height="3" rx="1" fill="#7a4a2a"/>' + s + '</svg>'; }
        function coinBurst(from) {
            if (AUD.set && AUD.set.fxd !== undefined && AUD.set.fxd < 0.3) return; var r = from.getBoundingClientRect(), t = document.getElementById('we-top').getBoundingClientRect(), n = 7, i;
            for (i = 0; i < n; i++) {
                var c = el('div', 'h-coin', document.body); c.style.left = (r.left + r.width / 2 - 11) + 'px'; c.style.top = (r.top + r.height / 2 - 11) + 'px';
                if (c.animate) { var a = c.animate([{ transform: 'translate(0,0) scale(.6)', opacity: 1 }, { transform: 'translate(' + ((i - 3) * 14) + 'px,-40px) scale(1)', opacity: 1, offset: 0.35 }, { transform: 'translate(' + (t.left + 40 - r.left - r.width / 2) + 'px,' + (t.top + 28 - r.top - r.height / 2) + 'px) scale(.5)', opacity: 0.2 }], { duration: 750 + i * 60, easing: 'ease-in', delay: i * 40 }); a.onfinish = (function (cc) { return function () { cc.remove(); }; })(c); } else c.remove();
            }
        }
        function hubFrame(title) {
            cur = null; menuOn = false; finOn = false; facId = ''; sheet.innerHTML = ''; H.r = {}; sheet.classList.add('opn'); clearTimeout(H.opT); H.opT = setTimeout(function () { sheet.classList.remove('opn'); }, 420);
            hubRoot = el('div', '', sheet); var tp = el('div', 'h-top', hubRoot); el('h2', '', tp, title); var x = el('button', 'x', tp, ic('close', 22)); x.setAttribute('aria-label', 'Kapat'); x.addEventListener('click', closeModal);
            return hubRoot;
        }
        var CMAP = { lock: 'c-lk', bad: 'c-bd', ok: 'c-gd' }, TMAP = { ok: 't-ok', warn: 't-wn', bad: 't-bd', build: 't-bl', lock: 't-lk' };
        function parcThumb(use) {
            var c = use === 'dep' ? '#8d9aa3' : use === 'log' ? '#555a62' : '#6e7a8a';
            return '<svg width="72" height="60" viewBox="0 0 72 60"><rect y="40" width="72" height="20" fill="#3f7d4b"/><path d="M6 56l10-18h40l10 18z" fill="#b9b3a0" opacity=".85"/>' + (use === 'for' ? '<path d="M18 46l8-24 8 24zM38 48l9-28 9 28z" fill="#2f7a3c"/><rect x="24" y="46" width="4" height="6" fill="#6b4220"/><rect x="45" y="48" width="4" height="6" fill="#6b4220"/>' : use === 'log' ? '<rect x="14" y="42" width="44" height="10" fill="#444"/><rect x="18" y="30" width="14" height="14" fill="#e08a1c"/><rect x="34" y="32" width="22" height="12" fill="#e9e9ec"/>' : use === 'ind' ? '<rect x="12" y="24" width="36" height="22" fill="' + c + '"/><rect x="52" y="8" width="6" height="30" fill="#8a4a38"/><path d="M12 24l9-8 9 8 9-8 9 8z" fill="#3c4650"/>' : '<rect x="14" y="26" width="38" height="20" fill="' + c + '"/><rect x="11" y="22" width="44" height="5" fill="#59656f"/><rect x="26" y="34" width="12" height="12" fill="#20272f"/>') + '</svg>';
        }
        function hubCard(parent, cls, tag) { var c = el(tag || 'div', 'h-card ' + (CMAP[cls] || cls || ''), parent); return c; }
        function openHub(tab) {
            hubTab = tab; document.body.classList.add('hub-on'); var root, was = modal.classList.contains('vis');
            if (tab === 'fac') buildFac(); else if (tab === 'ord') buildOrd(); else if (tab === 'sto') buildSto(); else if (tab === 'stf') buildStf(); else buildCo();
            clearTimeout(hideT); modal.classList.add('vis', 'hubm'); sheet.scrollTop = 0; if (!was) { void modal.offsetWidth; } modal.classList.add('on'); sheet.style.animation = 'none'; void sheet.offsetWidth; sheet.style.animation = ''; AUD.play('open'); self.updHub(true);
        }
        this.openHub = openHub;
        // ---------- Tesisler ----------
        function facInfo(id) {
            var d = sim.D, f = d.fac[id], F = FAC[id], rq = sim.facReq(id), r = { cls: '', tag: '', tcls: '', ln: '', bar: -1, bcls: '' };
            if (f.st === 0) {
                if (rq) { r.tag = 'Kilitli'; r.tcls = 'lock'; r.ln = rq; r.cls = 'lock'; }
                else if (!f.land) { r.tag = 'Satılık arsa'; r.tcls = 'warn'; r.ln = 'Arsa bedeli $' + fmt(sim.facLandCost(id)); }
                else { r.tag = 'İnşaat bekliyor'; r.tcls = 'warn'; r.ln = 'Yatırım $' + fmt(F.cost) + ' · ' + F.build + ' sn'; }
            } else if (f.st === 1) { r.tag = 'İnşaat'; r.tcls = 'build'; r.bar = 1 - f.t / f.tot; r.ln = FAC_STAGES[Math.min(3, sim.facStage(id))] + ' · ' + Math.ceil(f.t) + ' sn kaldı'; }
            else {
                var why = f.why, th = sim.facThru(id), eff = th > 0 ? Math.min(1, f.rate / th) : 0;
                if (why === 'broken') { r.tag = 'Arızalı'; r.tcls = 'bad'; r.cls = 'bad'; } else if (why === 'repair') { r.tag = 'Bakımda'; r.tcls = 'warn'; } else if (why === 'stop' || !f.run) { r.tag = 'Durduruldu'; r.tcls = 'lock'; }
                else if (why === 'full') { r.tag = 'Stok dolu'; r.tcls = 'warn'; } else if (why === 'raw') { r.tag = 'Hammadde yok'; r.tcls = 'warn'; } else if (f.act) { r.tag = 'Çalışıyor'; r.tcls = 'ok'; r.cls = 'ok'; } else { r.tag = 'Hazır'; r.tcls = 'ok'; }
                if ((r.tag === 'Çalışıyor' || r.tag === 'Hazır' || why === 'noop') && !F.svc && sim.facOpN(id) < 1) { r.tag = 'Operatör eksik'; r.tcls = 'warn'; r.cls = ''; } else if (r.tag === 'Hazır') r.tag = 'Bekliyor'; else if (r.tag === 'Hammadde yok') r.tag = 'Malzeme bekliyor'; else if (r.tag === 'Stok dolu') r.tag = 'Çıkış deposu dolu'; else if (r.tag === 'Arızalı') r.tag = 'Bakım gerekiyor';
                var hr = Math.round(f.rate * 3600); var nt = sim.facStat(id).net; r.ln = (nt >= 0 ? '+$' : '−$') + fmt(Math.abs(nt)) + '/sa · ' + fmt(hr) + ' ' + (F.svc ? 'ürün' : id === 'kiln' || id === 'planer' ? 'tahta' : F.ou) + '/sa'; r.bar = eff; r.bcls = r.tcls === 'bad' ? 'r' : 'g';
            }
            return r;
        }
        function buildFac() {
            var root = hubFrame('Tesisler'), L = el('div', 'h-list', root); H.fac = {};
            var built = 0; FAC_IDS.forEach(function (id) { if (sim.D.fac[id].st === 2) built++; });
            el('div', 'h-sub', L, built + ' / ' + FAC_IDS.length + ' tesis çalışıyor');
            H.warn = el('div', 'h-list', root); H.warn.style.cssText = 'margin-bottom:14px'; H.warnK = '';
            var hsec = el('div', 'h-sec', root, 'Üretim hattı'); var LM = el('div', 'h-list', root); root.insertBefore(H.warn, L); root.insertBefore(hsec, L); root.insertBefore(LM, L); var lsec = el('div', 'h-sec', root, 'Lojistik görevleri'); H.lg = el('div', 'h-list', root); H.lgK = ''; root.insertBefore(lsec, L); root.insertBefore(H.lg, L); H.ml = {};
            ['saw', 'kiln', 'planer', 'ply', 'mdf', 'furn', 'door'].forEach(function (mid) {
                var c = hubCard(LM, '', 'button'), md = el('div', 'h-mid', c), tr = el('div', 'h-tr', md), nm = el('div', 'h-nm', tr, mid === 'saw' ? 'Testere' : FAC[mid].n), tg = el('span', 'h-tag', tr), ln = el('div', 'h-ln', md), bar = el('div', 'h-bar', md), bi = el('i', '', bar); ln.style.whiteSpace = 'normal';
                c.addEventListener('click', function () { if (mid === 'saw') self.openUp('saw'); else openFacPanel(mid); }); H.ml[mid] = { c: c, tg: tg, ln: ln, bi: bi, bar: bar };
            });
            FAC_IDS.forEach(function (id) {
                var c = hubCard(L, '', 'button'), th = el('div', 'h-th', c), md = el('div', 'h-mid', c), tr = el('div', 'h-tr', md), nm = el('div', 'h-nm', tr, FAC[id].n), tg = el('span', 'h-tag', tr), ln = el('div', 'h-ln', md), bar = el('div', 'h-bar', md), bi = el('i', '', bar), lv = el('span', 'h-lv', c);
                c.addEventListener('click', function () { openFacPanel(id); }); H.fac[id] = { c: c, th: th, ln: ln, bar: bar, bi: bi, tg: tg, lv: lv, k: '' };
            });
            el('div', 'h-sec', root, 'Ana ekipman'); var L2 = el('div', 'h-list', root); H.eq = [];
            self.ups.forEach(function (u) {
                if (u.k === 'workers') return; var c = hubCard(L2, '', 'button'), th = el('div', 'h-th', c), md = el('div', 'h-mid', c), tr = el('div', 'h-tr', md); el('div', 'h-nm', tr, u.title); var tg = el('span', 'h-tag', tr), ln = el('div', 'h-ln', md), bar = el('div', 'h-bar', md), bi = el('i', '', bar);
                th.innerHTML = ic(u.icn || 'gear', 30); th.style.color = '#f5c24a'; c.addEventListener('click', function () { openModal(u); }); H.eq.push({ u: u, ln: ln, bi: bi, tg: tg });
            });
            // iki görünüm: "Tesislerim" (satın alma, geliştirme) ve "Canlı üretim" (makine durumu, taşıma görevleri)
            var vA = el('div', '', root), vB = el('div', '', root), sg = el('div', 'h-seg', null), sA = el('button', '', sg, 'Tesislerim'), sB = el('button', '', sg, 'Canlı üretim'); root.insertBefore(sg, H.warn);
            [H.warn, L, L2.previousSibling, L2].forEach(function (e) { vA.appendChild(e); }); [hsec, LM, lsec, H.lg].forEach(function (e) { vB.appendChild(e); });
            function view(m) { H.fview = m; vA.style.display = m === 'live' ? 'none' : ''; vB.style.display = m === 'live' ? '' : 'none'; sA.classList.toggle('on', m !== 'live'); sB.classList.toggle('on', m === 'live'); }
            sA.addEventListener('click', function () { view('own'); AUD.play('open'); }); sB.addEventListener('click', function () { view('live'); AUD.play('open'); }); view(H.fview || 'own');
        }
        function updFacHub() {
            var d = sim.D, k0 = ''; if (H.ml) {
                for (var mid in H.ml) {
                    var h0 = H.ml[mid], on = mid === 'saw' || d.fac[mid].st === 2; h0.c.style.display = on ? '' : 'none'; if (!on) continue;
                    var mi = sim.machInfo(mid); setT(h0.tg, mi.label); if (h0.tg._tc !== mi.cls) { h0.tg._tc = mi.cls; h0.tg.className = 'h-tag ' + (TMAP[mi.cls] || ''); }
                    setT(h0.ln, (mi.inN ? mi.inN + ' ' + fmt(Math.floor(mi.inV)) + ' → ' : '') + mi.outN + ' ' + fmt(Math.floor(mi.outV)) + (mi.outCap ? '/' + fmt(Math.round(mi.outCap)) : '') + ' · Operatör ' + mi.op + ' · Durum %' + Math.round(mi.cond));
                    var pc0 = mi.outCap > 0 ? mi.outV / mi.outCap : 0; h0.bar.className = 'h-bar ' + (pc0 > 0.9 ? 'r' : 'g'); setW(h0.bi, Math.min(100, pc0 * 100));
                }
                var LT = sim.logiTasks(), lk = ''; LT.forEach(function (q) { lk += q.n + q.st + Math.floor(q.q) + '|'; });
                if (lk !== H.lgK) { H.lgK = lk; H.lg.innerHTML = ''; LT.forEach(function (q) { var c = hubCard(H.lg, ''), m = el('div', 'h-mid', c), tr = el('div', 'h-tr', m); el('div', 'h-nm', tr, q.n); var ok = /Taşınıyor|Yükleniyor/.test(q.st); el('span', 'h-tag ' + (ok ? 't-ok' : /Bekliyor/.test(q.st) ? '' : 't-wn'), tr, q.st); var l = el('div', 'h-ln', m, q.fr + ' → ' + q.to + ' · ' + fmt(Math.floor(q.q)) + ' adet bekliyor · ' + q.who + ' görevli'); l.style.whiteSpace = 'normal'; }); }
                var W = sim.warnings().slice(0, 4); W.forEach(function (q) { k0 += q.t + '|'; });
                if (k0 !== H.warnK) { H.warnK = k0; H.warn.innerHTML = ''; W.forEach(function (q) { var c = hubCard(H.warn, q.sev >= 3 ? 'bad' : 'warn'); var m = el('div', 'h-mid', c); el('div', 'h-nm', m, q.t); var l = el('div', 'h-ln', m, q.h); l.style.whiteSpace = 'normal'; }); }
            }
            FAC_IDS.forEach(function (id) {
                var h = H.fac[id], r = facInfo(id), key = d.fac[id].st + '|' + (d.fac[id].land ? 1 : 0) + '|' + !!sim.facReq(id);
                var fs = d.fac[id].st; if (h.k !== key) { h.k = key; h.th.innerHTML = thumb(id, fs === 0 ? (sim.facReq(id) ? 'lock' : d.fac[id].land ? 'ready' : 'land') : fs === 1 ? 'build' : 'on'); }
                setT(h.lv, fs === 2 ? 'Sv ' + d.fac[id].lvl : ''); h.lv.style.display = fs === 2 ? '' : 'none';
                setT(h.ln, r.ln); setT(h.tg, r.tag); if (h.tg._tc !== r.tcls) { h.tg._tc = r.tcls; h.tg.className = 'h-tag ' + (TMAP[r.tcls] || ''); }
                var bc = 'h-bar ' + (r.bcls || ''); if (h.bar._bc !== bc) { h.bar._bc = bc; h.bar.className = bc; } h.bar.style.display = r.bar >= 0 ? '' : 'none'; if (r.bar >= 0) setW(h.bi, r.bar * 100);
                var cc = 'h-card ' + (CMAP[r.cls] || ''); if (h.c._cc !== cc) { h.c._cc = cc; h.c.className = cc; }
            });
            H.eq.forEach(function (e) { var u = e.u, t = u.tier(); setT(e.ln, 'Seviye ' + u.lvl() + ' · ' + TIERN[t]); setT(e.tg, u.max() ? 'Maks' : '$' + fmt(u.cost())); e.tg.className = 'h-tag ' + (sim.D.money >= u.cost() ? 't-ok' : 't-lk'); setW(e.bi, u.bar() * 100); });
        }
        // ---------- Siparişler ----------
        function buildOrd() {
            var root = hubFrame('Siparişler'); H.mode = H.mode || 'act';
            var seg = el('div', 'h-seg', root), b1 = el('button', '', seg, 'Aktif'), b3 = el('button', '', seg, 'Görevler'), b2 = el('button', '', seg, 'Tamamlanan'); H.b1 = b1; H.b2 = b2; H.b3 = b3; b3.addEventListener('click', function () { H.mode = 'task'; self.updHub(true); });
            b1.addEventListener('click', function () { H.mode = 'act'; self.updHub(true); }); b2.addEventListener('click', function () { H.mode = 'done'; self.updHub(true); });
            H.ordL = el('div', 'h-list', root); H.ordK = '';
        }
        function hashCol(t) { var h = 0, i; for (i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return ['#3f9a52', '#4f7fc8', '#c98a2b', '#7f5bb0', '#2a9aa8', '#d94f3a'][h % 6]; }
        function ordCard(parent, o) {
            var c = hubCard(parent, o.cls || ''); c.classList.add('h-oc'); var r1 = el('div', 'r1', c), av = el('div', 'h-av', r1);
            if (o.icon) { av.innerHTML = o.icon; av.style.color = '#f5c24a'; } else { av.textContent = (o.who || '?').charAt(0); av.style.cssText = 'background:' + hashCol(o.who || '') + ';color:#fff;font-size:20px;font-weight:900'; }
            var md = el('div', 'h-mid', r1); el('div', 'h-nm', md, o.who); el('div', 'h-ln', md, o.sub); var rw = el('div', 'h-rew', r1, '$' + fmt(o.rew));
            var bw = el('div', 'h-bar' + (o.bcls ? ' ' + o.bcls : ''), c), bi = el('i', '', bw); bi.style.width = Math.round(Math.max(0, o.pct) * 100) + '%';
            var r3 = el('div', 'r3', c); el('span', 'h-tag ' + (TMAP[o.tcls] || ''), r3, o.tag); el('span', 'h-ln', r3, o.meta || '').style.marginLeft = 'auto'; if (o.btn) { o.btn.style.width = '100%'; o.btn.classList.remove('sm'); c.appendChild(o.btn); } return c;
        }
        function prodDots() { return matSvg('#e0b070', 3); }
        function taskKey() { var d = sim.D, k = d.ch + '/' + d.egN; sim.goals.forEach(function (g) { k += '|' + (d.gd[g.id] ? 'x' : Math.floor(Math.min(1, g.val(d) / g.target) * 50)); }); if (d.daily) d.daily.L.forEach(function (x) { k += '|' + (x.ok ? 'x' : Math.floor(sim.dayProg(x) / x.n * 50)); }); return k + (d.week ? d.week.n + '.' + d.week.ok : ''); }
        function claimBtn(txt, fn) { var b = el('button', 'h-btn', null, txt); b.addEventListener('click', function () { var m0 = sim.D.life; if (!fn()) return; AUD.play('claim'); coinBurst(b); self.moneyBump(sim.D.life - m0); self.refreshHud(); H.ordK = ''; updOrd(true); }); return b; }
        function drawTasks(L) {
            var d = sim.D, c = sim.chapter;
            var hd = hubCard(L, 'ok'); el('div', 'h-th', hd, ic(c ? 'log' : 'target', 30)); var m = el('div', 'h-mid', hd); el('div', 'h-nm', m, c ? 'Bölüm ' + (d.ch + 1) + ' / ' + CHAPTERS.length + ': ' + c.n : 'Usta hedefleri'); el('div', 'h-ln', m, c ? c.d : 'Tüm bölümler bitti. Hedefler artık şirketinle birlikte büyür.').style.whiteSpace = 'normal';
            if (c) el('div', 'h-ln', m, 'Bölüm ödülü: 2 Usta Nişanı, 1 Usta Mektubu').style.color = 'var(--ok)';
            sim.goals.forEach(function (g) {
                var v = Math.min(g.val(d), g.target), ok = !!d.gd[g.id], rd = !ok && v >= g.target;
                ordCard(L, { who: g.text, sub: ok ? 'Ödül alındı' : 'Bölüm hedefi', icon: ic(ok ? 'check' : 'target', 26), pct: ok ? 1 : v / g.target, bcls: ok || rd ? 'g' : '', rew: g.reward, tag: ok ? 'Tamam' : rd ? 'Hazır' : 'Sürüyor', tcls: ok || rd ? 'ok' : 'warn', meta: fmt(Math.floor(v)) + ' / ' + fmt(g.target), btn: rd ? claimBtn('Ödülü al · $' + fmt(g.reward), function () { return sim.claimQuest(g.id); }) : null, cls: rd ? 'ok' : '' });
            });
            el('div', 'h-sec', L, 'Günlük görevler');
            if (!d.daily || !d.daily.L.length) el('div', 'h-empty', L, '2. bölümü bitirince günlük görevler açılır');
            else {
                var rw = sim.dayRew(); d.daily.L.forEach(function (x, i) { var v = sim.dayProg(x), rd = !x.ok && v >= x.n; ordCard(L, { who: sim.dayDef(x).t(x.n), sub: 'Bugün', icon: ic(x.ok ? 'check' : 'contract', 26), pct: x.ok ? 1 : v / x.n, bcls: x.ok || rd ? 'g' : '', rew: rw, tag: x.ok ? 'Tamam' : rd ? 'Hazır' : 'Sürüyor', tcls: x.ok || rd ? 'ok' : 'warn', meta: fmt(Math.floor(v)) + ' / ' + fmt(x.n), btn: rd ? claimBtn('Ödülü al · $' + fmt(rw), function () { return sim.dayClaim(i); }) : null, cls: rd ? 'ok' : '' }); });
                el('div', 'h-ln', L, d.daily.all ? 'Üç görev de tamam: 1 Usta Nişanı ve 1 Usta Mektubu alındı. Yarın yenilenir.' : 'Üçünü de bitir: +1 Usta Nişanı, +1 Usta Mektubu').style.cssText = 'text-align:center;white-space:normal';
                el('div', 'h-sec', L, 'Haftalık hedef'); var wk = d.week, wr = sim.weekReady();
                ordCard(L, { who: 'Haftada ' + WEEK_N + ' günlük görev bitir', sub: '+3 Usta Nişanı, +2 mektup', icon: ic('mission', 26), pct: Math.min(1, wk.n / WEEK_N), bcls: wr || wk.ok ? 'g' : '', rew: Math.round(Math.max(2000, sim.incE * 3600)), tag: wk.ok ? 'Tamam' : wr ? 'Hazır' : 'Sürüyor', tcls: wk.ok || wr ? 'ok' : 'warn', meta: Math.min(wk.n, WEEK_N) + ' / ' + WEEK_N, btn: wr ? claimBtn('Haftalık ödülü al', function () { return sim.weekClaim(); }) : null, cls: wr ? 'ok' : '' });
            }
        }
        function updOrd(force) {
            var d = sim.D, Q = d.readyQ, key = H.mode + '|' + Q.length + '|' + d.ordersDone + '|' + Math.floor(sim.orderProgress / Math.max(1, d.orderNeed) * 40) + '|' + (d.questReady ? 1 : 0) + '|' + d.questIndex + (H.mode === 'task' ? '|' + taskKey() : '');
            setC(H.b1, 'on', H.mode === 'act'); setC(H.b2, 'on', H.mode === 'done'); setC(H.b3, 'on', H.mode === 'task'); if (!force && key === H.ordK) return; H.ordK = key; var L = H.ordL; L.innerHTML = '';
            if (H.mode === 'task') { drawTasks(L); return; }
            if (H.mode === 'act') {
                var need = d.orderNeed, prog = Math.min(sim.orderProgress, need), eta = (need - prog) / Math.max(0.01, sim.effSellRate * 1);
                el('div', 'h-sec', L, 'Devam eden sipariş');
                ordCard(L, { who: cust(d.ordersDone + Q.length), sub: 'Tahta · ' + need + ' adet', pct: prog / need, rew: d.orderReward, tag: (function () { var st = d.planks + d.dry + d.planed + d.ply + d.mdf + d.furn + d.door; return prog >= need * 0.999 ? 'Sevkiyata hazır' : st < Math.min(need - prog, 3) ? 'Stok bekleniyor' : prog > 0 ? 'Kısmi teslimat' : 'Hazırlanıyor'; })(), tcls: 'build', meta: Math.floor(prog) + ' / ' + need + ' · ≈ ' + (eta < 60 ? '<1 dk' : fmtTime(eta)) });
                if (Q.length) el('div', 'h-sec', L, 'Teslim bekleyen (' + Q.length + ')');
                Q.forEach(function (o, i) {
                    var bt = el('button', 'h-btn', null, 'Teslim al · $' + fmt(o.reward)); bt.addEventListener('click', function () { var rw = Q[0] ? Q[0].reward : 0; if (sim.claimOrder()) { AUD.play('claim'); coinBurst(bt); self.moneyBump(rw); self.refreshHud(); try { if (navigator.vibrate && AUD.set.vib) navigator.vibrate(15); } catch (e) { /* titreşim yok */ } H.ordK = ''; updOrd(true); } });
                    ordCard(L, { who: cust(d.ordersDone + i), sub: 'Sipariş tamamlandı', pct: 1, bcls: 'g', rew: o.reward, tag: 'Teslime hazır', tcls: 'ok', meta: 'Ödeme bekliyor', btn: bt, cls: 'ok' });
                });
            } else {
                el('div', 'h-sec', L, 'Tamamlanan siparişler');
                ordCard(L, { who: d.ordersDone + ' sipariş teslim edildi', sub: fmt(d.totalPlanksSold) + ' ürün satıldı', icon: ic('check', 26), pct: 1, bcls: 'g', rew: d.totalEarned, tag: 'Toplam kazanç', tcls: 'ok', meta: '', cls: 'ok' });
                if (d.ordersDone < 1) el('div', 'h-empty', L, 'Henüz tamamlanan sipariş yok');
            }
        }
        // ---------- Depo ----------
        function pIcon(k) {
            var B = '<ellipse cx="24" cy="41" rx="17" ry="3" fill="#000" opacity=".25"/>';
            function stack(a, b) { return '<rect x="7" y="29" width="34" height="8" rx="2" fill="' + a + '" stroke="rgba(0,0,0,.3)"/><rect x="10" y="20" width="30" height="8" rx="2" fill="' + b + '" stroke="rgba(0,0,0,.3)"/><rect x="7" y="11" width="34" height="8" rx="2" fill="' + a + '" stroke="rgba(0,0,0,.3)"/>'; }
            var g = '';
            if (k === 'planks') g = stack('#c9955a', '#d8a76c') + '<path d="M36 6c2 3 3 4.5 1.5 6.5s-4.500 0-3-2.500z" fill="#6ab8ff"/><path d="M30 4c1.500 2.500 2 3.500 1 5s-3.500 0-2.500-2z" fill="#9ad0ff"/>';
            else if (k === 'dry') g = stack('#d9a35a', '#e8b570') + '<circle cx="38" cy="8" r="4" fill="#ffd45e"/><path d="M38 1v2M38 13v2M31 8h2M43 8h2" stroke="#ffd45e" stroke-width="1.5"/>';
            else if (k === 'planed') g = stack('#f0cf96', '#f8dca8') + '<path d="M38 4l1.200 3.300L42.500 8.500l-3.300 1.200L38 13l-1.200-3.300L33.500 8.500l3.300-1.200z" fill="#fff6c8"/>';
            else if (k === 'ply') g = '<rect x="8" y="30" width="32" height="5" rx="1.500" fill="#e9c27f" stroke="rgba(0,0,0,.3)"/><rect x="10" y="25" width="30" height="5" rx="1.500" fill="#a97a3e" stroke="rgba(0,0,0,.3)"/><rect x="8" y="20" width="32" height="5" rx="1.500" fill="#e9c27f" stroke="rgba(0,0,0,.3)"/><rect x="10" y="15" width="30" height="5" rx="1.500" fill="#a97a3e" stroke="rgba(0,0,0,.3)"/><rect x="8" y="10" width="32" height="5" rx="1.500" fill="#f2d296" stroke="rgba(0,0,0,.3)"/>';
            else if (k === 'mdf') g = '<rect x="8" y="26" width="32" height="10" rx="2" fill="#8a6444" stroke="rgba(0,0,0,.35)"/><rect x="8" y="14" width="32" height="10" rx="2" fill="#9a7452" stroke="rgba(0,0,0,.35)"/><g fill="#5a3f28"><circle cx="14" cy="19" r="1"/><circle cx="24" cy="20" r="1"/><circle cx="33" cy="18" r="1"/><circle cx="16" cy="31" r="1"/><circle cx="27" cy="30" r="1"/><circle cx="34" cy="32" r="1"/></g>';
            else if (k === 'furn') g = '<path d="M13 8v20h22M35 28v12M13 28v12" fill="none" stroke="#c98d52" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="13" y="26" width="22" height="5" rx="2" fill="#b0703d"/>';
            else if (k === 'door') g = '<rect x="12" y="6" width="24" height="35" rx="3" fill="#7fc29a" stroke="#2f6a4a" stroke-width="1.500"/><rect x="16" y="10" width="16" height="11" rx="1.500" fill="#5aa67e"/><rect x="16" y="24" width="16" height="12" rx="1.500" fill="#5aa67e"/><circle cx="32" cy="30" r="1.800" fill="#ffd45e"/>';
            else g = '<path d="M6 40Q24 34 42 40V38Q36 28 24 14Q12 28 6 38z" fill="#d8b98a" stroke="rgba(0,0,0,.25)"/><path d="M14 36q10-4 20 0" fill="none" stroke="#b8975f" stroke-width="1.500"/>';
            return '<svg width="46" height="46" viewBox="0 0 48 46">' + B + g + '</svg>';
        }
        var STO = [['logs', 'Kütük', 'log', null, function () { return sim.yardCap; }], ['planks', 'Yaş tahta', null, 'planks', function () { return sim.storageCap; }], ['dry', 'Kurutulmuş tahta', null, 'dry', function () { return sim.facCap('kiln'); }, 'kiln'],
            ['planed', 'İşlenmiş tahta', null, 'planed', function () { return sim.facCap('planer'); }, 'planer'], ['ply', 'Kontrplak', null, 'ply', function () { return sim.facCap('ply'); }, 'ply'], ['mdf', 'MDF levha', null, 'mdf', function () { return sim.facCap('mdf'); }, 'mdf'],
            ['furn', 'Mobilya', null, 'furn', function () { return sim.facCap('furn'); }, 'furn'], ['door', 'Kapı ve panel', null, 'door', function () { return sim.facCap('door'); }, 'door'], ['shav', 'Talaş', null, 'shav', function () { return SHAV_CAP; }, 'planer']];
        function leafIc(c, px) { return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 32 32"><rect x="14" y="20" width="4" height="9" rx="1.5" fill="#6b4220"/><circle cx="16" cy="12" r="9" fill="' + c + '"/><circle cx="10" cy="16" r="6" fill="' + c + '"/><circle cx="22" cy="16" r="6" fill="' + c + '"/><circle cx="13" cy="9" r="3.5" fill="#fff" opacity=".22"/></svg>'; }
        function mmss(t) { t = Math.ceil(t); return t >= 60 ? Math.ceil(t / 60) + ' dk' : t + ' sn'; }
        function pc(m) { var p = Math.round((m - 1) * 100); return (p >= 0 ? '+%' : '−%') + Math.abs(p); }
        function buildTrees(par) {
            var V = el('div', '', par), h = hubCard(V, 'ok'); el('div', 'h-th', h, ic('log', 30)); var m = el('div', 'h-mid', h); H.tvT = el('div', 'h-nm', m); H.tvL = el('div', 'h-ln', m); H.tvL.style.whiteSpace = 'normal';
            var L = el('div', 'h-list', V); L.style.marginTop = '8px'; H.tv = SPEC.map(function (q) {
                var c = hubCard(L, ''); el('div', 'h-th', c, leafIc(q.c, 40)); var md = el('div', 'h-mid', c); el('div', 'h-nm', md, q.n); var l1 = el('div', 'h-ln', md, q.d); l1.style.whiteSpace = 'normal'; var l2 = el('div', 'h-ln', md, 'Hız ' + pc(q.cut) + ' · Değer ' + pc(q.val)); l2.style.whiteSpace = 'normal'; l2.style.color = 'var(--ok)'; var br = el('div', 'h-bar g', md), bi = el('i', '', br), bt = el('button', 'h-btn sm', c);
                bt.addEventListener('click', function () {
                    var st = sim.spState(q); if (st === 'lock') { AUD.play('err'); toast('Şirket seviyesi ' + q.lv + ' gerekli'); return; }
                    if (!st) { if (sim.D.money < q.cost) { buyFail(q.cost); return; } if (sim.spBuy(q.id)) { sim.spPick(q.id); bought(); toast(q.n + ' ormanın hazır, kesim başladı', true); } return; }
                    if (sim.D.sp === q.id) return; if (sim.spPick(q.id)) { AUD.play('buy'); self.refreshHud(); self.updHub(true); toast('Ekip artık ' + q.n.toLocaleLowerCase('tr') + ' kesiyor', true); } else { AUD.play('err'); toast(q.n + ' ağaçları büyüyor, en az %20 dolmalı'); }
                }); return { q: q, c: c, br: br, bi: bi, bt: bt };
            }); return V;
        }
        // ürün simgeleri (mobilya ve kapı programı)
        function prIc(id, i) {
            var L = 'fill="none" stroke="#e0a868" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"', D = id === 'furn' ? [
                '<rect x="6" y="15" width="36" height="6" rx="2" fill="#d99a58"/><path d="M11 22v18M37 22v18" ' + L + '/>', '<path d="M15 7v33M15 24h18v16" ' + L + '/><rect x="14" y="22" width="20" height="5" rx="2" fill="#b0703d"/>',
                '<rect x="9" y="6" width="30" height="36" rx="2" fill="#7a4c28"/><path d="M9 18h30M9 30h30" stroke="#e0a868" stroke-width="4"/><path d="M15 9v7M19 9v7M30 21v7M14 33v7M24 33v7" stroke="#f5c24a" stroke-width="3"/>',
                '<rect x="8" y="5" width="32" height="37" rx="2" fill="#d99a58"/><path d="M24 6v35" stroke="#7a4c28" stroke-width="2"/><circle cx="20.500" cy="24" r="1.700" fill="#5a3518"/><circle cx="27.500" cy="24" r="1.700" fill="#5a3518"/><path d="M12 42v3M36 42v3" stroke="#7a4c28" stroke-width="3"/>',
                '<path d="M6 12v28M42 26v14" ' + L + '/><rect x="6" y="26" width="36" height="9" rx="2" fill="#b0703d"/><rect x="9" y="19" width="12" height="7" rx="3" fill="#fff6dd"/><rect x="20" y="21" width="21" height="7" rx="2" fill="#5aa67e"/>',
                '<rect x="5" y="19" width="38" height="5" rx="1.500" fill="#d99a58"/><path d="M9 25v16M39 25v16" ' + L + '/><rect x="27" y="25" width="11" height="12" fill="#b0703d"/><rect x="15" y="6" width="15" height="10" rx="1.500" fill="#9fc6d8" stroke="#43525c" stroke-width="1.500"/><path d="M22 16v3" stroke="#43525c" stroke-width="2"/>'
            ] : [
                '<rect x="13" y="5" width="22" height="38" rx="2" fill="#d99a58"/><circle cx="31" cy="25" r="2" fill="#5a3518"/>', '<rect x="13" y="5" width="22" height="38" rx="2" fill="#b0703d"/><path d="M17 9h6v13h-6zM25 9h6v13h-6zM17 26h6v13h-6zM25 26h6v13h-6z" fill="#e0a868"/>',
                '<rect x="6" y="9" width="36" height="30" rx="2" fill="#7a4c28"/><path d="M12 9v30M18 9v30M24 9v30M30 9v30M36 9v30" stroke="#e0a868" stroke-width="3"/>', '<path d="M7 34l22-22 12 6-22 22z" fill="#e0b272"/><path d="M7 28l22-22 12 6-22 22z" fill="#c98d52" stroke="#7a4c28"/><path d="M14 27l18-17M20 29l17-16" stroke="#9a6232" stroke-width="1.500"/>',
                '<rect x="7" y="5" width="34" height="38" rx="2" fill="#7a4c28"/><path d="M10 43V20a14 14 0 0 1 28 0v23z" fill="#d99a58"/><path d="M24 7v36" stroke="#7a4c28" stroke-width="2"/><circle cx="21" cy="28" r="1.600" fill="#5a3518"/><circle cx="27" cy="28" r="1.600" fill="#5a3518"/>'];
            return '<svg width="46" height="46" viewBox="0 0 48 48">' + (D[i] || '') + '</svg>';
        }
        function buildDem(par) {
            var V = el('div', '', par), h = hubCard(V, 'ok'); H.dmI = el('div', 'h-th', h); H.dmI.style.fontSize = '28px'; var m = el('div', 'h-mid', h); H.dmT = el('div', 'h-nm', m); H.dmL = el('div', 'h-ln', m); H.dmL.style.whiteSpace = 'normal'; H.dmM = el('div', 'h-ln', m); H.dmM.style.cssText = 'white-space:normal;color:var(--ok)';
            var a = hubCard(V, ''); a.style.marginTop = '8px'; el('div', 'h-av', a, avatar('#4a3a6a')); var am = el('div', 'h-mid', a); el('div', 'h-nm', am, 'Genel Müdür seçsin'); el('div', 'h-ln', am, 'En değerli ağacı ve en kârlı ürünü kendisi seçer').style.whiteSpace = 'normal'; H.dmA = el('button', 'h-btn sm', a);
            H.dmA.addEventListener('click', function () { var g = sim.D.chiefs.gm; if (!g) { AUD.play('err'); toast('Önce Genel Müdür’ü işe al (Şirket > Yönetim)'); return; } if (!sim.D.auM && !g.on) { AUD.play('err'); toast('Genel Müdür’ün yetkisi kapalı'); return; } sim.D.auM = sim.D.auM ? 0 : 1; if (sim.D.auM) sim.autoMarket(); AUD.play('buy'); self.updHub(true); });
            H.dm = []; ['furn', 'door'].forEach(function (id) {
                var sc = el('div', 'h-sec', V), L = el('div', 'h-list', V), F = FAC[id]; H.dm.push({ id: id, sc: sc, L: F.prods.map(function (p, i) {
                    var c = hubCard(L, ''); el('div', 'h-th', c, prIc(id, i)); var md = el('div', 'h-mid', c), tr = el('div', 'h-tr', md); tr.style.flexWrap = 'wrap'; el('div', 'h-nm', tr, p.n).style.cssText = 'flex:0 0 auto;margin-right:auto'; var tg = el('span', 'h-tag', tr), ln = el('div', 'h-ln', md), bt = el('button', 'h-btn sm', c);
                    bt.addEventListener('click', function () { if (!sim.facOn(id)) { AUD.play('err'); toast(F.n + ' henüz kurulmadı'); return; } if (!sim.prodOpen(id, i)) { AUD.play('err'); toast(F.n + ' Sv ' + p.lvl + ' gerekli'); return; } if (sim.fp(id) === p) return; sim.D.auM = 0; sim.setProd(id, i); AUD.play('buy'); toast(F.n + ': ' + p.n + ' üretiliyor', true); self.updHub(true); });
                    return { p: p, c: c, tg: tg, ln: ln, bt: bt };
                }) });
            }); return V;
        }
        function updVar() {
            var d = sim.D, S = sim.season, nx = SEASONS[(sim.seasonI + 1) % 4], PN = { planks: 'Yaş tahta', dry: 'Kuru tahta', planed: 'İşlenmiş tahta', ply: 'Kontrplak', mdf: 'MDF', furn: 'Mobilya', door: 'Kapı' };
            for (var k in H.svw) { H.svw[k].style.display = k === H.sv ? '' : 'none'; setC(H.svb[k], 'on', k === H.sv); }
            setT(H.tvT, 'Kesilen ağaç: ' + sim.spec.n); setT(H.tvL, 'Stoktaki odunun değeri ' + pc(d.wv) + '. Değerli ağaçlar kesildikçe azalır, dinlenince yeniden büyür.');
            H.tv.forEach(function (x) { var q = x.q, st = sim.spState(q), on = d.sp === q.id, v = sim.spStock(q.id); x.br.style.display = st === 'own' && q.dr ? '' : 'none'; setW(x.bi, v * 100); setT(x.bt, st === 'lock' ? 'Sv ' + q.lv : !st ? '$' + fmt(q.cost) : on ? 'Kesiliyor' : v < SP_MIN ? 'Büyüyor' : 'Kes'); setC(x.bt, 'dis', st === 'lock' || on || (!st && d.money < q.cost) || (st === 'own' && !on && v < SP_MIN)); setC(x.c, 'c-lk', st === 'lock'); setC(x.c, 'c-gd', on); });
            setT(H.dmI, S.ic); setT(H.dmT, S.n + ' · ' + mmss(sim.seasonLeft) + ' kaldı'); setT(H.dmL, S.d + '. Sırada: ' + nx.n); setT(H.dmM, Object.keys(S.m).map(function (q) { return PN[q] + ' ' + pc(S.m[q]); }).join(' · '));
            var gm = d.chiefs.gm; setT(H.dmA, !gm ? 'Kilitli' : d.auM ? 'Kapat' : 'Aç'); setC(H.dmA, 'dis', !gm);
            H.dm.forEach(function (g) {
                var on = sim.facOn(g.id), b = on ? sim.bestProd(g.id) : -1; setT(g.sc, FAC[g.id].n + ' · talep ' + mmss(sim.demLeft) + ' sonra değişir');
                g.L.forEach(function (x, i) { var m = sim.demand(g.id, i), op = on && sim.prodOpen(g.id, i), cur = on && sim.fp(g.id) === x.p, tc = m >= 1.15 ? 't-ok' : m < 1 ? 't-bd' : 't-lk'; setT(x.tg, 'Talep ' + pc(m)); if (x.tg._c !== tc) { x.tg._c = tc; x.tg.className = 'h-tag ' + tc; } setT(x.ln, i === b ? 'Şu an en kârlısı' : x.p.ratio + ' ' + FAC[g.id].ru + ' = 1 adet'); setT(x.bt, !on ? 'Kilitli' : !op ? 'Sv ' + x.p.lvl : cur ? 'Üretiliyor' : 'Üret'); setC(x.bt, 'dis', !op || cur); setC(x.c, 'c-lk', !op); setC(x.c, 'c-gd', cur); });
            });
        }
        function buildSto() {
            var root0 = hubFrame('Depo'), sg = el('div', 'h-seg', root0), root = el('div', '', root0); H.sv = H.sv || 'stok'; H.svb = {}; H.svw = { stok: root, agac: buildTrees(root0), talep: buildDem(root0) };
            [['stok', 'Stok'], ['agac', 'Ağaç türü'], ['talep', 'Pazar']].forEach(function (q) { var b = H.svb[q[0]] = el('button', '', sg, q[1]); b.addEventListener('click', function () { H.sv = q[0]; AUD.play('open'); sheet.scrollTop = 0; self.updHub(true); }); });
            var g = el('div', 'h-gauge', root), t = el('div', 't', g); H.sg = { a: el('span', '', t), b: el('b', '', t) }; var bar = el('div', 'h-bar', g); H.sg.bi = el('i', '', bar); H.sg.bar = bar;
            H.sl = el('div', 'h-grid2', root); H.si = STO.map(function (s) {
                var c = hubCard(H.sl, ''); c.classList.add('h-pc'); var tp = el('div', 'tp', c), th = el('div', 'pi', tp, s[2] ? ic(s[2], 34) : pIcon(s[3])), tg = el('span', 'h-tag', tp); el('div', 'h-nm', c, s[1]); var v = el('div', 'pv', c), b = el('div', 'h-bar', c), bi = el('i', '', b), ln = el('div', 'h-ln', c);
                return { s: s, c: c, ln: ln, b: b, bi: bi, v: v, tg: tg };
            });
        }
        function updSto() {
            updVar();
            var d = sim.D, tot = sim.totalPlanks, cap = sim.totalCap; setT(H.sg.a, 'Toplam tahta ve ürün stoku'); setT(H.sg.b, Math.floor(tot) + ' / ' + cap); setW(H.sg.bi, tot / cap * 100); H.sg.bar.className = 'h-bar' + (tot / cap > 0.9 ? ' r' : tot / cap < 0.6 ? ' g' : '');
            H.si.forEach(function (x) {
                var s = x.s, v = d[s[0]], show = s[5] ? (d.fac[s[5]].st === 2 || v > 0.5) : true; x.c.style.display = show ? '' : 'none'; if (!show) return;
                var cp = s[4](), fr = v / cp, st = v < 0.5 ? ['Boş', 't-lk'] : fr >= 0.98 ? ['Dolu', 't-bd'] : fr > 0.8 ? ['Yüksek', 't-wn'] : ['Normal', 't-ok'];
                x.v.innerHTML = '<b>' + Math.floor(v) + '</b><span> / ' + cp + '</span>'; setT(x.tg, st[0]); if (x.tg._c !== st[1]) { x.tg._c = st[1]; x.tg.className = 'h-tag ' + st[1]; } var ml = mastLv(d.sold[s[0]] || 0); setT(x.ln, s[0] === 'logs' || s[0] === 'shav' ? 'Doluluk %' + Math.round(fr * 100) : 'Ustalık ' + ml + ' · fiyat +%' + ml * 3); setW(x.bi, fr * 100); x.b.className = 'h-bar' + (fr > 0.9 ? ' r' : fr < 0.6 ? ' g' : '');
            });
        }
        // ---------- Personel ----------
        var RCOL = { forester: '#3f9a52', hauler: '#c98a2b', operator: '#d94f3a', depot: '#4f7fc8', packer: '#7f5bb0', shipper: '#2a9aa8', forklift: '#e0b020', techop: '#e8742f', qc: '#2a9aa8', driver: '#c98a2b', manager: '#e0b020' };
        function msEff(q, st) { return XN[q.k] + (q.k === 'wage' ? ' −%' : ' +%') + String(msVal(q, st)).replace('.', ','); }
        function stars(n) { return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, MS_STAR - n); }
        function buildMst(par) {
            var V = el('div', '', par), h = hubCard(V, 'ok'); h.classList.add('h-oc'); var r1 = el('div', 'r1', h), th = el('div', 'h-th', r1, ic('contract', 30)), m = el('div', 'h-mid', r1); H.msT = el('div', 'h-nm', m); H.msL = el('div', 'h-ln', m); H.msL.style.whiteSpace = 'normal';
            var o = el('div', 'h-ln', h, 'Şans: Kalfa %60 · Usta %30 · Efsane %10. En geç 10. mektupta efsane gelir. Aynı usta tekrar gelirse yıldızı artar.'); o.style.cssText = 'white-space:normal;margin:7px 0';
            var r3 = el('div', 'r3', h); r3.style.gap = '8px'; H.msB = el('button', 'h-btn', r3, 'Mektubu aç'); H.msS = el('button', 'h-btn', r3, '2 nişana mektup'); H.msB.style.flex = H.msS.style.flex = '1';
            H.msB.addEventListener('click', function () { var r = sim.msDraw(); if (!r) { AUD.play('err'); toast('Mektubun yok. Bölüm ve günlük görevleri bitir'); return; } AUD.play('claim'); coinBurst(H.msB); if (r.full) toast('Tüm ustalar 5 yıldız: +2 Usta Nişanı', true); else toast(MS_R[r.m.r][0] + ': ' + r.m.n + (r.nw ? ' ekibe katıldı!' : ' ' + r.st + ' yıldız oldu!'), true); self.refreshHud(); self.updHub(true); });
            H.msS.addEventListener('click', function () { if (sim.msSwap()) { AUD.play('buy'); self.updHub(true); } else { AUD.play('err'); toast('2 Usta Nişanı gerekli'); } });
            H.msN = el('div', 'h-sec', V); var L = el('div', 'h-list', V); L.style.display = 'flex'; L.style.flexDirection = 'column'; H.mst = MASTERS.slice().sort(function (a, b) { return b.r - a.r; }).map(function (q) {
                var c = hubCard(L, ''), av = el('div', 'h-av', c, avatar(MS_R[q.r][1])); av.style.boxShadow = '0 0 0 3px ' + MS_R[q.r][1]; var md = el('div', 'h-mid', c), tr = el('div', 'h-tr', md); tr.style.flexWrap = 'wrap'; el('div', 'h-nm', tr, q.n).style.cssText = 'flex:0 0 auto;margin-right:auto'; el('span', 'h-tag', tr, MS_R[q.r][0]).style.cssText = 'color:#fff;background:' + MS_R[q.r][1];
                var l1 = el('div', 'h-ln', md, q.d), l2 = el('div', 'h-ln', md), l3 = el('div', 'h-ln', md), bt = el('button', 'h-btn sm', c); l1.style.whiteSpace = l2.style.whiteSpace = 'normal'; l2.style.color = 'var(--ok)'; l3.style.cssText = 'color:#c98a12;letter-spacing:2px;font-size:14px';
                bt.addEventListener('click', function () { if (!sim.D.ms[q.id]) { AUD.play('err'); toast(q.n + ' henüz bulunmadı'); return; } if (sim.msToggle(q.id)) { AUD.play('buy'); self.refreshHud(); self.updHub(true); } else { AUD.play('err'); toast('Usta yerleri dolu, önce birini dinlendir'); } }); return { q: q, c: c, l2: l2, l3: l3, bt: bt };
            }); return V;
        }
        function updMst() {
            var d = sim.D; for (var k in H.pvw) { H.pvw[k].style.display = k === H.pv ? '' : 'none'; setC(H.pvb[k], 'on', k === H.pv); } setT(H.pvb.usta, 'Özel ustalar' + (d.let ? ' (' + d.let + ')' : ''));
            setT(H.msT, 'Usta Mektubu: ' + d.let); setT(H.msL, 'Bölüm, günlük ve haftalık görevlerden kazanılır'); setC(H.msB, 'dis', d.let < 1); setC(H.msS, 'dis', d.badge < 2); setT(H.msN, 'Görevde ' + d.mq.length + ' / ' + sim.msSlots + ' · koleksiyon ' + Object.keys(d.ms).length + ' / ' + MASTERS.length);
            H.mst.forEach(function (x) { var st = d.ms[x.q.id] | 0, on = d.mq.indexOf(x.q.id) >= 0; x.c.style.order = on ? 0 : st ? 1 : 2; setT(x.l2, msEff(x.q, st || 1)); setT(x.l3, stars(st)); setT(x.bt, !st ? 'Bulunmadı' : on ? 'Dinlendir' : 'Göreve al'); setC(x.bt, 'dis', !st || (!on && d.mq.length >= sim.msSlots)); setC(x.c, 'c-lk', !st); setC(x.c, 'c-gd', on); });
        }
        function buildStf() {
            var root0 = hubFrame('Personel'), sg = el('div', 'h-seg', root0), root = el('div', '', root0); H.pv = H.pv || 'ekip'; H.pvb = {}; H.pvw = { ekip: root, usta: buildMst(root0) };
            [['ekip', 'Ekip'], ['usta', 'Özel ustalar']].forEach(function (q) { var b = H.pvb[q[0]] = el('button', '', sg, q[1]); b.addEventListener('click', function () { H.pv = q[0]; AUD.play('open'); sheet.scrollTop = 0; self.updHub(true); }); });
            var sm = el('div', 'h-sum', root); H.st = { tot: el('div', '', sm, 'Çalışan<b></b>'), idle: el('div', '', sm, 'Boşta<b></b>'), wage: el('div', '', sm, 'Maaş / sa<b></b>') };
            var hb = el('button', 'h-btn', root); hb.style.cssText = 'width:100%;margin-bottom:8px'; H.hire = hb; hb.addEventListener('click', function () { if (sim.D.money < sim.workerCost) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(sim.workerCost - sim.D.money) + ' daha gerekli'); return; } if (sim.buyWorker()) { AUD.play('buy'); self.spendFx(); self.refreshHud(); } else toast('Maksimum işçi sayısı'); });
            var ab = hubCard(root, 'ok'); ab.style.marginBottom = '8px'; el('div', 'h-av', ab, avatar('#d9a02a')); var am = el('div', 'h-mid', ab); H.ikT = el('div', 'h-nm', am); H.ikL = el('div', 'h-ln', am); H.ikL.style.whiteSpace = 'normal'; H.ikB = el('button', 'h-btn sm', ab, '');
            H.ikB.addEventListener('click', function () { var c = sim.D.chiefs.ik; if (c) { c.on = c.on ? 0 : 1; if (c.on) sim.autoStaff(); toast(c.on ? 'İK Müdürü personeli yönetiyor' : 'Personel dağıtımı sende', true); } else { sim.autoStaff(); toast('Ekip ihtiyaca göre dağıtıldı', true); } AUD.play('buy'); self.refreshHud(); self.updHub(true); });
            var L = el('div', 'h-list', root); L.style.display = 'flex'; H.rl = ROLES.map(function (r) {
                var c = hubCard(L, ''), av = el('div', 'h-av', c, avatar(RCOL[r.id] || WALL[roleFac(r.id)] || '#3f9a52')), md = el('div', 'h-mid', c); el('div', 'h-nm', md, r.n); var ln = el('div', 'h-ln', md), ln2 = el('div', 'h-ln', md), pm = el('div', 'h-pm', c), mi = el('button', '', pm, ic('minus', 18)), cn = el('span', '', pm), pl = el('button', '', pm, ic('plus', 18));
                mi.addEventListener('click', function () { if (sim.manual()) toast('İK dağıtım yetkisi kapatıldı, dağıtım sende'); if (sim.moveWorker(r.id, 'idle')) { AUD.play('close'); self.refreshHud(); } }); pl.addEventListener('click', function () { if (sim.moveWorker('idle', r.id)) { if (sim.manual()) toast('İK dağıtım yetkisi kapatıldı, dağıtım sende'); AUD.play('buy'); self.refreshHud(); } else toast(!sim.roleOpen(r.id) ? 'Kilitli: ' + r.req[2] + ' gerekli' : sim.D.roles[r.id] >= sim.slots(r.id) ? 'Bu görev alanı dolu' : 'Boşta işçi yok · yukarıdan işçi al'); });
                return { r: r, c: c, ln: ln, ln2: ln2, cn: cn, mi: mi, pl: pl };
            });
        }
        function updStf() {
            updMst();
            var d = sim.D; setH(H.st.tot.querySelector('b'), d.workers + '/' + sim.maxWorkers); setH(H.st.idle.querySelector('b'), String(sim.idleWorkers)); setH(H.st.wage.querySelector('b'), '$' + fmt(sim.wage * 3600));
            var hc = sim.workerCost, mx = d.workers >= sim.maxWorkers; setT(H.hire, mx ? 'Maksimum işçi sayısı' : 'Yeni işçi al · $' + fmt(hc)); setC(H.hire, 'dis', mx || d.money < hc);
            var ik = d.chiefs.ik; setT(H.ikT, ik && ik.on ? 'İK Müdürü görevde' : 'Görev dağılımı'); setT(H.ikL, ik && ik.on ? 'İşçi alır, görevleri ihtiyaca göre dağıtır' : 'Tek dokunuşla ekibi üretim hattına göre yerleştir'); setT(H.ikB, ik ? (ik.on ? 'Yetkiyi al' : 'Yetki ver') : 'Otomatik dağıt');
            H.rl.forEach(function (x) {
                var r = x.r, n = d.roles[r.id], lk = !sim.roleOpen(r.id), fid = roleFac(r.id), st;
                if (lk) st = 'Kilitli · ' + r.req[2] + ' gerekli'; else if (n < 1) st = 'Atanmış çalışan yok · ' + r.area; else if (fid) st = d.fac[fid].act ? 'Çalışıyor' : (d.fac[fid].why === 'raw' ? 'Hammadde bekliyor' : 'Hazır'); else if (r.id === 'operator') st = sim.sawActive ? 'Çalışıyor' : 'Bekliyor'; else st = 'Çalışıyor';
                var ef = Math.round(sim.eff(r.id) * 100); setT(x.ln, lk ? st : r.area); setT(x.ln2, lk ? '' : n < 1 ? 'Çalışan yok · kişi başı $' + fmt(r.wage * 3600) + '/sa' : st + ' · $' + fmt(r.wage * 3600 * n) + '/sa' + (ef !== 100 ? ' · %' + ef : '')); x.ln2.style.color = lk || n < 1 ? '' : st === 'Çalışıyor' ? 'var(--ok)' : '#8a5a06'; setT(x.cn, n + '/' + sim.slots(r.id));
                setC(x.c, 'c-lk', lk); setC(x.mi, 'dis', n <= 0); setC(x.pl, 'dis', lk || sim.idleWorkers <= 0 || n >= sim.slots(r.id)); x.c.style.order = n > 0 ? 0 : lk ? 2 : 1;
            });
        }
        // ---------- Şirket: Genel / Yönetim / Şubeler / Arazi / Ar-Ge ----------
        function badgeIc(px) { return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24"><path d="M7 13l-2 9 7-3.5L19 22l-2-9z" fill="#b23a22"/><circle cx="12" cy="9" r="7.5" fill="#f5c24a" stroke="#a96f0d" stroke-width="1.5"/><path d="M12 4.500l1.400 2.900 3.100.400-2.300 2.200.600 3.100L12 11.600l-2.800 1.500.600-3.100-2.300-2.200 3.100-.400z" fill="#fff6dd"/></svg>'; }
        function buyFail(c) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(c - sim.D.money) + ' daha gerekli'); }
        function bought() { AUD.play('buy'); self.spendFx(); self.refreshHud(); self.updHub(true); }
        function buildMgmt(root) {
            var V = el('div', '', null), c0 = hubCard(V, 'ok'); el('div', 'h-th', c0, ic('coin', 30)); var m0 = el('div', 'h-mid', c0); el('div', 'h-nm', m0, 'Harcama yetkisi'); el('div', 'h-ln', m0, 'Bir müdür tek seferde kasanın en fazla bu kadarını harcar').style.whiteSpace = 'normal';
            var sg = el('div', 'h-seg', V); sg.style.marginTop = '8px'; H.co.bd = BUDGETS.map(function (b, i) { var x = el('button', '', sg, ['Temkinli %10', 'Dengeli %25', 'Atak %50'][i]); x.addEventListener('click', function () { sim.D.bud = i; AUD.play('open'); self.updHub(true); }); return x; });
            var L = el('div', 'h-list', V); H.co.ch = CHIEFS.map(function (q) {
                var c = hubCard(L, ''); c.classList.add('h-oc'); var r1 = el('div', 'r1', c), av = el('div', 'h-av', r1, avatar({ us: '#e8742f', ik: '#d9a02a', sa: '#2a9aa8', ur: '#d94f3a', lo: '#4f7fc8', gm: '#4a3a6a' }[q.id])), md = el('div', 'h-mid', r1), tr = el('div', 'h-tr', md); el('div', 'h-nm', tr, q.n); var tg = el('span', 'h-tag', tr); el('div', 'h-ln', md, q.area); var ln = el('div', 'h-ln', c), ln2 = el('div', 'h-ln', c); ln.style.whiteSpace = ln2.style.whiteSpace = 'normal'; ln.style.marginTop = '6px'; ln2.style.color = 'var(--ok)';
                var r3 = el('div', 'r3', c), bt = el('button', 'h-btn sm', r3), b2 = el('button', 'h-btn sm', r3); bt.style.flex = '1'; b2.style.flex = '1.3'; r3.style.gap = '8px';
                bt.addEventListener('click', function () { var o = sim.D.chiefs[q.id]; if (!o) return; o.on = o.on ? 0 : 1; if (q.id === 'ik' && o.on) sim.autoStaff(); AUD.play('open'); toast(q.n + (o.on ? ': yetki verildi' : ': yetki geri alındı'), true); self.updHub(true); });
                b2.addEventListener('click', function () { var st = sim.chiefState(q.id), cc = sim.chiefCost(q.id); if (st === 'lock') { AUD.play('err'); toast('Şirket seviyesi ' + q.lv + ' gerekli'); return; } if (st) return; if (sim.D.money < cc) { buyFail(cc); return; } var nw = !sim.chief(q.id); if (sim.chiefBuy(q.id)) { bought(); if (nw) toast(q.n + ' göreve başladı', true); } });
                return { q: q, c: c, tg: tg, ln: ln, ln2: ln2, bt: bt, b2: b2 };
            }); return V;
        }
        function buildRiv(V) {
            H.co.rvT = el('div', 'h-sec', V); H.co.rvT.style.marginTop = '2px'; var L = el('div', 'h-list', V); H.co.rv = RIVALS.map(function (r) {
                var c = hubCard(L, ''); c.classList.add('h-oc'); var r1 = el('div', 'r1', c), av = el('div', 'h-av', r1); av.textContent = r.n.charAt(0); av.style.cssText = 'background:' + r.col + ';color:#fff;font-size:20px;font-weight:900'; var md = el('div', 'h-mid', r1), tr = el('div', 'h-tr', md); el('div', 'h-nm', tr, r.n); var tg = el('span', 'h-tag', tr), ln = el('div', 'h-ln', md, r.c + ' · ' + r.d); ln.style.whiteSpace = 'normal';
                var bw = el('div', 'h-bar g', c), bi = el('i', '', bw), l2 = el('div', 'h-ln', c); l2.style.cssText = 'white-space:normal;margin-top:5px'; var ac = el('div', 'rv-a', c), bs = RV_ACT.map(function (a, i) {
                    var b = el('button', '', ac, '<b>' + a.n + '</b><small>' + a.s + '</small><em></em>'); b.addEventListener('click', function () {
                        if (sim.D.rvC > 0) { AUD.play('err'); toast('Sonraki hamle ' + Math.ceil(sim.D.rvC) + ' sn sonra'); return; } var o = sim.rvAct(r.id, i); if (!o) return; if (o.need) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(o.need) + ' daha gerekli'); return; }
                        AUD.play(o.ok ? 'buy' : 'err'); toast(o.ok ? 'Pazar payın +' + o.g + ' → %' + o.s : 'Usta gelmedi, pazar payın −4', o.ok); self.refreshHud(); self.updHub(true);
                    }); return b; });
                var bb = el('button', 'h-btn', c); bb.style.cssText = 'width:100%;margin-top:8px'; bb.addEventListener('click', function () { if (sim.D.money < r.cost) { buyFail(r.cost); return; } if (sim.rvBuy(r.id)) { bought(); self.banner('RAKİP SATIN ALINDI', r.n, XN[r.k] + ' +%' + Math.round(r.v * 100) + '<br>+3 Usta Mektubu'); } });
                return { r: r, c: c, tg: tg, bw: bw, bi: bi, l2: l2, ac: ac, bs: bs, bb: bb };
            });
        }
        function updRiv() {
            var d = sim.D; setT(H.co.rvT, 'Rakip şirketler' + (d.rvC > 0 ? ' · sonraki hamle ' + Math.ceil(d.rvC) + ' sn' : ''));
            H.co.rv.forEach(function (x) {
                var r = x.r, st = sim.rvState(r), q = d.riv[r.id], sh = q ? q.s : 0, tc = st === 'own' || st === 'buy' ? 't-ok' : st === 'lock' ? 't-lk' : 't-wn'; setT(x.tg, st === 'own' ? 'Senin' : st === 'lock' ? 'Sv ' + r.lv : 'Payın %' + sh); if (x.tg._c !== tc) { x.tg._c = tc; x.tg.className = 'h-tag ' + tc; }
                x.bw.style.display = st === '' || st === 'buy' ? '' : 'none'; setW(x.bi, sh); setT(x.l2, st === 'own' ? 'Kalıcı katkı: ' + XN[r.k] + ' +%' + Math.round(r.v * 100) : (st === 'buy' ? 'Satın almaya hazır. ' : 'Pazar payın %' + RV_BUY + ' olunca satın alabilirsin. ') + 'Katkısı: ' + XN[r.k] + ' +%' + Math.round(r.v * 100));
                x.ac.style.display = st === '' ? '' : 'none'; x.bs.forEach(function (b, i) { var c = sim.rvCost(i); setT(b.querySelector('em'), c ? '$' + fmt(c) : 'Ücretsiz'); setC(b, 'dis', d.rvC > 0 || d.money < c); });
                x.bb.style.display = st === 'buy' ? '' : 'none'; setT(x.bb, 'Şirketi satın al · $' + fmt(r.cost)); setC(x.bb, 'dis', d.money < r.cost); setC(x.c, 'c-lk', st === 'lock'); setC(x.c, 'c-gd', st === 'own');
            });
        }
        function buildBr() {
            var V = el('div', '', null); buildRiv(V); el('div', 'h-sec', V, 'Şubeler'); var c0 = hubCard(V, 'ok'); el('div', 'h-th', c0, ic('truck', 30)); var m0 = el('div', 'h-mid', c0); H.co.brT = el('div', 'h-nm', m0); el('div', 'h-ln', m0, 'Şubeler tüm ürünlerin satış fiyatını kalıcı artırır. Prestijde silinmez.').style.whiteSpace = 'normal';
            var L = el('div', 'h-list', V); L.style.marginTop = '8px'; H.co.br = BRANCHES.map(function (b, i) {
                var c = hubCard(L, ''), th = el('div', 'h-th', c, ic(i < 5 ? 'depot' : 'box', 30)), md = el('div', 'h-mid', c); el('div', 'h-nm', md, b.n); var ln = el('div', 'h-ln', md), br = el('div', 'h-bar g', md), bi = el('i', '', br), bt = el('button', 'h-btn sm', c);
                bt.addEventListener('click', function () { var st = sim.brState(b), cc = sim.brCost(b); if (st === 'lock') { AUD.play('err'); toast('Şirket seviyesi ' + b.lv + ' gerekli'); return; } if (st) return; if (sim.D.money < cc) { buyFail(cc); return; } var nw = !(sim.D.br[b.id] | 0); if (sim.brBuy(b.id)) { bought(); if (nw) toast(b.n + ' şubesi açıldı', true); } }); return { b: b, c: c, ln: ln, bi: bi, bt: bt };
            }); return V;
        }
        function buildPerks(L0) {
            H.co.pkT = el('div', 'h-sec', L0); var L = el('div', 'h-list', L0); H.co.pk = PERKS.map(function (q) {
                var c = hubCard(L, ''); el('div', 'h-th', c, ic(q.ic, 30)); var md = el('div', 'h-mid', c); el('div', 'h-nm', md, q.n); var ln = el('div', 'h-ln', md); ln.style.whiteSpace = 'normal'; var bt = el('button', 'h-btn sm', c);
                bt.addEventListener('click', function () { if (sim.perkBuy(q.id)) { AUD.play('claim'); self.refreshHud(); self.updHub(true); } else if (sim.perk(q.id) < PERK_MAX) { AUD.play('err'); toast((sim.perkCost(q.id) - sim.D.badge) + ' Usta Nişanı daha gerekli'); } }); return { q: q, ln: ln, bt: bt };
            });
        }
        function coView(v) { H.cv = v; for (var k in H.co.vw) { H.co.vw[k].style.display = k === v ? '' : 'none'; setC(H.co.vb[k], 'on', k === v); } }
        this.coView = coView;
        function wrapCo(root) {
            var N = [['gen', 'Genel'], ['yon', 'Yönetim'], ['sub', 'Büyüme'], ['ara', 'Arazi'], ['arg', 'Ar-Ge']], map = { 'Şirket gelişimi': 'gen', 'Arazi ve genişleme': 'ara', 'Araştırma ve geliştirme': 'arg', 'Araştırma laboratuvarı': 'arg', 'Lojistik araçları': 'arg', 'Diğer': 'gen' }, kids = [].slice.call(root.children), cr = 'gen', sg = el('div', 'h-seg', root); H.co.vw = {}; H.co.vb = {};
            N.forEach(function (n) { H.co.vw[n[0]] = n[0] === 'yon' ? root.appendChild(buildMgmt()) : n[0] === 'sub' ? root.appendChild(buildBr()) : el('div', '', root); var b = H.co.vb[n[0]] = el('button', '', sg, n[1]); b.addEventListener('click', function () { coView(n[0]); AUD.play('open'); sheet.scrollTop = 0; self.updHub(true); }); });
            kids.forEach(function (e) { if (e.classList.contains('h-top')) return; if (e.classList.contains('h-sec')) { cr = map[e.textContent] || cr; if (e.textContent === 'Diğer') buildPerks(H.co.vw.gen); } H.co.vw[cr].appendChild(e); }); coView(H.cv || 'gen');
        }
        function updNewCo() {
            var d = sim.D; updRiv(); H.co.bd.forEach(function (b, i) { setC(b, 'on', d.bud === i); });
            H.co.ch.forEach(function (x) {
                var q = x.q, o = d.chiefs[q.id], st = sim.chiefState(q.id), cc = sim.chiefCost(q.id), l = o ? o.l : 0, k = function (n) { return (q.k < 0 ? '−%' : '+%') + Math.abs(q.k) * n; };
                setT(x.tg, o ? (o.on ? 'Yetkili' : 'Yetki kapalı') : st === 'lock' ? 'Kilitli' : 'İşe alınabilir'); var tc = o ? (o.on ? 't-ok' : 't-lk') : st === 'lock' ? 't-lk' : 't-wn'; if (x.tg._c !== tc) { x.tg._c = tc; x.tg.className = 'h-tag ' + tc; }
                setT(x.ln, 'Yetkisi: ' + q.perm); setT(x.ln2, o ? 'Eğitim ' + l + '/' + CHIEF_MAX + ' · ' + q.fx + ' ' + k(l) + ' · maaş $' + fmt(q.wage * (1 + 0.5 * (l - 1)) * 3600) + '/sa' : q.fx + ' ' + k(1) + ' · maaş $' + fmt(q.wage * 3600) + '/sa');
                x.bt.style.display = o ? '' : 'none'; setT(x.bt, o && o.on ? 'Yetkiyi al' : 'Yetki ver'); setT(x.b2, st === 'max' ? 'Eğitim tamam' : st === 'lock' ? 'Şirket Sv ' + q.lv + ' gerekli' : (o ? 'Eğit · $' : 'İşe al · $') + fmt(cc)); setC(x.b2, 'dis', !!st || d.money < cc); setC(x.c, 'c-lk', st === 'lock');
            });
            setT(H.co.brT, 'Satış fiyatı ×' + f2(sim.branchMul)); H.co.br.forEach(function (x) { var b = x.b, l = d.br[b.id] | 0, st = sim.brState(b), cc = sim.brCost(b); setT(x.ln, st === 'lock' ? 'Şirket Sv ' + b.lv + ' gerekli' : 'Sv ' + l + '/' + BR_MAX + ' · +%' + b.p * l + (l < BR_MAX ? ' → +%' + b.p * (l + 1) : '')); setW(x.bi, l / BR_MAX * 100); setT(x.bt, st === 'max' ? 'Tamam' : st === 'lock' ? 'Kilitli' : (l ? 'Büyüt $' : 'Aç $') + fmt(cc)); setC(x.bt, 'dis', !!st || d.money < cc); setC(x.c, 'c-lk', st === 'lock'); setC(x.c, 'c-gd', l > 0); });
            setT(H.co.pkT, 'Prestij yetenekleri · ' + d.badge + ' Usta Nişanı'); H.co.pk.forEach(function (x) { var l = sim.perk(x.q.id), c = sim.perkCost(x.q.id), mx = l >= PERK_MAX; setT(x.ln, 'Sv ' + l + '/' + PERK_MAX + ' · ' + x.q.d); setT(x.bt, mx ? 'Tamam' : c + ' nişan'); setC(x.bt, 'dis', mx || d.badge < c); });
        }
        function buildCo() {
            var root = hubFrame('Şirket'), hd = hubCard(root, 'ok'); el('div', 'h-th', hd, ic('depot', 34)).style.color = '#f5c24a'; var md = el('div', 'h-mid', hd); var coT = el('div', 'h-nm', md); H.co = { ti: coT, nx: null, lv: el('div', 'h-ln', md) }; var pb = el('div', 'h-bar', md); H.co.pi = el('i', '', pb); H.co.nx = el('div', 'h-ln', md); H.co.nx.style.whiteSpace = 'normal';
            var sm = el('div', 'h-sum', root); H.co.inc = el('div', '', sm, 'Gelir / sa<b class="pos"></b>'); H.co.exp = el('div', '', sm, 'Gider / sa<b></b>'); H.co.net = el('div', '', sm, 'Net kâr / sa<b></b>');
            el('div', 'h-sec', root, 'Şirket gelişimi'); var L = el('div', 'h-list', root);
            var c1 = hubCard(L, ''); el('div', 'h-th', c1, ic('target', 30)).style.color = '#f5c24a'; var m1 = el('div', 'h-mid', c1); el('div', 'h-nm', m1, 'Prestij'); H.co.pl = el('div', 'h-ln', m1); var b1 = el('button', 'h-btn sm', c1, 'Aç'); b1.addEventListener('click', function () { openMenu(); }); H.co.pb = b1;
            H.co.land = el('div', 'h-sec', root, 'Arazi ve genişleme'); var L2 = el('div', 'h-list', root);
            var c2 = hubCard(L2, ''); el('div', 'h-th', c2, ic('log', 30)).style.color = '#8fe3a1'; var m2 = el('div', 'h-mid', c2); el('div', 'h-nm', m2, 'İkinci orman bölgesi'); H.co.rl = el('div', 'h-ln', m2); var b2 = el('button', 'h-btn sm', c2); H.co.rb = b2;
            b2.addEventListener('click', function () { var d = sim.D; if (d.region2) return; if (d.axeLevel < 2) { toast('Önce Balta Sv 2 gerekli'); AUD.play('err'); return; } if (d.money < REGION_COST) { toast('Yetersiz bakiye · $' + fmt(REGION_COST - d.money) + ' daha gerekli'); AUD.play('err'); return; } if (sim.buyRegion()) { AUD.play('buy'); self.spendFx(); self.refreshHud(); } });
            var c3 = hubCard(L2, ''); el('div', 'h-th', c3, ic('gear', 30)).style.color = '#f5c24a'; var m3 = el('div', 'h-mid', c3); el('div', 'h-nm', m3, 'Sanayi arsaları'); H.co.al = el('div', 'h-ln', m3); var b3 = el('button', 'h-btn sm', c3, 'Tesisler'); b3.addEventListener('click', function () { openHub('fac'); });
            H.co.pc = PARCELS.map(function (q) {
                var c = hubCard(L2, ''), th = el('div', 'h-th', c, parcThumb(q.use)), md3 = el('div', 'h-mid', c), tr = el('div', 'h-tr', md3); el('div', 'h-nm', tr, q.n); var tg = el('span', 'h-tag', tr), ln = el('div', 'h-ln', md3), fx = el('div', 'h-ln', md3); fx.style.color = 'var(--ok)'; fx.style.whiteSpace = 'normal'; var br = el('div', 'h-bar', md3), bi = el('i', '', br), bb2 = el('button', 'h-btn sm', md3); bb2.style.cssText = 'margin-top:6px;width:100%';
                th.addEventListener('click', function () { closeModal(); self.zoomT = self.zMin + (self.zMax - self.zMin) * 0.4; self.pan.set(q.x, 0, q.z); });
                bb2.addEventListener('click', function () {
                    var d = sim.D, st = pst(d, q.id); if (st === 1 || st === 3 || st === 4) return;
                    if (st === 0) { var rq = sim.parcelReq(q.id); if (rq) { toast('Kilitli: ' + rq); AUD.play('err'); return; } if (d.money < q.cost) { toast('Yetersiz bakiye · $' + fmt(q.cost - d.money) + ' daha gerekli'); AUD.play('err'); return; } if (sim.parcelBuy(q.id)) { self.spendFx(); self.refreshHud(); self.syncParcels(false); } }
                    else { if (d.money < q.bcost) { toast('Yetersiz bakiye · $' + fmt(q.bcost - d.money) + ' daha gerekli'); AUD.play('err'); return; } if (sim.parcelBuild(q.id)) { self.spendFx(); self.refreshHud(); self.syncParcels(false); } }
                });
                return { q: q, c: c, tg: tg, ln: ln, fx: fx, b: bb2, br: br, bi: bi };
            });
            el('div', 'h-sec', root, 'Araştırma ve geliştirme'); var L3 = el('div', 'h-list', root); H.co.tl = TOOLS.map(function (t) {
                var c = hubCard(L3, ''); el('div', 'h-th', c, ic('wrench', 30)).style.color = '#f5c24a'; var md2 = el('div', 'h-mid', c); el('div', 'h-nm', md2, t.n); var ln = el('div', 'h-ln', md2, t.d); ln.style.whiteSpace = 'normal'; var b = el('button', 'h-btn sm', c);
                b.addEventListener('click', function () { var st = sim.toolState(t); if (st) return; if (sim.D.money < t.cost) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(t.cost - sim.D.money) + ' daha gerekli'); return; } if (sim.buyTool(t.id)) { AUD.play('buy'); self.spendFx(); self.refreshHud(); } }); return { t: t, b: b, c: c };
            });
            el('div', 'h-sec', root, 'Araştırma laboratuvarı'); var LR = el('div', 'h-list', root); H.co.rs = RES.map(function (r) {
                var c = hubCard(LR, ''); el('div', 'h-th', c, ic('target', 30)).style.color = '#8fe3a1'; var md2 = el('div', 'h-mid', c); el('div', 'h-nm', md2, r.n); var ln = el('div', 'h-ln', md2); ln.style.whiteSpace = 'normal'; var br = el('div', 'h-bar', md2), bi = el('i', '', br), b = el('button', 'h-btn sm', c);
                b.addEventListener('click', function () { var st = sim.resState(r); if (st) return; var cc = resCost(sim.D.res[r.id]); if (sim.D.money < cc) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(cc - sim.D.money) + ' daha gerekli'); return; } if (sim.resStart(r.id)) { AUD.play('buy'); self.spendFx(); self.refreshHud(); } }); return { r: r, b: b, c: c, ln: ln, br: br, bi: bi };
            });
            el('div', 'h-sec', root, 'Lojistik araçları'); var LV = el('div', 'h-list', root); H.co.vh = VEH.map(function (v) {
                var c = hubCard(LV, ''); el('div', 'h-th', c, ic('forklift', 30)).style.color = '#f5c24a'; var md2 = el('div', 'h-mid', c); el('div', 'h-nm', md2, v.n); var ln = el('div', 'h-ln', md2); ln.style.whiteSpace = 'normal'; var b = el('button', 'h-btn sm', c);
                b.addEventListener('click', function () { var st = sim.vehState(v); if (st) return; if (sim.D.money < v.cost) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(v.cost - sim.D.money) + ' daha gerekli'); return; } if (sim.buyVeh(v.id)) { AUD.play('buy'); self.spendFx(); self.refreshHud(); } }); return { v: v, b: b, c: c, ln: ln };
            });
            el('div', 'h-sec', root, 'Diğer'); var L4 = el('div', 'h-list', root);
            [['Finans özeti', 'coin', function () { self.openFin(); }], ['Menü, ödüller ve ayarlar', 'gear', function () { openMenu(); }]].forEach(function (a) { var c = hubCard(L4, '', 'button'); el('div', 'h-th', c, ic(a[1], 28)).style.color = '#f5c24a'; el('div', 'h-mid', c, '<div class="h-nm">' + a[0] + '</div>'); c.addEventListener('click', a[2]); });
            wrapCo(root);
        }
        function updCo() {
            var d = sim.D, exp = (sim.wage + (sim.sawActive ? sim.power : 0)) * 3600, inc = incEma * 3600, net = inc - exp;
            var ls = sim.lvScore, nu = sim.nextUnlock(); updNewCo(); setT(H.co.ti, titleOf(d.lvSeen)); setT(H.co.lv, 'Şirket seviyesi ' + d.lvSeen + ' · Prestij ' + d.prestige + ' · ' + d.badge + ' nişan'); setW(H.co.pi, (sim.companyLevel > d.lvSeen ? 1 : ls - Math.floor(ls)) * 100); setT(H.co.nx, nu ? 'Sv ' + nu.l + ' açar: ' + nu.u.join(', ') : 'Tüm kilitler açıldı');
            setH(H.co.inc.querySelector('b'), '$' + fmt(inc)); setH(H.co.exp.querySelector('b'), '$' + fmt(exp)); var nb = H.co.net.querySelector('b'); setH(nb, (net < 0 ? '−$' : '$') + fmt(Math.abs(net))); nb.className = net < 0 ? 'neg' : 'pos';
            H.co.pl.style.whiteSpace = 'normal'; setT(H.co.pl, sim.prestigeReady() ? 'Hazır! +%25 gelir ve +' + sim.prestigeBadges() + ' nişan' : '$' + fmt(d.totalEarned) + ' / $' + fmt(sim.prestigeNeed()) + ' · +%25 gelir, +' + sim.prestigeBadges() + ' nişan'); setC(H.co.pb, 'dis', !sim.prestigeReady());
            setT(H.co.rl, d.region2 ? 'Açık · ormanda +6 işçi görev alanı' : 'Daha fazla ağaç ve orman işçisi alanı'); setT(H.co.rb, d.region2 ? 'Açık' : '$' + fmt(REGION_COST)); setC(H.co.rb, 'dis', !!d.region2 || d.axeLevel < 2);
            var own = 0, bld = 0; FAC_IDS.forEach(function (id) { if (d.fac[id].land) own++; if (d.fac[id].st === 2) bld++; }); setT(H.co.al, own + ' arsa · ' + bld + ' tesis çalışıyor');
            H.co.pc.forEach(function (x) {
                var q = x.q, st = pst(d, q.id), v = d.parcels[q.id], rq = st === 0 ? sim.parcelReq(q.id) : '', ln, tag, tc, bt, dis, pr = -1;
                if (st === 4) { ln = 'Tamamlandı · etki aktif'; tag = 'Aktif'; tc = 't-ok'; bt = 'Parsel hazır'; dis = true; }
                else if (st === 3) { ln = 'İnşaat sürüyor · ' + Math.ceil(v.t) + ' sn kaldı'; tag = 'İnşaat'; tc = 't-bl'; bt = 'İnşaat sürüyor'; dis = true; pr = 1 - v.t / Math.max(1, v.tot); }
                else if (st === 2) { ln = 'Arazi temiz · inşaat ' + q.bt + ' sn'; tag = 'İnşaata hazır'; tc = 't-wn'; bt = 'İnşa et · $' + fmt(q.bcost); dis = d.money < q.bcost; }
                else if (st === 1) { ln = 'Arazi temizleniyor · ' + Math.ceil(v.t) + ' sn kaldı'; tag = 'Temizleniyor'; tc = 't-bl'; bt = 'Temizleniyor'; dis = true; pr = 1 - v.t / Math.max(1, v.tot); }
                else { ln = rq ? 'Kilitli · ' + rq : q.w + '×' + q.d + ' parsel · temizleme ' + q.clr + ' sn'; tag = rq ? 'Kilitli' : 'Satılık'; tc = rq ? 't-lk' : 't-wn'; bt = rq ? 'Kilitli' : 'Satın al · $' + fmt(q.cost); dis = !!rq || d.money < q.cost; }
                setT(x.ln, ln); setT(x.fx, (st === 4 ? '' : 'Bitince: ') + q.fxT); setT(x.tg, tag); if (x.tg._c !== tc) { x.tg._c = tc; x.tg.className = 'h-tag ' + tc; }
                setT(x.b, bt); setC(x.b, 'dis', dis); setC(x.c, 'c-lk', !!rq); setC(x.c, 'c-gd', st === 4); x.br.style.display = pr >= 0 ? '' : 'none'; if (pr >= 0) setW(x.bi, pr * 100);
            });
            H.co.rs.forEach(function (x) { var st = sim.resState(x.r), l = d.res[x.r.id], q = d.resQ, busy = st === 'busy'; setT(x.ln, (st.indexOf('lock') === 0 ? st.slice(5) + ' · ' : '') + 'Sv ' + l + '/' + RES_MAX + ' · ' + x.r.d + (busy ? ' · ' + Math.ceil(q.t) + ' sn' : '')); setT(x.b, st === 'max' ? 'Tamam' : busy ? 'Sürüyor' : st === 'wait' ? 'Meşgul' : st ? 'Kilitli' : '$' + fmt(resCost(l)) + ' · ' + fmtTime(resTime(l))); setC(x.b, 'dis', !!st || d.money < resCost(l)); setC(x.c, 'c-lk', st.indexOf('lock') === 0); x.br.style.display = busy ? '' : 'none'; if (busy) setW(x.bi, (1 - q.t / Math.max(1, q.tot)) * 100); });
            H.co.vh.forEach(function (x) { var st = sim.vehState(x.v), n = d.veh[x.v.id]; setT(x.ln, st.indexOf('lock') === 0 ? st.slice(5) : n + '/' + x.v.max + ' · ' + x.v.d + ' · −$' + f2(x.v.upkeep) + '/sn'); setT(x.b, st === 'max' ? 'Dolu' : st ? 'Kilitli' : '$' + fmt(x.v.cost)); setC(x.b, 'dis', !!st || d.money < x.v.cost); setC(x.c, 'c-lk', st.indexOf('lock') === 0); });
            H.co.tl.forEach(function (x) { var st = sim.toolState(x.t), ow = st === 'owned'; setT(x.b, ow ? 'Sahip' : st ? 'Kilitli' : '$' + fmt(x.t.cost)); setC(x.b, 'dis', !!st || d.money < x.t.cost); setC(x.c, 'c-lk', st.indexOf('lock') === 0); });
        }
        this.updHub = function (force) {
            var d = sim.D, now = performance.now();
            if (incPrev < 0) { incPrev = d.totalEarned; incAt = now; } else if (now - incAt > 500) { var r = (d.totalEarned - incPrev) / ((now - incAt) / 1000); incEma += (r - incEma) * 0.25; incPrev = d.totalEarned; incAt = now; }
            var rdy = d.readyQ.length > 0 || sim.taskReady(); if (navB.ord) setC(navB.ord.querySelector('.dot'), 'on', rdy); if (navB.stf) setC(navB.stf.querySelector('.dot'), 'on', d.let > 0); if (navB.co) setC(navB.co.querySelector('.dot'), 'on', sim.prestigeReady() || RIVALS.some(function (r) { return sim.rvState(r) === 'buy' && d.money >= r.cost; }) || PERKS.some(function (q) { return sim.perk(q.id) < PERK_MAX && d.badge >= sim.perkCost(q.id); }) || CHIEFS.some(function (c) { return !d.chiefs[c.id] && !sim.chiefState(c.id) && d.money >= c.cost; }));
            if (hubTab && (!hubRoot || !sheet.contains(hubRoot))) { hubTab = ''; modal.classList.remove('hubm'); document.body.classList.remove('hub-on'); }
            if (!modal.classList.contains('vis') && hubTab) { hubTab = ''; modal.classList.remove('hubm'); document.body.classList.remove('hub-on'); }
            TABS.forEach(function (t) { setC(navB[t[0]], 'on', hubTab === t[0]); });
            if (!hubTab) return; if (!force && now - hubT < 180) return; hubT = now;
            if (hubTab === 'fac') updFacHub(); else if (hubTab === 'ord') updOrd(force); else if (hubTab === 'sto') updSto(); else if (hubTab === 'stf') updStf(); else updCo();
        };
        this.openUp = function (k) { if (k.indexOf('parcel:') === 0) { H.cv = 'ara'; openHub('co'); return; } if (k.indexOf('fac:') === 0) { openFacPanel(k.slice(4)); return; } var u = self.ups.filter(function (q) { return q.k === k; })[0]; if (u) openModal(u); };
        // ---------- Menü: günlük ödül, başarımlar, orman bölgesi, prestij, ayarlar ----------
        var GFX_O = [['auto', 'Otomatik'], ['ultra', 'Ultra'], ['high', 'Yüksek'], ['med', 'Orta'], ['low', 'Düşük']], CAM_O = [[0.7, 'Düşük'], [1, 'Normal'], [1.4, 'Yüksek']], FXD_O = [[1, 'Yüksek'], [0.5, 'Orta'], [0.2, 'Düşük']];
        function optL(o, v) { var r = 'Normal'; o.forEach(function (x) { if (x[0] === v) r = x[1]; }); return r; }
        var finOn = false, F = {}, menuOn = false, M = {}, confK = '', confT2 = 0;
        function mrow(parent, title) { var w = el('div', 'act', parent), tx = el('div', 'at', w), tt = el('b', '', tx, title), dd = el('small', '', tx), bt = el('button', '', w); return { w: w, tt: tt, dd: dd, bt: bt, tx: tx }; }
        function conf(k) { if (confK === k) { confK = ''; return true; } confK = k; clearTimeout(confT2); confT2 = setTimeout(function () { confK = ''; self.refreshHud(); }, 4000); self.refreshHud(); return false; }
        function openMenu() {
            cur = null; menuOn = true; facId = ''; sheet.innerHTML = ''; M = { ach: [] };
            var x = el('button', 'x', sheet, ic('close', 22)); x.setAttribute('aria-label', 'Kapat'); x.addEventListener('click', closeModal);
            var hero = el('div', 'hero', sheet); var big = el('div', 'big', hero, ic('gear', 60)); var ht = el('div', '', hero); el('h3', '', ht, 'Ayarlar'); M.sub = el('div', 'sub', ht);
            el('div', 'sec', sheet, 'Ayarlar');
            M.mus = mrow(sheet, 'Müzik ve ortam sesi'); M.sfx = mrow(sheet, 'Ses efektleri'); M.vib = mrow(sheet, 'Titreşim'); M.gfx = mrow(sheet, 'Grafik kalitesi'); M.cam = mrow(sheet, 'Kamera hassasiyeti'); M.fxd = mrow(sheet, 'Görsel efekt yoğunluğu');
            M.sfx.bt.addEventListener('click', function () { AUD.set.sfx = !AUD.set.sfx; AUD.save(); AUD.init(); AUD.play('open'); self.refreshHud(); });
            M.mus.bt.addEventListener('click', function () { AUD.set.music = !AUD.set.music; AUD.save(); AUD.init(); self.refreshHud(); });
            M.vib.bt.addEventListener('click', function () { AUD.set.vib = !AUD.set.vib; AUD.save(); vib(); self.refreshHud(); });
            function cyc(r, key, opts) {
                r.w.classList.add('sgw'); var sg = el('div', 'h-seg', r.w); r.sg = opts.map(function (o) {
                    var b = el('button', '', sg, o[1]); b.addEventListener('click', function () { if (AUD.set[key] === o[0]) return; AUD.set[key] = o[0]; AUD.save(); if (key === 'gfx') self.applyGfx(); AUD.play('open'); self.refreshHud(); }); return { b: b, v: o[0] };
                }); r.key = key;
            }
            cyc(M.gfx, 'gfx', GFX_O); cyc(M.cam, 'cam', CAM_O); cyc(M.fxd, 'fxd', FXD_O);
            el('div', 'sec', sheet, 'Günlük ödül'); M.daily = mrow(sheet, 'Günlük ödül');
            M.daily.bt.addEventListener('click', function () { var r = sim.claimDaily(); if (r) { AUD.play('claim'); toast('Günlük ödül +$' + fmt(r), true); self.moneyBump(r); self.refreshHud(); } });
            el('div', 'sec', sheet, 'Orman bölgesi'); M.reg = mrow(sheet, 'İkinci orman bölgesi');
            M.reg.bt.addEventListener('click', function () { var c = REGION_COST; if (sim.D.region2) return; if (sim.D.axeLevel < 2) { toast('Önce Balta Sv 2 gerekli'); AUD.play('err'); return; } if (sim.D.money < c) { toast('Yetersiz bakiye · $' + fmt(c - sim.D.money) + ' daha gerekli'); AUD.play('err'); return; } if (sim.buyRegion()) { self.unlockRegion('forest2'); AUD.play('buy'); toast('Yeni orman bölgesi açıldı', true); self.refreshHud(); } });
            el('div', 'sec', sheet, 'Başarımlar');
            ACH.forEach(function (a) { var r = mrow(sheet, a.t); r.bt.addEventListener('click', function () { if (sim.claimAch(a.id)) { AUD.play('claim'); self.moneyBump(); self.refreshHud(); } }); r.bar = el('div', 'bar', r.tx); r.barI = el('i', '', r.bar); r.a = a; M.ach.push(r); });
            el('div', 'sec', sheet, 'Prestij'); M.pre = mrow(sheet, 'Yeniden başla');
            M.pre.bt.addEventListener('click', function () {
                if (!sim.prestigeReady()) { toast('Henüz yeterli birikim yok'); AUD.play('err'); return; }
                if (!conf('pre')) return; FROZEN = false; var n = sim.prestigeData(); save(n); FROZEN = true; reloadPage();
            });
            el('div', 'sec', sheet, 'Veri'); M.rst = mrow(sheet, 'Kaydı sıfırla');
            M.rst.bt.addEventListener('click', function () { if (!conf('rst')) return; FROZEN = true; try { window.localStorage.removeItem(SAVE_KEY); window.localStorage.removeItem(SAVE_KEY + '_bak'); } catch (e) { /* kayıt kapalı */ } reloadPage(); });
            if (sim.D.tut === 4) sim.D.tut = 5;
            [M.mus, M.sfx, M.vib].forEach(function (r) { r.bt.classList.add('sw'); r.bt.setAttribute('role', 'switch'); r.bt.setAttribute('aria-label', r.tt.textContent); }); skin();
            clearTimeout(hideT); modal.classList.add('vis'); sheet.scrollTop = 0; void modal.offsetWidth; modal.classList.add('on'); AUD.play('open'); self.refreshHud();
        }
        this.openFin = function () {
            cur = null; menuOn = false; finOn = true; facId = ''; sheet.innerHTML = ''; F = {};
            var x = el('button', 'x', sheet, ic('close', 22)); x.setAttribute('aria-label', 'Kapat'); x.addEventListener('click', closeModal);
            var hero = el('div', 'hero', sheet); el('div', 'big', hero, ic('coin', 60)); var ht = el('div', '', hero); el('h3', '', ht, 'Finans'); F.sub = el('div', 'sub', ht);
            function frow(k, title, desc) { var r = mrow(sheet, title); r.dd.textContent = desc; r.w.className = 'kv'; F[k] = r; }
            el('div', 'sec', sheet, 'Gelir');
            frow('inc', 'Satış geliri', 'Tahta satış hızı × güncel fiyat'); frow('price', 'Tahta fiyatı', 'Kalite, piyasa, paketleme ve prestij dahil'); frow('mk', 'Piyasa', 'Fiyat çarpanı ve yönü');
            el('div', 'sec', sheet, 'Giderler (saniyelik)');
            frow('wage', 'İşçi maaşları', 'Görev atanmış işçiler'); frow('idle', 'Görevsiz işçiler', 'Atanmayan işçi daha az ücret alır'); frow('tool', 'Ekipman bakımı', 'Testere ve biçerdöver'); frow('fleet', 'Filo bakımı', 'Ek araçlar'); frow('pow', 'Testere elektriği', 'Yalnızca çalışırken');
            frow('stor', 'Depolama ve lojistik', 'Depo kapasitesi gideri'); frow('veh', 'Araç ve alet yakıtı', 'Araçlar, aletler ve filo'); frow('fen', 'Tesis elektriği', 'Çalışan makineler'); frow('fmt', 'Makine bakımı', 'Tesis bakım giderleri');
            el('div', 'sec', sheet, 'Ürünler (dokun: ayrıntı)'); F.pc = {}; [['wet', 'Yaş tahta', 'log'], ['dry', 'Kurutulmuş tahta', 'plank'], ['planed', 'İşlenmiş tahta', 'plank'], ['ply', 'Kontrplak', 'shelf'], ['mdf', 'MDF levha', 'shelf'], ['furn', 'Mobilya', 'depot'], ['door', 'Kapı ve panel', 'box']].forEach(function (a) {
                var c = el('div', 'pcd', sheet), hd = el('div', 'pch', c), th = el('div', 'pci', hd, ic(a[2], 24)), mid = el('div', 'pcm', hd), nm = el('b', '', mid, a[1]), l1 = el('div', 'pcl', mid), l2 = el('div', 'pcl', mid), dt = el('div', 'pcx', c);
                c.addEventListener('click', function () { c.classList.toggle('open'); AUD.play('open'); }); F.pc[a[0]] = { c: c, l1: l1, l2: l2, dt: dt, nm: nm };
            });
            el('div', 'sec', sheet, 'Tesisler (saatlik net)'); frow('fk', 'Kurutma tesisi', 'Katma değer − işletme'); frow('fp', 'Planya tesisi', 'Katma değer − işletme'); frow('fy', 'Kontrplak tesisi', 'Katma değer − işletme'); frow('fm', 'MDF ve yonga tesisi', 'Katma değer − işletme'); frow('fd', 'Kapı ve panel fabrikası', 'Katma değer − işletme'); frow('ff', 'Mobilya fabrikası', 'Katma değer − işletme'); frow('fa', 'Paketleme tesisi', 'Katma değer − işletme'); frow('fl', 'Lojistik merkezi', 'Katma değer − işletme'); frow('fe', 'İhracat terminali', 'Katma değer − işletme'); frow('fu', 'Tesis işletme gideri', 'Bakım ve enerji');
            el('div', 'sec', sheet, 'Özet'); frow('tot', 'Toplam gider', 'Şu an ödenen'); frow('net', 'Net (potansiyel)', 'Satış geliri eksi toplam gider');
            skin();
            clearTimeout(hideT); modal.classList.add('vis'); sheet.scrollTop = 0; void modal.offsetWidth; modal.classList.add('on'); AUD.play('open'); self.refreshHud();
        };
        this.updFin = function () {
            if (!finOn) return; var d = sim.D, m = function (v) { return '$' + v.toFixed(2) + '/sn'; }, w = 0;
            ROLES.forEach(function (r) { w += d.roles[r.id] * r.wage; });
            var inc = sim.effSellRate * sim.price(d.playTime), pw = sim.sawActive ? sim.power : 0, tot = sim.wage + pw, mk = sim.market(d.playTime);
            setT(F.sub, 'Piyasa x' + mk.toFixed(2) + ' · ' + d.workers + ' işçi');
            setT(F.inc.bt, '+' + m(inc)); setT(F.price.bt, '$' + sim.price(d.playTime).toFixed(2)); setT(F.mk.bt, 'x' + mk.toFixed(2));
            setT(F.wage.bt, '−' + m(w)); setT(F.idle.bt, '−' + m(sim.idleWorkers * IDLE_WAGE)); setT(F.tool.bt, '−' + m(sim.toolUpkeep)); setT(F.fleet.bt, '−' + m(sim.fleetUpkeep)); setT(F.pow.bt, '−' + m(pw));
            [['fk', 'kiln'], ['fp', 'planer'], ['fy', 'ply'], ['fm', 'mdf'], ['fd', 'door'], ['ff', 'furn'], ['fa', 'pack'], ['fl', 'logi'], ['fe', 'exp']].forEach(function (q) {
                var b = F[q[0]].bt, on = d.fac[q[1]].st === 2, nt = on ? sim.facStat(q[1]).net : 0; setT(b, on ? (nt >= 0 ? '+$' : '−$') + fmt(Math.abs(nt)) + '/sa' : 'Kurulmadı'); b.style.color = !on ? '#8a7b5c' : nt >= 0 ? 'var(--ok)' : 'var(--wn)';
            });
            setT(F.fu.bt, '−' + m(sim.facUpkeep)); setT(F.stor.bt, '−' + m(sim.storageCap * ECON.storageUpkeep)); setT(F.veh.bt, '−' + m(sim.toolUpkeep + sim.vehUpkeep + sim.fleetUpkeep)); setT(F.fen.bt, '−' + m(sim.facEnergy)); setT(F.fmt.bt, '−' + m(sim.facMaint));
            ['wet', 'dry', 'planed', 'ply', 'mdf', 'furn', 'door'].forEach(function (k) {
                var pe = sim.prodEcon(k), r2 = F.pc[k], fk2 = { dry: 'kiln', planed: 'planer', ply: 'ply', mdf: 'mdf', furn: 'furn', door: 'door' }[k];
                if (fk2 && !sim.facOn(fk2)) { setT(r2.l1, 'Tesis kurulunca açılır'); setT(r2.l2, ''); setT(r2.dt, ''); setC(r2.c, 'dim', true); return; } setC(r2.c, 'dim', false);
                setT(r2.l1, 'Satış: $' + pe.price.toFixed(2)); setT(r2.l2, 'Net kâr: ' + (pe.net >= 0 ? '+' : '−') + '$' + Math.abs(pe.net).toFixed(2)); r2.l2.style.color = pe.net >= 0 ? 'var(--ok)' : 'var(--wn)';
                var nq = pe.q.toFixed(2), tx = 'Üretim maliyeti: $' + pe.cost.toFixed(2) + '\nÜrün kalitesi: ' + Math.round((pe.q - 1) * 100 + 100) + '%\nKalite çarpanı: ×' + nq + '\nSipariş primi: +$' + pe.order.toFixed(2) + '\nNormal satış fiyatı: $' + pe.price.toFixed(2); if (r2.dt.textContent !== tx) r2.dt.textContent = tx;
            });
            setT(F.tot.bt, '−' + m(tot)); setT(F.net.bt, (inc - tot >= 0 ? '+' : '−') + m(Math.abs(inc - tot)));
        };
        // ---------- Sanayi tesisi yönetim paneli: arsa / inşaat / çalışan tesis ----------
        var facId = '', FA = {};
        function facWhy(id) {
            var f = sim.D.fac[id], n = sim.facOpN(id), mi = sim.machInfo(id); if (f.st === 2 && (mi.st === 'mat' || mi.st === 'full' || mi.st === 'maint' || mi.st === 'off' || mi.st === 'op') && f.run && f.why !== 'repair' && f.why !== 'broken') return [mi.label + (mi.st === 'op' ? (FAC[id].svc ? ' (%50 hız)' : ' · üretim durdu') : ''), mi.st === 'mat' ? 'idle' : 'warn'];
            if (f.why === 'noop') return ['Operatör eksik · üretim durdu', 'warn']; if (f.why === 'repair') return ['Bakım sürüyor · üretim duruyor', 'warn']; if (f.why === 'broken') return ['Arızalı · üretim durdu', 'warn']; if (!f.run) return ['Durduruldu', 'stop']; if (f.why === 'full') return ['Çıkış stoku dolu · üretim engelli', 'warn']; if (f.why === 'raw') return ['Hammadde bekliyor', 'idle'];
            if (n < 1) return ['Çalışıyor · operatör yok (%50 hız)', 'warn']; return [f.act ? 'Çalışıyor' : 'Hazır', 'ok'];
        }
        function openFacPanel(id) {
            var f = sim.D.fac[id], F = FAC[id]; facId = id; cur = null; menuOn = false; finOn = false; sheet.innerHTML = ''; FA = { id: id, key: f.st, r: {} };
            var x = el('button', 'x', sheet, ic('close', 22)); x.setAttribute('aria-label', 'Kapat'); x.addEventListener('click', closeModal);
            var hero = el('div', 'hero', sheet); el('div', 'big', hero, thumb(id, f.st === 1 ? 'build' : 'on')); var ht = el('div', '', hero); el('h3', '', ht, F.n); FA.sub = el('div', 'sub', ht); FA.tag = el('span', 'tag', ht);
            el('div', 'desc', sheet, F.d);
            function frow(k, title, desc) { var r = mrow(sheet, title); r.dd.textContent = desc || ''; r.w.className = 'kv'; FA.r[k] = r; return r; }
            if (f.st === 0) {
                el('div', 'sec', sheet, 'Üretim zinciri'); frow('chain', F.raw + ' → ' + F.out, 'Gerçek stok akışı'); frow('mult', 'Satış değeri', ({ kiln: 'Yaş tahtaya göre', planer: 'Kurutulmuş tahtaya göre', ply: 'İşlenmiş tahtaya göre (2 tahta = 1 levha)', mdf: 'Atık talaştan elde edilir (3 talaş = 1 levha)', furn: 'Kontrplak levhaya göre (2 levha = 1 mobilya)', door: 'İşlenmiş tahtaya göre (3 tahta = 1 kapı)' })[id]);
                el('div', 'sec', sheet, 'Gereksinim ve maliyet'); frow('req', 'Gereksinim', ''); frow('land', 'Arsa bedeli', 'Önce arsa satın alınır'); frow('cost', 'İnşaat yatırımı', ''); frow('time', 'İnşaat süresi', 'Alan hazırlığı, temel, bina, makine kurulumu');
                FA.buy = el('button', 'buy', el('div', 'bft', sheet)); FA.buy.addEventListener('click', function () {
                    var now = performance.now(); if (now - (FA.lc || 0) < 250) return; FA.lc = now;
                    if (!sim.D.fac[id].land) { var lc = sim.facLandCost(id); if (sim.D.money < lc) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(lc - sim.D.money) + ' daha gerekli'); return; } if (sim.facLand(id)) { AUD.play('buy'); self.spendFx(); self.refreshHud(); toast('Arsa satın alındı', true); } return; }
                    if (sim.D.money < F.cost) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(F.cost - sim.D.money) + ' daha gerekli'); return; }
                    if (sim.facBuy(id)) { AUD.play('buy'); self.spendFx(); self.refreshHud(); toast(F.n + ' inşaatı başladı', true); try { if (navigator.vibrate && AUD.set.vib) navigator.vibrate(14); } catch (e) { /* titreşim yok */ } }
                });
            } else if (f.st === 1) {
                FA.bar = el('div', 'bar', sheet); FA.barI = el('i', '', FA.bar); FA.barT = el('div', '', sheet); FA.barT.style.cssText = 'font-size:12px;opacity:.8;font-weight:700;margin-bottom:6px';
                el('div', 'sec', sheet, 'İnşaat aşamaları'); FA.st = [];
                ['Satın alma', 'Alan hazırlığı', 'Temel ve altyapı', 'Bina inşaatı', 'Makine kurulumu', 'İşe alım', 'Üretime başlama'].forEach(function (t, i) { FA.st.push(frow('s' + i, (i + 1) + '. ' + t, '')); });
                FA.rush = el('button', 'buy', el('div', 'bft', sheet)); FA.rush.addEventListener('click', function () {
                    var c = sim.facRushCost(id); if (sim.D.money < c) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(c - sim.D.money) + ' daha gerekli'); return; }
                    if (sim.facRush(id)) { AUD.play('buy'); self.spendFx(); self.refreshHud(); }
                });
                el('div', 'desc', sheet, 'Beklemek ücretsiz: inşaat arka planda sürer. Hızlandırma isteğe bağlıdır.');
            } else {
                el('div', 'sec', sheet, 'Durum');
                frow('state', 'Çalışma durumu', ''); frow('cond', 'Makine durumu', 'Çalışırken aşınır, operatör aşınmayı yarıya indirir'); frow('lvl', 'Tesis seviyesi', 'Hız ve kaliteyi artırır'); frow('mach', F.unit + ' sayısı', 'Kapasiteyi artırır');
                el('div', 'sec', sheet, 'Stok ve üretim');
                if (F.svc) { frow('raw', 'İşlenen ürün (toplam)', ''); frow('out', 'Anlık kapasite', 'Saniyede işlenebilen ürün'); } else frow('raw', F.raw + ' (hammadde)', ''); if (id === 'kiln') frow('load', 'Fırında kuruyan', ''); if (!F.svc) frow('out', F.out + ' (ürün)', '');
                if (id === 'planer') frow('shav', 'Talaş atığı', 'MDF ve yonga tesisi için hammadde');
                frow('min', 'Dakikalık üretim', ''); frow('hour', 'Saatlik üretim', ''); frow('day', 'Günlük üretim (24 sa)', '');
                el('div', 'sec', sheet, 'Kalite');
                if (id === 'kiln') { frow('t1', 'Kurutma süresi', ''); frow('t2', 'Nem oranı', 'Hedef %8'); } else if (id === 'planer') { frow('t1', 'Fire oranı', 'Talaşa dönüşen pay'); } else if (F.svc) { frow('t1', 'Etki', id === 'logi' ? 'Satış ve sevkiyat hızı ×' + F.mul : 'Fiyat çarpanı ×' + F.mul); } else { if (F.prods) { var pgr = frow('pg', 'Ürün programı', 'Dokun: sıradaki ürüne geç (seviye ile açılır)'); pgr.bt.style.pointerEvents = 'auto'; pgr.bt.style.cssText += ';background:var(--ac2,#d9a530);color:#241a05;padding:6px 12px;border-radius:10px;font-weight:700'; pgr.bt.addEventListener('click', function () { var n = F.prods.length, cur = sim.D.fac[id].pi | 0, k; for (k = 1; k <= n; k++) { var j = (cur + k) % n; if (sim.prodOpen(id, j)) { sim.setProd(id, j); AUD.play('open'); break; } } if (k > n) { toast('Yeni ürünler için tesis seviyesini yükselt'); AUD.play('err'); } }); } frow('t1', 'Dönüşüm oranı', FAC[id].ratio + ' ' + FAC[id].ru + ' = 1 ' + FAC[id].ou); }
                frow('q', 'Ürün kalitesi', 'Satış fiyat çarpanı');
                el('div', 'sec', sheet, 'Finans (saatlik)');
                frow('en', 'Enerji', ''); frow('mt', 'Bakım', ''); frow('pe', 'Personel', ''); frow('inc', 'Katma değer geliri', 'Sattığın ürünün ek değeri'); frow('cost', 'Toplam maliyet', ''); frow('net', 'Net kâr / zarar', ''); frow('back', 'Geri dönüş', 'Yatırım / net kâr'); frow('upr', 'Sonraki seviye getirisi', 'Yükseltme maliyeti ve geri dönüşü');
                el('div', 'sec', sheet, 'Personel');
                var r = roleDef(F.role), rw = el('div', 'srow', sheet), tp = el('div', 'st', rw), nm = el('div', 'nm', tp, '<div class="ib">' + ic(r.ic, 28) + '</div><div><b>' + r.n + '</b><small>' + r.area + '</small></div>');
                FA.cnt = el('div', 'cnt', tp); var mi = el('button', 'pm', tp, ic('minus', 20)), pl = el('button', 'pm', tp, ic('plus', 20)); FA.mi = mi; FA.pl = pl; FA.stat = el('div', 'sstat', rw);
                mi.addEventListener('click', function () { sim.manual(); if (sim.moveWorker(r.id, 'idle')) self.refreshHud(); });
                pl.addEventListener('click', function () { if (sim.moveWorker('idle', r.id)) { sim.manual(); self.refreshHud(); } else toast(sim.D.roles[r.id] >= sim.slots(r.id) ? 'Bu görev alanı dolu' : 'Boşta işçi yok · Personel ekranından işçi al'); });
                el('div', 'sec', sheet, 'Yönetim');
                FA.act = {}; [['tg', 'Üretim', ''], ['fx', 'Bakım ve tamir', 'Ücret eksik duruma göre; 5 sn üretim durur'], ['lvl', 'Seviye yükselt', 'Hız ve kalite'], ['m', 'Yeni ' + F.unit.toLowerCase() + ' ekle', 'Kapasite ve görünüm'], ['cp', F.svc ? F.cpT : 'Depo kapasitesi', F.svc ? F.cpD : 'Çıkış stoku +40']].forEach(function (a) {
                    var ar = mrow(sheet, a[1]); ar.dd.textContent = a[2]; FA.act[a[0]] = ar;
                    ar.bt.addEventListener('click', function () {
                        var now = performance.now(); if (now - (FA.lc || 0) < 220) return; FA.lc = now;
                        if (a[0] === 'tg') { sim.facToggle(id); AUD.play('open'); return; }
                        if (a[0] === 'fx') { var fc = sim.facFixCost(id); if (sim.D.fac[id].cond >= 99.5 || sim.D.fac[id].rt > 0) return; if (sim.D.money < fc) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(fc - sim.D.money) + ' daha gerekli'); return; } if (sim.facFix(id)) { AUD.play('buy'); self.spendFx(); self.refreshHud(); } return; }
                        var c = sim.facCost(id, a[0]); if (!sim.facCan(id, a[0])) return;
                        if (sim.D.money < c) { AUD.play('err'); toast('Yetersiz bakiye · $' + fmt(c - sim.D.money) + ' daha gerekli'); return; }
                        if (sim.facUp(id, a[0])) { AUD.play('buy'); self.spendFx(); self.refreshHud(); toast(a[1] + ' tamam', true); }
                    });
                });
            }
            if (f.st === 2) skin(['Durum', 'Yönetim', 'Personel', 'Stok ve üretim'], ['Kalite', 'Finans (saatlik)'], 'Kalite ve finans ayrıntısı'); else skin();
            clearTimeout(hideT); modal.classList.add('vis'); sheet.scrollTop = 0; void modal.offsetWidth; modal.classList.add('on'); AUD.play('open'); self.refreshHud();
        }
        this.updFac = function () {
            if (!facId) return; var d = sim.D, f = d.fac[facId], F = FAC[facId], R = FA.r, m = function (v) { return '$' + fmt(v); };
            if (f.st !== FA.key) { openFacPanel(facId); return; }
            if (f.st === 0) {
                var rq = sim.facReq(facId); setT(FA.sub, f.land ? 'Arsa senin · inşaat bekliyor' : 'Satılık arsa'); setT(R.land.bt, f.land ? 'Satın alındı' : m(sim.facLandCost(facId))); R.land.bt.style.color = f.land ? 'var(--ok)' : 'var(--ac)'; setT(FA.tag, 'Aşama: Arsa'); setT(R.chain.bt, 'Gerçek stok'); setT(R.mult.bt, '×' + (FAC[facId].mul ? FAC[facId].mul.toFixed(2) : facId === 'kiln' ? '1.30' : '2.00'));
                setT(R.req.bt, rq || 'Hazır'); R.req.bt.style.color = rq ? 'var(--wn)' : 'var(--ok)'; setT(R.cost.bt, m(F.cost)); setT(R.time.bt, F.build + ' sn');
                var lcost = sim.facLandCost(facId), poor = d.money < (f.land ? F.cost : lcost); setT(FA.buy, rq ? 'Kilitli · ' + rq : !f.land ? (poor ? 'Yetersiz bakiye · $' + fmt(lcost - d.money) + ' eksik' : 'Arsayı satın al · $' + fmt(lcost)) : poor ? 'Yetersiz bakiye · $' + fmt(F.cost - d.money) + ' eksik' : 'İnşaata başla · $' + fmt(F.cost)); setC(FA.buy, 'dis', !!rq || poor);
            } else if (f.st === 1) {
                var stg = sim.facStage(facId), p = 1 - f.t / f.tot; setT(FA.sub, 'İnşaat sürüyor · ' + Math.ceil(f.t) + ' sn kaldı'); setT(FA.tag, 'Aşama: ' + FAC_STAGES[Math.min(3, stg)]); setW(FA.barI, p * 100); setT(FA.barT, '%' + Math.round(p * 100) + ' · ' + FAC_STAGES[Math.min(3, stg)]);
                FA.st.forEach(function (r, i) { var done = i === 0 || i - 1 < stg, now = i - 1 === stg; setT(r.bt, done ? 'Tamam' : now ? 'Sürüyor' : '—'); r.bt.style.color = done ? 'var(--ok)' : 'var(--ac)'; r.bt.style.opacity = done || now ? 1 : 0.45; });
                var rc = sim.facRushCost(facId), poor2 = d.money < rc; setT(FA.rush, poor2 ? 'Hızlandır · $' + fmt(rc) + ' (bakiye yetersiz)' : 'İnşaatı hızlandır · $' + fmt(rc)); setC(FA.rush, 'dis', poor2);
            } else {
                var st = sim.facStat(facId), w = facWhy(facId), isK = facId === 'kiln', FF = FAC[facId], cap = sim.facCap(facId), n = sim.facOpN(facId);
                setT(FA.sub, w[0]); setT(FA.tag, 'Seviye ' + f.lvl); FA.tag.style.color = w[1] === 'ok' ? 'var(--ok)' : w[1] === 'warn' ? 'var(--wn)' : 'var(--ac)';
                setT(R.cond.bt, '%' + Math.round(f.cond)); R.cond.bt.style.color = f.cond < 25 ? 'var(--wn)' : ''; setT(R.state.bt, w[0]); R.state.bt.style.color = w[1] === 'ok' ? 'var(--ok)' : w[1] === 'warn' ? 'var(--wn)' : 'var(--ac)'; setT(R.lvl.bt, f.lvl + '/20'); setT(R.mach.bt, f.m + '/' + F.maxM);
                if (FF.svc) { setT(R.raw.bt, fmt(Math.floor(f.out)) + ' adet'); setT(R.out.bt, f1(sim.facThru(facId)) + ' adet/sn'); } else setT(R.raw.bt, Math.floor(d[FF.rk]) + '/' + sim.facRawCap(facId)); if (isK) setT(R.load.bt, Math.floor(f.load) + '/' + f.m * KILN_CH);
                if (!FF.svc) setT(R.out.bt, Math.floor(d[FF.ok]) + '/' + cap); if (facId === 'planer') setT(R.shav.bt, Math.floor(d.shav) + '/' + SHAV_CAP);
                setT(R.min.bt, Math.round(st.hour / 60) + (FF.svc ? ' ürün' : ' tahta')); setT(R.hour.bt, Math.round(st.hour) + (FF.svc ? ' ürün' : ' tahta')); setT(R.day.bt, Math.round(st.hour * 24) + (FF.svc ? ' ürün' : ' tahta'));
                if (isK) { setT(R.t1.bt, (KILN_T / (sim.facSpd('kiln') * sim.facOpF('kiln'))).toFixed(0) + ' sn'); setT(R.t2.bt, '%' + sim.moisture()); } else if (facId === 'planer') setT(R.t1.bt, '%' + (sim.facWaste() * 100).toFixed(1)); else if (FF.svc) setT(R.t1.bt, facId === 'logi' ? '×' + sim.logiMul.toFixed(2) : '+%' + Math.round((FF.mul - 1) * 100)); else { var fpp = sim.fp(facId); setT(R.t1.bt, fpp.ratio + ' → 1'); if (R.pg) setT(R.pg.bt, fpp.n + ' · ×' + fpp.mul); }
                setT(R.q.bt, '×' + sim.facMulOf(facId).toFixed(2));
                var ug = st.inc * 0.25 / (1 + 0.25 * (f.lvl - 1)), uc = sim.facCost(facId, 'lvl'); setT(R.upr.bt, f.lvl >= 20 ? 'Azami' : '$' + fmt(uc) + (ug > 1 ? ' · +$' + fmt(ug) + '/sa · ' + (uc / ug).toFixed(1) + ' sa' : ''));
                setT(R.en.bt, '−' + m(st.energy * 3600) + '/sa'); setT(R.mt.bt, '−' + m(st.maint * 3600) + '/sa'); setT(R.pe.bt, '−' + m(st.wages * 3600) + '/sa');
                setT(R.inc.bt, '+' + m(st.inc) + '/sa'); setT(R.cost.bt, '−' + m(st.cost) + '/sa'); setT(R.net.bt, (st.net >= 0 ? '+' : '−') + m(Math.abs(st.net)) + '/sa'); R.net.bt.style.color = st.net >= 0 ? 'var(--ok)' : 'var(--wn)';
                setT(R.back.bt, st.back > 0 ? fmtTime(st.back * 3600) : '—');
                FA.cnt.innerHTML = '<b>' + n + '</b>/' + sim.slots(FAC[facId].role); setC(FA.mi, 'dis', n <= 0); setC(FA.pl, 'dis', sim.idleWorkers <= 0 || n >= sim.slots(FAC[facId].role));
                setT(FA.stat, 'Maaş $' + f2(roleDef(F.role).wage) + '/sn · Verim %' + Math.round(sim.eff(F.role) * 100) + (n < 1 ? (F.svc ? ' · operatörsüz %50 hız' : ' · operatör yok, üretim durur') : ''));
                var tg = FA.act.tg; setT(tg.bt, f.run ? 'Durdur' : 'Başlat'); setT(tg.tt, 'Üretim'); setT(tg.dd, f.run ? 'Çalışıyor' : 'Durduruldu');
                var fxr = FA.act.fx, fxc = sim.facFixCost(facId), fxd = f.cond >= 99.5 || f.rt > 0;
                setT(fxr.bt, f.rt > 0 ? 'Bakım sürüyor' : f.cond >= 99.5 ? 'Gerekmiyor' : d.money < fxc ? 'Yetersiz · $' + fmt(fxc - d.money) : (f.cond <= 0 ? 'Tamir et' : 'Bakım yap') + ' · $' + fmt(fxc)); setC(fxr.bt, 'dis', fxd || d.money < fxc);
                [['lvl', 'Yükselt'], ['m', 'Ekle'], ['cp', 'Genişlet']].forEach(function (a) {
                    var ar = FA.act[a[0]], can = sim.facCan(facId, a[0]), c = sim.facCost(facId, a[0]), poor3 = d.money < c;
                    setT(ar.bt, !can ? 'Maksimum' : poor3 ? 'Yetersiz · $' + fmt(c - d.money) : a[1] + ' · $' + fmt(c)); setC(ar.bt, 'dis', !can || poor3);
                });
            }
        };
        this.updMenu = function () {
            var d = sim.D, ready = false;
            ACH.forEach(function (a) { if (sim.achState(a) === 'ready') ready = true; }); setC(self.menuBtn, 'dot', ready || sim.dailyReady());
            if (!menuOn) return;
            setT(M.sub, 'Prestij ×' + f2(sim.prestigeMul) + ' · Toplam kazanç $' + fmt(d.totalEarned));
            var dr = sim.dailyReady(); setT(M.daily.dd, dr ? 'Seri ' + sim.dailyStreakNext() + '. gün · ödül $' + fmt(sim.dailyReward()) : 'Bugünkü ödül alındı · seri ' + d.dailyStreak + ' gün'); setT(M.daily.bt, dr ? 'Al' : 'Yarın gel'); setC(M.daily.bt, 'dis', !dr);
            setT(M.reg.dd, d.region2 ? 'Açık: +6 orman işçisi yeri, kesim alanı +20, yeni ağaçlar' : 'Yeni ağaçlar, +6 orman işçisi yeri, kesim alanı +20 · Balta Sv 2 gerekli');
            setT(M.reg.bt, d.region2 ? 'Açık' : '$' + fmt(REGION_COST)); setC(M.reg.bt, 'dis', !!d.region2 || d.axeLevel < 2 || d.money < REGION_COST);
            M.ach.forEach(function (r) { var st = sim.achState(r.a), v = Math.min(r.a.val(d), r.a.target); setT(r.dd, r.a.d + ' · ' + fmt(v) + '/' + fmt(r.a.target)); setW(r.barI, v / r.a.target * 100); setT(r.bt, st === 'done' ? 'Alındı' : st === 'ready' ? 'Al +$' + fmt(r.a.reward) : '+$' + fmt(r.a.reward)); setC(r.bt, 'dis', st !== 'ready'); });
            var pr = sim.prestigeReady(); setT(M.pre.dd, 'Kalıcı +%25 gelir ve +' + sim.prestigeBadges() + ' Usta Nişanı. Sıfırlanan: para, balta/testere/depo/kamyon seviyeleri, aletler, işçiler. Kalan: tesisler, arsalar, araçlar, araştırmalar, müdürler, şubeler, ustalık. Gereken kazanç: $' + fmt(d.totalEarned) + ' / $' + fmt(sim.prestigeNeed()));
            setT(M.pre.bt, !pr ? 'Kilitli' : confK === 'pre' ? 'Emin misin? Tekrar dokun' : 'Yeniden başla'); setC(M.pre.bt, 'dis', !pr); setC(M.pre.bt, 'conf', confK === 'pre');
            [M.gfx, M.cam, M.fxd].forEach(function (r) { r.sg.forEach(function (q) { setC(q.b, 'on', AUD.set[r.key] === q.v); }); });
            setC(M.vib.bt, 'on', AUD.set.vib); setC(M.sfx.bt, 'on', AUD.set.sfx); setC(M.mus.bt, 'on', AUD.set.music);
            setT(M.vib.dd, 'Ödül ve satın almada kısa titreşim'); setT(M.vib.bt, AUD.set.vib ? 'Açık' : 'Kapalı'); setT(M.gfx.dd, 'Otomatik: cihaz yavaşlarsa kalite düşer'); setT(M.gfx.bt, optL(GFX_O, AUD.set.gfx)); setT(M.cam.dd, 'Kaydırma hızı'); setT(M.cam.bt, optL(CAM_O, AUD.set.cam)); setT(M.fxd.dd, 'Parçacık ve toz efektleri'); setT(M.fxd.bt, optL(FXD_O, AUD.set.fxd));
            setT(M.sfx.dd, 'Dokunma, satın alma ve makine sesleri'); setT(M.sfx.bt, AUD.set.sfx ? 'Açık' : 'Kapalı'); setT(M.mus.dd, 'Hafif müzik ve orman ortamı'); setT(M.mus.bt, AUD.set.music ? 'Açık' : 'Kapalı');
            setT(M.rst.dd, 'Tüm ilerleme silinir (geri alınamaz)'); setT(M.rst.bt, confK === 'rst' ? 'Emin misin? Tekrar dokun' : 'Sıfırla'); setC(M.rst.bt, 'conf', confK === 'rst');
        };
        // ---------- Çevrimdışı kazanç penceresi ----------
        var rep = this.elRep = el('div', 'we', null); rep.id = 'we-rep'; var r = this.report;
        if (r.seconds > 0) {
            rep.style.display = 'block';
            rep.innerHTML = '<h2>Tekrar hoş geldin!</h2>' + fmtTime(r.seconds) + (r.capped ? ' (üst sınır ' + Math.round(r.cap / 3600) + ' sa)' : '') + ' uzaktaydın · ekip %' + Math.round(r.eff * 100) + ' verimle çalıştı<br><span class="big">+$' + fmt(r.money) + '</span><br>' +
                Math.floor(r.planks) + ' ürün satıldı · ' + Math.floor(r.logs) + ' kütük kesildi<br>' + (r.spent > 1 ? 'Müdürler $' + fmt(r.spent) + ' yatırım yaptı' + (r.hired > 0 ? ', ' + r.hired + ' işçi aldı' : '') + '<br>' : '');
            var ok = el('button', '', rep, 'Tamam'); ok.addEventListener('click', function () { rep.style.display = 'none'; });
        }
        this.prevMoney = sim.D.money; this.applyGfx();
        this.refreshHud(); requestAnimationFrame(updDots);
    };

    G.refreshHud = function () {
        var self = this, s = this.sim, d = s.D, q = s.quest, D = this.dom;
        var lfull = d.logs / s.yardCap, pfull = s.totalPlanks / s.totalCap, lF = d.logs >= s.yardCap - 0.5, full = d.planks >= s.storageCap - 0.5;
        D.setH(this.hLogs.v, Math.floor(d.logs) + '<small>/' + s.yardCap + '</small>'); D.setW(this.hLogs.fill, lfull * 100); D.setC(this.hLogs.p, 'hi', lfull >= 0.85 && !lF); D.setC(this.hLogs.p, 'full', lF);
        D.setH(this.hPlanks.v, Math.floor(s.totalPlanks) + '<small>/' + s.totalCap + '</small>'); D.setW(this.hPlanks.fill, pfull * 100); D.setC(this.hPlanks.p, 'hi', pfull >= 0.85 && !full); D.setC(this.hPlanks.p, 'full', full);
        if (lF && !this.wasLF) this.hLogs.p.classList.add('pulse'); this.wasLF = lF;
        if (full && !this.wasFull) this.hPlanks.p.classList.add('pulse');
        var nowS = performance.now();
        if (d.totalLogs - (this.pTL === undefined ? d.totalLogs : this.pTL) >= 1 && nowS - (this.gL || 0) > 1200) { this.gL = nowS; this.hLogs.p.classList.add('gain'); }
        if (d.totalPlanksSold - (this.pTS === undefined ? d.totalPlanksSold : this.pTS) >= 1 && nowS - (this.gP || 0) > 1200) { this.gP = nowS; this.hPlanks.p.classList.add('gain'); }
        if (nowS - (this.gL || 0) > 1200 || this.pTL === undefined) this.pTL = d.totalLogs; if (nowS - (this.gP || 0) > 1200 || this.pTS === undefined) this.pTS = d.totalPlanksSold;
        var dm = d.money - this.prevMoney;
        if (dm >= Math.max(25, d.money * 0.08)) { if (!this.fxActive) this.moneyBump(dm); } else if (dm <= -Math.max(5, d.money * 0.05)) this.spendFx();
        this.prevMoney = d.money;
        this.updGoals(); this.updChips(); this.updProg(); this.updAlerts();
        if (this.updFin) this.updFin(); if (this.updFac) this.updFac(); if (this.updHub) this.updHub();
        this.ups.forEach(function (u) {
            var c = u.cost(), t = u.tier(), key = u.lvl() + '|' + t, poor = d.money < c;
            if (u.cKey !== key) { u.cKey = key; u.eArt.innerHTML = self.artSvg(u.k, t, u.lvl()); if (u.cKey0) { u.eLv.classList.add('changed'); } u.cKey0 = true; }
            var lvh = u.lv() + '<span class="tr" style="color:' + TIERC[t] + '">' + TIERN[t] + '</span>';
            if (u.eLv._v !== lvh) { var had = u.eLv._v !== undefined; u.eLv._v = lvh; u.eLv.innerHTML = lvh; if (had) { var b = u.eLv.querySelector('b'); if (b) b.classList.add('up'); } }
            D.setW(u.eBarI, u.bar() * 100); D.setC(u.eBarI, 'hi', false);
            u.eBarI.style.background = (u.k === 'storage' && u.bar() > 0.9) ? DS.warn : '';
            D.setT(u.eF, u.info()); D.setT(u.eX, u.max() ? 'Maksimum seviye' : u.adv(self.nextOf(u)));
            D.setT(u.btn, u.max() ? 'MAKS' : u.btn_(c)); D.setC(u.btn, 'dis', u.max() || poor);
            if (u.k === 'storage') D.setC(u.card, 'warn', full);
            if (u.k === 'saw') { D.setT(u.eBadge, d.sawCond <= 0 ? 'ARIZA!' : 'BAKIM!'); D.setC(u.card, 'warn', d.sawCond < 30); }
            if (u.k === 'workers') { D.setT(u.eBadge, 'ATA!'); D.setC(u.card, 'warn', s.idleWorkers > 0); }
        });
        if (full && !this.wasFull) this.popup('DEPO DOLU!', 12.4, 4.6, 0, '#ff8a70');
        this.wasFull = full;
        if (this.updMenu) this.updMenu();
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
