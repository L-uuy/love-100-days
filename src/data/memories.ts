import type { CoupleConfig, MemoryItem } from '../types';

/**
 * 只需修改这里的文字与 photo 路径，即可把整座花房里的回忆替换成你们最私密的真实记录。
 * 以后想放合照时，把照片放进 public/photos/ 文件夹，并填上 photo: './photos/xxx.jpg' 即可；
 * 留空时会自动展示与这朵花对应的手绘感植物标本画板。
 */
export const COUPLE_CONFIG: CoupleConfig = {
  anniversaryDay: 100,
  startDate: 'DAY 001 → DAY 100',
  herName: '最喜欢的你',
  myName: '一直陪着你的我',
  conservatoryTitle: '第 100 天的秘密花海',
  outsidePrompt: '轻触丝带花瓣 · 循着微风走进去',
  revealWhisper: '穿过整片花海，终于找到为你留住的第 100 天',
  finaleQuote: '你说想让花留得久一点，所以我把你第一次收到的这束花，种进了永远不会凋谢的第 100 天。',
  finaleLetterTitle: '写给第一百天的你',
  finaleLetterParagraphs: [
    '还记得你生日那天，捧着这束绿蓝相间的花时说，真希望能让它们留得再久一点。',
    '鲜花总会慢慢低头，但我想把你收到花时的开心，连同我们在一起的这一百个日夜，一起放进这座只有绿色和蓝色的玻璃花房里。',
    '从第一天的心动试探，到今天习惯早安晚安、习惯把每个零碎日常第一个分享给你——100 天过得像一阵很温柔的风，却已经足够让我确定，我想和你走过很多个春夏秋冬。',
    '以后不管是第 365 天，还是第 1000 天，只要想看了，随时推开这扇门，你最喜欢的花永远都在这里开着。',
  ],
  finaleSignature: '相爱第一百天 · 献给永远明媚的你',
  finalePhoto: '',
};

export const MEMORIES: MemoryItem[] = [
  {
    id: 'blue-lily',
    dayLabel: 'DAY 001',
    flowerName: '蓝边白重瓣百合',
    latinSubtitle: 'Lilium · Porcelain Edge',
    accentColor: '#5BA4F5',
    glowColor: '#7DC3FF',
    title: '故事开始的那天',
    subtitle: '绿与蓝交汇的序章',
    story:
      '这朵开在花束正中央的蓝边百合，像极了我们刚在一起时的心情——既清澈又热烈。那天起，我开始留意你喜欢的每一种绿和蓝，也开始把关于你的小事悄悄记在心里。',
    whisper: '“原来真的会有一个人，让寻常傍晚也泛起光。”',
    photo: '',
    photoCaption: 'NO. 01 · 绿与蓝的交汇标本',
    noteIndex: 0,
  },
  {
    id: 'sky-star',
    dayLabel: 'DAY 016',
    flowerName: '冰蓝六瓣星花',
    latinSubtitle: 'Cerulean Star Bloom',
    accentColor: '#6EB4F7',
    glowColor: '#A2D5FF',
    title: '第一次并肩走很远的路',
    subtitle: '晚风与不愿结束的散步',
    story:
      '一起压马路、聊着天南地北的琐事，明明走了很久却完全不觉得累。等红绿灯的几十秒、风吹起发梢的瞬间，都变成了后来反复回味的画面。',
    whisper: '“只要走在你身边，连绕远路也觉得刚刚好。”',
    photo: '',
    photoCaption: 'NO. 02 · 澄澈蓝星花标本',
    noteIndex: 1,
  },
  {
    id: 'mint-tulip',
    dayLabel: 'DAY 031',
    flowerName: '奶白薄荷郁金香',
    latinSubtitle: 'Tulipa · Mint Ivory',
    accentColor: '#98D9A2',
    glowColor: '#C5F2CA',
    title: '你的生日与这一束花',
    subtitle: '“真想让花留得久一点”',
    story:
      '挑这束花的时候，一眼就觉得它写着你的名字——清爽的青苹果绿、澄澈的碎冰蓝、温柔的奶白丝带。听你念叨着想让它开久一点，我就偷偷记下了这个心愿。',
    whisper: '“鲜花会谢，但为你种下的这一束不会。”',
    photo: '',
    photoCaption: 'NO. 03 · 奶白浅绿郁金香标本',
    noteIndex: 2,
  },
  {
    id: 'mint-scabiosa',
    dayLabel: 'DAY 049',
    flowerName: '薄荷绿松虫草绒球',
    latinSubtitle: 'Scabiosa · Seafoam Cloud',
    accentColor: '#8EDCC8',
    glowColor: '#BDF5E6',
    title: '藏在日常里的柔软默契',
    subtitle: '半百之夜的松弛感',
    story:
      '像这朵蓬松柔软的薄荷绒球一样，相处越久，越觉得和你在一起无比安心。不用刻意找话题，一起发呆、分享同一副耳机、吃一顿热乎乎的晚饭，就已经是最好的时光。',
    whisper: '“喜欢和你在一起时，连安静都很温柔。”',
    photo: '',
    photoCaption: 'NO. 04 · 薄荷绒球花标本',
    noteIndex: 3,
  },
  {
    id: 'ice-rose',
    dayLabel: 'DAY 066',
    flowerName: '碎冰蓝与青柠玫瑰',
    latinSubtitle: 'Rosa · Frost & Celadon',
    accentColor: '#7DC4E8',
    glowColor: '#B5E4FA',
    title: '属于我们的双色浪漫',
    subtitle: '一朵是你的绿，一朵是你的蓝',
    story:
      '花束里紧紧挨在一起的薄荷绿玫瑰和碎冰蓝玫瑰，就像我们两个。偶尔有小情绪、偶尔互相逗笑，但每次回头，手依然稳稳牵在一起。',
    whisper: '“世界很大，幸好我们偏偏喜欢着彼此的棱角。”',
    photo: '',
    photoCaption: 'NO. 05 · 冰蓝青柠双生玫瑰标本',
    noteIndex: 4,
  },
  {
    id: 'delphinium',
    dayLabel: 'DAY 084',
    flowerName: '浅蓝飞燕草花穗',
    latinSubtitle: 'Delphinium · Sky Spire',
    accentColor: '#90C2F2',
    glowColor: '#C4E2FF',
    title: '悄悄聊起的未来清单',
    subtitle: '想和你一起去的很多地方',
    story:
      '高高舒展的飞燕草像是朝着天空生长的期待。我们聊起以后想一起看的海、想一起打卡的小店、想一起度过的下个季节——有你在的未来，光想想就觉得发亮。',
    whisper: '“把还没去过的风景，都提前预约给你。”',
    photo: '',
    photoCaption: 'NO. 06 · 晴空飞燕草标本',
    noteIndex: 5,
  },
  {
    id: 'green-stock',
    dayLabel: 'DAY 100',
    flowerName: '翠绿紫罗兰与白剑兰',
    latinSubtitle: 'Matthiola · Spring Emerald',
    accentColor: '#8ED182',
    glowColor: '#C2F0B6',
    title: '第一百天 · 花房长明',
    subtitle: '愿爱意如春草常青',
    story:
      '一转眼就是第 100 天啦。谢谢你让这 100 天里的每一帧都闪闪发光。现在七朵花都为你亮起来了——轻触花束下方的奶白丝带，拆开我写给你的第 100 天长信吧。',
    whisper: '“一百天只是序章，故事还很长，我们慢慢走。”',
    photo: '',
    photoCaption: 'NO. 07 · 春意常青标本',
    noteIndex: 6,
  },
];

export const MEMORY_MAP: Record<string, MemoryItem> = Object.fromEntries(
  MEMORIES.map((m) => [m.id, m]),
);
