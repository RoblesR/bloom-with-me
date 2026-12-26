import { getStore } from '../storage/store'
import { bumpCardMedia, mediaVersion, onCardMediaChange } from '../board/cardMedia'
import { photoKey } from '../board/plan'
import { numberDefinition } from '../lessons/numbers'

/**
 * Short, kid-friendly definitions for the vocabulary flashcards, written by hand (no generated text).
 * Grown-ups can add a definition for any other card; it is saved as carddef:<key> (family scope).
 */
export const DEFINITIONS: Record<string, string> = {
  APPLE: 'A round fruit that is red or green and grows on trees. You can eat it raw or cooked.',
  AVOCADO: 'A creamy green fruit we mash for guacamole or spread on toast.',
  BANANA: 'A long, yellow fruit. You peel it before you eat it.',
  ORANGE: 'A round, orange fruit. It is juicy and a little sweet.',
  GRAPES: 'Small, round fruits that grow in bunches. They can be green or purple.',
  APRICOT: 'A small, soft, orange fruit with a big seed inside.',
  BLUEBERRY: 'A tiny, round, blue fruit. It is sweet and grows on bushes.',
  CHERRY: 'A small, round, red fruit with a stem and a hard seed inside.',
  COCONUT: 'A big, hard, brown fruit that is hairy outside. It has sweet water inside.',
  KIWI: 'A small fruit with fuzzy brown skin and green inside.',
  LEMON: 'A yellow fruit that is very sour. We squeeze it to make lemonade.',
  LIME: 'A small, green fruit that is sour.',
  MANGO: 'A sweet, juicy fruit that is orange and yellow inside.',
  MELON: 'A big, round fruit that is sweet and juicy inside.',
  PAPAYA: 'A long, sweet fruit that is orange inside with little black seeds.',
  PEACH: 'A soft, fuzzy fruit that is orange and pink. It is juicy and sweet.',
  PEAR: 'A fruit that is round at the bottom and thin at the top. It is sweet and juicy.',
  PINEAPPLE: 'A big, spiky fruit with a crown of leaves. It is yellow and sweet inside.',
  PLUM: 'A small, round, purple fruit. It is soft and juicy.',
  RASPBERRY: 'A small, red, bumpy berry. It is sweet and a little sour.',
  STRAWBERRY: 'A red, heart-shaped fruit with tiny seeds on the outside.',
  TANGERINE: 'A small orange fruit that is easy to peel and sweet to eat.',
  WATERMELON: 'A big, green fruit that is red and juicy inside, with black seeds.',
  CARROT: 'A long, orange vegetable that grows under the ground. Rabbits like carrots.',
  BROCCOLI: 'A green vegetable that looks like a tiny tree.',
  CALABAZA: 'A long, green squash that we slice and cook in soups, stews, and stir-fries.',
  DOG: 'A furry pet that barks and wags its tail.',
  CAT: 'A furry pet that purrs and says meow.',
  BIRD: 'An animal with feathers and wings. Most birds can fly.',
  FISH: 'An animal that lives in water and swims with fins.',
  COW: 'A big farm animal that says moo and gives us milk.',
  HORSE: 'A big animal you can ride. It has a long mane.',
  PIG: 'A pink farm animal with a curly tail that says oink.',
  SHEEP: 'A fluffy farm animal with soft wool that says baa.',
  CHICKEN: 'A farm bird that lays eggs and says cluck, cluck.',
  ROOSTER: 'A farm bird with a red comb that crows cock-a-doodle-doo.',
  DUCK: 'A farm bird with a flat beak that swims and says quack.',
  GOAT: 'A farm animal with horns and a little beard that says maa.',
  DONKEY: 'A gray farm animal with long ears that says hee-haw.',
  TURKEY: 'A big farm bird with a fan of tail feathers that says gobble.',
  GORILLA: 'A big, gentle ape with dark fur and a silver back.',
  TIGER: 'A big orange cat with black stripes that lives in the forest.',
  JAGUAR: 'A fast, spotted wild cat with golden fur and dark spots.',
  MONKEY: 'A playful animal with a long curling tail that loves to climb.',
  CHIMPANZEE: 'A smart, playful ape with big ears and no tail.',
  ORANGUTAN: 'A gentle ape with long, shaggy orange fur that lives in trees.',
  KANGAROO: 'A bouncy animal with strong back legs and a pouch for its baby.',
  SLOTH: 'A slow, sleepy animal that hangs from tree branches.',
  ELEPHANT: 'A big gray animal with huge ears and a long trunk.',
  PENGUIN: 'A black-and-white bird that cannot fly but loves to swim.',
  FLAMINGO: 'A tall pink bird with long legs and a curved beak.',
  OSTRICH: 'The biggest bird in the world. It cannot fly, but it runs very fast.',
  PARROT: 'A colorful bird with a curved beak that can copy sounds.',
  EAGLE: 'A big, strong bird with sharp eyes that soars high in the sky.',
  ALLIGATOR: 'A big green reptile with a wide snout that lives near water.',
  TORTOISE: 'A slow, gentle land reptile with a hard domed shell.',
  KOMODODRAGON: 'A giant scaly lizard with strong legs and a long tail.',
  SNAKE: 'A long, scaly reptile with no legs that slithers on the ground.',
  GECKO: 'A small, bright green lizard that climbs walls with sticky toes.',
  FROG: 'A green animal with long legs that leaps and says ribbit.',
  HOME: 'The place where you live with your family.',
  SCHOOL: 'The place where kids go to learn and play with friends.',
  PARK: 'A place outside with grass, trees and swings to play on.',
  STORE: 'A place where people buy food, clothes and toys.',
  RESTROOM: 'A restroom is the bathroom where you go to use the toilet and wash your hands. Sometimes a restroom sign shows both a boy and a girl together, which means you can use it when it is available.',
  WATER: 'Water is the clear drink that keeps your body healthy when you are thirsty.',
  MOM: 'Mom is your mother, a grown-up who loves you and takes care of you.',
  DAD: 'Dad is your father, a grown-up who loves you and takes care of you.',
  HELP: 'Help is what you ask for when something is hard and you need a hand.',
  YES: 'Yes is the word you say when you agree or want something.',
  NO: 'No is the word you say when you do not want something.',
  PLAY: 'Play is having fun with toys, games or friends.',
  PIZZA: 'Pizza is a round, flat bread with tomato sauce and melted cheese on top.',
  FRENCHFRIES: 'French fries are thin sticks of potato cooked until crispy and golden.',
  HAMBURGER: 'A hamburger is a meat patty inside a soft round bun.',
  CHICKENNUGGETS: 'Chicken nuggets are small, crispy pieces of chicken you can dip in sauce.',
  HOTDOG: 'A hot dog is a long sausage inside a soft bun.',
  TACO: 'A taco is a folded tortilla filled with meat, cheese or beans.',
  SANDWICH: 'A sandwich is food like cheese or turkey between two slices of bread.',
  SOUP: 'Soup is a warm food we eat with a spoon from a bowl.',
  RICE: 'Rice is made of tiny white or brown grains that get soft when cooked.',
  EGGS: 'Eggs come from chickens, and we cook them scrambled, fried or boiled.',
  JUICE: 'Juice is a sweet drink made by squeezing fruit.',
  MILK: 'Milk is a white drink that helps build strong bones and teeth.',
  COFFEE: 'A warm brown drink that grown-ups like to sip in the morning.',
  SODAPOP: 'A sweet, fizzy drink with tiny bubbles.',
  CANDY: 'Candy is a sweet treat we eat only a little of, sometimes.',
  CHOCOLATE: 'Chocolate is a sweet brown treat made from cocoa beans.',
  COOKIE: 'A cookie is a small, sweet baked treat, sometimes with chocolate chips.',
  ICECREAM: 'Ice cream is a cold, sweet, creamy treat we eat from a cone or a bowl.',
  LOLLIPOP: 'A lollipop is a hard candy on a stick that you lick.',
  GUMMYBEARS: 'Gummy bears are small, chewy candies shaped like little bears.',
  CORN: 'Corn is a yellow vegetable with rows of sweet kernels on a cob.',
  PEAS: 'Peas are tiny, round, green vegetables that grow in a pod.',
  POTATO: 'A potato is a vegetable that grows underground, and we bake, mash or fry it.',
  TOMATO: 'A tomato is a round, red, juicy food we put in salads and sauce.',
  CUCUMBER: 'A cucumber is a long, green vegetable that is cool and crunchy.',
  LETTUCE: 'Lettuce is a leafy green vegetable we use in salads and sandwiches.',
  BELLPEPPER: 'A bell pepper is eaten raw or cooked, in red, yellow, or green. It makes food colorful and delicious.',
  GREENBELLPEPPER: 'A bell pepper is eaten raw or cooked, in red, yellow, or green. It makes food colorful and delicious.',
  PEPPER: 'A bell pepper is eaten raw or cooked, in red, yellow, or green. It makes food colorful and delicious.',
  GREENBEANS: 'Green beans are long, thin, green vegetables that snap when you bend them.',
  AREYOUHUNGRY: 'Hungry means your tummy is empty and wants food.',
  AREYOUTHIRSTY: 'Thirsty means your mouth is dry and you want a drink.',
  DOYOUWANTSOMEWATER: 'Water is the clear drink that helps when you are thirsty.',
  DOYOUNEEDTOGOTOTHERESTROOM: 'A restroom is the bathroom where you go to use the toilet and wash your hands. Sometimes a restroom sign shows both a boy and a girl together, which means you can use it when it is available.',
  DOYOUWANTTOGOTOMCDONALDSORBURGERKING: "McDonald's and Burger King are restaurants where we can get burgers and fries.",
  DOYOUWANTTOGOTOMCDONALDS: "McDonald's is a restaurant where we can get burgers and fries.",
  DOYOUWANTTOGOTOBURGERKING: 'Burger King is a restaurant where we can get burgers, chicken nuggets, and fries.',
  MCDONALDS: "McDonald's is a restaurant where we can get burgers and fries.",
  BURGERKING: 'Burger King is a restaurant where we can get burgers, chicken nuggets, and fries.',
  DOYOUWANTTOGOTOWIENERSCHNITZEL: 'Wienerschnitzel is a restaurant where we can get hot dogs, chili dogs, and fries.',
  WIENERSCHNITZEL: 'Wienerschnitzel is a restaurant where we can get hot dogs, chili dogs, and fries.',
  DOYOUWANTTOGOTORAISINGCANES: "Raising Cane's is a restaurant where we can get crispy chicken fingers, fries, and toast.",
  RAISINGCANES: "Raising Cane's is a restaurant where we can get crispy chicken fingers, fries, and toast.",
  DOYOUWANTTOGOTOELPESCADOR: 'El Pescador is a Mexican seafood restaurant where we can eat fish, shrimp, tacos, and soup.'
  ,
  ELPESCADOR: 'El Pescador is a Mexican seafood restaurant where we can eat fish, shrimp, tacos, and soup.',
  AREYOUTIRED: 'Tired means your body feels sleepy and needs rest.',
  AREYOUSLEEPY: 'Sleepy means your eyes feel heavy and your body wants to go to sleep.',
  DOYOUWANTTOPLAY: 'Play means having fun with toys, games or friends.',
  DOYOUWANTTOGOOUTSIDE: 'Outside is out of the house, where there is sky, grass and fresh air.',
  DOESSOMETHINGHURT: 'Hurt means a part of your body feels sore or has pain.',
  DOYOUNEEDHELP: 'Help means a grown-up can make something hard easier for you.',
  TIMETOGOHOME: 'Home is the place where you live with your family.',
  TIMEFORSCHOOL: 'School is the place where kids go to learn and play with friends.',
  WEAREGOINGINTHECAR: 'A car is how we ride from one place to another.',
  HAPPY: 'Happy means you feel glad, smiling, and good inside.',
  SAD: 'Sad means your heart feels heavy and you might want a hug or to cry.',
  MAD: 'Mad means you feel upset or frustrated when something does not go your way.',
  ANGRY: 'Angry means you feel very upset, even stronger than mad, and you may need space or help to calm down.',
  TIRED: 'Tired means your body feels worn out and needs a rest.',
  SLEEPY: 'Sleepy means your eyes feel heavy and your body wants to go to sleep.',
  HUNGRY: 'Hungry means your tummy is empty and wants food.',
  THIRSTY: 'Thirsty means your mouth feels dry and you want a drink.',
  SCARED: 'Scared means something feels too big, loud, or unsafe, and you want help or comfort.',
  EXCITED: 'Excited means you feel full of happy energy about something fun.',
  SICK: 'Sick means your body does not feel well and needs extra care and rest.',
  HURT: 'Hurt means a part of your body feels sore or has pain.',
}

const DEF = 'carddef:'
/** Never a blank back: a card with no definition anywhere gets this gentle line (the name is shown in neon above it). */
export function fallbackDefinition(text: string): string {
  const t = text.trim().replace(/[.?!]+$/, '')
  if (!t) return 'Let’s learn this card together!'
  return /\s/.test(t) ? `Let’s say it together: “${t}.”` : `“${t.toLowerCase()}” is a new word. Let’s learn it together!`
}
export const definitionKey = (text: string) => DEF + photoKey(text)
/** Other names for MOM and DAD read the same definition aloud on flip. */
const DEFINITION_ALIASES: Record<string, string> = { MOMMY: 'MOM', MAMA: 'MOM', MOTHER: 'MOM', DADDY: 'DAD', PAPA: 'DAD', FATHER: 'DAD', SODA: 'SODAPOP', SODAS: 'SODAPOP', CAR: 'WEAREGOINGINTHECAR', OUTSIDE: 'DOYOUWANTTOGOOUTSIDE', BATHROOM: 'RESTROOM', IWANTTOGOTOTHERESTROOM: 'RESTROOM', INEEDTOGOTOTHERESTROOM: 'RESTROOM' }
export const builtInDefinition = (text: string): string | undefined => {
  const key = text.replace(/[^A-Za-z]/g, '').toUpperCase()
  return DEFINITIONS[DEFINITION_ALIASES[key] ?? key] ?? numberDefinition(text)
}
export const getCustomDefinition = (text: string) => getStore().get<string>(definitionKey(text))
export async function setCustomDefinition(text: string, def: string) {
  const clean = def.trim()
  if (clean) await getStore().set(definitionKey(text), clean)
  else await getStore().del(definitionKey(text))
  bumpCardMedia()
}
export { mediaVersion, onCardMediaChange }
