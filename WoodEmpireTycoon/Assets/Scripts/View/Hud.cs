using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace WoodEmpire
{
    /// <summary>Çalışma anında kurulan basit uGUI arayüz. 3D alanı kapatmamak için üstte bar, altta butonlar.</summary>
    public class Hud : MonoBehaviour
    {
        class Upg { public string name; public Func<double> cost; public Func<string> info; public Func<bool> buy; public Button btn; public Text label; }
        Simulation sim;
        Text top, status, goals, report;
        GameObject reportPanel;
        readonly List<Upg> upgrades = new List<Upg>();
        float refresh;
        static Font font;

        public void Init(Simulation s, OfflineReport offline)
        {
            sim = s;
            font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (FindFirstObjectByType<EventSystem>() == null)
                new GameObject("EventSystem", typeof(EventSystem), typeof(StandaloneInputModule));

            var cv = new GameObject("HUD", typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            cv.transform.SetParent(transform, false);
            var canvas = cv.GetComponent<Canvas>(); canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var sc = cv.GetComponent<CanvasScaler>();
            sc.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            sc.referenceResolution = new Vector2(1080, 1920); sc.matchWidthOrHeight = 0.5f;

            var bar = Panel(cv.transform, "TopBar", new Vector2(0, 1), new Vector2(1, 1), new Vector2(0, -170), new Vector2(0, 0), new Color(0, 0, 0, 0.45f));
            top = Label(bar, 38, TextAnchor.MiddleLeft, new Vector2(24, 0), new Vector2(-24, 0));
            status = Label(Panel(cv.transform, "Status", new Vector2(0, 1), new Vector2(1, 1), new Vector2(0, -250), new Vector2(0, -170), new Color(0, 0, 0, 0.3f)), 30, TextAnchor.MiddleCenter, new Vector2(12, 0), new Vector2(-12, 0));

            goals = Label(Panel(cv.transform, "Goals", new Vector2(0, 1), new Vector2(1, 1), new Vector2(0, -380), new Vector2(0, -250), new Color(0, 0, 0, 0.3f)), 28, TextAnchor.MiddleLeft, new Vector2(24, 0), new Vector2(-24, 0));

            var bottom = Panel(cv.transform, "Bottom", new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 0), new Vector2(0, 560), new Color(0, 0, 0, 0.45f));
            var grid = bottom.gameObject.AddComponent<GridLayoutGroup>();
            grid.padding = new RectOffset(16, 16, 16, 16); grid.spacing = new Vector2(12, 12);
            grid.cellSize = new Vector2(500, 150); grid.constraint = GridLayoutGroup.Constraint.FixedColumnCount; grid.constraintCount = 2;

            Add("İşçi Al", () => sim.WorkerCost, () => $"{sim.D.workers}/{Simulation.MaxWorkers} · +0.4 kütük/sn", sim.BuyWorker);
            Add("Balta", () => sim.AxeCost, () => $"Sv {sim.D.axeLevel} · dokunuş +{sim.LogsPerTap:0}", sim.BuyAxe);
            Add("Testere", () => sim.SawCost, () => $"Sv {sim.D.sawLevel} · {sim.SawRate:0.00} kütük/sn", sim.BuySaw);
            Add("Depo", () => sim.StorageCost, () => $"Sv {sim.D.storageLevel} · kapasite {sim.StorageCap:0}", sim.BuyStorage);
            Add("Sevkiyat", () => sim.TruckCost, () => $"Sv {sim.D.truckLevel} · {sim.SellRate:0.0} tahta/sn", sim.BuyTruck);
            foreach (var u in upgrades) MakeButton(bottom, u);

            BuildReport(cv.transform, offline);
            Refresh();
        }

        void Add(string n, Func<double> c, Func<string> i, Func<bool> b) => upgrades.Add(new Upg { name = n, cost = c, info = i, buy = b });

        RectTransform Panel(Transform parent, string name, Vector2 amin, Vector2 amax, Vector2 omin, Vector2 omax, Color col)
        {
            var go = new GameObject(name, typeof(Image)); go.transform.SetParent(parent, false);
            go.GetComponent<Image>().color = col;
            var rt = go.GetComponent<RectTransform>();
            rt.anchorMin = amin; rt.anchorMax = amax; rt.offsetMin = omin; rt.offsetMax = omax;
            return rt;
        }

        Text Label(Transform parent, int size, TextAnchor anchor, Vector2 omin, Vector2 omax)
        {
            var go = new GameObject("Text", typeof(Text)); go.transform.SetParent(parent, false);
            var t = go.GetComponent<Text>(); t.font = font; t.fontSize = size; t.alignment = anchor; t.color = Color.white;
            t.horizontalOverflow = HorizontalWrapMode.Wrap; t.raycastTarget = false;
            var rt = t.rectTransform; rt.anchorMin = Vector2.zero; rt.anchorMax = Vector2.one; rt.offsetMin = omin; rt.offsetMax = omax;
            return t;
        }

        void MakeButton(Transform parent, Upg u)
        {
            var go = new GameObject(u.name, typeof(Image), typeof(Button)); go.transform.SetParent(parent, false);
            go.GetComponent<Image>().color = new Color(0.2f, 0.45f, 0.25f);
            u.btn = go.GetComponent<Button>();
            u.label = Label(go.transform, 30, TextAnchor.MiddleCenter, new Vector2(8, 4), new Vector2(-8, -4));
            u.btn.onClick.AddListener(() => { u.buy(); Refresh(); });
        }

        void BuildReport(Transform parent, OfflineReport r)
        {
            reportPanel = Panel(parent, "OfflineReport", new Vector2(0.08f, 0.35f), new Vector2(0.92f, 0.65f), Vector2.zero, Vector2.zero, new Color(0.05f, 0.1f, 0.05f, 0.95f)).gameObject;
            report = Label(reportPanel.transform, 36, TextAnchor.MiddleCenter, new Vector2(20, 120), new Vector2(-20, -20));
            report.text = r.seconds <= 0 ? "" :
                $"Tekrar hoş geldin!\n{FormatTime(r.seconds)}{(r.capped ? " (üst sınır 8 sa)" : "")} çalıştın\n+{Fmt(r.money)} kazanç · {r.planksSold:0} tahta satıldı · {r.logsCut:0} kütük kesildi";
            var go = new GameObject("Collect", typeof(Image), typeof(Button)); go.transform.SetParent(reportPanel.transform, false);
            go.GetComponent<Image>().color = new Color(0.2f, 0.55f, 0.25f);
            var rt = go.GetComponent<RectTransform>(); rt.anchorMin = new Vector2(0.2f, 0); rt.anchorMax = new Vector2(0.8f, 0); rt.offsetMin = new Vector2(0, 20); rt.offsetMax = new Vector2(0, 110);
            var l = Label(go.transform, 36, TextAnchor.MiddleCenter, Vector2.zero, Vector2.zero); l.text = "Tamam";
            go.GetComponent<Button>().onClick.AddListener(() => reportPanel.SetActive(false));
            reportPanel.SetActive(r.seconds > 0);
        }

        static string FormatTime(double s) => s >= 3600 ? $"{(int)(s / 3600)} sa {(int)(s % 3600 / 60)} dk" : $"{(int)(s / 60)} dk";
        public static string Fmt(double v) => v >= 1e6 ? (v / 1e6).ToString("0.##") + "M" : v >= 1e3 ? (v / 1e3).ToString("0.##") + "K" : v.ToString("0");

        void Update()
        {
            refresh -= Time.deltaTime;
            if (refresh <= 0) { refresh = 0.2f; Refresh(); }
        }

        void Refresh()
        {
            var d = sim.D;
            top.text = $"₺ {Fmt(d.money)}    Kütük {d.logs:0}/{Simulation.LogYardCap:0}    Tahta {d.planks:0}/{sim.StorageCap:0}\n" +
                       $"Piyasa x{sim.MarketPrice(d.playTime):0.00}   Gider -{sim.WagePerSec + (sim.SawActive ? sim.PowerPerSec : 0):0.0}/sn";
            status.text = sim.Bottleneck == "" ? "Ağaçlara dokun: kütük kes" : sim.Bottleneck;
            var q = sim.CurrentQuest;
            goals.text = $"Sipariş #{d.ordersDone + 1}: {sim.OrderProgress:0}/{d.orderNeed} tahta → ₺{Fmt(d.orderReward)}\n" +
                         (q == null ? "Tüm görevler tamam!" : $"Görev: {q.Text} ({Math.Min(q.Value(d), q.Target):0}/{q.Target:0}) → ₺{Fmt(q.Reward)}");
            foreach (var u in upgrades)
            {
                double c = u.cost();
                u.label.text = $"{u.name}  —  ₺{Fmt(c)}\n{u.info()}";
                u.btn.interactable = d.money >= c;
            }
        }
    }
}
