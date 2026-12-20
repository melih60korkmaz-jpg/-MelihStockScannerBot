using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.Rendering;

namespace WoodEmpire
{
    /// <summary>İzometrik 3D fabrika: ağaçlar, bant, testere, depo, kamyon, işçiler, gündüz/gece.</summary>
    public class FactoryView : MonoBehaviour
    {
        Simulation sim;
        Camera cam;
        Light sun;
        Transform sawBlade, plankPile, truck;
        readonly List<Tree> trees = new List<Tree>();
        readonly List<Transform> logsOnBelt = new List<Transform>();
        readonly List<Transform> workers = new List<Transform>();
        double lastLogs, lastSold, soldSinceTruck;
        float truckT = -1; // -1 beklemede, 0..3 gelip gidiyor
        const float BeltStart = -5f, BeltEnd = 1.2f, TruckFar = 18f, TruckDock = 8.5f;

        class Tree { public Transform t; public float regrow; public Vector3 baseScale; }

        public void Init(Simulation s)
        {
            sim = s;
            lastLogs = s.D.totalLogs; lastSold = s.D.totalPlanksSold;
            BuildCamera(); BuildLight(); BuildWorld();
        }

        static Material Mat(Color c)
        {
            var sh = GraphicsSettings.currentRenderPipeline != null
                ? Shader.Find("Universal Render Pipeline/Lit") : Shader.Find("Standard");
            if (sh == null) sh = Shader.Find("Sprites/Default");
            var m = new Material(sh);
            m.color = c;
            if (m.HasProperty("_BaseColor")) m.SetColor("_BaseColor", c);
            return m;
        }

        Transform Prim(PrimitiveType type, string name, Vector3 pos, Vector3 scale, Color c, Transform parent = null, bool collider = false)
        {
            var go = GameObject.CreatePrimitive(type);
            go.name = name;
            if (!collider) Destroy(go.GetComponent<Collider>());
            go.GetComponent<Renderer>().sharedMaterial = Mat(c);
            go.transform.SetParent(parent != null ? parent : transform, false);
            go.transform.localPosition = pos; go.transform.localScale = scale;
            return go.transform;
        }

        void BuildCamera()
        {
            var old = Camera.main;
            cam = old != null ? old : new GameObject("Main Camera").AddComponent<Camera>();
            cam.tag = "MainCamera";
            cam.orthographic = true; cam.orthographicSize = 9.5f;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.55f, 0.75f, 0.9f);
            cam.transform.rotation = Quaternion.Euler(30, 45, 0);
            cam.transform.position = new Vector3(0, 0, 0) - cam.transform.forward * 40f;
            cam.nearClipPlane = 0.1f; cam.farClipPlane = 100f;
        }

        void BuildLight()
        {
            sun = FindFirstObjectByType<Light>();
            if (sun == null || sun.type != LightType.Directional)
                sun = new GameObject("Sun").AddComponent<Light>();
            sun.type = LightType.Directional; sun.shadows = LightShadows.Soft;
            sun.transform.rotation = Quaternion.Euler(50, -30, 0);
        }

        void BuildWorld()
        {
            Prim(PrimitiveType.Cube, "Ground", new Vector3(3, -0.5f, 0), new Vector3(40, 1, 22), new Color(0.35f, 0.55f, 0.28f));
            Prim(PrimitiveType.Cube, "Yard", new Vector3(5, 0.02f, 0), new Vector3(12, 0.1f, 8), new Color(0.6f, 0.55f, 0.45f));
            // Orman
            var rng = new System.Random(7);
            for (int i = 0; i < 16; i++)
            {
                float x = -12 + (i % 4) * 1.8f + (float)rng.NextDouble();
                float z = -4 + (i / 4) * 2.2f + (float)rng.NextDouble();
                var root = new GameObject("Tree" + i).transform;
                root.SetParent(transform, false); root.localPosition = new Vector3(x, 0, z);
                Prim(PrimitiveType.Cylinder, "Trunk", new Vector3(0, 1f, 0), new Vector3(0.45f, 1f, 0.45f), new Color(0.4f, 0.26f, 0.14f), root, true);
                Prim(PrimitiveType.Sphere, "Crown", new Vector3(0, 2.6f, 0), new Vector3(2f, 2.2f, 2f), new Color(0.12f, 0.4f, 0.16f), root, true);
                trees.Add(new Tree { t = root, baseScale = Vector3.one });
            }
            // Taşıma bandı
            Prim(PrimitiveType.Cube, "Belt", new Vector3((BeltStart + BeltEnd) / 2, 0.25f, 0), new Vector3(BeltEnd - BeltStart, 0.5f, 1.2f), new Color(0.2f, 0.2f, 0.22f));
            // Testere binası
            var saw = Prim(PrimitiveType.Cube, "Sawmill", new Vector3(3.2f, 1.25f, 0), new Vector3(4f, 2.5f, 3.2f), new Color(0.55f, 0.3f, 0.2f));
            Prim(PrimitiveType.Cube, "Roof", new Vector3(3.2f, 2.8f, 0), new Vector3(4.4f, 0.4f, 3.6f), new Color(0.3f, 0.3f, 0.35f));
            sawBlade = Prim(PrimitiveType.Cylinder, "Blade", new Vector3(1.1f, 1.2f, 0), new Vector3(1.6f, 0.05f, 1.6f), new Color(0.75f, 0.78f, 0.82f));
            sawBlade.localRotation = Quaternion.Euler(0, 0, 90);
            // Depo + tahta yığını
            Prim(PrimitiveType.Cube, "Storage", new Vector3(8f, 0.9f, -2.5f), new Vector3(4f, 1.8f, 3f), new Color(0.5f, 0.5f, 0.55f));
            plankPile = Prim(PrimitiveType.Cube, "Planks", new Vector3(8f, 2.0f, -2.5f), new Vector3(3.4f, 0.1f, 2.4f), new Color(0.85f, 0.7f, 0.45f));
            // Yol + kamyon
            Prim(PrimitiveType.Cube, "Road", new Vector3(8f, 0.03f, 4f), new Vector3(30, 0.06f, 2.6f), new Color(0.25f, 0.25f, 0.27f));
            truck = new GameObject("Truck").transform; truck.SetParent(transform, false);
            Prim(PrimitiveType.Cube, "Bed", new Vector3(0, 0.9f, 0), new Vector3(3.2f, 0.6f, 1.6f), new Color(0.7f, 0.15f, 0.12f), truck);
            Prim(PrimitiveType.Cube, "Cab", new Vector3(-2f, 1.2f, 0), new Vector3(1.2f, 1.2f, 1.6f), new Color(0.85f, 0.85f, 0.88f), truck);
            truck.position = new Vector3(TruckFar, 0, 4f);
        }

        void Update()
        {
            if (sim == null) return;
            HandleTap();
            SpawnVisuals();
            AnimateLogs(); AnimateTrees(); AnimateWorkers(); AnimateTruck(); AnimateSaw();
            UpdatePile(); UpdateDayNight();
        }

        void HandleTap()
        {
            if (!Input.GetMouseButtonDown(0)) return;
            if (EventSystem.current != null && EventSystem.current.IsPointerOverGameObject()) return;
            if (!Physics.Raycast(cam.ScreenPointToRay(Input.mousePosition), out var hit, 100f)) return;
            var tr = hit.collider.transform.parent;
            foreach (var tree in trees)
                if (tree.t == tr && tree.regrow <= 0f) { Chop(tree); return; }
        }

        void Chop(Tree tree)
        {
            tree.regrow = 6f;
            sim.Chop();
        }

        void SpawnVisuals()
        {
            // Yeni kütükler bantta belirir (işçi veya dokunuş)
            int newLogs = Mathf.Clamp((int)(sim.D.totalLogs - lastLogs), 0, 5);
            lastLogs = sim.D.totalLogs > lastLogs ? System.Math.Floor(sim.D.totalLogs) : lastLogs;
            for (int i = 0; i < newLogs && logsOnBelt.Count < 30; i++)
            {
                var l = Prim(PrimitiveType.Cylinder, "Log", new Vector3(BeltStart - i * 0.8f, 0.8f, 0), new Vector3(0.45f, 0.6f, 0.45f), new Color(0.45f, 0.3f, 0.16f));
                l.localRotation = Quaternion.Euler(0, 0, 90);
                logsOnBelt.Add(l);
            }
            double sold = sim.D.totalPlanksSold;
            soldSinceTruck += System.Math.Max(0, sold - lastSold); lastSold = sold;
            // İşçi görselleri sayıyı takip eder
            while (workers.Count < Mathf.Min(sim.D.workers, 12))
                workers.Add(Prim(PrimitiveType.Capsule, "Worker", Vector3.zero, new Vector3(0.6f, 0.8f, 0.6f), new Color(0.95f, 0.6f, 0.1f)));
        }

        void AnimateLogs()
        {
            for (int i = logsOnBelt.Count - 1; i >= 0; i--)
            {
                var l = logsOnBelt[i];
                l.localPosition += Vector3.right * 3.2f * Time.deltaTime;
                if (l.localPosition.x >= BeltEnd) { Destroy(l.gameObject); logsOnBelt.RemoveAt(i); }
            }
        }

        void AnimateTrees()
        {
            foreach (var tr in trees)
            {
                if (tr.regrow > 0f) tr.regrow -= Time.deltaTime;
                float s = tr.regrow > 0f ? Mathf.Lerp(1f, 0.15f, Mathf.Clamp01(tr.regrow / 6f)) : 1f;
                tr.t.localScale = Vector3.one * Mathf.Max(0.15f, s);
            }
        }

        void AnimateWorkers()
        {
            for (int i = 0; i < workers.Count; i++)
            {
                float phase = Time.time * 0.6f + i * 0.9f;
                float k = 0.5f + 0.5f * Mathf.Sin(phase);
                var from = trees[i % trees.Count].t.localPosition + new Vector3(1.0f, 0, 0);
                var to = new Vector3(BeltStart, 0, ((i % 3) - 1) * 0.35f);
                var p = Vector3.Lerp(from, to, k); p.y = 0.8f;
                workers[i].localPosition = p;
            }
        }

        void AnimateSaw()
        {
            if (sim.SawActive) sawBlade.Rotate(0, 720f * Time.deltaTime, 0, Space.Self);
        }

        void AnimateTruck()
        {
            float speed = 9f;
            if (truckT < 0f)
            {
                if (soldSinceTruck >= 8) { soldSinceTruck = 0; truckT = 0f; }
                return;
            }
            truckT += Time.deltaTime;
            var p = truck.position;
            if (truckT < 2.5f) p.x = Mathf.MoveTowards(p.x, TruckDock, speed * Time.deltaTime);
            else if (truckT > 3.5f) p.x += speed * Time.deltaTime;
            truck.position = p;
            if (truckT > 3.5f && p.x > TruckFar) { truckT = -1f; p.x = TruckFar; truck.position = p; }
        }

        void UpdatePile()
        {
            float f = (float)(sim.D.planks / sim.StorageCap);
            var s = plankPile.localScale; s.y = 0.1f + f * 1.6f;
            plankPile.localScale = s;
            var p = plankPile.localPosition; p.y = 1.8f + s.y / 2f; plankPile.localPosition = p;
        }

        void UpdateDayNight()
        {
            // 4 dakikalık döngü; gece daha koyu ve soğuk
            float t = (float)(sim.D.playTime / 240.0) * Mathf.PI * 2f;
            float day = Mathf.Clamp01(0.55f + 0.6f * Mathf.Sin(t));
            sun.intensity = Mathf.Lerp(0.15f, 1.2f, day);
            sun.color = Color.Lerp(new Color(0.4f, 0.5f, 0.9f), new Color(1f, 0.96f, 0.85f), day);
            cam.backgroundColor = Color.Lerp(new Color(0.04f, 0.06f, 0.14f), new Color(0.55f, 0.75f, 0.9f), day);
            RenderSettings.ambientLight = Color.Lerp(new Color(0.08f, 0.1f, 0.18f), new Color(0.5f, 0.55f, 0.6f), day);
        }
    }
}
