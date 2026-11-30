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
  juice: { es: 'jugo', zh: '果汁' },
  banana: { es: 'plátano', zh: '香蕉' },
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
  'are you tired': { es: '¿Estás cansado?', zh: '你累了吗？' },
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
  'all done': { es: 'Ya terminé.', zh: '做完了。' },
}

export const keyOf = (english: string) => english.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?¡¿]+$/g, '').trim()

/** The text in `lang`, or null when there is no translation (English always returns the input). */
export function translate(english: string, lang: LangCode): string | null {
  if (lang === 'en') return english
  const k = keyOf(english)
  return PHRASES[k]?.[lang] ?? WORDS[k]?.[lang] ?? null
}
