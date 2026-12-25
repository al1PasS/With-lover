import type { components } from "../api/schema";

export type Hall = components["schemas"]["GameHall"];
export type Turn = components["schemas"]["GameTurn"];
export type Move = components["schemas"]["GameMove"];
export type Letter = components["schemas"]["GameLetter"];
export type Game = Hall["standings"][number]["game"];
export type Challenge = components["schemas"]["ChallengeView"];
export type Draft = components["schemas"]["ChallengeDraft"];
export type Guess = components["schemas"]["ChallengeGuess"];
export type PairGame = Challenge["game"];
export type CardGame = "highlow" | "blackjack";
export type Solo = "memory" | "duel" | CardGame;
export type ActionGame = "snake" | "space";
export type Hand = components["schemas"]["BlackjackHand"];
export type Replay = components["schemas"]["GameReplay"];
export function normalizeGuess(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{Z}\p{P}\s]+/gu, "");
}
export const awards = { draw: [100, 50], hum: [100, 70, 40] };
export const titles = {
  letters: "默契来信",
  draw: "你画我猜",
  hum: "十秒哼歌",
  memory: "星光翻翻乐",
  duel: "小熊猜拳",
  camp: "松湖七夜",
  snake: "贪吃蛇",
  space: "星球保卫战",
  highlow: "扑克猜大小",
  blackjack: "二十一点",
  garden: "我们的小芽",
  gacha: "今晚吃什么",
};
export const games: Game[] = [
  "letters",
  "draw",
  "hum",
  "camp",
  "snake",
  "space",
  "memory",
  "duel",
  "highlow",
  "blackjack",
];

export function matchedCards({ moves, faces }: Turn) {
  const matched = new Set<number>();
  for (let i = 1; i < moves.length; i += 2) {
    if (faces[i] === faces[i - 1]) {
      matched.add(moves[i]);
      matched.add(moves[i - 1]);
    }
  }
  return matched;
}

export function duelPoints(hand: number, bear: number): number {
  return hand === bear ? 10 : (hand + 2) % 3 === bear ? 20 : 0;
}

export function letterPoints(mine: string, theirs: string) {
  return [...mine.slice(5)].reduce(
    (score, guess, i) => score + (guess === theirs[i] ? 20 : 0),
    0,
  );
}

// Published question IDs and choice order stay stable so a sealed letter survives an upgrade.
const questions = [
  ["多出来的半天假，你想怎么过？", "睡到自然醒", "坐车去邻城"],
  ["雨刚停，出门买点什么？", "两杯热可可", "一束小雏菊"],
  ["如果可以重播一天，你会选？", "第一次见面", "最近一次旅行"],
  ["散步时突然听到喜欢的歌，你想？", "牵手慢慢走", "拉着对方跳舞"],
  ["今晚只能留下一样纪念品，你选？", "一张合照", "一段晚安录音"],
  ["约会迟到了，什么最能哄好你？", "一个大大的拥抱", "一份刚出炉的点心"],
  ["抽到一张旅行券，想住在哪里？", "海边的灯塔", "山里的木屋"],
  ["周末的早餐，你更期待哪一个？", "一起包馄饨", "出门逛早市"],
  ["对方有个秘密惊喜，你会？", "先猜三个答案", "闭上眼等揭晓"],
  ["如果合开一家小店，你想卖什么？", "手作陶器", "花和咖啡"],
  ["旅途中走错了路，你会？", "顺路探个险", "找回原路线"],
  ["收到一张空白明信片，你想写？", "十年后的约定", "今天的小确幸"],
  ["电影散场时，你想？", "坐到字幕结束", "边走边聊剧情"],
  ["突然停电了，你想一起做什么？", "点蜡烛讲故事", "在阳台找星座"],
  ["一年只拍一次情侣照，你会选？", "同一地点年年拍", "每年换座城市"],
  ["吵架后和好的第一步，你更喜欢？", "先把话说开", "先抱一会儿"],
  ["短途旅行只能带一件，你选？", "拍立得", "野餐垫"],
  ["两个人学一项新技能，你选？", "双人舞", "烘焙"],
  ["过生日最想收到哪种祝福？", "零点的长信", "早晨的床头花"],
  ["今天的月亮很圆，想做什么？", "骑车去河边", "躺着听一首歌"],
  ["忙了一天回家，更想要哪一种？", "听对方说趣事", "安静靠在一起"],
  ["如果多了一间空房，你想布置成？", "家庭影院", "双人书房"],
  ["下次见面，你更想在哪里等？", "车站出站口", "常去的那家店"],
  ["冰淇淋只剩最后一口，你会？", "一人一半", "全留给对方"],
  ["手机里最舍不得删的是？", "模糊的抓拍", "认真摆好的合照"],
  ["纪念日想去哪儿吃饭？", "第一次约会的店", "没去过的新店"],
  ["如果两个人互换一天生活，你最想？", "翻翻对方的歌单", "走一遍对方的通勤路"],
  ["夏天傍晚，你想和对方去？", "夜市吃小吃", "草地吹晚风"],
  ["收到一句“我想你了”，你会？", "马上打电话", "回一张自拍"],
  ["把今天装进时间胶囊，你会放？", "今天的车票", "写给对方的便签"],
] as const;

export function prompts(round: number) {
  // Traverse five distinct questions, varying the starting point and spacing by round.
  const step = [1, 7, 11, 13, 17][Math.floor((round - 1) / 6) % 5];
  return Array.from(
    { length: 5 },
    (_, i) =>
      questions[
        ((round - 1) * 5 + Math.floor((round - 1) / 6) + i * step) %
          questions.length
      ],
  );
}
