"""가면 회의 시리즈 빌더: 회차 데이터(epN.py의 EP) → 시나리오 JSON + 설계안 docx."""
import json, sys, importlib, os
sys.path.insert(0, os.path.dirname(__file__))

def P(speaker, line):
    return {"speaker": speaker, "line": line}

def build_json(E):
    chars = []
    for c in E["characters"]:
        ch = {
            "id": c["id"], "role": c["role"], "name": c["name"], "isCulprit": c.get("culprit", False),
            "minPlayers": c["minPlayers"],
            "thought": c["thought"],
            "personalityType": c.get("tone", ""),
            "personalityDescription": c["tone"],
            "publicInfo": c["publicInfo"], "detailInfo": c["detailInfo"],
            "secretLayers": [
                {"layer": 1, "type": "action", "content": c["L1"]},
                {"layer": 2, "type": "stake", "content": c["L2"]},
            ],
            "cooperationIncentive": c["coop"], "competitionIncentive": c["comp"],
            "ownedPhase2Clues": [x["id"] for x in E["phase2"] if x["owner"] == c["id"]],
            "adlibIntro": c["intro"],
            "adlibLines": [{"trigger": t, "line": l} for t, l in c["adlib"]],
            "epilogueCard": {"revealed": c["epilogue"][0], "hidden": c["epilogue"][1]},
            "secretRevealClueId": c["revealClue"],
        }
        if c.get("npc"):
            ch["npcCard"] = c["npc"]
        chars.append(ch)

    def clue(x, phase):
        out = {"id": x["id"], "title": x["title"], "location": x.get("location", "현장"), "owner": x.get("owner"),
               "content": x["content"], "implication": x.get("implication", ""), "apCost": x.get("ap", 1)}
        for k in ("isCriticalClue", "npcMode", "revealPolicy"):
            if x.get(k) is not None:
                out[k] = x[k]
        if x.get("combo"):
            out["unlockType"] = "combo"
            out["requiresClueIds"] = x["combo"]
            out["unlockNote"] = x.get("unlockNote", "두 단서를 모두 볼 수 있어야 조합할 수 있습니다.")
        else:
            out["unlockType"] = "manual_reveal_by_player" if x.get("revealPolicy") == "ownerOnly" else "auto"
        return out

    s = {
        "scenarioId": E["id"], "schemaVersion": "1.2", "contentType": "murder", "published": False,
        "series": "가면 회의 · 사상가 머더미스터리",
        "unit": E["unit"],
        "meta": {
            "title": E["title"], "subtitle": E["subtitle"], "unit": E["unit"],
            "learningObjective": E["objective"], "themes": E["themes"],
            "supportedPlayerCounts": [3, 4, 5], "estimatedMinutes": 90, "language": "ko",
            "phaseDurationMinutes": {"phase1": 15, "phase2": 20},
        },
        "prologue": {"sharedText": E["world"], "incidentStart": E.get("incidentStart", ""), "incidentEnd": E.get("incidentEnd", "")},
        "introCases": E["introCases"],
        "narration": {
            "opening": E["opening"],
            "phase1Intro": {"title": "1차 낭독 대본 — 가면 쓰기", "lines": E["read1"]},
            "phase2Intro": {"title": "2차 낭독 대본 — 심층 대질", "lines": E["read2"]},
        },
        "firstThought": {"question": E["verdictQuestion"], "options": [{"id": v["id"], "label": v["label"]} for v in E["verdicts"]]},
        "characters": chars,
        "npcs": E["npcs"],
        "clues": {
            "phase1": {"label": "1단계 · 현장 수색", "apPerPlayer": 2, "apBonusFor3Players": 1,
                       "apByPlayerCount": {"3": 3, "4": 2, "5": 2}, "teamBonusByPlayerCount": {"4": 1},
                       "items": [clue(x, "phase1") for x in E["phase1"]]},
            "phase2": {"label": "2단계 · 심층 대질", "apPerPlayer": 2, "apBonusFor3Players": 0,
                       "apByPlayerCount": {"3": 2, "4": 2, "5": 2}, "ownerCanSelfReveal": True,
                       "unlockCondition": "phase1_completed",
                       "items": [clue(x, "phase2") for x in E["phase2"]]},
        },
        "clueDesignNote": "공용 단서 8개 + 특별시트 A(진실)·B(레드헤링) + NPC 조사 카드. 2단계는 배역별 소유 단서 2개(소유자는 무료로 스스로 공개 가능, ownerOnly는 소유자만 공개). NPC가 된 배역의 단서는 npcMode에 따라 조사 카드(investigation)나 L2 비밀 증거(keyEvidence)로 바뀐다.",
        "truth": E["truth"],
        "timeline": [{"time": t, "event": e} for t, e in E["timeline"]],
        "resolutionPhase": {
            "steps": [
                {"id": "accusation", "prompt": E.get("accusePrompt", "범인을 지목하세요."), "type": "single_select",
                 "hint": "확보한 단서와 NPC 진술을 근거로 지목하세요. 지목이 끝나면 진상이 공개되고 판결로 넘어갑니다.",
                 "options": E["accuseOptions"] + ["unknown"]},
                {"id": "verdict", "prompt": E["verdictQuestion"], "type": "single_select",
                 "note": "진상을 알게 된 지금, 마을(도시)의 결정을 과반으로 정합니다. 사상가 렌즈 카드를 펼쳐 근거로 삼아 토론하세요.",
                 "options": E["verdicts"]},
            ],
            "trackedMetrics": ["accusationCorrect", "specialA_found", "verdictMajority", "cluesSharedCount", "npcSecretsOpened"],
        },
        "endings": E["endings"],
        "reflectionPrompts": E["reflection"],
    }
    # 검증
    ids = {c["id"] for c in s["clues"]["phase1"]["items"] + s["clues"]["phase2"]["items"]}
    npc_ids = {c["id"] for c in chars if c.get("npcCard")} | {n["id"] for n in s["npcs"]}
    for n in [c["npcCard"] | {"id": c["id"]} for c in chars if c.get("npcCard")] + s["npcs"]:
        if n.get("investigationClueId"):
            assert n["investigationClueId"] in ids, (n["id"], n["investigationClueId"])
        for k in n["keys"]:
            for cid in k.get("clueIds", []):
                assert cid in ids, (n["id"], cid)
            for sec in k.get("npcSecrets", []):
                assert sec.split(":")[0] in npc_ids, (n["id"], sec)
    for x in s["clues"]["phase1"]["items"] + s["clues"]["phase2"]["items"]:
        for r in x.get("requiresClueIds", []):
            assert r in ids, (x["id"], r)
    for c in chars:
        assert c["secretRevealClueId"] in ids, c["id"]
    for e in s["endings"]:
        for cid in e["when"].get("cluesFound", []):
            assert cid in ids, (e["id"], cid)
        for alt in e["when"].get("revealed", []):
            for a in alt.split("|"):
                assert a in ids or a.split(":")[0] in npc_ids, (e["id"], a)
    assert sum(1 for e in s["endings"] if e["when"].get("fallback")) == 1
    def walk(x):
        if isinstance(x, list):
            for v in x:
                assert not isinstance(v, list)
                walk(v)
        elif isinstance(x, dict):
            for v in x.values():
                walk(v)
    walk(s)
    return s


def build_docx(E, path):
    from docx import Document
    from docx.shared import Pt
    from docx.oxml.ns import qn
    d = Document()
    st = d.styles["Normal"]
    st.font.name = "맑은 고딕"
    st.element.rPr.rFonts.set(qn("w:eastAsia"), "맑은 고딕")
    st.font.size = Pt(10)
    for name in ("Heading 1", "Heading 2", "Heading 3", "Title"):
        d.styles[name].font.name = "맑은 고딕"
        d.styles[name].element.rPr.rFonts.set(qn("w:eastAsia"), "맑은 고딕")
    name = {c["id"]: c["name"] for c in E["characters"]} | {n["id"]: n["name"] for n in E["npcs"]}
    sp = lambda s: name.get(s, s)

    from docx.shared import Cm
    def table(rows, header):
        t = d.add_table(rows=1, cols=len(header))
        t.style = "Table Grid"
        for i, h in enumerate(header):
            t.rows[0].cells[i].text = h
            for r in t.rows[0].cells[i].paragraphs[0].runs:
                r.bold = True
        for row in rows:
            cells = t.add_row().cells
            for i, v in enumerate(row):
                cells[i].text = str(v)
        if len(header) == 2:
            t.autofit = False
            for r in t.rows:
                r.cells[0].width = Cm(3.2)
                r.cells[1].width = Cm(13.3)
        d.add_paragraph()

    d.add_heading(f"가면 회의 {E['epNo']}회차 설계안 — 《{E['title']}》", 0)
    d.add_paragraph(f"{E['thinkers']} · {E['subtitle']}")
    d.add_paragraph(f"시나리오 ID: {E['id']} · 3~5인 선택형 · 2차시 블록(약 90분)")

    d.add_heading("1. 개요 · 학습 목표 연계", 1)
    table([["다루는 개념", E["concepts"]], ["학습 목표", E["objective"]], ["성취기준", "담당 과목 2022 개정 교육과정 코드 기입 필요"],
           ["설계 핵심", E["designCore"]], ["판결 질문", E["verdictQuestion"]]], ["항목", "내용"])
    d.add_heading("MASK 흐름과 앱 화면", 2)
    table([["M 사건 만나기", "대기실: 세계관 카드 · 오프닝 내레이션 · 처음 생각(비공개)"],
           ["A 가면 쓰기", "캐릭터 브리핑 · 자기소개 낭독 · 1차 낭독 대본"],
           ["S 탐문하기", "1단계 현장 수색(공용 8 + 특별시트 + NPC 조사 카드) → 2차 낭독 → 2단계 심층 대질(소유 단서 · NPC에게 단서 내밀기)"],
           ["K 가면 벗기", "지목 → 진상 공개 → 사상가 렌즈 카드 → 과반 판결 → 엔딩 → 처음/나중 생각 비교 · 성찰"]], ["단계", "앱에서"])

    d.add_heading("2. 세계관 · 오프닝", 1)
    d.add_paragraph(E["world"])
    for c in E["introCases"]:
        d.add_paragraph(f"[{c['title']}] {c['text']}  — {c['concept']}")
    d.add_heading("오프닝 내레이션", 2)
    for l in E["opening"]:
        d.add_paragraph(f"{sp(l['speaker'])}: {l['line']}")
    d.add_heading("진상 (진행자용)", 2)
    d.add_paragraph(E["truth"])
    table([[t, e] for t, e in E["timeline"]], ["시각", "일"])

    d.add_heading("3. 캐릭터 프로필", 1)
    table([[c["name"], c["role"], {3: "고정", 4: "4인부터", 5: "5인만"}[c["minPlayers"]] + (" · 범인" if c.get("culprit") else ""), c["thought"], c["tone"]] for c in E["characters"]],
          ["인물", "역할", "배역", "사상 쪽", "연기 톤"])
    for c in E["characters"]:
        d.add_heading(f"{c['name']} — {c['role']}", 3)
        table([["공개 정보", c["publicInfo"]], ["상세 정보", c["detailInfo"]], ["비밀 L1", c["L1"]], ["비밀 L2", c["L2"]],
               ["협력 유인", c["coop"]], ["경쟁 유인", c["comp"]]], ["항목", "내용"])
    d.add_heading("인원별 배역과 NPC", 2)
    for n in (3, 4, 5):
        pl = [c["name"] for c in E["characters"] if c["minPlayers"] <= n]
        npc = [c["name"] for c in E["characters"] if c["minPlayers"] > n] + [x["name"] for x in E["npcs"]]
        d.add_paragraph(f"{n}인: 플레이어 {', '.join(pl)} / NPC {', '.join(npc)}")
    rows = []
    allnpc = [(c["name"], c["npc"]) for c in E["characters"] if c.get("npc")] + [(x["name"], x) for x in E["npcs"]]
    for nm, n in allnpc:
        ks = {k["level"]: k for k in n["keys"]}
        def keytxt(k):
            labels = [next((x["title"] for x in E["phase1"] + E["phase2"] if x["id"] == cid), cid) for cid in k.get("clueIds", [])]
            labels += [f"{sp(s.split(':')[0])}의 {'첫' if s.endswith('1') else '두'} 번째 비밀" for s in k.get("npcSecrets", [])]
            return " 또는 ".join(labels) + " → " + k["secret"]
        inv = next((x["title"] for x in E["phase1"] + E["phase2"] if x["id"] == n.get("investigationClueId")), "-")
        rows.append([nm, n["publicStatement"], inv, keytxt(ks[1]), keytxt(ks[2]), n["evade"]])
    table(rows, ["NPC", "공개 진술", "조사 카드", "1차 열쇠 → L1", "2차 열쇠 → L2", "회피 대사"])

    d.add_heading("4. 1·2차 낭독 대본", 1)
    d.add_heading("1차 낭독 (가면 쓰기 · 1단계 시작 전)", 2)
    for l in E["read1"]:
        d.add_paragraph(f"{sp(l['speaker'])}: {l['line']}")
    d.add_heading("2차 낭독 (심층 대질 시작 전)", 2)
    for l in E["read2"]:
        d.add_paragraph(f"{sp(l['speaker'])}: {l['line']}")

    d.add_heading("5. 자기소개 · 즉흥 대사", 1)
    for c in E["characters"]:
        d.add_heading(c["name"], 3)
        d.add_paragraph(f"자기소개: “{c['intro']}”")
        for t, l in c["adlib"]:
            d.add_paragraph(f"· {t}: “{l}”")

    d.add_heading("6. Phase 1 — 현장 수색", 1)
    d.add_paragraph("AP: 3인 1인 3AP(총 9) · 4인 1인 2AP + 모둠 보너스 1(방장, 총 9) · 5인 1인 2AP(총 10). 단서 1건당 1AP.")
    table([[x["title"], x.get("location", ""), x["content"], x.get("implication", "")] for x in E["phase1"]], ["단서", "위치/유형", "내용", "의미"])
    d.add_heading("7. Phase 2 — 심층 대질", 1)
    d.add_paragraph("AP: 1인 2AP. 소유자는 자기 단서를 무료로 스스로 공개할 수 있고, 다른 사람은 1AP로 캐물어 확인한다. '소유자만 공개' 단서는 소유자가 정하지 않으면 열리지 않는다. NPC에게는 AP 없이 단서를 내밀 수 있다(NPC당 모둠 오답 2회까지).")
    mode = {"investigation": "NPC일 때 1단계 조사 카드", "keyEvidence": "NPC일 때 L2 비밀의 증거"}
    table([[sp(x["owner"]), x["title"], x["content"], ("소유자만 공개" if x.get("revealPolicy") == "ownerOnly" else "") + (" · " + mode[x["npcMode"]] if x.get("npcMode") else "")] for x in E["phase2"]],
          ["소유", "단서", "내용", "비고"])

    d.add_heading("8. 판결과 멀티엔딩", 1)
    table([[v["short"], v["label"], v["detail"], f"{v['lens']['thinker']}: {v['lens']['text']}"] for v in E["verdicts"]], ["안", "판결안", "내용", "사상가 렌즈"])
    table([[e["title"], e["conditionText"], e["message"], e.get("insight", "")] for e in E["endings"]], ["엔딩", "조건", "메시지", "남는 질문"])

    d.add_heading("9. 개인 에필로그 카드", 1)
    for c in E["characters"]:
        d.add_paragraph(f"{c['name']} — 비밀이 드러났을 때: {c['epilogue'][0]}")
        d.add_paragraph(f"{c['name']} — 끝까지 숨겼을 때: {c['epilogue'][1]}")

    d.add_heading("10. 가면 벗기 성찰 프롬프트", 1)
    for i, r in enumerate(E["reflection"], 1):
        d.add_paragraph(f"{i}. {r}")
    d.add_paragraph(f"처음 생각/나중 생각: {E['verdictQuestion']} (게임 전 비공개 기록 → 결과 화면에서 다시 작성해 비교)")
    d.save(path)


if __name__ == "__main__":
    out_json, out_doc = sys.argv[1], sys.argv[2]
    for mod in sys.argv[3:]:
        E = importlib.import_module(mod).EP
        s = build_json(E)
        json.dump(s, open(os.path.join(out_json, f"{E['id']}.json"), "w"), ensure_ascii=False, indent=2)
        build_docx(E, os.path.join(out_doc, f"가면회의_{E['epNo']}회차_{E['title'].replace(' ', '')}_설계안.docx"))
        print("ok", E["id"])
