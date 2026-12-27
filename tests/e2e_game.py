from frames import configure, frame
import json, math, sys, time
from playwright.sync_api import sync_playwright
from frames import chrome_args

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173/"
SHOT = lambda name: f".scratch/g-{name}.png"

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True, args=chrome_args())
        page = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=0.6)
        logs = []
        page.on("console", lambda m: logs.append((m.type, m.text[:400])) if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: logs.append(("pageerror", str(e)[:500])))
        t0 = time.time()
        configure(page)
        page.goto(BASE, wait_until="domcontentloaded", timeout=90000)
        page.wait_for_function("window.__LANG_ZEN__ && window.__LANG_ZEN__.ready === true", timeout=240000)
        print(f"ready in {time.time()-t0:.1f}s")
        page.wait_for_timeout(1800)
        frame(page)
        page.screenshot(path=SHOT("tour"), timeout=90000)

        def ev(js, arg=None):
            return page.evaluate(js) if arg is None else page.evaluate(js, arg)

        def hook():
            return ev("() => { const h = window.__LANG_ZEN__; return { mode: h.mode, pos: h.camera.position.toArray(), fov: h.camera.fov, quat: h.camera.quaternion.toArray(), activeSpot: h.activeSpot }; }")

        def snap():
            return ev("() => window.__LANG_ZEN__.rpg.getSnapshot()")

        # ---------------- FREE CAM ----------------
        before = hook()
        ev("document.querySelector('#btn-freecam').click()")
        page.wait_for_timeout(500)
        fmode = hook()
        assert fmode["mode"] == "freecam", fmode
        page.keyboard.down("w")
        ev("() => { const f = window.__LANG_ZEN__.freecam; for (let i = 0; i < 40; i++) f.update(1 / 30); }")
        page.keyboard.up("w")
        page.wait_for_timeout(250)
        moved = hook()
        ev("() => { const f = window.__LANG_ZEN__.freecam; for (let i = 0; i < 40; i++) f.update(1 / 30); }")
        dist = math.dist(before["pos"], moved["pos"])
        # wheel changes cruise speed
        sp0 = ev("() => window.__LANG_ZEN__.freecam.speed")
        page.mouse.move(720, 450)
        page.mouse.wheel(0, -420)
        page.wait_for_timeout(200)
        sp1 = ev("() => window.__LANG_ZEN__.freecam.speed")
        # drag look
        page.mouse.move(700, 440)
        page.mouse.down()
        page.mouse.move(900, 500, steps=12)
        page.mouse.up()
        page.wait_for_timeout(500)
        looked = hook()
        qdiff = sum(abs(a - c) for a, c in zip(moved["quat"], looked["quat"]))
        # sideways + up
        page.keyboard.down("d")
        page.keyboard.down("e")
        ev("() => { const f = window.__LANG_ZEN__.freecam; for (let i = 0; i < 45; i++) f.update(1 / 30); }")
        page.keyboard.up("d")
        page.keyboard.up("e")
        page.wait_for_timeout(250)
        roamed = hook()
        assert roamed["pos"][1] > moved["pos"][1] + 0.4, "E did not climb"
        frame(page)
        page.screenshot(path=SHOT("freecam"), timeout=90000)
        print("FREECAM mode:", fmode["mode"], "| fov", round(fmode["fov"], 1), "| forward travel:", round(dist, 2), "m | speed", round(sp0, 2), "->", round(sp1, 2), "| quat delta:", round(qdiff, 3), "| roamed:", [round(v, 2) for v in roamed["pos"]])
        assert dist > 0.8, "free cam did not move forward"
        assert sp1 > sp0, "wheel did not change speed"
        assert qdiff > 0.01, "drag did not rotate view"
        page.keyboard.press("Escape")
        page.wait_for_timeout(500)
        back = hook()
        restore = math.dist(before["pos"], back["pos"])
        print("FREECAM exit mode:", back["mode"], "| camera restored delta:", round(restore, 4), "| fov", back["fov"])
        assert back["mode"] == "tour" and restore < 0.01, "free cam did not restore tour camera"
        assert not ev("() => document.body.classList.contains('is-freecam')")

        # ---------------- EXPLORE ----------------
        ev("document.querySelector('#btn-explore').click()")
        page.wait_for_timeout(1600)
        frame(page)
        s0 = snap()
        print("EXPLORE mode:", hook()["mode"], "| active:", s0["active"], "| body is-exploring:", ev("() => document.body.classList.contains('is-exploring')"), "| target:", (s0["target"] or {}).get("kind"), "| pos:", [round(v, 2) for v in s0["position"]])
        assert hook()["mode"] == "explore" and s0["active"]
        frame(page)
        page.screenshot(path=SHOT("explore"), timeout=90000)

        # real WASD walking through the explorer's own key handler (fixed-step advance)
        walk0 = snap()["position"]
        page.keyboard.down("w")
        ev("() => { const e = window.__LANG_ZEN__.rpg.explorer; for (let i = 0; i < 36; i++) e.update(1 / 30); }")
        page.keyboard.up("w")
        page.wait_for_timeout(500)
        walk1 = snap()["position"]
        wdist = math.hypot(walk1[0] - walk0[0], walk1[2] - walk0[2])
        print("WALK forward delta:", round(wdist, 2), "m", [round(v, 2) for v in walk0], "->", [round(v, 2) for v in walk1])
        assert wdist > 0.4, "WASD walking did not move the player"

        def aim_try(px, pz, target, want_kind, want_id=None):
            # Run targeting in the same frame as placement, even on a slow GPU.
            return ev("""([x,z,[tx,ty,tz]]) => {
                const r = window.__LANG_ZEN__.rpg;
                r.teleport(x,z,Math.atan2(x-tx,z-tz),Math.atan2(ty-1.68,Math.hypot(x-tx,z-tz)));
                r.update(performance.now()/1000,1/60);
                return r.getSnapshot();
            }""", [px,pz,target])

        def npc_talk(npc_id, npc_pos, stand, shot_name=None, shot_first=False):
            # Quest hosts stroll slow loops around their landmark (src/scene/walks.ts),
            # so aim at where the villager actually is and keep the same approach
            # vector from the original stand point.
            live = ev("""(id) => { const w = window.__LANG_ZEN__.world.npcs[id].position; return [w.x, w.z]; }""", npc_id)
            sx = stand[0] + (live[0] - npc_pos[0])
            sz = stand[1] + (live[1] - npc_pos[1])
            s = aim_try(sx, sz, [live[0], 1.55, live[1]], "npc", npc_id)
            t = s["target"]
            if not (t and t.get("kind") == "npc" and t.get("id") == npc_id):
                print("  !! could not aim at", npc_id, "live=", [round(v, 2) for v in live], "stand=", [round(sx, 2), round(sz, 2)], "target=", t, "pos=", s["position"])
                return None
            page.keyboard.press("e")
            page.wait_for_timeout(450)
            s = snap()
            if not s["dialogOpen"]:
                print("  !! dialog did not open for", npc_id, "target=", s["target"])
                return None
            lines = []
            shot_done = False
            for _ in range(16):
                if not snap()["dialogOpen"]:
                    break
                speaker = page.locator(".rpg-dialog-layer:not([hidden]) .rpg-dialog__speaker").inner_text(timeout=4000)
                text = page.locator(".rpg-dialog-layer:not([hidden]) .rpg-dialog__text").inner_text(timeout=4000)
                choices = page.locator(".rpg-dialog-layer:not([hidden]) .rpg-dialog__choices button").all_inner_texts()
                lines.append((speaker, text[:110], choices[:3]))
                if shot_name and not shot_done and (shot_first or "Nhận" in " ".join(choices) or "Trao" in " ".join(choices)):
                    page.wait_for_timeout(350)
                    frame(page)
                    page.screenshot(path=SHOT(shot_name), timeout=90000)
                    shot_done = True
                if not choices:
                    break
                ev("""() => {
                    const dlg = document.querySelector('.rpg-dialog-layer:not([hidden]) .rpg-dialog__choices');
                    (dlg.querySelector('.rpg-btn--primary') || dlg.querySelector('button')).click();
                }""")
                page.wait_for_timeout(420)
            out = snap()
            print(f"TALK {npc_id}: {len(lines)} beats, dialogOpen={out['dialogOpen']}, quests={out['state']['quests']}, target={out['target']}")
            for sp, tx, ch in lines:
                print(f"   [{sp}] {tx}…  -> {ch}")
            return out

        NPCS = {"baTu": (-2.75, 5.15), "coUt": (-3.8, 14.8), "ongBay": (-15.8, 7.6)}
        # 1) Ba Tu offers the first quest (dialog screenshot on first beat)
        s = npc_talk("baTu", NPCS["baTu"], (-2.75, 7.9), shot_name="dialog", shot_first=True)
        assert s and s["state"]["quests"]["lixi"] == "active", "lixi quest not accepted"

        def envs():
            return ev("() => window.__LANG_ZEN__.rpg.envelopes.filter(e => e.group.visible).map(e => ({ id: e.def.id, pos: e.group.position.toArray(), picked: window.__LANG_ZEN__.rpg.getSnapshot().state.picked.includes(e.def.id) }))")

        def pick_one(shot=None):
            for e in envs():
                if e["picked"]:
                    continue
                ex, ey, ez = e["pos"]
                L = math.hypot(ex, ez) or 1.0
                k = (L + 3.4) / L
                px, pz = ex * k, ez * k
                s = aim_try(px, pz, [ex, ey, ez], "lixi", e["id"])
                t = s["target"]
                if not (t and t.get("kind") == "lixi" and t.get("id") == e["id"]):
                    continue
                page.keyboard.press("e")
                page.wait_for_timeout(650)
                s2 = snap()
                if e["id"] in s2["state"]["picked"]:
                    print(f"PICK {e['id']} at {[round(v,2) for v in e['pos']]} from {[round(v,2) for v in s2['position']]} -> picked={len(s2['state']['picked'])}, luck={s2['state'].get('luck')}, quests={s2['state']['quests']}, remaining={s2['remainingLixi']}")
                    if shot:
                        assert ev("document.querySelector('.rpg-reward').classList.contains('is-visible')")
                        page.wait_for_timeout(250)
                        frame(page)
                        page.screenshot(path=SHOT(shot), timeout=90000)
                    return True
            return False

        assert pick_one(shot="lixi"), "could not pick first lixi"
        assert pick_one(), "pick 2 failed"
        assert pick_one(), "pick 3 failed"
        s = snap()
        print("after 3 picks quests:", s["state"]["quests"], "picked:", len(s["state"]["picked"]))
        assert s["state"]["quests"]["lixi"] == "ready"

        # 2) turn in at Ba Tu, then Co Ut, Ong Bay, Ba Tu again
        s = npc_talk("baTu", NPCS["baTu"], (-2.75, 7.9), shot_name="reward")
        assert s["state"]["quests"]["lixi"] == "done" and s["state"]["quests"]["tea"] == "available"
        s = npc_talk("coUt", NPCS["coUt"], (-2.3, 12.9))
        assert s["state"]["quests"]["tea"] == "active"
        s = npc_talk("ongBay", NPCS["ongBay"], (-13.8, 5.8))
        assert s["state"]["quests"]["tea"] == "done" and s["state"]["quests"]["harvest"] == "available"
        s = npc_talk("baTu", NPCS["baTu"], (-2.75, 7.9))
        assert s["state"]["quests"]["harvest"] == "active"

        # 3) pick until 8 total
        for i in range(5):
            ok = pick_one()
            if not ok:
                print("!! pick failed at step", i + 4)
                break
        s = snap()
        print("after picks total:", len(s["state"]["picked"]), "quests:", s["state"]["quests"])
        # finish at Ba Tu
        s = npc_talk("baTu", NPCS["baTu"], (-2.75, 7.9), shot_name="finale")
        assert len(s["state"]["picked"]) == 8 and set(s["state"]["quests"].values()) == {"done"}, s
        print("FINAL quests:", s["state"]["quests"], "luck:", s["state"].get("luck"), "picked:", len(s["state"]["picked"]))

        # 4) journal
        page.keyboard.press("q")
        page.wait_for_timeout(500)
        sj = snap()
        assert sj["journalOpen"]
        print("JOURNAL open:", sj["journalOpen"])
        page.wait_for_timeout(300)
        frame(page)
        page.screenshot(path=SHOT("journal"), timeout=90000)
        jtxt = ev("() => document.querySelector('.rpg-journal').innerText")
        print("JOURNAL text head:", jtxt[:600].replace("\n", " | "))
        page.keyboard.press("Escape")
        page.wait_for_timeout(400)
        print("after Esc journalOpen:", snap()["journalOpen"], "| still explore:", snap()["active"], "| mode:", hook()["mode"])
        assert not snap()["journalOpen"] and hook()["mode"] == "explore"

        # 5) exit explore
        page.keyboard.press("Escape")
        page.wait_for_timeout(600)
        fin = hook()
        sfin = snap()
        print("EXIT mode:", fin["mode"], "| rpg active:", sfin["active"], "| body is-exploring:", ev("() => document.body.classList.contains('is-exploring')"), "| hud inert:", ev("() => document.getElementById('hud').inert"))
        assert fin["mode"] == "tour" and not sfin["active"]
        assert math.dist(before["pos"], fin["pos"]) < 0.01 and fin["fov"] == before["fov"]
        saved = ev("() => localStorage.getItem('lang-zen-rpg-v1')")
        print("SAVED:", (saved or "")[:160])
        page.wait_for_timeout(600)
        frame(page)
        page.screenshot(path=SHOT("after"), timeout=90000)
        # fps/stats
        stats = ev("() => window.__LANG_ZEN__.getStats()")
        print("STATS:", {k: stats[k] for k in ("calls", "triangles", "programs", "pixelRatio")})
        print("CONSOLE ISSUES:")
        for t, m in logs[:30]:
            print("  ", t, m.replace("\n", " ")[:260])
        assert json.loads(saved) == s["state"]
        page.reload(wait_until="domcontentloaded")
        page.wait_for_function("window.__LANG_ZEN__?.ready", timeout=240000)
        assert snap()["state"] == s["state"], "Reload lost quest progress"
        ev("window.__LANG_ZEN__.rpg.resetProgress()")
        assert snap()["state"] == s0["state"] and snap()["remainingLixi"] == 12
        assert json.loads(ev("localStorage.getItem('lang-zen-rpg-v1')")) == s0["state"]
        assert not [m for t,m in logs if t in ("error","pageerror")], logs
        print("DONE OK including reload and reset")
        b.close()

main()
