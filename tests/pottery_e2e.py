import json
import math
import os
import re
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright


BASE = os.environ.get("LANGZEN_BASE", "http://127.0.0.1:4189/")
SCRATCH = Path(__file__).resolve().parent
# Keep run outputs outside the Vite project root: the dev server watches its
# root, and a screenshot or log written there mid-run can reload the page.
EVIDENCE = Path(os.environ.get("LANGZEN_EVIDENCE", str(SCRATCH.parent.parent / "lang-zen-evidence")))
EVIDENCE.mkdir(parents=True, exist_ok=True)
RESULTS = EVIDENCE / "pottery-e2e-results.json"
REPORT = EVIDENCE / "pottery-e2e-report.md"

checks = []
details = {}


def check(name, condition, detail=""):
    row = {"name": name, "pass": bool(condition), "detail": str(detail)}
    checks.append(row)
    print(("PASS" if condition else "FAIL"), "-", name, "|", detail, flush=True)
    if not condition:
        raise AssertionError(f"{name}: {detail}")


def ev(page, expression, arg=None):
    return page.evaluate(expression) if arg is None else page.evaluate(expression, arg)


def snap(page):
    return ev(page, "() => window.__LANG_ZEN__.rpg.getSnapshot()")


def hook(page):
    return ev(
        page,
        "() => ({ mode: window.__LANG_ZEN__.mode, pos: window.__LANG_ZEN__.pos, fov: window.__LANG_ZEN__.fov })",
    )


def frame(page):
    page.evaluate(
        "() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))"
    )


def attach_logs(page):
    logs = []
    page.on(
        "console",
        lambda m: logs.append({"type": m.type, "text": m.text[:700]})
        if m.type in ("error", "warning")
        else None,
    )
    page.on("pageerror", lambda e: logs.append({"type": "pageerror", "text": str(e)[:900]}))
    return logs


def wait_ready(page):
    page.wait_for_function("window.__LANG_ZEN__ && window.__LANG_ZEN__.ready === true", timeout=240000)
    page.wait_for_timeout(1600)


def enter_explore(page):
    # Invoke the real button handler directly; its toolbar entrance animation
    # can keep Playwright's actionability check waiting on software WebGL.
    page.wait_for_function("() => { const b = document.getElementById('btn-explore'); return b && !b.disabled; }", timeout=30000)
    ev(page, "() => document.getElementById('btn-explore').click()")
    page.wait_for_function(
        "() => window.__LANG_ZEN__?.mode === 'explore' && window.__LANG_ZEN__.rpg?.getSnapshot().active === true",
        timeout=60000,
    )
    page.wait_for_timeout(1000)
    frame(page)


def normalize(text):
    return re.sub(r"\s+", " ", text or "").strip()


FIND_WHEEL = """() => {
  const r = window.__LANG_ZEN__.rpg;
  const p = { x: 21.4, z: 13.76, rot: -2.61 };
  const loc = (u, v) => [p.x + Math.cos(p.rot) * u + Math.sin(p.rot) * v,
                         p.z - Math.sin(p.rot) * u + Math.cos(p.rot) * v];
  const wheel = loc(-0.42, -0.82);
  let tested = 0, clear = 0, last = null;
  for (let v = -1.4; v <= 1.41; v += 0.2) {
    for (let u = -2.2; u <= 2.21; u += 0.2) {
      const [x, z] = loc(u, v);
      const d = Math.hypot(wheel[0] - x, wheel[1] - z);
      if (d < 0.85 || d > 2.65) continue;
      tested++;
      if (!r.explorer.canStandAt(x, z, 0)) continue;
      clear++;
      const yaw = Math.atan2(-(wheel[0] - x), -(wheel[1] - z));
      r.teleport(x, z, yaw, 0);
      r.update(performance.now() / 1000, 1 / 60);
      const s = r.getSnapshot();
      last = { stand: [x, z], local: [u, v], target: s.target, dist: d };
      if (s.target && s.target.kind === 'work' && s.target.id === 'pottery') {
        return { ok: true, stand: [x, z], local: [u, v], wheel, dist: d,
                 eye: s.position, target: s.target, tested, clear };
      }
    }
  }
  return { ok: false, wheel, tested, clear, last };
}"""


def aim_at_wheel(page, stand, wheel):
    return ev(
        page,
        """([x, z, wx, wz]) => {
          const r = window.__LANG_ZEN__.rpg;
          const yaw = Math.atan2(-(wx - x), -(wz - z));
          r.teleport(x, z, yaw, 0);
          r.update(performance.now() / 1000, 1 / 60);
          return r.getSnapshot();
        }""",
        [stand[0], stand[1], wheel[0], wheel[1]],
    )


def prompt_state(page):
    return ev(
        page,
        """() => {
          const p = document.querySelector('.rpg-prompt');
          const story = document.querySelector('.rpg-tracker__story');
          return {
            promptHidden: p ? p.hidden : null,
            promptText: (p?.querySelector('.rpg-prompt__text')?.innerText || ''),
            storyLabel: story?.querySelector('.rpg-tracker__storyLabel')?.textContent || '',
            storySep: story?.querySelector('.rpg-tracker__storySep')?.textContent || '',
            storyObjective: story?.querySelector('.rpg-tracker__storyText')?.textContent || '',
            storyInner: story?.innerText || '',
            storyText: story?.textContent || ''
          };
        }""",
    )


def open_trade(page):
    page.keyboard.press("e")
    page.wait_for_selector("dialog.trade-dialog[data-trade=pottery]", timeout=30000)
    page.wait_for_timeout(180)
    return ev(
        page,
        """() => {
          const d = document.querySelector('dialog.trade-dialog[data-trade=pottery]');
          return {
            title: d?.querySelector('#trade-title')?.textContent || '',
            active: document.activeElement?.getAttribute('data-action') || document.activeElement?.tagName,
            rangeValues: [...(d?.querySelectorAll('input[type=range]') || [])].map(i => i.valueAsNumber),
            state: d?.dataset.state || ''
          };
        }""",
    )


def keyboard_shape_and_finish(page, label):
    """Win with range keyboard controls only, then activate the focused finish button with Enter."""
    for i in range(3):
        page.keyboard.press("Home")
        for _ in range(5):
            page.keyboard.press("PageUp")
        if i < 2:
            page.keyboard.press("Tab")
    page.wait_for_timeout(250)
    won = ev(
        page,
        """() => {
          const d = document.querySelector('dialog.trade-dialog[data-trade=pottery]');
          return {
            state: d?.dataset.state || '',
            status: d?.querySelector('.trade-note')?.textContent || '',
            values: [...(d?.querySelectorAll('input[type=range]') || [])].map(i => i.valueAsNumber),
            valueTexts: [...(d?.querySelectorAll('input[type=range]') || [])].map(i => i.getAttribute('aria-valuetext')),
            active: document.activeElement?.getAttribute('data-action') || document.activeElement?.tagName,
            finishDisabled: d?.querySelector('[data-action=finish]')?.disabled
          };
        }""",
    )
    details[label] = won
    check(f"{label}: keyboard shaping reaches won state", won["state"] == "won", won)
    check(f"{label}: all three sliders are 50 and marked Vừa vặn", won["values"] == [50, 50, 50] and won["valueTexts"] == ["Vừa vặn"] * 3, won)
    check(f"{label}: finish is enabled and focused", won["finishDisabled"] is False and won["active"] == "finish", won)
    page.keyboard.press("Enter")
    page.wait_for_function("!document.querySelector('dialog.trade-dialog')", timeout=30000)
    page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().dialogOpen === true", timeout=30000)
    page.wait_for_timeout(220)


def rp_dialog(page):
    return ev(
        page,
        """() => {
          const layer = document.querySelector('.rpg-dialog-layer:not([hidden])');
          if (!layer) return null;
          return {
            speaker: layer.querySelector('.rpg-dialog__speaker')?.textContent || '',
            role: layer.querySelector('.rpg-dialog__role')?.textContent || '',
            text: layer.querySelector('.rpg-dialog__text')?.textContent || '',
            meta: [...layer.querySelectorAll('.rpg-dialog__metaitem')].map(n => n.textContent),
            choices: [...layer.querySelectorAll('[data-choice]')].map(n => ({
              id: n.dataset.choice, label: n.textContent,
              focused: document.activeElement === n
            }))
          };
        }""",
    )


def journal_state(page):
    return ev(
        page,
        """() => {
          const j = document.querySelector('.rpg-journal');
          const lists = [...j.querySelectorAll('.rpg-quests')];
          const storyList = lists.find(l => l.textContent.includes('Nặn chén'));
          const oldList = lists.find(l => l.textContent.includes('Lời hẹn bên gốc mai'));
          const readRows = list => list ? [...list.querySelectorAll('.rpg-quest')].map(li => ({
            label: li.querySelector('.rpg-quest__title span:first-child')?.textContent || '',
            status: li.querySelector('.rpg-quest__status')?.textContent || '',
            desc: li.querySelector('.rpg-quest__desc')?.textContent || '',
            done: li.classList.contains('is-done')
          })) : [];
          return {
            text: j?.innerText || '',
            notes: [...j.querySelectorAll('.rpg-journal__note')].map(n => n.textContent),
            stats: [...j.querySelectorAll('.rpg-stat')].map(c => ({
              label: c.querySelector('.rpg-stat__label')?.textContent || '',
              value: c.querySelector('.rpg-stat__value')?.textContent || ''
            })),
            items: [...j.querySelectorAll('.rpg-item')].map(i => ({
              name: i.querySelector('.rpg-item__name')?.textContent || '',
              count: i.querySelector('.rpg-item__count')?.textContent || ''
            })),
            storyRows: readRows(storyList),
            oldRows: readRows(oldList),
            storyNextCount: storyList ? (storyList.innerText.match(/Tiếp theo/g) || []).length : -1
          };
        }""",
    )


def verify_journal(page, label, expected_luck, expect_cup):
    js = journal_state(page)
    details[label] = {
        "notes": js["notes"], "stats": js["stats"], "items": js["items"],
        "storyRows": js["storyRows"], "oldRows": js["oldRows"], "storyNextCount": js["storyNextCount"],
    }
    notes = [normalize(n) for n in js["notes"]]
    # The current expanded route leads with the next objective (Suối Trúc);
    # the fine-print disclaimer about simulated rewards is the final note.
    check(f"{label}: story journal notes present (story plus disclaimer)", len(notes) >= 2, notes)
    note = notes[0]
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", note) if s.strip()]
    folded = [s.casefold() for s in sentences]
    check(f"{label}: post-cup journal has no duplicated sentence", len(folded) == len(set(folded)) and note.count("sẽ mở ở chặng kế tiếp") == 0 and "Chặng Gốm đã xong" not in note, {"note": note, "sentences": sentences})
    check(f"{label}: journal leads with the expanded Suối Trúc objective and route", note.startswith("Đến Suối Trúc, hứng nước ở máng tre.") and "sâu trong núi phía đông bắc" in note and "Chén men ngọc đã nung xong" not in note, note)
    rows = js["storyRows"]
    check(f"{label}: Nặn chén is Xong", len(rows) == 5 and rows[0]["label"] == "Nặn chén" and rows[0]["status"] == "Xong" and rows[0]["done"], rows)
    expected_rows = [("Nặn chén", "Xong"), ("Hứng nước", "Tiếp theo"), ("Pha trà", "Chưa tới"), ("Chọn người mời", "Chưa tới"), ("Trao chén", "Chưa tới")]
    check(f"{label}: expanded story rows show Nặn chén Xong, Hứng nước Tiếp theo, rest Chưa tới", len(rows) == 5 and [(r["label"], r["status"]) for r in rows] == expected_rows and all(not r["done"] for r in rows[1:]) and all(r["desc"] for r in rows), rows)
    check(f"{label}: exactly one Tiếp theo marker after cup", js["storyNextCount"] == 1, js["storyNextCount"])
    stats = {s["label"]: s["value"] for s in js["stats"]}
    check(f"{label}: journal Lộc may is {expected_luck}", stats.get("Lộc may") == str(expected_luck), stats)
    cup_items = [i for i in js["items"] if i["name"] == "Chén men ngọc"]
    check(f"{label}: journal has exactly one Chén men ngọc", len(cup_items) == 1 and cup_items[0]["count"] == "×1", cup_items)
    return js


def test_pottery(browser):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=0.8, reduced_motion="reduce")
    page = ctx.new_page()
    logs = attach_logs(page)
    started = time.time()
    try:
        page.goto(BASE, wait_until="domcontentloaded", timeout=90000)
        wait_ready(page)
        check("pottery: fresh isolated context starts without a save", ev(page, "() => localStorage.getItem('lang-zen-rpg-v1')") is None)
        enter_explore(page)
        base = snap(page)
        details["pottery_initial"] = base
        check("pottery: exploration active on fresh context", base["active"] is True and hook(page)["mode"] == "explore")
        check("pottery: fresh story and old quests start in baseline states", base["state"]["story"] == {"cup": False, "water": False, "brewed": False, "gift": None, "delivered": False, "following": False, "seen": False} and base["state"]["quests"] == {"lixi": "available", "tea": "locked", "harvest": "locked"}, base["state"])

        stand = ev(page, FIND_WHEEL)
        details["wheel_stand"] = stand
        check("pottery: reachable in-room stand spot finds work target", stand.get("ok") is True, stand)
        check("pottery: work target is Bàn xoay, not the nearby door", stand["target"]["kind"] == "work" and stand["target"]["id"] == "pottery" and stand["target"]["label"] == "Bàn xoay" and stand["target"]["verb"] == "Nặn chén men ngọc", stand["target"])

        p0 = prompt_state(page)
        details["prompt_before"] = p0
        check("pottery: prompt shows shaping action, not door hint", "Nặn chén men ngọc" in p0["promptText"] and "Lùi lại" not in p0["promptText"] and "cửa" not in p0["promptText"], p0)
        check("pottery: tracker label is separated from objective before cup", p0["storySep"].strip() == "·" and normalize(p0["storyInner"]).startswith("Gốm & trà · Ghé Gốm Làng Zen.") and not normalize(p0["storyInner"]).startswith("Gốm & tràGhé"), p0)
        frame(page)
        page.screenshot(path=str(EVIDENCE / "pottery-01-station.png"), timeout=90000)

        opened = open_trade(page)
        details["trade_open_cancel"] = opened
        check("pottery: E opens the native pottery dialog", opened["title"] == "Nặn chén men ngọc", opened)
        check("pottery: first range control is focused", opened["active"] == "form1", opened)
        page.keyboard.press("Escape")
        page.wait_for_function("!document.querySelector('dialog.trade-dialog')", timeout=30000)
        page.wait_for_timeout(300)
        sc = snap(page)
        check("pottery: Escape cancels without reward or state change", sc["state"] == base["state"] and sc["active"] and hook(page)["mode"] == "explore", sc["state"])

        ev(page, "() => { const r = window.__LANG_ZEN__.rpg; r.update(performance.now()/1000, 1/60); }")
        opened2 = open_trade(page)
        check("pottery: station reopens after cancel", opened2["title"] == "Nặn chén men ngọc" and opened2["rangeValues"] == [83, 15, 21], opened2)
        frame(page)
        page.screenshot(path=str(EVIDENCE / "pottery-02-dialog-start.png"), timeout=90000)
        # First two sliders only, to capture an in-progress keyboard shot before finishing.
        for _ in range(2):
            page.keyboard.press("Home")
            for _ in range(5):
                page.keyboard.press("PageUp")
            page.keyboard.press("Tab")
        page.wait_for_timeout(150)
        frame(page)
        page.screenshot(path=str(EVIDENCE / "pottery-03-dialog-keyboard.png"), timeout=90000)
        # Third slider: Home + five PageUp, then Enter on the focused finish button.
        page.keyboard.press("Home")
        for _ in range(5):
            page.keyboard.press("PageUp")
        page.wait_for_timeout(250)
        won = ev(
            page,
            """() => {
              const d = document.querySelector('dialog.trade-dialog[data-trade=pottery]');
              return {
                state: d?.dataset.state || '',
                status: d?.querySelector('.trade-note')?.textContent || '',
                values: [...(d?.querySelectorAll('input[type=range]') || [])].map(i => i.valueAsNumber),
                valueTexts: [...(d?.querySelectorAll('input[type=range]') || [])].map(i => i.getAttribute('aria-valuetext')),
                active: document.activeElement?.getAttribute('data-action') || document.activeElement?.tagName,
                finishDisabled: d?.querySelector('[data-action=finish]')?.disabled
              };
            }""",
        )
        details["keyboard_first_win"] = won
        check("pottery: keyboard-only shaping reaches won state", won["state"] == "won", won)
        check("pottery: sliders are 50 and marked Vừa vặn", won["values"] == [50, 50, 50] and won["valueTexts"] == ["Vừa vặn"] * 3, won)
        check("pottery: finish is enabled and focused", won["finishDisabled"] is False and won["active"] == "finish", won)
        frame(page)
        page.screenshot(path=str(EVIDENCE / "pottery-04-dialog-won.png"), timeout=90000)
        page.keyboard.press("Enter")
        page.wait_for_function("!document.querySelector('dialog.trade-dialog')", timeout=30000)
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().dialogOpen === true", timeout=30000)
        page.wait_for_timeout(250)
        s1 = snap(page)
        details["after_first_win"] = s1
        check("pottery: first win grants one cup and 40 luck", s1["state"]["story"]["cup"] is True and s1["state"]["inventory"].get("Chén men ngọc") == 1 and s1["state"]["luck"] == 40, s1["state"])
        check("pottery: old quest states untouched by pottery", s1["state"]["quests"] == base["state"]["quests"], s1["state"]["quests"])
        check("pottery: first win opens RPG completion dialog", s1["dialogOpen"] is True and hook(page)["mode"] == "explore", s1["dialogOpen"])
        d1 = rp_dialog(page)
        details["first_completion_dialog"] = d1
        check("pottery: completion dialog still carries legacy coming-later wording (recorded scope mismatch)", "Suối Trúc và bàn trà sen sẽ mở ở chặng kế tiếp" in d1["text"] and "Đúng dáng rồi!" in d1["text"], d1["text"])
        check("pottery: completion dialog contains no actionable directions to Suối Trúc", all(x not in d1["text"] for x in ["nhấn E", "hãy mang chén đến Suối Trúc", "hứng nước ở máng tre"]), d1["text"])
        check("pottery: first completion meta shows one cup and +40", d1["meta"] == ["Chén men ngọc", "+40 lộc may"], d1["meta"])
        p1 = prompt_state(page)
        details["prompt_after_win"] = p1
        check("pottery: tracker label is separated and shows expanded Suối Trúc objective", p1["storySep"].strip() == "·" and normalize(p1["storyInner"]).startswith("Gốm & trà · Đến Suối Trúc, hứng nước ở máng tre.") and not normalize(p1["storyInner"]).startswith("Gốm & tràĐến"), p1)
        frame(page)
        page.screenshot(path=str(EVIDENCE / "pottery-05-first-completion.png"), timeout=90000)
        page.keyboard.press("Enter")  # primary choice is focused after opening
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().dialogOpen === false", timeout=30000)
        page.wait_for_timeout(200)

        page.keyboard.press("q")
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().journalOpen === true", timeout=30000)
        page.wait_for_timeout(250)
        frame(page)
        page.screenshot(path=str(EVIDENCE / "pottery-06-postcup-journal.png"), timeout=90000)
        js1 = verify_journal(page, "post-cup journal", 40, True)
        check("post-cup journal: old quests still baseline", [(r["label"], r["status"]) for r in js1["oldRows"]] == [("Lời hẹn bên gốc mai", "Có thể nhận"), ("Ấm trà chiều cuối năm", "Chưa mở"), ("Lộc xuân đủ đầy", "Chưa mở")], js1["oldRows"])
        saved1 = json.loads(ev(page, "() => localStorage.getItem('lang-zen-rpg-v1')"))
        details["saved_after_first_win"] = saved1
        check("pottery: save includes story, cup and luck", saved1 == s1["state"] and saved1["story"]["cup"] is True and saved1["inventory"]["Chén men ngọc"] == 1 and saved1["luck"] == 40, saved1)
        page.keyboard.press("Escape")
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().journalOpen === false", timeout=30000)
        check("pottery: closing journal stays in exploration", snap(page)["active"] and hook(page)["mode"] == "explore")

        page.reload(wait_until="domcontentloaded", timeout=90000)
        wait_ready(page)
        sr = snap(page)
        details["after_reload"] = sr
        check("reload: saved story/luck/inventory persist", sr["state"] == saved1, sr["state"])
        enter_explore(page)
        aimed = aim_at_wheel(page, stand["stand"], stand["wheel"])
        details["after_reload_target"] = aimed["target"]
        check("reload: wheel remains a distinct work target with replay verb", aimed["target"] and aimed["target"]["kind"] == "work" and aimed["target"]["id"] == "pottery" and aimed["target"]["label"] == "Bàn xoay" and aimed["target"]["verb"] == "Ngắm chén · Nặn lại", aimed["target"])
        page.wait_for_timeout(250)
        pr = prompt_state(page)
        check("reload: prompt shows replay action, not door hint", "Ngắm chén · Nặn lại" in pr["promptText"] and "Lùi lại" not in pr["promptText"], pr)
        check("reload: tracker separator and expanded Suối Trúc objective persist", normalize(pr["storyInner"]).startswith("Gốm & trà · Đến Suối Trúc, hứng nước ở máng tre.") and not normalize(pr["storyInner"]).startswith("Gốm & tràĐến"), pr)
        page.keyboard.press("q")
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().journalOpen === true", timeout=30000)
        page.wait_for_timeout(250)
        frame(page)
        page.screenshot(path=str(EVIDENCE / "pottery-07-after-reload-journal.png"), timeout=90000)
        verify_journal(page, "journal after reload", 40, True)
        page.keyboard.press("Escape")
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().journalOpen === false", timeout=30000)

        ev(page, "() => { const r = window.__LANG_ZEN__.rpg; r.update(performance.now()/1000, 1/60); }")
        open_trade(page)
        keyboard_shape_and_finish(page, "pottery replay")
        s2 = snap(page)
        details["after_replay"] = s2
        d2 = rp_dialog(page)
        details["replay_completion_dialog"] = d2
        check("replay: no duplicate luck, cup, or inventory", s2["state"] == saved1 and s2["state"]["luck"] == 40 and s2["state"]["inventory"].get("Chén men ngọc") == 1, s2["state"])
        check("replay: dialog is the retry acknowledgement, not another reward", "vẫn đạt dáng đẹp" in d2["text"] and d2["meta"] == ["Đã có Chén men ngọc"] and all("+40" not in m for m in d2["meta"]), d2)
        saved2 = json.loads(ev(page, "() => localStorage.getItem('lang-zen-rpg-v1')"))
        check("replay: persisted state still has one reward only", saved2 == saved1 and saved2["luck"] == 40 and saved2["inventory"]["Chén men ngọc"] == 1, saved2)
        page.keyboard.press("Enter")
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().dialogOpen === false", timeout=30000)
        page.keyboard.press("q")
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().journalOpen === true", timeout=30000)
        page.wait_for_timeout(200)
        frame(page)
        page.screenshot(path=str(EVIDENCE / "pottery-08-replay-journal.png"), timeout=90000)
        verify_journal(page, "journal after replay", 40, True)
        details["pottery_console"] = logs
        errors = [x for x in logs if x["type"] in ("error", "pageerror")]
        check("pottery: no browser errors or uncaught exceptions", len(errors) == 0, errors)
        print(f"pottery pass completed in {time.time()-started:.1f}s; console warnings={len([x for x in logs if x['type']=='warning'])}", flush=True)
    finally:
        ctx.close()


NPCS = {"baTu": (-2.75, 5.15), "coUt": (-3.8, 14.8), "ongBay": (-15.8, 7.6)}


def aim_try(page, px, pz, target):
    return ev(
        page,
        """([x, z, [tx, ty, tz]]) => {
          const r = window.__LANG_ZEN__.rpg;
          r.teleport(x, z, Math.atan2(x - tx, z - tz), Math.atan2(ty - 1.68, Math.hypot(x - tx, z - tz)));
          r.update(performance.now() / 1000, 1 / 60);
          return r.getSnapshot();
        }""",
        [px, pz, target],
    )


def npc_talk(page, npc_id, base_pos, stand):
    live = ev(page, "(id) => { const w = window.__LANG_ZEN__.world.npcs[id].position; return [w.x, w.z]; }", npc_id)
    sx = stand[0] + (live[0] - base_pos[0])
    sz = stand[1] + (live[1] - base_pos[1])
    s = aim_try(page, sx, sz, [live[0], 1.55, live[1]])
    t = s["target"]
    check(f"old quest: target {npc_id}", t and t.get("kind") == "npc" and t.get("id") == npc_id, {"live": live, "stand": [sx, sz], "target": t, "pos": s["position"]})
    page.keyboard.press("e")
    page.wait_for_timeout(420)
    check(f"old quest: {npc_id} dialog opens", snap(page)["dialogOpen"] is True)
    beats = []
    for _ in range(14):
        if not snap(page)["dialogOpen"]:
            break
        beat = ev(
            page,
            """() => {
              const l = document.querySelector('.rpg-dialog-layer:not([hidden])');
              return {
                speaker: l?.querySelector('.rpg-dialog__speaker')?.textContent || '',
                text: l?.querySelector('.rpg-dialog__text')?.textContent || '',
                choices: [...(l?.querySelectorAll('.rpg-dialog__choices button') || [])].map(b => b.textContent)
              };
            }""",
        )
        beats.append(beat)
        ev(
            page,
            """() => {
              const l = document.querySelector('.rpg-dialog-layer:not([hidden]) .rpg-dialog__choices');
              (l?.querySelector('.rpg-btn--primary') || l?.querySelector('button'))?.click();
            }""",
        )
        page.wait_for_timeout(380)
    out = snap(page)
    check(f"old quest: {npc_id} conversation completes and returns to play", out["dialogOpen"] is False and out["active"] is True, beats[-1] if beats else {})
    print(f"  talked to {npc_id}: {len(beats)} beats; final choices={beats[-1]['choices'] if beats else []}", flush=True)
    return out, beats


def visible_envelopes(page):
    return ev(
        page,
        "() => window.__LANG_ZEN__.rpg.envelopes.filter(e => e.group.visible).map(e => ({ id: e.def.id, pos: e.group.position.toArray(), picked: window.__LANG_ZEN__.rpg.getSnapshot().state.picked.includes(e.def.id) }))",
    )


def pick_one(page):
    for e in visible_envelopes(page):
        if e["picked"]:
            continue
        ex, ey, ez = e["pos"]
        length = math.hypot(ex, ez) or 1.0
        k = (length + 3.4) / length
        s = aim_try(page, ex * k, ez * k, [ex, ey, ez])
        t = s["target"]
        if not (t and t.get("kind") == "lixi" and t.get("id") == e["id"]):
            continue
        page.keyboard.press("e")
        page.wait_for_timeout(600)
        s2 = snap(page)
        if e["id"] in s2["state"]["picked"]:
            print(f"  picked {e['id']}; total={len(s2['state']['picked'])}, luck={s2['state']['luck']}", flush=True)
            return s2
    return None


def test_old_quest(browser):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=0.7, reduced_motion="reduce")
    page = ctx.new_page()
    logs = attach_logs(page)
    started = time.time()
    try:
        page.goto(BASE, wait_until="domcontentloaded", timeout=90000)
        wait_ready(page)
        enter_explore(page)
        initial = snap(page)
        s, beats = npc_talk(page, "baTu", NPCS["baTu"], (-2.75, 7.9))
        check("old quest: Bà Tư accepts first quest", s["state"]["quests"]["lixi"] == "active" and s["state"]["story"]["cup"] is False, s["state"]["quests"])
        for i in range(3):
            picked = pick_one(page)
            check(f"old quest: envelope {i+1} picked", picked is not None)
        s = snap(page)
        check("old quest: three envelopes make first quest ready", s["state"]["quests"]["lixi"] == "ready" and len(s["state"]["picked"]) == 3, s["state"]["quests"])
        luck_before = s["state"]["luck"]
        s, _ = npc_talk(page, "baTu", NPCS["baTu"], (-2.75, 7.9))
        check("old quest: Bà Tư reward advances to Cô Út", s["state"]["quests"]["lixi"] == "done" and s["state"]["quests"]["tea"] == "available" and s["state"]["inventory"].get("Giỏ quà Tết") == 1 and s["state"]["luck"] == luck_before + 100, {"quests": s["state"]["quests"], "luck": [luck_before, s["state"]["luck"]], "inventory": s["state"]["inventory"]})
        tea_before = s["state"]["inventory"].get("Ấm trà sen", 0)
        s, _ = npc_talk(page, "coUt", NPCS["coUt"], (-2.3, 12.9))
        tea_after_gift = s["state"]["inventory"].get("Ấm trà sen", 0)
        check("old quest: Cô Út gives the old tea quest", s["state"]["quests"]["tea"] == "active" and tea_after_gift == tea_before + 1, {"quests": s["state"]["quests"], "tea_count_before": tea_before, "tea_count_after": tea_after_gift, "inventory": s["state"]["inventory"]})
        luck_before = s["state"]["luck"]
        s, _ = npc_talk(page, "ongBay", NPCS["ongBay"], (-13.8, 5.8))
        tea_after_delivery = s["state"]["inventory"].get("Ấm trà sen", 0)
        check("old quest: Ông Bảy receives old tea and opens harvest", s["state"]["quests"]["tea"] == "done" and s["state"]["quests"]["harvest"] == "available" and tea_after_delivery == tea_after_gift - 1 and s["state"]["inventory"].get("Thẻ lời chúc bình an") == 1 and s["state"]["luck"] == luck_before + 80, {"quests": s["state"]["quests"], "luck": [luck_before, s["state"]["luck"]], "tea_count_before": tea_after_gift, "tea_count_after": tea_after_delivery, "inventory": s["state"]["inventory"]})
        s, _ = npc_talk(page, "baTu", NPCS["baTu"], (-2.75, 7.9))
        check("old quest: Bà Tư opens eight-envelope harvest", s["state"]["quests"]["harvest"] == "active", s["state"]["quests"])
        for i in range(5):
            picked = pick_one(page)
            check(f"old quest: extra envelope {i+4} picked", picked is not None)
        s = snap(page)
        check("old quest: eight envelopes make harvest ready", len(s["state"]["picked"]) == 8 and s["state"]["quests"]["harvest"] == "ready", s["state"]["quests"])
        luck_before = s["state"]["luck"]
        s, _ = npc_talk(page, "baTu", NPCS["baTu"], (-2.75, 7.9))
        details["old_quest_final"] = s
        check("old quest: all three legacy quests finish with rewards intact", set(s["state"]["quests"].values()) == {"done"} and s["state"]["inventory"].get("Bao lộc đầu năm") == 1 and s["state"]["luck"] == luck_before + 200, {"quests": s["state"]["quests"], "luck": [luck_before, s["state"]["luck"]], "inventory": s["state"]["inventory"]})
        check("old quest: full legacy path does not alter pottery story", s["state"]["story"] == initial["state"]["story"] and "Chén men ngọc" not in s["state"]["inventory"], s["state"]["story"])

        page.keyboard.press("q")
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().journalOpen === true", timeout=30000)
        page.wait_for_timeout(250)
        frame(page)
        page.screenshot(path=str(EVIDENCE / "old-quest-journal.png"), timeout=90000)
        js = journal_state(page)
        details["old_quest_journal"] = {"oldRows": js["oldRows"], "storyRows": js["storyRows"], "notes": js["notes"], "stats": js["stats"]}
        check("old quest: journal marks all three legacy quests completed", len(js["oldRows"]) == 3 and all(r["status"] == "Hoàn thành" and r["done"] for r in js["oldRows"]), js["oldRows"])
        check("old quest: new story remains pre-cup in journal", js["storyRows"][0]["status"] == "Tiếp theo" and all(r["status"] == "Chưa tới" for r in js["storyRows"][1:]), js["storyRows"])
        page.keyboard.press("Escape")
        page.wait_for_function("window.__LANG_ZEN__.rpg.getSnapshot().journalOpen === false", timeout=30000)
        saved = json.loads(ev(page, "() => localStorage.getItem('lang-zen-rpg-v1')"))
        check("old quest: save contains completed old path and untouched story", saved == s["state"] and set(saved["quests"].values()) == {"done"} and saved["story"]["cup"] is False, saved["quests"])

        page.reload(wait_until="domcontentloaded", timeout=90000)
        wait_ready(page)
        sr = snap(page)
        check("old quest: reload preserves all legacy progress, rewards, and story", sr["state"] == saved, sr["state"]["quests"])
        details["old_quest_console"] = logs
        errors = [x for x in logs if x["type"] in ("error", "pageerror")]
        check("old quest: no browser errors or uncaught exceptions", len(errors) == 0, errors)
        print(f"old quest pass completed in {time.time()-started:.1f}s; console warnings={len([x for x in logs if x['type']=='warning'])}", flush=True)
    finally:
        ctx.close()


def test_legacy_save_migration(browser):
    # loadState intentionally keeps only real envelope IDs, so use real IDs
    # here rather than invented ones (which are dropped by the baseline too).
    legacy = {"picked": ["lixi-1", "lixi-2"], "inventory": {"Vật phẩm cũ": 2}, "luck": 321,
              "quests": {"lixi": "active", "tea": "locked", "harvest": "locked"}}
    ctx = browser.new_context(viewport={"width": 900, "height": 700}, reduced_motion="reduce")
    ctx.add_init_script(
        "localStorage.setItem('lang-zen-rpg-v1', " + json.dumps(json.dumps(legacy, ensure_ascii=False)) + ");"
    )
    page = ctx.new_page()
    logs = attach_logs(page)
    try:
        page.goto(BASE, wait_until="domcontentloaded", timeout=90000)
        wait_ready(page)
        s = snap(page)
        details["legacy_save_load"] = s["state"]
        check("migration: old save without story loads with old progress intact", s["state"]["picked"] == legacy["picked"] and s["state"]["inventory"] == legacy["inventory"] and s["state"]["luck"] == 321 and s["state"]["quests"] == legacy["quests"], s["state"])
        check("migration: missing story gets safe initial story defaults", s["state"]["story"] == {"cup": False, "water": False, "brewed": False, "gift": None, "delivered": False, "following": False, "seen": False}, s["state"]["story"])
        errors = [x for x in logs if x["type"] in ("error", "pageerror")]
        check("migration: no browser errors or uncaught exceptions", len(errors) == 0, errors)
        details["migration_console"] = logs
    finally:
        ctx.close()


def write_artifacts():
    tag = "-".join(sys.argv[1:]) if sys.argv[1:] else "all"
    results = EVIDENCE / f"pottery-e2e-results-{tag}.json"
    report = EVIDENCE / f"pottery-e2e-report-{tag}.md"
    results.write_text(
        json.dumps({"base": BASE, "checks": checks, "details": details}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    lines = ["# Trade slice isolated browser verification", "", f"Target: {BASE}", f"Phases: {tag}", "", "## Checks", ""]
    for c in checks:
        lines.append(f"- {'PASS' if c['pass'] else 'FAIL'} — {c['name']}")
    lines += ["", "## Console", ""]
    for key in ("pottery_console", "old_quest_console", "migration_console"):
        rows = details.get(key, [])
        lines.append(f"- {key}: {len(rows)} warning/error entries")
        for row in rows:
            lines.append(f"  - {row['type']}: {normalize(row['text'])[:300]}")
    lines += ["", f"Total checks: {len(checks)}", ""]
    report.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {results.name} and {report.name}", flush=True)


def main():
    phases = set(sys.argv[1:]) or {"pottery", "old-quest", "migration"}
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="chrome",
            headless=True,
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
        )
        try:
            if "pottery" in phases:
                test_pottery(browser)
            if "old-quest" in phases:
                test_old_quest(browser)
            if "migration" in phases:
                test_legacy_save_migration(browser)
            write_artifacts()
            print(f"ALL {len(checks)} CHECKS PASSED", flush=True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
