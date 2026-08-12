export const ARCHETYPES = {
  peter: {
    id: 'peter', name: '피터', englishName: 'PETER', role: '인도 · 근접', color: '#55b8da', accent: '#e6f9ff', image: '/characters/modeled/peter-2_5d.png',
    description: '지혜의 등불로 망각을 밀어냅니다. 가까이 모인 적을 한 번에 정리하는 든든한 인도자.',
    tags: ['GUIDE', 'BURST'], hp: 145, speed: 298, attackRate: 0.38, damage: 56, range: 162,
    special: '지혜의 등불', specialCooldown: 7.5, dashCooldown: 1.25,
  },
  qman: {
    id: 'qman', name: '큐맨', englishName: 'Q-MAN', role: '질문 · 원거리', color: '#ff6a2a', accent: '#fff2df', image: '/characters/modeled/qman-2_5d.png',
    description: '좋은 질문은 어둠을 꿰뚫습니다. 빠른 Q-볼을 연속으로 던져 흐름을 끊지 않는 영웅.',
    tags: ['QUESTION', 'FLOW'], hp: 105, speed: 328, attackRate: 0.16, damage: 25, range: 820,
    special: '정답은 하나!', specialCooldown: 8, dashCooldown: 1.05,
  },
  guitarman: {
    id: 'guitarman', name: '기타맨', englishName: 'GUITAR MAN', role: '찬양 · 연쇄', color: '#d34b43', accent: '#fff2c9', image: '/characters/modeled/guitarman-2_5d.png',
    description: '기쁨의 울림은 계속 번집니다. 음표가 적 사이를 튕기며 무리를 하나의 리듬으로 묶습니다.',
    tags: ['PRAISE', 'CHAIN'], hp: 115, speed: 292, attackRate: 0.31, damage: 39, range: 670,
    special: '기쁨의 합주', specialCooldown: 9, dashCooldown: 1.35,
  },
};

export const CHARACTER_LOADOUTS = {
  peter: {
    equipment: [
      { id: 'peter-truth-lantern', icon: '✦', name: '진리의 등불', desc: '근접 범위 +18% · 특수기 재사용 -10%', mods: { areaMul: 1.18, specialCooldownMul: .9 } },
      { id: 'peter-argyle-aegis', icon: '◆', name: '아가일 수호패', desc: '최대 마음 +32 · 특수기 사용 시 보호막 +28', mods: { maxHpAdd: 32, damageMul: .94 }, traits: { barrierOnSpecial: 28 } },
      { id: 'peter-crimson-bow', icon: '∞', name: '붉은 나비넥타이', desc: '공격력 +16% · 결정적 울림 +8%', mods: { damageMul: 1.16, critAdd: .08 } },
    ],
    skins: [
      { id: 'peter-classic', icon: '●', name: '클래식 교사', desc: '피터의 상징적인 기본 의상', filter: 'brightness(1)', aura: '#55b8da' },
      { id: 'peter-starlight', icon: '✧', name: '별빛 사서', desc: '푸른 별빛이 감도는 지혜의 의상', filter: 'saturate(.82) brightness(1.11) contrast(1.04)', aura: '#9697ff' },
      { id: 'peter-golden', icon: '☀', name: '황금 문답관', desc: '양피지와 금박을 닮은 축제 의상', filter: 'sepia(.12) saturate(1.12) brightness(1.06)', aura: '#ffd45f' },
    ],
    skills: [
      { id: 'peter-wisdom-lantern', icon: '☀', image: '/skills/peter-wisdom-lantern.png', name: '지혜의 등불', desc: '주변의 망각과 적탄을 한 번에 밀어낸다.', cooldown: 7.5 },
      { id: 'peter-covenant-fence', icon: '⬡', image: '/skills/peter-covenant-fence.png', name: '언약의 울타리', desc: '보호막을 세우고 가까운 적을 밀어낸다.', cooldown: 8.5 },
      { id: 'peter-path-of-light', icon: '➤', image: '/skills/peter-path-of-light.png', name: '지혜의 길', desc: '바라보는 방향으로 긴 진리의 빛을 쏜다.', cooldown: 7.8 },
    ],
  },
  qman: {
    equipment: [
      { id: 'qman-q-core', icon: 'Q', name: 'Q-코어', desc: '공격 속도 +18% · 공격력 -6%', mods: { attackRateMul: .82, damageMul: .94 } },
      { id: 'qman-question-cape', icon: '↯', name: '질문자 망토', desc: '이동 속도 +12% · 도약 재사용 -22%', mods: { speedMul: 1.12, dashCooldownMul: .78 } },
      { id: 'qman-answer-lens', icon: '◎', name: '정답 추적 렌즈', desc: 'Q-볼 관통 +1 · 결정적 울림 +7%', mods: { critAdd: .07 }, traits: { projectilePierce: 1 } },
    ],
    skins: [
      { id: 'qman-classic', icon: '●', name: '클래식 Q', desc: '주황 불꽃 머리와 분홍 망토의 기본 의상', filter: 'brightness(1)', aura: '#ff6a2a' },
      { id: 'qman-cyan', icon: '◇', name: '사이버 질문자', desc: '차가운 청록빛 고속 전투 조명 스킨', filter: 'saturate(.9) brightness(1.1) contrast(1.06)', aura: '#65e8ff' },
      { id: 'qman-violet', icon: '✦', name: '미스터리 Q', desc: '보랏빛 미지의 질문을 담은 조명 스킨', filter: 'saturate(1.12) brightness(1.04) contrast(1.07)', aura: '#bd80ff' },
    ],
    skills: [
      { id: 'qman-one-answer', icon: 'Q', image: '/skills/qman-one-answer.png', name: '정답은 하나!', desc: '전방에 관통 Q-볼을 부채꼴로 난사한다.', cooldown: 8 },
      { id: 'qman-why-rush', icon: '↯', image: '/skills/qman-why-rush.png', name: '왜? 러시', desc: '질문 궤적을 남기며 전방을 단숨에 관통한다.', cooldown: 6.8 },
      { id: 'qman-question-chain', icon: '∞', image: '/skills/qman-question-chain.png', name: '질문의 연쇄', desc: '적을 추적하는 회전 Q-볼을 사방으로 전개한다.', cooldown: 8.6 },
    ],
  },
  guitarman: {
    equipment: [
      { id: 'guitar-resonance-pick', icon: '♪', name: '공명의 피크', desc: '공격력 +12% · 연주 속도 +8%', mods: { damageMul: 1.12, attackRateMul: .92 } },
      { id: 'guitar-chorus-strap', icon: '∞', name: '합창 스트랩', desc: '음표 연쇄 +2 · 공격력 -5%', mods: { damageMul: .95 }, traits: { extraChain: 2 } },
      { id: 'guitar-oak-bridge', icon: '♬', name: '참나무 브리지', desc: '울림 범위 +18% · 최대 마음 +18', mods: { areaMul: 1.18, maxHpAdd: 18 } },
    ],
    skins: [
      { id: 'guitar-classic', icon: '●', name: '클래식 밴드', desc: '붉은 셔츠와 원목 기타의 기본 의상', filter: 'brightness(1)', aura: '#d34b43' },
      { id: 'guitar-sunrise', icon: '☀', name: '선라이즈 세션', desc: '따뜻한 아침 공연을 닮은 황금 의상', filter: 'sepia(.3) saturate(1.32) brightness(1.08)', aura: '#ffbd59' },
      { id: 'guitar-moonstage', icon: '☾', name: '문라이트 스테이지', desc: '남보라 조명 아래의 밤 공연 의상', filter: 'saturate(.86) brightness(1.07) contrast(1.09)', aura: '#899cff' },
    ],
    skills: [
      { id: 'guitar-joy-chorus', icon: '♫', image: '/skills/guitar-joy-chorus.png', name: '기쁨의 합주', desc: '가까운 적들을 차례로 잇는 공명의 연쇄를 만든다.', cooldown: 9 },
      { id: 'guitar-truth-solo', icon: '♬', image: '/skills/guitar-truth-solo.png', name: '진리의 솔로', desc: '강한 관통 음표 다섯 개를 전방으로 연주한다.', cooldown: 7.4 },
      { id: 'guitar-healing-chorus', icon: '♥', image: '/skills/guitar-healing-chorus.png', name: '회복의 코러스', desc: '넓은 울림으로 적을 늦추고 마음을 회복한다.', cooldown: 10 },
    ],
  },
};

export const DEFAULT_LOADOUTS = Object.fromEntries(Object.entries(CHARACTER_LOADOUTS).map(([id, options]) => [id, {
  equipmentId: options.equipment[0].id,
  skinId: options.skins[0].id,
  skillId: options.skills[0].id,
}]));

export const UPGRADES = [
  { id: 'razor', rarity: 'COMMON', icon: '◇', name: '분명한 대답', desc: '공격력 +18%', apply: s => { s.damage *= 1.18; } },
  { id: 'tempo', rarity: 'COMMON', icon: '♫', name: '기쁨의 박자', desc: '공격 속도 +16%', apply: s => { s.attackRate *= 0.84; } },
  { id: 'shell', rarity: 'COMMON', icon: '⬡', name: '은혜의 울타리', desc: '최대 체력 +25, 즉시 25 회복', apply: s => { s.maxHp += 25; s.hp = Math.min(s.maxHp, s.hp + 25); } },
  { id: 'velocity', rarity: 'COMMON', icon: '➤', name: '담대한 발걸음', desc: '이동 속도 +12%', apply: s => { s.speed *= 1.12; } },
  { id: 'critical', rarity: 'RARE', icon: '✦', name: '진리의 빛', desc: '결정적 울림 확률 +15%', apply: s => { s.crit = Math.min(0.75, s.crit + 0.15); } },
  { id: 'echo', rarity: 'RARE', icon: '∞', name: '함께하는 메아리', desc: '투사체 +1 / 근접 울림 1회 반복', apply: s => { s.multishot += 1; } },
  { id: 'leech', rarity: 'RARE', icon: '♥', name: '회복의 노래', desc: '망각 해소 시 마음 3 회복', apply: s => { s.leech += 3; } },
  { id: 'dashcore', rarity: 'RARE', icon: '↯', name: '믿음의 도약', desc: '도약 재사용 -30%, 도약 후 1초간 공격력 +35%', apply: s => { s.dashCooldown *= 0.7; s.dashAmp = true; } },
  { id: 'overclock', rarity: 'MYTHIC', icon: '△', name: '한 가지 목적', desc: '공격력 +35%, 최대 마음 -15%', apply: s => { s.damage *= 1.35; s.maxHp *= 0.85; s.hp = Math.min(s.hp, s.maxHp); } },
  { id: 'storm', rarity: 'MYTHIC', icon: '☀', name: '영원한 즐거움', desc: '특수기 재사용 -40%, 범위 +25%', apply: s => { s.specialCooldown *= 0.6; s.area *= 1.25; } },
];

export const ENEMY_TYPES = {
  husk: { hp: 52, speed: 138, radius: 18, damage: 11, score: 90, color: '#ff5d7a' },
  fang: { hp: 86, speed: 112, radius: 23, damage: 18, score: 150, color: '#ff9366' },
  seer: { hp: 70, speed: 78, radius: 21, damage: 13, score: 180, color: '#c58cff' },
  titan: { hp: 230, speed: 58, radius: 35, damage: 25, score: 380, color: '#ffce6b' },
  archon: { hp: 1700, speed: 86, radius: 62, damage: 22, score: 5000, color: '#f9f3ff' },
};

export const CATECHISM = [
  {
    number: 1,
    question: '사람의 가장 중요한 목적은 무엇일까요?',
    choices: ['성공해서 이름을 남기는 것', '하나님을 영화롭게 하고 영원토록 즐거워하는 것', '실수하지 않고 완벽해지는 것'],
    correct: 1,
    shortAnswer: '하나님을 영화롭게 하고, 영원토록 그분을 즐거워하는 것입니다.',
    insight: '목적은 두 개가 아니라 하나예요. 하나님을 높이는 삶과 그분 안에서 누리는 기쁨은 함께 갑니다.',
    episode: '웨민소 5화 · 사람의 제일 되는 목적',
    video: 'https://www.youtube.com/watch?v=0u_H4QY0cVA',
  },
  {
    number: 2,
    question: '그 목적을 어떻게 살아갈지 알려 주는 유일한 기준은 무엇일까요?',
    choices: ['사람들의 인기와 반응', '그날의 기분', '구약과 신약에 담긴 하나님의 말씀'],
    correct: 2,
    shortAnswer: '구약과 신약 성경에 담긴 하나님의 말씀이 유일한 기준입니다.',
    insight: '울타리는 우리를 가두는 벽이 아니라, 어디로 걸어갈지 분명히 보여 주는 안전한 기준이에요.',
    episode: '웨민소 1화 · 소요리문답 여행을 떠나요',
    video: 'https://www.youtube.com/watch?v=bWcl5XJTeQE',
  },
  {
    number: 3,
    question: '성경이 가장 중요하게 가르치는 두 가지는 무엇일까요?',
    choices: ['하나님에 관해 믿을 것과 하나님이 요구하시는 의무', '세상의 모든 지식과 미래의 비밀', '잘 사는 방법과 성공하는 기술'],
    correct: 0,
    shortAnswer: '하나님에 관해 무엇을 믿을지, 그리고 하나님이 사람에게 요구하시는 의무가 무엇인지 가르칩니다.',
    insight: '바른 믿음은 생각에만 머물지 않고 삶의 방향이 됩니다. 믿는 것과 살아가는 것은 연결되어 있어요.',
    episode: '웨민소 14화 · 성경대로 믿는 믿음',
    video: 'https://www.youtube.com/watch?v=TQAUhTg9aeM',
  },
];

export const MEDIA_LINKS = {
  channel: 'https://www.youtube.com/@najonwooltari',
  site: 'https://www.wooltari.com/weminso_kr',
  standard: 'https://www.opc.org/sc.html',
};

export const WAVE_DURATION = 18;
export const SAVE_VERSION = 1;
