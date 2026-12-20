using System;
using UnityEngine;

namespace WoodEmpire
{
    [Serializable]
    public class GameData
    {
        public double money = 50;
        public double logs;
        public double planks;
        public int workers;
        public int axeLevel;
        public int sawLevel;
        public int storageLevel;
        public int truckLevel;
        public double totalLogs;
        public double totalPlanksSold;
        public double totalEarned;
        public double playTime;
        public long lastSaveUnix;
        // Sipariş ve görev ilerlemesi
        public int orderNeed;
        public double orderStartSold;
        public double orderReward;
        public int ordersDone;
        public int questIndex;
    }

    public struct OfflineReport
    {
        public double seconds, money, planksSold, logsCut;
        public bool capped;
    }

    /// <summary>Saf C# üretim zinciri: orman -> kütük yığını -> testere -> depo -> sevkiyat.
    /// Görselden bağımsızdır; çevrimdışı hesapta da aynı Tick kullanılır.</summary>
    public class Simulation
    {
        public const double OfflineCapSeconds = 8 * 3600;
        public const double PlanksPerLog = 2;
        public const double LogYardCap = 50;
        public const int MaxWorkers = 20;

        public GameData D;
        public bool SawActive { get; private set; }
        public string Bottleneck { get; private set; } = "";

        public Simulation(GameData d) { D = d; if (D.orderNeed <= 0) NewOrder(); }

        // --- Siparişler: N tahta teslim et, satışın üstüne %50 bonus ---
        public double OrderProgress => Math.Min(D.orderNeed, D.totalPlanksSold - D.orderStartSold);
        void NewOrder()
        {
            D.orderNeed = 20 + 10 * D.ordersDone;
            D.orderStartSold = D.totalPlanksSold;
            D.orderReward = Math.Round(D.orderNeed * 4 * Quality * 0.5);
        }

        // --- Görevler: sırayla açılan hedefler ---
        public class Quest { public string Text; public Func<GameData, double> Value; public double Target, Reward; }
        public static readonly Quest[] Quests =
        {
            new Quest { Text = "50 tahta sat", Value = d => d.totalPlanksSold, Target = 50, Reward = 40 },
            new Quest { Text = "2 işçi çalıştır", Value = d => d.workers, Target = 2, Reward = 60 },
            new Quest { Text = "Testereyi seviye 2 yap", Value = d => d.sawLevel, Target = 2, Reward = 120 },
            new Quest { Text = "500 tahta sat", Value = d => d.totalPlanksSold, Target = 500, Reward = 400 },
            new Quest { Text = "5 işçi çalıştır", Value = d => d.workers, Target = 5, Reward = 600 },
            new Quest { Text = "3 sipariş tamamla", Value = d => d.ordersDone, Target = 3, Reward = 900 },
            new Quest { Text = "5000 tahta sat", Value = d => d.totalPlanksSold, Target = 5000, Reward = 5000 },
            new Quest { Text = "Testereyi seviye 8 yap", Value = d => d.sawLevel, Target = 8, Reward = 8000 },
        };
        public Quest CurrentQuest => D.questIndex < Quests.Length ? Quests[D.questIndex] : null;

        void CheckGoals()
        {
            if (D.totalPlanksSold - D.orderStartSold >= D.orderNeed)
            {
                D.money += D.orderReward; D.totalEarned += D.orderReward; D.ordersDone++; NewOrder();
            }
            var q = CurrentQuest;
            if (q != null && q.Value(D) >= q.Target) { D.money += q.Reward; D.totalEarned += q.Reward; D.questIndex++; }
        }

        // --- Hızlar ve kapasiteler ---
        public double WorkerRate => 0.4;
        public double LogsPerTap => 1 + D.axeLevel;
        public double SawRate => 0.5 + 0.35 * D.sawLevel;          // kütük/sn
        public double StorageCap => 40 + 30 * D.storageLevel;
        public double SellRate => 1.0 + 0.6 * D.truckLevel;        // tahta/sn
        public double Quality => 1 + 0.05 * D.sawLevel;
        public double WagePerSec => D.workers * 0.3;
        public double PowerPerSec => 0.2 * (1 + 0.25 * D.sawLevel);
        public double MarketPrice(double t) => 1 + 0.2 * Math.Sin(t / 120.0);
        public double PlankPrice(double t) => 4 * Quality * MarketPrice(t);

        // --- Geliştirme maliyetleri ---
        public double WorkerCost => 25 * Math.Pow(1.35, D.workers);
        public double AxeCost => 30 * Math.Pow(1.7, D.axeLevel);
        public double SawCost => 80 * Math.Pow(1.6, D.sawLevel);
        public double StorageCost => 50 * Math.Pow(1.5, D.storageLevel);
        public double TruckCost => 70 * Math.Pow(1.55, D.truckLevel);

        public void Chop()
        {
            double add = Math.Min(LogsPerTap, LogYardCap - D.logs);
            if (add <= 0) return;
            D.logs += add; D.totalLogs += add;
        }

        bool Spend(double c) { if (D.money < c) return false; D.money -= c; return true; }
        public bool BuyWorker() { if (D.workers >= MaxWorkers || !Spend(WorkerCost)) return false; D.workers++; return true; }
        public bool BuyAxe() { if (!Spend(AxeCost)) return false; D.axeLevel++; return true; }
        public bool BuySaw() { if (!Spend(SawCost)) return false; D.sawLevel++; return true; }
        public bool BuyStorage() { if (!Spend(StorageCost)) return false; D.storageLevel++; return true; }
        public bool BuyTruck() { if (!Spend(TruckCost)) return false; D.truckLevel++; return true; }

        public void Tick(double dt)
        {
            D.playTime += dt;

            // 1) Orman işçileri kütük yığınını doldurur
            double cut = Math.Min(D.workers * WorkerRate * dt, LogYardCap - D.logs);
            if (cut > 0) { D.logs += cut; D.totalLogs += cut; }

            // 2) Testere: kütük -> tahta (depo doluysa durur)
            double room = (StorageCap - D.planks) / PlanksPerLog;
            double sawn = Math.Max(0, Math.Min(Math.Min(D.logs, SawRate * dt), room));
            D.logs -= sawn;
            D.planks += sawn * PlanksPerLog;
            SawActive = sawn > 0;

            // 3) Sevkiyat: tahta satılır
            double sold = Math.Min(D.planks, SellRate * dt);
            double income = sold * PlankPrice(D.playTime);
            D.planks -= sold; D.money += income;
            D.totalPlanksSold += sold; D.totalEarned += income;

            // 4) Giderler (maaş + elektrik)
            double cost = (WagePerSec + (SawActive ? PowerPerSec : 0)) * dt;
            D.money = Math.Max(0, D.money - cost);

            CheckGoals();

            // Darboğaz teşhisi
            if (D.planks >= StorageCap - 0.5) Bottleneck = "Depo dolu: sevkiyatı veya depoyu geliştir";
            else if (D.logs < 0.5 && !SawActive) Bottleneck = "Kütük yok: işçi al veya baltaya dokun";
            else if (D.logs >= LogYardCap - 0.5) Bottleneck = "Kütük yığını dolu: testereyi geliştir";
            else Bottleneck = "";
        }

        public OfflineReport CatchUp(long nowUnix)
        {
            var r = new OfflineReport();
            if (D.lastSaveUnix <= 0 || D.workers <= 0) return r;
            double away = nowUnix - D.lastSaveUnix;
            if (away < 30) return r;
            r.capped = away > OfflineCapSeconds;
            r.seconds = Math.Min(away, OfflineCapSeconds);
            double m0 = D.money, s0 = D.totalPlanksSold, l0 = D.totalLogs;
            for (double t = 0; t < r.seconds; t += 1) Tick(Math.Min(1, r.seconds - t));
            r.money = D.money - m0; r.planksSold = D.totalPlanksSold - s0; r.logsCut = D.totalLogs - l0;
            return r;
        }
    }

    public static class SaveSystem
    {
        const string Key = "WoodEmpireSave_v1";
        public static GameData Load()
        {
            var json = PlayerPrefs.GetString(Key, "");
            if (string.IsNullOrEmpty(json)) return new GameData();
            try { return JsonUtility.FromJson<GameData>(json) ?? new GameData(); }
            catch { return new GameData(); }
        }
        public static void Save(GameData d)
        {
            d.lastSaveUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            PlayerPrefs.SetString(Key, JsonUtility.ToJson(d));
            PlayerPrefs.Save();
        }
    }
}
