import type { Cost } from './recipes';

export type LocationKind = 'camp' | 'tower' | 'stones' | 'shrine' | 'crystal' | 'wreck' | 'crypt' | 'landing' | 'outpost' | 'crater' | 'cave' | 'hut' | 'lake' | 'keep' | 'lighthouse' | 'cove';

export interface LocationDef {
  id: string;
  name: string;
  subtitle: string;
  kind: LocationKind;
  x: number;
  z: number;
  discoverRadius: number;
  flatRadius: number;
  /** Force terrain height in the flattened zone (otherwise sampled). */
  flatHeight?: number;
  xp: number;
  lore: { title: string; text: string };
  chest?: { items: Cost[] };
  /** Reading this location's lore reveals another location on the map. */
  reveals?: string;
  /** the entrance here leads into this dungeon (data/dungeons.ts) */
  dungeon?: string;
  /** landing: direction the jetty reaches into the sea (radians, 0 = north / -z, -PI/2 = west) */
  facing?: number;
  /** the chest stays locked until this enemy has been defeated (kill counter) */
  chestSealedBy?: string;
}

export const LOCATIONS: LocationDef[] = [
  {
    id: 'spawn_camp', name: '잿불 야영지', subtitle: '모든 여정이 시작되는 곳', kind: 'camp', x: 0, z: 150, discoverRadius: 18, flatRadius: 22, xp: 0,
    lore: {
      title: '방랑자의 일지',
      text:
        '바다가 나를 이 섬에 토해냈다. 배도, 동료도 없다. 남은 것은 꺼져가는 불씨 하나뿐.\n\n' +
        '숲에는 나무가, 고원에는 광석이 있다. 살아남으려면 도구를 만들고, 몸을 누일 곳을 지어야 한다.\n\n' +
        '북쪽 산맥 너머로 무너진 석조 건물들이 보인다. 이곳에는 오래전 거대한 문명이 있었던 것 같다. 사람들은 그것을 "에테르눔"이라 불렀다고 한다.',
    },
  },
  {
    id: 'old_watchtower', name: '무너진 감시탑', subtitle: '숲을 지키던 옛 파수꾼의 탑', kind: 'tower', x: 175, z: 55, discoverRadius: 20, flatRadius: 16, xp: 60,
    lore: {
      title: '파수꾼의 마지막 기록',
      text:
        '"수정이 노래를 멈춘 날, 산의 수호자들이 깨어났다. 그들은 더 이상 우리를 지키지 않는다."\n\n' +
        '돌판 아래에는 문양이 새겨진 파편이 숨겨져 있었다. 신전의 제단과 같은 문양이다.',
    },
    chest: { items: [{ item: 'ancient_fragment', qty: 1 }, { item: 'copper_ingot', qty: 3 }, { item: 'healing_salve', qty: 2 }] },
  },
  {
    id: 'standing_stones', name: '속삭이는 선돌', subtitle: '바람이 옛 노래를 부르는 곳', kind: 'stones', x: -165, z: 95, discoverRadius: 20, flatRadius: 18, xp: 60, reveals: 'sunken_shrine',
    lore: {
      title: '선돌의 비문',
      text:
        '"에테르눔의 아이들이여, 영원은 돌이 아니라 이어짐 속에 있다.\n집을 짓고, 불을 지피고, 이웃을 맞이하라. 그것이 문명이니."\n\n' +
        '비문 아래에 북쪽 고원을 가리키는 지도가 새겨져 있다. 가라앉은 신전의 위치가 지도에 표시되었다.',
    },
  },
  {
    id: 'sunken_shrine', name: '가라앉은 신전', subtitle: '수호자가 잠든 고대의 제단', kind: 'shrine', x: -45, z: -175, discoverRadius: 24, flatRadius: 24, xp: 100,
    lore: {
      title: '제단의 석판',
      text:
        '"수호자는 인장에 응답한다. 수정의 울림, 어둠의 정수, 그리고 옛 문양의 조각을 하나로 엮어라."\n\n' +
        '고대 인장의 제작법을 깨달았다. (작업대: 공명 수정 2, 어둠의 정수 3, 고대 파편 1, 돌 10)\n\n' +
        '인장을 제단에 바치면 폐허의 수호자가 깨어난다. 충분히 준비한 뒤에 도전하라.',
    },
  },
  {
    id: 'crystal_hollow', name: '공명의 골짜기', subtitle: '수정이 아직 노래하는 골짜기', kind: 'crystal', x: 165, z: -140, discoverRadius: 24, flatRadius: 20, xp: 80,
    lore: {
      title: '공명하는 수정',
      text:
        '거대한 수정들이 낮게 웅웅거린다. 귀를 기울이면 수많은 사람들의 웃음소리 같은 것이 들린다.\n\n' +
        '주변의 작은 수정 광맥은 구리 곡괭이 이상의 도구로 캘 수 있을 것 같다.',
    },
  },
  {
    id: 'shipwreck', name: '난파선', subtitle: '당신을 이곳에 데려온 배의 잔해', kind: 'wreck', x: -110, z: 268, discoverRadius: 22, flatRadius: 18, flatHeight: 1.3, xp: 50,
    lore: {
      title: '젖은 항해 일지',
      text: '"폭풍이 우리를 지도에 없는 섬으로 이끌었다. 섬의 중심에서 푸른 빛이 맥동한다..."\n\n나머지 글씨는 바닷물에 번져 읽을 수 없다.',
    },
    chest: { items: [{ item: 'wood', qty: 20 }, { item: 'fiber', qty: 10 }, { item: 'health_potion', qty: 1 }] },
  },
  {
    id: 'crypt_entrance', name: '잊혀진 묘소', subtitle: '에테르눔 왕들이 잠든 지하 무덤', kind: 'crypt', dungeon: 'crypt', x: -170, z: -40, discoverRadius: 22, flatRadius: 16, xp: 80,
    lore: {
      title: '묘소 입구의 경고문',
      text:
        '"이곳에 에테르눔의 마지막 왕이 잠들다. 묘지기가 그의 검을 지키니, 산 자는 돌아가라."\n\n' +
        '문 옆에는 해, 달, 별이 새겨진 세 개의 문양이 있다. 아래쪽 작은 글씨: "빛이 태어나 저물고, 마침내 밤하늘을 수놓는다."\n\n' +
        '석판 뒤에서 오래된 제작 기록을 발견했다. 망각의 서를 만드는 법이다.',
    },
  },
  // ── 잿불 섬 (PHASE 6) ─────────────────────────────────────
  {
    id: 'ember_landing', name: '검은 모래 상륙지', subtitle: '잿불 섬에 닿은 첫 발자국', kind: 'landing', x: 52, z: 842, discoverRadius: 20, flatRadius: 13, flatHeight: 1.7, xp: 120, reveals: 'ember_outpost',
    lore: {
      title: '난파된 탐험대의 표지판',
      text:
        '"잿불 섬 탐험대 — 서쪽 평원에 야영지를 세움. 불의 산에는 다가가지 말 것."\n\n' +
        '표지판 아래에 누군가 급하게 덧붙여 적었다. "산비탈의 흑요석 화로 셋에 불이 붙으면, 분화구의 봉인이 깨어난다. 그것만은 막아야 한다."',
    },
  },
  {
    id: 'ember_outpost', name: '버려진 탐험대 야영지', subtitle: '서둘러 떠난 흔적이 남은 곳', kind: 'outpost', x: -56, z: 986, discoverRadius: 20, flatRadius: 14, xp: 120, reveals: 'ember_crater',
    lore: {
      title: '탐험대장의 마지막 일지',
      text:
        '철이다. 이 섬의 산비탈은 온통 붉은 철광맥이다. 구리 곡괭이로도 캘 수 있지만, 숯불이 있어야 녹는다. 그을린 나무에서 숯을 얻자.\n\n' +
        '밤마다 불꽃 정령이 내려온다. 불씨 열매를 먹으면 열기를 견딜 수 있었다.\n\n' +
        '대원 하나가 화로에 불을 붙였다. 산이 울었다. 분화구 한가운데 돌로 된 거인이 몸을 뒤척인다. 우리는 배로 돌아간다. 다시는 오지 않으리라.',
    },
    chest: { items: [{ item: 'iron_ingot', qty: 4 }, { item: 'charcoal', qty: 6 }, { item: 'ember_fruit', qty: 3 }, { item: 'health_potion', qty: 1 }] },
  },
  {
    id: 'ember_crater', name: '불의 분화구', subtitle: '용암 거신이 잠든 곳', kind: 'crater', x: 75, z: 955, discoverRadius: 26, flatRadius: 0, xp: 200, reveals: 'ember_cave',
    lore: {
      title: '봉인의 비문',
      text: '세 개의 불꽃이 깨어나면, 산의 심장도 깨어나리라.\n\n심장을 꺼뜨린 자는 그 불을 손에 넣으리라.',
    },
  },
  {
    id: 'ember_cave', name: '용암 동굴', subtitle: '산허리에 뚫린 뜨거운 동굴', kind: 'cave', dungeon: 'lava_cave', x: 150, z: 990, discoverRadius: 20, flatRadius: 12, xp: 120,
    lore: {
      title: '동굴 입구의 표식',
      text: '탐험대가 바위에 새긴 표식이 있다.\n\n"안쪽에 용암 강이 흐른다. 옛 물길의 밸브를 돌리면 강이 식는다. 그 너머의 검은 파수꾼은 아직 아무도 쓰러뜨리지 못했다."',
    },
  },
  // ── 서리 섬 ─────────────────────────────────────────────
  {
    id: 'frost_landing', name: '자갈 해안 상륙지', subtitle: '서리 섬에 닿은 첫 발자국', kind: 'landing', x: -585, z: 628, discoverRadius: 20, flatRadius: 12, flatHeight: 1.7, xp: 150, reveals: 'hunter_hut',
    lore: {
      title: '얼어붙은 표지판',
      text: '"여기서부터는 추위가 적이다. 불 곁을 떠나면 체온이 떨어지고, 밤과 눈보라는 더 혹독하다.\n\n늑대 가죽으로 털 외투를 지어 입어라. 눈딸기와 고기로 끓인 수프는 한동안 몸을 데워 준다.\n\n남쪽 툰드라에 사냥꾼의 오두막이 있다."',
    },
  },
  {
    id: 'hunter_hut', name: '사냥꾼의 오두막', subtitle: '설원 한가운데 피어오르는 연기', kind: 'hut', x: -578, z: 718, discoverRadius: 20, flatRadius: 13, xp: 150, reveals: 'frost_keep',
    lore: {
      title: '사냥꾼의 일지',
      text: '"동쪽 얼어붙은 호수에는 얼음 구멍이 있다. 낚싯대만 있으면 송어가 잡힌다.\n\n빙하 산맥의 은광맥은 철 곡괭이로나 깨진다. 은과 서리 수정으로 벼린 검은 베는 것마다 얼려 버린다고 들었다.\n\n북서쪽 빙하 위의 성채에는 서리 마녀가 산다. 성채 안의 화로 넷은 오래 타지 않는다. 한꺼번에 불을 붙여야 얼음 문이 녹는다."',
    },
    chest: { items: [{ item: 'fishing_rod', qty: 1 }, { item: 'hot_soup', qty: 2 }, { item: 'wolf_pelt', qty: 3 }, { item: 'leather', qty: 2 }] },
  },
  {
    id: 'frozen_lake', name: '얼어붙은 호수', subtitle: '얼음 아래로 송어가 헤엄친다', kind: 'lake', x: -605, z: 790, discoverRadius: 30, flatRadius: 0, xp: 100,
    lore: { title: '얼음 위의 표식', text: '누군가 얼음에 구멍을 뚫어 두었다. 낚싯대를 드리우면 무언가 걸릴 것 같다.' },
  },
  {
    id: 'frost_keep', name: '얼어붙은 성채', subtitle: '빙하에 갇힌 옛 요새', kind: 'keep', dungeon: 'frozen_keep', x: -690, z: 715, discoverRadius: 24, flatRadius: 16, xp: 150,
    lore: { title: '성문의 비문', text: '"겨울이 이 성을 삼켰다. 마지막 불꽃이 꺼지는 날, 그녀가 왕좌에 올랐다."' },
  },
  // ── 산호 섬 ─────────────────────────────────────────────
  {
    id: 'coral_landing', name: '산호 해변 상륙지', subtitle: '하얀 모래 위의 첫 발자국', kind: 'landing', x: 522, z: 392, discoverRadius: 20, flatRadius: 12, flatHeight: 1.7, xp: 150, reveals: 'old_lighthouse', facing: -Math.PI / 2,
    lore: {
      title: '난파한 상인의 쪽지',
      text:
        '해풍 상단의 배 "갈매기호"가 이 섬 앞바다에서 검은 돛의 배에 습격당했다. 짐은 모두 빼앗기고 나만 겨우 헤엄쳐 왔다.\n\n' +
        '해적들은 섬 동쪽 석호에 소굴을 틀었다. 밤이면 그들의 모닥불이 보인다. 북쪽 곶의 낡은 등대에 가면 소굴이 내려다보일 것이다.\n\n' +
        '이 쪽지를 읽는 이여, 해적 선장 "붉은 수염"을 조심하라. 그는 빼앗은 보물을 섬들 곳곳에 묻고, 지도를 조각내 부하들에게 나눠 주었다고 한다.',
    },
  },
  {
    id: 'old_lighthouse', name: '부서진 등대', subtitle: '꺼진 불빛이 바다를 굽어보는 곳', kind: 'lighthouse', x: 706, z: 268, discoverRadius: 22, flatRadius: 10, flatHeight: 3.2, xp: 120, reveals: 'pirate_cove',
    lore: {
      title: '등대지기의 일지',
      text:
        '해적들이 등불을 깨뜨리고 기름을 훔쳐 갔다. 불이 꺼진 뒤로 밤바다는 그들의 것이 되었다.\n\n' +
        '등대에 다시 불을 밝히면(숯 3개) 이 근방 바다가 훤히 보일 것이다. 검은 돛이 어디에 있는지 지도 위에서도 알 수 있으리라. 바다뱀도 불빛을 싫어한다.\n\n' +
        '남쪽 석호 기슭에 해적들의 목책이 보인다. 선장은 가장 큰 천막에 산다.',
    },
  },
  {
    id: 'pirate_cove', name: '해적 소굴', subtitle: '붉은 수염 일당의 목책 요새', kind: 'cove', x: 645, z: 450, discoverRadius: 30, flatRadius: 19, flatHeight: 2.6, xp: 200, chestSealedBy: 'pirate_captain',
    lore: {
      title: '해적의 규약',
      text: '하나, 선장의 몫은 둘이다.\n둘, 보물은 묻고 지도는 찢어 나눈다. 조각을 모두 모은 자만이 보물을 찾는다.\n셋, 등대에 불이 켜지면 배를 숨겨라.\n\n— 붉은 수염',
    },
    chest: { items: [{ item: 'coin', qty: 120 }, { item: 'map_fragment', qty: 2 }, { item: 'gunpowder', qty: 6 }, { item: 'rum', qty: 3 }] },
  },
];

export const LOCATION_BY_ID: Record<string, LocationDef> = Object.fromEntries(LOCATIONS.map((l) => [l.id, l]));

export const BOSS_ARENA = { x: -45, z: -175 };
