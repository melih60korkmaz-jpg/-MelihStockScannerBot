using System;
using UnityEngine;

namespace WoodEmpire
{
    /// <summary>Boş sahnede bile oyunu kurar: Play'e basmak yeterli.</summary>
    public class GameRoot : MonoBehaviour
    {
        Simulation sim;
        float saveTimer;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (FindFirstObjectByType<GameRoot>() != null) return;
            new GameObject("GameRoot").AddComponent<GameRoot>();
        }

        void Awake()
        {
            Application.targetFrameRate = 60;
            sim = new Simulation(SaveSystem.Load());
            var report = sim.CatchUp(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
            gameObject.AddComponent<FactoryView>().Init(sim);
            gameObject.AddComponent<Hud>().Init(sim, report);
            SaveSystem.Save(sim.D);
        }

        void Update()
        {
            sim.Tick(Time.deltaTime);
            saveTimer += Time.deltaTime;
            if (saveTimer > 10f) { saveTimer = 0; SaveSystem.Save(sim.D); }
        }

        void OnApplicationPause(bool paused) { if (paused && sim != null) SaveSystem.Save(sim.D); }
        void OnApplicationQuit() { if (sim != null) SaveSystem.Save(sim.D); }
    }
}
