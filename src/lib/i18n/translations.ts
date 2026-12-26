import type { LangCode } from './languages'

/**
 * Vocabulary and preset phrases in other languages, keyed by the English (lowercase, trimmed,
 * no trailing punctuation). English needs no entry. Original translations; native-speaker review
 * pending (docs/LANGUAGES.md).
 *
 * When a word or phrase has no translation, Bloom SKIPS it in the second-language slot instead of
 * reading English with a Spanish or Chinese voice (which sounds wrong and teaches nothing).
 */
type Tr = Partial<Record<Exclude<LangCode, 'en'>, string>>

export const WORDS: Record<string, Tr> = {
  apple: { es: 'manzana', zh: '苹果' },
  water: { es: 'agua', zh: '水' },
  mom: { es: 'mamá', zh: '妈妈' },
  dad: { es: 'papá', zh: '爸爸' },
  dog: { es: 'perro', zh: '狗' },
  cat: { es: 'gato', zh: '猫' },
  help: { es: 'ayuda', zh: '帮忙' },
  yes: { es: 'sí', zh: '是' },
  no: { es: 'no', zh: '不' },
  play: { es: 'jugar', zh: '玩' },
  hello: { es: 'hola', zh: '你好' },
  more: { es: 'más', zh: '还要' },
  'thank you': { es: 'gracias', zh: '谢谢' },
  please: { es: 'por favor', zh: '请' },
  hungry: { es: 'hambre', zh: '饿' },
  thirsty: { es: 'sed', zh: '渴' },
  bathroom: { es: 'baño', zh: '洗手间' },
  restroom: { es: 'baño', zh: '洗手间' },
  drink: { es: 'beber', zh: '喝' },
  eat: { es: 'comer', zh: '吃' },
  food: { es: 'comida', zh: '食物' },
  want: { es: 'querer', zh: '想要' },
  need: { es: 'necesitar', zh: '需要' },
  go: { es: 'ir', zh: '去' },
  tired: { es: 'cansado', zh: '累' },
  sleep: { es: 'dormir', zh: '睡觉' },
  outside: { es: 'afuera', zh: '外面' },
  car: { es: 'carro', zh: '汽车' },
  home: { es: 'casa', zh: '家' },
  school: { es: 'escuela', zh: '学校' },
  hurt: { es: 'dolor', zh: '疼' },
  finish: { es: 'terminar', zh: '完成' },
  good: { es: 'bien', zh: '好' },
  work: { es: 'trabajo', zh: '工作' },
  time: { es: 'hora', zh: '时间' },
  book: { es: 'libro', zh: '书' },
  ball: { es: 'pelota', zh: '球' },
  milk: { es: 'leche', zh: '牛奶' },
  coffee: { es: 'café', zh: '咖啡' },
  soda: { es: 'refresco', zh: '汽水' },
  'soda pop': { es: 'refresco', zh: '汽水' },
  juice: { es: 'jugo', zh: '果汁' },
  banana: { es: 'plátano', zh: '香蕉' },
  orange: { es: 'naranja', zh: '橙子' },
  grapes: { es: 'uvas', zh: '葡萄' },
  one: { es: 'uno', zh: '一' },
  two: { es: 'dos', zh: '二' },
  three: { es: 'tres', zh: '三' },
  four: { es: 'cuatro', zh: '四' },
  five: { es: 'cinco', zh: '五' },
  six: { es: 'seis', zh: '六' },
  seven: { es: 'siete', zh: '七' },
  eight: { es: 'ocho', zh: '八' },
  nine: { es: 'nueve', zh: '九' },
  ten: { es: 'diez', zh: '十' },
  eleven: { es: 'once', zh: '十一' },
  twelve: { es: 'doce', zh: '十二' },
  thirteen: { es: 'trece', zh: '十三' },
  fourteen: { es: 'catorce', zh: '十四' },
  fifteen: { es: 'quince', zh: '十五' },
  sixteen: { es: 'dieciséis', zh: '十六' },
  seventeen: { es: 'diecisiete', zh: '十七' },
  eighteen: { es: 'dieciocho', zh: '十八' },
  nineteen: { es: 'diecinueve', zh: '十九' },
  twenty: { es: 'veinte', zh: '二十' },
  apricot: { es: 'albaricoque', zh: '杏' },
  blueberry: { es: 'arándano', zh: '蓝莓' },
  cherry: { es: 'cereza', zh: '樱桃' },
  coconut: { es: 'coco', zh: '椰子' },
  kiwi: { es: 'kiwi', zh: '猕猴桃' },
  lemon: { es: 'limón', zh: '柠檬' },
  lime: { es: 'lima', zh: '青柠' },
  mango: { es: 'mango', zh: '芒果' },
  melon: { es: 'melón', zh: '甜瓜' },
  papaya: { es: 'papaya', zh: '木瓜' },
  peach: { es: 'durazno', zh: '桃子' },
  pear: { es: 'pera', zh: '梨' },
  pineapple: { es: 'piña', zh: '菠萝' },
  plum: { es: 'ciruela', zh: '李子' },
  raspberry: { es: 'frambuesa', zh: '覆盆子' },
  strawberry: { es: 'fresa', zh: '草莓' },
  tangerine: { es: 'mandarina', zh: '橘子' },
  watermelon: { es: 'sandía', zh: '西瓜' },
  carrot: { es: 'zanahoria', zh: '胡萝卜' },
  calabaza: { es: 'calabaza', zh: '绿皮西葫芦' },
  broccoli: { es: 'brócoli', zh: '西兰花' },
  peas: { es: 'chícharos', zh: '豌豆' },
  pea: { es: 'chícharo', zh: '豌豆' },
  lettuce: { es: 'lechuga', zh: '生菜' },
  'green beans': { es: 'ejotes', zh: '四季豆' },
  'green bean': { es: 'ejote', zh: '四季豆' },
  candy: { es: 'dulce', zh: '糖果' },
  candies: { es: 'dulces', zh: '糖果' },
  chocolate: { es: 'chocolate', zh: '巧克力' },
  cookie: { es: 'galleta', zh: '饼干' },
  cookies: { es: 'galletas', zh: '饼干' },
  'ice cream': { es: 'helado', zh: '冰淇淋' },
  lollipop: { es: 'paleta', zh: '棒棒糖' },
  lollipops: { es: 'paletas', zh: '棒棒糖' },
  'gummy bears': { es: 'ositos de goma', zh: '小熊软糖' },
  'gummy bear': { es: 'osito de goma', zh: '小熊软糖' },
  restaurant: { es: 'restaurante', zh: '餐厅' },
  park: { es: 'parque', zh: '公园' },
  store: { es: 'tienda', zh: '商店' },
  bird: { es: 'pájaro', zh: '鸟' },
  fish: { es: 'pez', zh: '鱼' },
  horse: { es: 'caballo', zh: '马' },
  cow: { es: 'vaca', zh: '牛' },
  pig: { es: 'cerdo', zh: '猪' },
  sheep: { es: 'oveja', zh: '绵羊' },
  chicken: { es: 'gallina', zh: '鸡' },
  rooster: { es: 'gallo', zh: '公鸡' },
  duck: { es: 'pato', zh: '鸭子' },
  goat: { es: 'cabra', zh: '山羊' },
  donkey: { es: 'burro', zh: '驴' },
  turkey: { es: 'pavo', zh: '火鸡' },
  gorilla: { es: 'gorila', zh: '大猩猩' },
  tiger: { es: 'tigre', zh: '老虎' },
  jaguar: { es: 'jaguar', zh: '美洲虎' },
  monkey: { es: 'mono', zh: '猴子' },
  chimpanzee: { es: 'chimpancé', zh: '黑猩猩' },
  orangutan: { es: 'orangután', zh: '猩猩' },
  kangaroo: { es: 'canguro', zh: '袋鼠' },
  sloth: { es: 'perezoso', zh: '树懒' },
  elephant: { es: 'elefante', zh: '大象' },
  penguin: { es: 'pingüino', zh: '企鹅' },
  flamingo: { es: 'flamenco', zh: '火烈鸟' },
  ostrich: { es: 'avestruz', zh: '鸵鸟' },
  parrot: { es: 'loro', zh: '鹦鹉' },
  eagle: { es: 'águila', zh: '鹰' },
  alligator: { es: 'caimán', zh: '鳄鱼' },
  tortoise: { es: 'tortuga', zh: '陆龟' },
  'komodo dragon': { es: 'dragón de Komodo', zh: '科莫多巨蜥' },
  snake: { es: 'serpiente', zh: '蛇' },
  gecko: { es: 'geco', zh: '壁虎' },
  frog: { es: 'rana', zh: '青蛙' },
  // Native-speaker review pending (docs/LANGUAGES.md).
  red: { es: 'rojo', zh: '红色' },
  blue: { es: 'azul', zh: '蓝色' },
  green: { es: 'verde', zh: '绿色' },
  yellow: { es: 'amarillo', zh: '黄色' },
}

export const PHRASES: Record<string, Tr> = {
  'are you hungry': { es: '¿Tienes hambre?', zh: '你饿了吗？' },
  'are you thirsty': { es: '¿Tienes sed?', zh: '你渴了吗？' },
  'do you need to go to the restroom': { es: '¿Necesitas ir al baño?', zh: '你需要去洗手间吗？' },
  "do you want to go to mcdonald's or burger king": { es: "¿Quieres ir a McDonald's o a Burger King?", zh: '你想去麦当劳还是汉堡王？' },
  "do you want to go to mcdonald's": { es: "¿Quieres ir a McDonald's?", zh: '你想去麦当劳吗？' },
  'do you want to go to burger king': { es: '¿Quieres ir a Burger King?', zh: '你想去汉堡王吗？' },
  'do you want to go to wienerschnitzel': { es: '¿Quieres ir a Wienerschnitzel?', zh: '你想去Wienerschnitzel热狗店吗？' },
  "do you want to go to raising cane's": { es: "¿Quieres ir a Raising Cane's?", zh: "你想去Raising Cane's炸鸡店吗？" },
  'do you want to go to el pescador': { es: '¿Quieres ir a El Pescador?', zh: '你想去El Pescador海鲜餐厅吗？' },
  'do you want water': { es: '¿Quieres agua?', zh: '你想喝水吗？' },
  'do you want some water': { es: '¿Quieres un poco de agua?', zh: '你想喝点水吗？' },
  'i need to go to the restroom': { es: 'Necesito ir al baño.', zh: '我需要去洗手间。' },
  'are you tired': { es: '¿Estás cansado?', zh: '你累了吗？' },
  'are you sleepy': { es: '¿Tienes sueño?', zh: '你困了吗？' },
  'do you want to play': { es: '¿Quieres jugar?', zh: '你想玩吗？' },
  'do you want to go outside': { es: '¿Quieres salir?', zh: '你想出去吗？' },
  'does something hurt': { es: '¿Te duele algo?', zh: '你哪里疼吗？' },
  'do you need help': { es: '¿Necesitas ayuda?', zh: '你需要帮忙吗？' },
  'time to go home': { es: 'Es hora de ir a casa.', zh: '该回家了。' },
  'time for school': { es: 'Es hora de ir a la escuela.', zh: '该上学了。' },
  'we are going in the car': { es: 'Vamos a ir en el carro.', zh: '我们要坐车了。' },
  "mcdonald's": { es: "McDonald's", zh: '麦当劳' },
  'burger king': { es: 'Burger King', zh: '汉堡王' },
  'i love you': { es: 'Te quiero.', zh: '我爱你。' },
  'i want to eat': { es: 'Quiero comer', zh: '我想吃' },
  'i want to go to': { es: 'Quiero ir a', zh: '我想去' },
  'i see a': { es: 'Veo', zh: '我看见' },
  'i want to go home': { es: 'Quiero ir a casa.', zh: '我想回家。' },
  'i want to eat an apple': { es: 'Quiero comer una manzana.', zh: '我想吃一个苹果。' },
  'i want to eat a banana': { es: 'Quiero comer un plátano.', zh: '我想吃一根香蕉。' },
  'i want to eat an orange': { es: 'Quiero comer una naranja.', zh: '我想吃一个橙子。' },
  'i want to eat grapes': { es: 'Quiero comer uvas.', zh: '我想吃葡萄。' },
  'i want to eat a carrot': { es: 'Quiero comer una zanahoria.', zh: '我想吃一根胡萝卜。' },
  'i want to eat broccoli': { es: 'Quiero comer brócoli.', zh: '我想吃西兰花。' },
  'i see a dog': { es: 'Veo un perro.', zh: '我看见一只狗。' },
  'i see a cat': { es: 'Veo un gato.', zh: '我看见一只猫。' },
  'i see a bird': { es: 'Veo un pájaro.', zh: '我看见一只鸟。' },
  'i see a fish': { es: 'Veo un pez.', zh: '我看见一条鱼。' },
  'i see a horse': { es: 'Veo un caballo.', zh: '我看见一匹马。' },
  'i see a cow': { es: 'Veo una vaca.', zh: '我看见一头牛。' },
  'i want to go to the restroom': { es: 'Quiero ir al baño.', zh: '我想去洗手间。' },
  'i want to go to the park': { es: 'Quiero ir al parque.', zh: '我想去公园。' },
  'i want to go to school': { es: 'Quiero ir a la escuela.', zh: '我想去学校。' },
  'i want to go to the store': { es: 'Quiero ir a la tienda.', zh: '我想去商店。' },
  // Native-speaker review pending (docs/LANGUAGES.md).
  'all done': { es: 'Ya terminé.', zh: '做完了。' },
}

/** Words a teacher/parent added (with an optional Spanish name). Filled from the family's saved custom words. */
const CUSTOM_WORDS: Record<string, Tr> = {}
export function registerCustomTranslation(english: string, lang: Exclude<LangCode, 'en'>, text: string | undefined) {
  const k = keyOf(english)
  if (!k) return
  const t = text?.trim()
  if (t) CUSTOM_WORDS[k] = { ...CUSTOM_WORDS[k], [lang]: t }
  else if (CUSTOM_WORDS[k]) delete CUSTOM_WORDS[k][lang]
}

/** Words from the shared cards library (published by the Bloom creator for every family). A family's own custom name wins. */
const SHARED_WORDS: Record<string, Tr> = {}
export function registerSharedTranslation(english: string, lang: Exclude<LangCode, 'en'>, text: string | undefined) {
  const k = keyOf(english)
  if (!k) return
  const t = text?.trim()
  if (t) SHARED_WORDS[k] = { ...SHARED_WORDS[k], [lang]: t }
  else if (SHARED_WORDS[k]) delete SHARED_WORDS[k][lang]
}

export const keyOf = (english: string) => english.replace(/[\u2018\u2019]/g, "'").trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?¡¿]+$/g, '').trim()

/** The text in `lang`, or null when there is no translation (English always returns the input). */
export function translate(english: string, lang: LangCode): string | null {
  if (lang === 'en') return english
  const k = keyOf(english)
  return CUSTOM_WORDS[k]?.[lang] ?? SHARED_WORDS[k]?.[lang] ?? PHRASES[k]?.[lang] ?? WORDS[k]?.[lang] ?? null
}
