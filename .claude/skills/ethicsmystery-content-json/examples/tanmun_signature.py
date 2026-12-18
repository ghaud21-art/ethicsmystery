# 탐문 수사 2.0 「서명만 했을 뿐」 시나리오 JSON 생성기
# 실행: python3 -I .claude/skills/ethicsmystery-content-json/examples/tanmun_signature.py
# 출력: public/scenarios/tanmun2_signature_01.json, docs/tanmun2_signature_01(서명만 했을 뿐).json
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
SID = 'tanmun2_signature_01'


def rect(x, y, w, h):
    return {'x': x, 'y': y, 'w': w, 'h': h}


clues = [
    # ── 307호 ──
    {'id': 'c_body', 'title': '한순자 할머니의 상태', 'sensitive': True, 'image': 'clue_body.png',
     'content': '얼굴과 목이 붉게 달아올라 있고 이불은 발치로 밀려 나 있다. 외상이나 몸싸움 흔적은 없다. 검안의 소견: 고체온과 탈수가 의심되며, 사망 추정 시각은 8월 14일 새벽 3시~5시.',
     'hint': '누군가 해친 흔적이 있는지부터 보세요. 없다면, 무엇이 사람을 이렇게 만들었을까요?'},
    {'id': 'c_aircon', 'title': '멈춘 에어컨', 'image': 'clue_aircon.png',
     'content': '벽걸이 에어컨에 "점검 중 — 사용 금지" 테이프가 붙어 있다. 리모컨 옆 메모: "8/5 고장 신고함 — 이수진".',
     'hint': '8월 5일에 신고했는데 14일까지 그대로였습니다. 그 사이 신고서는 누구 손을 거쳤을까요?'},
    {'id': 'c_fan', 'title': '선풍기와 물수건',
     'content': '머리맡 선풍기는 "약"으로 돌아가고 있다. 침대 옆 대야에는 미지근해진 물수건이 담겨 있다. 누군가 밤사이 할머니를 돌본 흔적이다.'},
    {'id': 'c_thermo', 'title': '방 온습도계 기록',
     'content': '8월 14일 기록 — 00:00 32.6℃ / 02:30 33.8℃(최고) / 05:00 33.1℃. 실내 적정 온도를 한참 넘는다.'},
    {'id': 'c_bell', 'title': '호출벨 기록',
     'content': '307호 호출벨 — 8월 14일 00:02 호출, 00:05 응답(박미정). 그 뒤로는 호출이 없다.',
     'hint': '자정에 누군가 이 방에 들어왔습니다. 그 뒤에도 누가 들어왔을까요?'},
    # ── 간호 스테이션 ──
    {'id': 'c_patrol_log', 'title': '야간 순찰 일지',
     'content': '8월 13~14일 3층 순찰 — 00:00 "307 이상 없음", 02:00 "307 이상 없음", 04:00 "307 이상 없음". 모두 박미정 서명. 세 줄의 필체와 펜 색이 똑같고 글씨가 유난히 반듯하다.',
     'hint': '정말 세 번 다 돌았을까요? 같은 시각에 다른 곳에 있었다는 기록이 있는지 찾아보세요.'},
    {'id': 'c_fall_report', 'title': '1층 112호 낙상 사고 보고서',
     'content': '8월 14일 01:45 1층 112호 입소자 침대 옆 낙상. 응급 처치와 보호자 연락까지 02:40 완료. 작성·처리자: 박미정.',
     'hint': '01:45~02:40에 박미정 선생님은 어디에 있었나요? 순찰 일지와 맞춰 보세요.'},
    {'id': 'c_nursing_note', 'title': '간호 기록지 (8월 9일)',
     'content': '307호 한순자 — 체온 37.8℃, 식사량 절반. "방 이동 건의(이수진) → 보호자 동의 후 진행". 서명: 정혜원(간호팀장).',
     'hint': '닷새 전에 이미 이상 신호가 있었습니다. 방을 옮기자는 건의는 왜 멈췄을까요?'},
    {'id': 'c_report_copy', 'title': '에어컨 고장 신고서 사본',
     'content': '8월 5일 작성: 이수진(요양보호사). "307호 에어컨 냉방 안 됨, 입소자 고령·더위 취약". 확인란: "확인함 — 정혜원 8/5". 결재란은 비어 있다(결재 올리기 전에 복사해 둔 사본).'},
    {'id': 'c_work_order', 'title': '에어컨 수리 작업확인서',
     'content': '8월 6일 점검: 김도윤(○○냉열). "컴프레서 고장, 부품 교체 필요, 견적 180만 원". 처리 구분의 "긴급" 칸은 비어 있다. 수령: 오성태(시설장) 서명.',
     'hint': '시설장은 이 종이를 직접 받았습니다. "긴급" 칸이 비어 있는 이유는 수리 기사에게 물어보세요.'},
    {'id': 'c_staff_board', 'title': '야간 근무표',
     'content': '8월 13일 야간 — 3층(입소자 22명) 근무 2명 중 1명 "병가". 대체 인력: "없음". 3층은 박미정 혼자.'},
    {'id': 'c_frame', 'title': '기념 액자',
     'content': '스테이션 벽 액자: "햇살요양원 개원 10주년 — 2021. 함께해 주신 모든 분께 감사드립니다."'},
    # ── 시설장실 ──
    {'id': 'c_fan_receipt', 'title': '선풍기 구입 영수증',
     'content': '8월 7일, 선풍기 10대 구입 — 39만 원. 결재: 오성태. 메모: "에어컨 대신 우선 지급".'},
    {'id': 'c_cctv_log', 'title': '3층 복도 CCTV 기록',
     'content': '8월 14일 — 01:38 박미정, 엘리베이터로 내려감 / 02:52 박미정, 3층으로 돌아옴 / 04:10 박미정, 3층 복도 순찰. 307호 문 앞에서 3초 멈췄다가 그대로 지나감 / 06:18 아침 근무자 307호 입실.',
     'hint': '자정 이후 307호 문이 열린 적이 있나요?'},
    # ── 퍼즐 보상 ──
    {'id': 'c_report_hold', 'title': '결재 보류된 고장 신고서 (원본)',
     'content': '8월 5일 고장 신고서 원본. 결재란에 "보류 — 9월 예산 반영" 도장, 8월 7일, 오성태. 김도윤의 작업확인서가 스테이플러로 함께 묶여 있다.'},
    {'id': 'c_cost_memo', 'title': '운영법인 공문',
     'content': '(주)햇살케어 운영본부 → 각 시설장. "하반기 시설·설비비 20% 절감. 100만 원 이상 지출은 본부 승인 후 집행."'},
    {'id': 'c_audit_doc', 'title': '여름철 안전 점검표',
     'content': '8월 8일 시청 제출용 점검표. "냉방 설비 이상 시 조치" 항목에 "수리 요청 완료 ✔" 표시. 작성: 오성태.'},
    {'id': 'c_timeline', 'title': '정리된 그날 밤 타임라인',
     'content': '00:05 박미정, 307호 입실(호출 응답) → 01:38~02:52 1층 낙상 처리 → 02:00 순찰 기록은 실제 순찰이 아님 → 04:10 307호 문 앞만 지나감 → 06:18 발견. 자정 이후 아침까지 307호에 들어간 사람은 없다.'},
]

locations = [
    {'id': 'room307', 'name': '307호 (발견 장소)', 'image': 'loc_room307.png', 'imageBlur': 'loc_room307_blur.png', 'sensitive': True,
     'description': '3층 끝방. 창문은 닫혀 있고 방 안 공기가 뜨겁다.',
     'hotspots': [
         {'id': 'h_body', 'label': '침대', 'rect': rect(0.38, 0.42, 0.28, 0.30), 'clueId': 'c_body', 'sensitive': True},
         {'id': 'h_aircon', 'label': '벽걸이 에어컨', 'rect': rect(0.60, 0.08, 0.26, 0.14), 'clueId': 'c_aircon'},
         {'id': 'h_fan', 'label': '선풍기와 대야', 'rect': rect(0.12, 0.48, 0.16, 0.26), 'clueId': 'c_fan'},
         {'id': 'h_thermo', 'label': '온습도계', 'rect': rect(0.30, 0.18, 0.08, 0.10), 'clueId': 'c_thermo'},
         {'id': 'h_bell', 'label': '호출벨', 'rect': rect(0.68, 0.40, 0.08, 0.12), 'clueId': 'c_bell'},
     ]},
    {'id': 'station', 'name': '3층 간호 스테이션', 'image': 'loc_station.png',
     'description': '야간 근무자가 일지를 쓰고 서류를 정리하는 곳.',
     'hotspots': [
         {'id': 'h_patrol', 'label': '순찰 일지', 'rect': rect(0.20, 0.52, 0.16, 0.14), 'clueId': 'c_patrol_log'},
         {'id': 'h_fall', 'label': '사고 보고서 파일', 'rect': rect(0.40, 0.55, 0.14, 0.12), 'clueId': 'c_fall_report'},
         {'id': 'h_nursing', 'label': '간호 기록지', 'rect': rect(0.58, 0.55, 0.14, 0.12), 'clueId': 'c_nursing_note'},
         {'id': 'h_copy', 'label': '서류함', 'rect': rect(0.78, 0.40, 0.14, 0.24), 'clueId': 'c_report_copy'},
         {'id': 'h_work', 'label': '클립보드', 'rect': rect(0.06, 0.40, 0.12, 0.18), 'clueId': 'c_work_order'},
         {'id': 'h_board', 'label': '근무표', 'rect': rect(0.30, 0.12, 0.18, 0.22), 'clueId': 'c_staff_board'},
         {'id': 'h_frame', 'label': '벽 액자', 'rect': rect(0.56, 0.10, 0.14, 0.18), 'clueId': 'c_frame'},
     ]},
    {'id': 'office', 'name': '1층 시설장실', 'image': 'loc_office.png',
     'description': '책상과 서랍장, CCTV 모니터가 있는 방.',
     'unlock': {'clues': ['c_work_order'], 'hint': '시설장이 직접 서명한 서류를 찾으면 시설장실을 조사할 수 있습니다.'},
     'hotspots': [
         {'id': 'h_drawer', 'label': '잠긴 서랍', 'rect': rect(0.40, 0.55, 0.20, 0.18), 'puzzleId': 'p_drawer'},
         {'id': 'h_receipt', 'label': '책상 위 영수증', 'rect': rect(0.18, 0.48, 0.16, 0.12), 'clueId': 'c_fan_receipt'},
         {'id': 'h_cctv', 'label': 'CCTV 모니터', 'rect': rect(0.68, 0.20, 0.22, 0.24), 'clueId': 'c_cctv_log'},
         {'id': 'h_timeline', 'label': '화이트보드', 'rect': rect(0.06, 0.12, 0.22, 0.26), 'puzzleId': 'p_lastvisit'},
     ]},
]

puzzles = [
    {'id': 'p_drawer', 'type': 'code', 'title': '시설장실 서랍 자물쇠',
     'prompt': '네 자리 번호 자물쇠. 자물쇠 옆에 시설장의 손글씨 메모가 붙어 있다: "우리가 문을 연 해".',
     'answer': '2011', 'needs': ['c_frame'],
     'hint': '간호 스테이션 액자에 몇 주년이 언제였는지 적혀 있습니다. 거꾸로 계산해 보세요.',
     'rewards': ['c_report_hold', 'c_cost_memo', 'c_audit_doc'],
     'successText': '서랍이 열렸다. 결재 서류철과 운영본부 공문, 시청 제출용 점검표가 들어 있다.'},
    {'id': 'p_lastvisit', 'type': 'choice', 'title': '그날 밤 타임라인 맞추기',
     'prompt': '화이트보드에 그날 밤 시각을 정리해 보자. 자정 이후, 307호 문을 열고 들어간 마지막 시각은 언제인가?',
     'options': [
         {'id': 't0005', 'label': '00:05'},
         {'id': 't0200', 'label': '02:00'},
         {'id': 't0410', 'label': '04:10'},
         {'id': 't0618', 'label': '06:18 (발견 전에는 아무도 없음)'},
     ],
     'answer': 't0005', 'needs': ['c_bell', 'c_patrol_log', 'c_cctv_log'],
     'hint': '순찰 일지의 02:00 기록이 사실인지, CCTV에서 04:10에 문 앞에서 무슨 일이 있었는지 확인하세요.',
     'rewards': ['c_timeline'],
     'successText': '자정 이후 아침까지 307호에 들어간 사람은 없었다. 02:00 기록은 실제 순찰이 아니었다.'},
]

suspects = [
    {'id': 's_park', 'name': '박미정', 'age': 52, 'role': '야간 요양보호사', 'portrait': 'sus_park.png', 'trustStart': 40,
     'persona': '15년 차 요양보호사. 지쳐 있고 말끝을 흐린다. 할머니를 아꼈고 죄책감이 크지만, 처음에는 일지대로 했다고 버틴다. 위협받으면 입을 닫는다. 존댓말을 쓴다.',
     'publicStatement': '그날 밤 순찰 일지 보시면 다 나와 있어요. 0시, 2시, 4시 다 돌았어요.',
     'knows': ['8월 13일 밤 10시부터 다음 날 아침 7시까지 3층 야간 근무였다.', '자정쯤 307호 호출벨이 울려 가 보니 할머니가 덥다고 하셔서 물수건을 드리고 선풍기를 켜 드렸다.', '307호 에어컨이 8월 5일부터 고장인 건 알고 있었다. 이수진 선생이 신고했다.'],
     'lies': [{'id': 'l_park_2am', 'claim': '새벽 2시에 307호에 들어가 할머니가 주무시는 걸 확인했다.', 'brokenBy': ['c_fall_report', 'c_cctv_log', 'c_timeline']}],
     'secrets': [
         {'id': 'x_park_prewrite', 'text': '2시와 4시 순찰 줄은 밤 10시 근무를 시작할 때 미리 써 두었다. 2시 무렵엔 1층 112호 낙상 사고를 처리하느라 3층에 없었다. 4시엔 307호 문 앞에서 조용하길래 주무시는 줄 알고 그냥 지나갔다.',
          'unlock': {'anyClues': ['c_fall_report', 'c_cctv_log', 'c_timeline'], 'minTrust': 40}},
         {'id': 'x_park_alone', 'text': '그날은 한 명이 병가라 혼자 3층 22명을 맡았다. 인력이 모자란다고 시설장님께 세 번 말했지만 "다른 데도 다 그렇게 한다"는 답만 들었다. 일지를 미리 써 두는 건 여기서 다들 하는 관행이다.',
          'unlock': {'requires': ['x_park_prewrite'], 'minTrust': 60}},
         {'id': 'x_park_regret', 'text': '자정에 할머니가 "덥다, 물 좀" 하셨다. 그때 시원한 1층 휴게실로 모셨어야 했는데, 혼자서는 다른 방을 비울 수가 없었다. 매일 그 생각을 한다.',
          'unlock': {'requires': ['x_park_prewrite'], 'minTrust': 75}, 'volunteer': True},
     ],
     'refuseLine': '...그렇게 말씀하시면 저 더 할 말 없어요.'},
    {'id': 's_jung', 'name': '정혜원', 'age': 45, 'role': '간호팀장', 'portrait': 'sus_jung.png', 'trustStart': 50,
     'persona': '꼼꼼하고 규정을 중시하는 간호팀장. 말이 빠르고 서류 근거를 자주 든다. 자신은 절차대로 했다고 믿는다. 존댓말을 쓴다.',
     'publicStatement': '저는 신고가 들어오면 확인하고 바로 위로 올립니다. 절차상 문제는 없었어요.',
     'knows': ['8월 5일 이수진 선생이 307호 에어컨 고장 신고서를 냈고, 확인 서명을 해서 시설장 결재함에 올렸다.', '간호팀장은 낮 근무라 8월 13일 밤에는 시설에 없었다.', '입소자의 방을 옮기려면 보호자 동의를 받는 것이 시설 규정이다.'],
     'lies': [{'id': 'l_jung_fine', 'claim': '할머니 상태는 그동안 계속 괜찮으셨다.', 'brokenBy': ['c_nursing_note']}],
     'secrets': [
         {'id': 'x_jung_move', 'text': '8월 9일 할머니가 미열(37.8℃)이 있어 이수진 선생이 방을 옮기자고 했다. 보호자 동의를 먼저 받아야 한다는 규정 때문에 보류했다.',
          'unlock': {'clues': ['c_nursing_note']}},
         {'id': 'x_jung_call', 'text': '보호자(아들)에게 한 번 전화했는데 받지 않았다. 바빠서 다시 걸지 않고 메모만 남겼다.',
          'unlock': {'requires': ['x_jung_move'], 'minTrust': 60}},
         {'id': 'x_jung_sign', 'text': '고장 신고서에는 "확인함"만 쓰고 올렸다. 결재가 났는지, 수리가 됐는지는 따로 챙기지 않았다. 그건 시설장님 몫이라고 생각했다.',
          'unlock': {'anyClues': ['c_report_hold', 'c_report_copy'], 'minTrust': 45}},
     ],
     'refuseLine': '근거 없이 그런 말씀은 곤란합니다. 서류로 말씀해 주세요.'},
    {'id': 's_oh', 'name': '오성태', 'age': 58, 'role': '시설장', 'portrait': 'sus_oh.png', 'trustStart': 30,
     'persona': '시설을 12년째 운영해 온 시설장. 체면을 중시하고 방어적이다. 처음에는 몰랐다고 잡아떼지만 서류를 들이밀면 예산 탓을 한다. 존댓말이지만 딱딱하다.',
     'publicStatement': '안타까운 일입니다만, 저희는 폭염 대비를 철저히 했습니다. 선풍기도 새로 들였고요.',
     'knows': ['8월 7일 선풍기 10대를 사서 각 층에 나눠 주었다.', '시설은 (주)햇살케어라는 운영법인 소속이다.'],
     'lies': [{'id': 'l_oh_unknown', 'claim': '307호 에어컨 고장 보고는 받은 적이 없다. 알았으면 당장 고쳤을 것이다.', 'brokenBy': ['c_report_hold', 'c_work_order']}],
     'secrets': [
         {'id': 'x_oh_hold', 'text': '고장 신고서와 수리 견적서를 받았다. 180만 원이라 9월 예산으로 넘기고 결재를 보류했다. 대신 선풍기를 샀다.',
          'unlock': {'anyClues': ['c_report_hold', 'c_work_order'], 'minTrust': 20}},
         {'id': 'x_oh_memo', 'text': '운영본부에서 하반기 설비비를 20% 줄이고 100만 원이 넘으면 본부 승인을 받으라는 공문이 내려왔다. 승인 요청을 올리는 게 번거로워 미뤘다.',
          'unlock': {'clues': ['c_cost_memo'], 'requires': ['x_oh_hold']}},
         {'id': 'x_oh_audit', 'text': '시청 점검표에는 "수리 요청 완료"라고 적었다. 기사를 불러 견적을 받았으니 요청은 한 셈이라 거짓은 아니라고 생각했다.',
          'unlock': {'clues': ['c_audit_doc'], 'minTrust': 35}},
         {'id': 'x_oh_staff', 'text': '야간 인력이 부족하다는 말은 박미정 선생에게 여러 번 들었다. 다른 시설도 다 그렇게 운영한다.',
          'unlock': {'requires': ['x_oh_hold'], 'minTrust': 55}},
     ],
     'refuseLine': '이 이상은 변호사와 상의하고 말씀드리겠습니다.'},
    {'id': 's_kim', 'name': '김도윤', 'age': 31, 'role': '에어컨 수리 기사', 'portrait': 'sus_kim.png', 'trustStart': 55,
     'persona': '협력업체 ○○냉열의 수리 기사. 솔직하고 말투가 투박하다. 자기 일은 다 했다고 생각하지만 마음이 불편하다. 반말 섞인 존댓말을 쓴다.',
     'publicStatement': '저는 부르셔서 점검하고 견적 드린 게 다예요. 수리는 결재 나면 오기로 했었고요.',
     'knows': ['8월 6일 307호 에어컨을 점검했고 컴프레서 고장이라 부품 교체가 필요했다.', '견적은 180만 원이었고, 작업확인서는 시설장이 직접 받아 서명했다.'],
     'lies': [],
     'secrets': [
         {'id': 'x_kim_warn', 'text': '점검하면서 시설장님께 "이 더위에 이 방은 위험하다, 빨리 고쳐야 한다"고 말로 분명히 했다.',
          'unlock': {'minTrust': 65}, 'volunteer': True},
         {'id': 'x_kim_urgent', 'text': '작업확인서의 "긴급" 칸은 비워 두었다. 긴급으로 체크하면 할증이 붙어서 손님들이 싫어하니, 회사에서 웬만하면 체크하지 말라고 했다.',
          'unlock': {'clues': ['c_work_order'], 'minTrust': 50}},
     ],
     'refuseLine': '아니, 제가 왜요? 저 할 일 다 했어요.'},
]

truth = """2026년 8월 14일 새벽, 햇살요양원 307호에서 한순자(84) 할머니가 고체온과 탈수로 숨졌다. 누구도 할머니를 해치려 하지 않았다. 외상도, 자해의 흔적도 없다. 원인은 8월 5일부터 고장 난 채 방치된 에어컨과 폭염이었다.

8월 5일 요양보호사 이수진이 고장 신고서를 냈다. 간호팀장 정혜원은 "확인함"에 서명해 시설장 결재함에 올렸고, 그 뒤로 처리 여부를 챙기지 않았다. 8월 6일 수리 기사 김도윤은 컴프레서 고장·견적 180만 원이라고 적은 작업확인서를 시설장 오성태에게 건넸다. 시설장에게 "이 방은 위험하다"고 말했지만, 회사 관행대로 "긴급" 칸은 비워 두었다.

8월 7일 시설장 오성태는 운영본부의 설비비 절감 공문(100만 원 이상은 본부 승인)을 이유로 신고서에 "보류 — 9월 예산 반영" 도장을 찍고, 대신 선풍기 10대를 샀다. 8월 8일에는 시청 제출 점검표에 "수리 요청 완료"라고 적었다. 8월 9일 할머니에게 미열(37.8℃)이 있어 이수진이 방 이동을 건의했지만, 정혜원은 보호자 동의 규정을 들어 보류했고, 아들에게 한 번 전화한 뒤 다시 연락하지 않았다.

8월 13일 밤, 3층 야간 근무자 2명 중 1명이 병가였고 대체 인력은 없었다. 박미정 혼자 22명을 맡았다. 자정에 307호 호출에 응해 물수건과 선풍기로 할머니를 돌봤다. 01:38~02:52에는 1층 112호 낙상 사고를 처리했다. 순찰 일지의 02:00과 04:00 줄은 근무를 시작할 때 미리 써 둔 것이었다(시설의 관행). 04:10에는 307호 문 앞에서 잠깐 멈췄다가 들어가지 않고 지나갔다. 방 온도는 02:30에 33.8℃까지 올랐고, 할머니는 새벽 3~5시 사이에 숨졌다. 06:18 아침 근무자가 발견했다.

아홉 날 동안 네 사람은 각자 자기 몫의 서명을 했고, 누구도 "그래서 에어컨이 고쳐졌는가, 할머니는 괜찮은가"를 끝까지 확인하지 않았다. 악의를 품은 사람은 없었지만, 각자가 '규정대로', '관행대로' 한 일들이 이어져 한 사람의 죽음이 되었다."""

canonical_facts = [
    '사인은 고장 난 에어컨과 폭염으로 인한 고체온·탈수다. 타살도 자해도 아니다.',
    '307호 에어컨은 8월 5일부터 14일까지 9일 동안 고장 상태였다.',
    '정혜원은 8월 5일 고장 신고서에 "확인함" 서명을 하고 결재함에 올린 뒤 처리 여부를 확인하지 않았다.',
    '김도윤은 8월 6일 점검해 견적 180만 원을 냈고 "긴급" 칸은 비워 두었다. 시설장에게 말로는 위험하다고 했다.',
    '오성태는 8월 7일 결재를 "보류 — 9월 예산 반영"으로 처리하고 선풍기를 샀다. 운영본부의 설비비 절감 공문이 배경이다.',
    '오성태는 8월 8일 시청 점검표에 "수리 요청 완료"라고 적었다.',
    '정혜원은 8월 9일 방 이동 건의를 보호자 동의 규정을 이유로 보류했다.',
    '8월 13일 밤 3층 야간 근무자는 박미정 한 명이었다(1명 병가, 대체 없음).',
    '박미정은 자정에 307호를 돌봤고, 01:38~02:52에는 1층 낙상 사고를 처리했다. 02:00·04:00 순찰 줄은 미리 써 둔 것이다.',
    '자정 이후 아침 06:18 발견 전까지 307호에 들어간 사람은 없다.',
]

slots = [
    {'name': '① 무엇이 할머니를 숨지게 했나',
     'criteria': '고장 난 에어컨이 방치된 상태에서 폭염(더위)으로 열사병·고체온·탈수가 왔다는 요지. 누군가 해쳤다(타살)거나 스스로 해쳤다(자해)고 쓰면 미적중.'},
    {'name': '② 9일 동안 고쳐지지 않은 이유',
     'criteria': '시설장이 예산(비용 절감) 때문에 수리 결재를 보류했다는 점 + 그 밖의 서명 단계 하나 이상(간호팀장의 "확인함" 서명만 하고 확인 안 함 / 방 이동 보류 / 수리 기사의 긴급 미표시) 언급. 시설장 보류만 있으면 미적중.'},
    {'name': '③ 그날 밤 순찰의 진실',
     'criteria': '야간 근무자가 혼자였고(인력 부족), 2시 순찰은 실제로 하지 않았으며 일지는 미리 써 둔 것이라는 요지. "순찰 일지가 거짓이었다" 수준이면 적중, 혼자 근무·미리 작성 중 하나도 없으면 미적중.'},
    {'name': '④ 악의 없는 사람들의 책임',
     'criteria': '네 사람 누구도 해칠 의도는 없었지만 각자 자기 몫의 서명(규정·관행)만 하고 결과를 확인하지 않아 죽음에 이르렀다는 요지. 한 사람만 범인으로 지목하고 끝나면 미적중.'},
]

data = {
    'scenarioId': SID,
    'contentType': 'tanmun',
    'schemaVersion': 'tanmun-2.0',
    'published': False,
    'guestAllowed': True,
    'aiEnabled': True,
    'unit': '윤리문제탐구 Ⅰ — 윤리문제와 판단 기준 (악의 평범성)',
    'difficulty': '★★★☆ (중상)',
    'meta': {
        'title': '서명만 했을 뿐',
        'subtitle': '폭염의 밤, 요양원 307호. 아무도 해치려 하지 않았는데 한 사람이 숨졌다.',
        'learningObjective': '사실 판단(무슨 일이 있었나)과 가치 판단(누가 어떻게 책임져야 하나)을 구분하고, 악의 없는 행위가 이어져 생긴 결과의 책임을 탐구한다.',
        'themes': ['악의 평범성', '개인 책임과 구조 책임', '규칙과 양심'],
        'estimatedMinutes': 40,
    },
    'contentWarning': '이 사건에는 숨진 입소자의 모습이 나옵니다. 해당 장면은 흐리게(블러) 처리되어 있습니다.',
    'blurMode': 'always',
    'publicInfo': '폭염경보 사흘째인 8월 14일 아침, 햇살요양원 307호에서 입소자 한순자(84) 할머니가 숨진 채 발견됐다. 시설은 "폭염 대비를 철저히 했다"고 말한다. 당신은 경찰의 요청으로 합류한 조사관이다. 현장을 조사하고 관계자 네 명을 심문해 그날까지 무슨 일이 있었는지 밝혀라.',
    'briefing': {
        'chat': [
            {'from': 'hq', 'text': '조사관님, 수사본부입니다. 사건 하나 배정됐습니다.'},
            {'from': 'me', 'text': '네, 어떤 사건이죠?'},
            {'from': 'hq', 'text': '햇살요양원 307호에서 입소자 한순자 할머니(84)가 오늘 아침 숨진 채 발견됐습니다.'},
            {'from': 'hq', 'text': '외부 침입 흔적은 없습니다. 시설 측은 "폭염 대비를 철저히 했다"고만 합니다.'},
            {'from': 'hq', 'text': '관계자는 넷입니다. 야간 요양보호사, 간호팀장, 시설장, 그리고 에어컨 수리 기사.'},
            {'from': 'hq', 'text': '다들 무언가 하나씩 숨기고 있을 겁니다. 서류와 기록으로 말을 맞춰 보세요.'},
        ],
        'files': [
            {'title': '사건 개요서', 'content': '발견: 8월 14일 06:18, 3층 307호, 아침 근무자. 사망 추정: 03:00~05:00. 외상 없음. 폭염경보 발효 중(낮 최고 36℃).'},
        ],
    },
    'locations': locations,
    'clues': clues,
    'puzzles': puzzles,
    'suspects': suspects,
    'questionLimitPerSuspect': 8,
    'questionCap': 24,
    'trustRules': {'empathy': 10, 'fact': 0, 'evidence': 5, 'accuse': -10, 'threat': -20, 'offTopic': 0},
    'hintCost': 2,
    'wrongAttemptPenalty': 4,
    'grades': [
        {'grade': 'S', 'max': 16, 'title': '진실의 대가'},
        {'grade': 'A', 'max': 20, 'title': '베테랑 조사관'},
        {'grade': 'B', 'max': 24, 'title': '촉이 좋은 조사관'},
        {'grade': 'C', 'max': 28, 'title': '끈기의 조사관'},
        {'grade': 'D', 'title': '미제 사건 전담'},
    ],
    'truth': truth,
    'canonicalFacts': canonical_facts,
    'slots': slots,
    'bonusRule': '시설장이 시청 점검표에 "수리 요청 완료"라고 적은 것, 또는 수리 기사가 회사 관행 때문에 "긴급" 칸을 비운 것 중 하나를 근거로 들면 보너스(-1문).',
    'epilogue': {
        'kicker': '에필로그 — 당신이 조사 보고서를 씁니다',
        'prompt': '조사는 끝났습니다. 이제 보고서의 결론을 써야 합니다.\n시청과 경찰은 "누구에게 책임을 물을지"를 당신의 보고서에서 찾을 것입니다.',
        'options': [
            {'id': 'person', 'label': '[A] 가장 큰 책임이 있는 사람을 특정해 징계와 수사를 요청한다'},
            {'id': 'system', 'label': '[B] 개인 처벌보다 결재·인력·관행을 바꾸는 개선 권고를 중심으로 쓴다'},
        ],
        'note': '어느 쪽도 정답은 아닙니다. 당신이 밝혀낸 진상과 이 선택이 함께 결말을 정합니다.',
    },
    'endings': [
        {'id': 'E5', 'code': 'E5', 'title': '닫히지 않은 파일', 'when': {'noSubmit': True},
         'text': '보고서는 끝내 쓰이지 않았다. 시설은 "폭염으로 인한 안타까운 사고"라는 짧은 보도자료를 냈고, 307호에는 새 에어컨이 달렸다.\n아홉 날 동안 무슨 일이 있었는지는 서류철 속에 그대로 남았다.'},
        {'id': 'E1', 'code': 'E1', 'title': '이름이 적힌 보고서', 'when': {'minHits': 3, 'choice': 'person'},
         'text': '보고서는 시설장 오성태의 결재 보류와 허위 점검표를 핵심 책임으로 적었다. 그는 해임되었고 수사를 받았다.\n몇 달 뒤 새 시설장이 왔다. 야간 근무표에는 여전히 한 칸이 비어 있었고, 순찰 일지는 여전히 반듯한 글씨로 미리 채워져 있었다.\n책임은 분명해졌다. 하지만 같은 서명들이 다시 이어지지 않으리라고 말할 수 있을까.'},
        {'id': 'E2', 'code': 'E2', 'title': '바뀐 결재 칸', 'when': {'minHits': 3, 'choice': 'system'},
         'text': '보고서는 아홉 날의 서명 사슬을 그대로 그려 보였다. 시청은 "생명 안전 설비는 결재 보류 불가, 48시간 내 조치" 규정을 만들었고, 야간 인력 기준도 바뀌었다.\n그러나 박미정은 보고서를 읽고 말했다. "그럼 아무도 잘못한 게 아닌가요? 할머니는 누구한테 사과받아요?"\n제도는 바뀌었다. 한 사람의 죽음 앞에 선 개인들의 몫은 어디까지였을까.'},
        {'id': 'E3', 'code': 'E3', 'title': '엉뚱한 이름', 'when': {'maxHits': 2, 'choice': 'person'},
         'text': '보고서는 순찰 일지를 미리 쓴 야간 요양보호사를 가장 큰 책임자로 지목했다. 박미정은 해고되었다.\n결재 서류철은 아무도 다시 펼쳐 보지 않았다. 다음 여름, 다른 방의 에어컨이 고장 났다.'},
        {'id': 'E4', 'code': 'E4', 'title': '흐릿한 권고', 'when': {'maxHits': 2, 'choice': 'system'},
         'text': '보고서는 "폭염 대비 체계를 강화하라"는 권고로 끝났다. 무엇이, 어디서, 왜 멈췄는지는 적히지 않았다.\n권고문은 시설 게시판에 붙었다가 가을에 떼어졌다.'},
    ],
    'reflectionPrompts': [
        '[경험 되짚기] 처음에 누구를 가장 의심했나요? 생각이 바뀐 결정적 단서나 진술은 무엇이었나요?',
        '[개념 연결: 악의 평범성] 한나 아렌트는 평범한 사람들이 생각 없이 맡은 일만 할 때 큰 악이 생길 수 있다고 했습니다. 네 사람 중 한 명을 골라, 그 사람의 "서명"이 왜 생각 없는 행위였는지 설명해 보세요.',
        '[윤리적 판단] 에필로그에서 A와 B 중 무엇을 골랐나요? 개인 책임과 구조 책임 중 무엇을 더 앞세웠는지, 반대쪽 입장의 반론도 함께 써 보세요.',
        '[심문 태도 돌아보기] 나의 심문 기록을 보세요. 사람들이 사실을 털어놓게 만든 것은 압박이었나요, 존중과 증거였나요? 진실을 얻는 방법에도 윤리가 필요할까요?',
        '[내 삶 적용] "시킨 대로 했을 뿐", "다들 그렇게 해서"라고 넘긴 일이 내 주변에도 있나요? 그때 내가 확인해야 했던 것은 무엇이었을까요?',
    ],
}


def validate(d):
    ids = {c['id'] for c in d['clues']}
    errs = []
    for loc in d['locations']:
        for h in loc['hotspots']:
            if h.get('clueId') and h['clueId'] not in ids:
                errs.append(f"hotspot {h['id']}: 없는 단서 {h['clueId']}")
        for c in (loc.get('unlock') or {}).get('clues', []):
            if c not in ids:
                errs.append(f"location {loc['id']} unlock: 없는 단서 {c}")
    pids = {p['id'] for p in d['puzzles']}
    for loc in d['locations']:
        for h in loc['hotspots']:
            if h.get('puzzleId') and h['puzzleId'] not in pids:
                errs.append(f"hotspot {h['id']}: 없는 퍼즐")
    for p in d['puzzles']:
        for c in p['needs'] + p['rewards']:
            if c not in ids:
                errs.append(f"puzzle {p['id']}: 없는 단서 {c}")
    for s in d['suspects']:
        sids = {x['id'] for x in s['secrets']}
        for x in s['secrets']:
            u = x['unlock']
            for c in u.get('clues', []) + u.get('anyClues', []):
                if c not in ids:
                    errs.append(f"{s['id']}.{x['id']}: 없는 단서 {c}")
            for r in u.get('requires', []):
                if r not in sids:
                    errs.append(f"{s['id']}.{x['id']}: 없는 비밀 {r}")
        for l in s['lies']:
            for c in l['brokenBy']:
                if c not in ids:
                    errs.append(f"{s['id']}.{l['id']}: 없는 단서 {c}")
    reachable = set()
    for loc in d['locations']:
        for h in loc['hotspots']:
            if h.get('clueId'):
                reachable.add(h['clueId'])
    for p in d['puzzles']:
        reachable |= set(p['rewards'])
    for c in ids - reachable:
        errs.append(f'단서 {c}: 찾을 방법이 없음')
    return errs


errs = validate(data)
if errs:
    print('\n'.join(errs))
    sys.exit(1)

out = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
for path in [os.path.join(ROOT, 'public', 'scenarios', f'{SID}.json'), os.path.join(ROOT, 'docs', f'{SID}(서명만 했을 뿐).json')]:
    with open(path, 'w', encoding='utf-8') as f:
        f.write(out)
    print('wrote', path)
