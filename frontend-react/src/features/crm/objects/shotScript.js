// Photo editing in the CRM is switched off until the feature is reworked (Maksym 21.12): photos are only shown.
export const PHOTO_EDIT = false

// «Скрипт фото»: which frames an agent shoots for each kind of object, in the order they go on the site.
// Every frame has a short title, a hint said in plain words, and an outline drawn over the camera.
// Outlines: facade (house front with roof), room (two walls meet in a corner), kitchen, bath, window, plot, door, plan.

export const KIND_LABEL = { house: 'Будинок', flat: 'Квартира', land: 'Ділянка', biz: 'Комерція' }

const S = (id, title, hint, outline, must = true) => ({ id, title, hint, outline, must })

const SCRIPTS = {
  house: [
    S('facade', 'Фасад будинку', 'Відійди на 10–15 кроків, увесь будинок і дах у контур. Телефон горизонтально, сонце за спиною.', 'facade'),
    S('facade-angle', 'Будинок під кутом', 'Стань біля кута двору, щоб було видно дві стіни будинку.', 'facade'),
    S('yard', 'Двір і ділянка', 'Зі ґанку на двір: паркан, газон, доріжки.', 'plot'),
    S('living', 'Вітальня з кута', 'Стань у кут кімнати, присядь до рівня грудей. Кут стін — по центру сітки.', 'room'),
    S('kitchen', 'Кухня', 'Від дверей так, щоб було видно стільницю і плиту. Увімкни світло.', 'kitchen'),
    S('bedroom', 'Спальня', 'З кута, ліжко в кадрі повністю.', 'room'),
    S('bedroom-2', 'Друга спальня', 'Так само з кута. Немає — пропусти.', 'room', false),
    S('bath', 'Санвузол', 'З дверей, кришка унітаза закрита, рушники прибрані.', 'bath'),
    S('heating', 'Котел і опалення', 'Котел, бойлер або щиток крупно.', 'door', false),
    S('view', 'Вид з вікна чи тераси', 'Через вікно або з балкона — що бачить покупець.', 'window', false),
    S('street', "Вулиця і під'їзд", 'Дорога перед будинком: асфальт, сусіди.', 'plot'),
  ],
  flat: [
    S('building', 'Будинок ззовні', "Весь будинок або під'їзд, щоб було видно поверхи.", 'facade'),
    S('entrance', "Під'їзд і двері", "Вхід у під'їзд або вхідні двері квартири.", 'door', false),
    S('living', 'Кімната з кута', 'Стань у кут, присядь до рівня грудей. Кут стін — по центру сітки.', 'room'),
    S('living-2', 'Кімната з протилежного кута', 'Перейди в протилежний кут і повтори.', 'room'),
    S('kitchen', 'Кухня', 'Від дверей: стільниця, плита, вікно. Увімкни світло.', 'kitchen'),
    S('bedroom', 'Спальня', 'З кута, ліжко в кадрі повністю. Немає — пропусти.', 'room', false),
    S('bath', 'Ванна і санвузол', 'З дверей, кришка унітаза закрита.', 'bath'),
    S('hall', 'Коридор', 'Від вхідних дверей углиб квартири.', 'door'),
    S('balcony', 'Балкон', 'Балкон або лоджія цілком.', 'window', false),
    S('view', 'Вид з вікна', 'Що видно з вікна вітальні.', 'window'),
  ],
  land: [
    S('plot', 'Ділянка цілком', 'Від дороги на всю ділянку. Горизонт — на нижній лінії сітки.', 'plot'),
    S('plot-back', 'Ділянка з іншого краю', 'Перейди в дальній кут і зніми назад, на дорогу.', 'plot'),
    S('road', "Дорога під'їзду", 'Яка дорога веде до ділянки: асфальт, щебінь.', 'plot'),
    S('border', 'Межа і кілки', 'Кілок, паркан або межа ділянки крупно.', 'door', false),
    S('utilities', 'Світло, газ, вода', 'Стовп, газова труба, колодязь — що є поруч.', 'door', false),
    S('view', 'Краєвид', 'Що видно з ділянки: гори, ліс, село.', 'window'),
  ],
  biz: [
    S('facade', 'Фасад і вхід', 'Вхід з вулиці і вивіска, якщо є.', 'facade'),
    S('hall', 'Головний зал', 'З кута, все приміщення в кадрі.', 'room'),
    S('hall-2', 'Зал з іншого кута', 'Протилежний кут.', 'room'),
    S('rooms', 'Додаткові приміщення', 'Склад, кабінет, підсобка.', 'room', false),
    S('bath', 'Санвузол', 'З дверей.', 'bath', false),
    S('parking', 'Парковка і під\'їзд', 'Де стають машини клієнтів і вантаж.', 'plot', false),
    S('street', 'Вулиця', 'Трафік перед входом.', 'plot'),
  ],
}

export const kindOfType = (typeName = '') => {
  const t = typeName.toLowerCase()
  if (t.startsWith('земля')) return 'land'
  if (t.includes('будинок')) return 'house'
  if (t.includes('квартир') || t.includes('кімнат')) return 'flat'
  return typeName ? 'biz' : 'house'
}

export const scriptFor = (kind) => SCRIPTS[kind] || SCRIPTS.house
